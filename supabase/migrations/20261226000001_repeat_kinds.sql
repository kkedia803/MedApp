-- More schedule types: every N days, monthly and "only when needed". Phones on 1.2.0 keep
-- working: they read only `schedules`, so a medicine of a new kind shows them no times (not a
-- wrong "Daily"), and they cannot save over one.

---------------------------------------------------------------------------
-- Data
---------------------------------------------------------------------------

alter table public.medicines
  add column repeat_kind text not null default 'weekly'
    check (repeat_kind in ('weekly', 'interval', 'monthly', 'as_needed')),
  -- Days between doses, counted from start_date.
  add column repeat_every smallint check (repeat_every between 2 and 90),
  add constraint medicines_repeat_every_kind_check
    check ((repeat_kind = 'interval') = (repeat_every is not null));

grant insert (repeat_kind, repeat_every), update (repeat_kind, repeat_every)
  on public.medicines to authenticated;

-- Times of `interval` and `monthly` medicines; `weekly` ones stay in `schedules`.
create table public.repeat_times (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines (id) on delete cascade,
  -- Local time in the member's timezone.
  time_of_day time(0) not null
);
create index repeat_times_medicine_id_idx on public.repeat_times (medicine_id);
alter table public.repeat_times enable row level security;

revoke all on public.repeat_times from anon, authenticated;
grant select, insert, update, delete on public.repeat_times to service_role;
grant select, delete on public.repeat_times to authenticated;
-- `id`: a time keeps it when its medicine changes kind, so it is not asked for twice in a day.
grant insert (id, medicine_id, time_of_day), update (time_of_day)
  on public.repeat_times to authenticated;
grant insert (id) on public.schedules to authenticated;

create policy "members read repeat times" on public.repeat_times
  for select to authenticated using (private.can_access_medicine(medicine_id));
create policy "members add repeat times" on public.repeat_times
  for insert to authenticated with check (private.can_access_medicine(medicine_id));
create policy "members edit repeat times" on public.repeat_times
  for update to authenticated
  using (private.can_access_medicine(medicine_id))
  with check (private.can_access_medicine(medicine_id));
create policy "members remove repeat times" on public.repeat_times
  for delete to authenticated using (private.can_access_medicine(medicine_id));

-- A dose recorded when needed. It was never due, so it can never be pending or missed.
alter table public.doses
  add column as_needed boolean not null default false,
  add constraint doses_as_needed_check
    check (not as_needed or status in ('taken', 'skipped'));

---------------------------------------------------------------------------
-- Generation
---------------------------------------------------------------------------

-- What a medicine is due on a local date: the one place that reads the repeat rules.
-- Dates outside start_date..end_date are the caller's to exclude.
create function private.slots_on(p_medicine_id uuid, p_date date)
returns table (schedule_id uuid, time_of_day time)
language sql stable set search_path = '' as $$
  select s.id, s.time_of_day
  from public.medicines m join public.schedules s on s.medicine_id = m.id
  where m.id = p_medicine_id
    and m.repeat_kind = 'weekly'
    and (cardinality(s.days_of_week) = 0
      or extract(isodow from p_date)::smallint = any (s.days_of_week))
  union all
  select r.id, r.time_of_day
  from public.medicines m join public.repeat_times r on r.medicine_id = m.id
  where m.id = p_medicine_id
    and (
      (m.repeat_kind = 'interval' and (p_date - m.start_date) % m.repeat_every = 0)
      -- The start date's day of the month, or the last day of a shorter month.
      or (m.repeat_kind = 'monthly' and extract(day from p_date) = least(
        extract(day from m.start_date),
        extract(day from (date_trunc('month', p_date::timestamp) + interval '1 month - 1 day'))
      ))
    );
$$;

-- As before (20261212000005), asking slots_on, and counting only this medicine's own doses.
create or replace function private.wanted_doses(p_medicine_id uuid, p_now timestamptz)
returns table (scheduled_at timestamptz, schedule_id uuid, local_date date)
language sql stable set search_path = '' as $$
  select distinct on (slot.scheduled_at) slot.scheduled_at, slot.schedule_id, slot.local_date
  from (
    select s.schedule_id, days.local_date,
      (days.local_date + s.time_of_day) at time zone p.timezone as scheduled_at
    from public.medicines m
    join public.profiles p on p.id = m.for_user_id
    cross join lateral (
      select (p_now at time zone p.timezone)::date + n as local_date
      from generate_series(0, 6) as n
    ) as days
    cross join lateral private.slots_on(m.id, days.local_date) as s
    where m.id = p_medicine_id
      and m.active
      and days.local_date >= m.start_date
      and (m.end_date is null or days.local_date <= m.end_date)
  ) as slot
  where slot.scheduled_at > p_now
    -- One dose per schedule and day. Once it is recorded or due, a later change of
    -- time or time zone must not ask for it a second time.
    and not exists (
      select 1 from public.doses d
      where d.medicine_id = p_medicine_id
        and d.schedule_id = slot.schedule_id
        and d.local_date = slot.local_date
        and (d.status <> 'pending' or d.scheduled_at <= p_now)
    )
  order by slot.scheduled_at, slot.schedule_id;
$$;

-- As before (20261212000007), asking slots_on.
create or replace function private.generate_doses(p_medicine_id uuid, p_now timestamptz default now())
returns void
language plpgsql set search_path = '' as $$
declare
  v_medicine public.medicines;
begin
  -- One run per medicine at a time; the statements below see what the previous one
  -- committed. No row means the medicine is being deleted, and its doses with it.
  select * into v_medicine from public.medicines where id = p_medicine_id
  for no key update;
  if not found then
    return;
  end if;

  delete from public.doses d
  where d.medicine_id = p_medicine_id
    and d.status = 'pending'
    and d.scheduled_at > p_now
    and d.scheduled_at not in (
      select w.scheduled_at from private.wanted_doses(p_medicine_id, p_now) w
    )
    -- Kept: the schedule still asks for that day, but the time it now gives (new
    -- time, or new time zone) has passed, so nothing would take this dose's place.
    and not exists (
      select 1
      from private.slots_on(p_medicine_id, d.local_date) s
      join public.profiles p on p.id = v_medicine.for_user_id
      where s.schedule_id = d.schedule_id
        and v_medicine.active
        and d.local_date >= v_medicine.start_date
        and (v_medicine.end_date is null or d.local_date <= v_medicine.end_date)
        and (d.local_date + s.time_of_day) at time zone p.timezone <= p_now
    );

  insert into public.doses as d
    (medicine_id, group_id, for_user_id, scheduled_at, schedule_id, local_date)
  select v_medicine.id, v_medicine.group_id, v_medicine.for_user_id,
    w.scheduled_at, w.schedule_id, w.local_date
  from private.wanted_doses(p_medicine_id, p_now) w
  on conflict (medicine_id, scheduled_at) do update
    set schedule_id = excluded.schedule_id, local_date = excluded.local_date
    where d.status = 'pending'
      and d.scheduled_at > p_now
      and (d.schedule_id, d.local_date)
        is distinct from (excluded.schedule_id, excluded.local_date);
end;
$$;

create or replace function private.is_still_scheduled(p_medicine_id uuid, p_schedule_id uuid)
returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.medicines m
    where m.id = p_medicine_id
      and m.active
      and (p_schedule_id is null
        or exists (
          select 1 from public.schedules s where s.id = p_schedule_id and s.medicine_id = m.id
        )
        or exists (
          select 1 from public.repeat_times r where r.id = p_schedule_id and r.medicine_id = m.id
        ))
  );
$$;

-- While update_medicine is saving one medicine (`medapp.saving`), its times are part way
-- between the two tables: nothing is generated until it asks, once, at the end.
create or replace function private.after_medicine_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('medapp.saving', true) is distinct from new.id::text then
    perform private.generate_doses(new.id);
  end if;
  return null;
end;
$$;

create or replace function private.after_schedule_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := case when tg_op = 'DELETE' then old.medicine_id else new.medicine_id end;
begin
  if current_setting('medapp.saving', true) = v_id::text then
    return null;
  end if;
  perform private.generate_doses(v_id);
  if tg_op = 'UPDATE' then
    if old.medicine_id <> new.medicine_id then
      perform private.generate_doses(old.medicine_id);
    end if;
  end if;
  return null;
end;
$$;

-- The one generation at the end of a save.
create function private.regenerate_doses(p_medicine_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.can_access_medicine(p_medicine_id) then
    perform private.generate_doses(p_medicine_id);
  end if;
end;
$$;

drop trigger generate_doses on public.medicines;
create trigger generate_doses
  after update of active, start_date, end_date, repeat_kind, repeat_every on public.medicines
  for each row
  when (
    (old.active, old.start_date, old.end_date, old.repeat_kind, old.repeat_every)
      is distinct from
    (new.active, new.start_date, new.end_date, new.repeat_kind, new.repeat_every)
  )
  execute function private.after_medicine_changed();

create trigger generate_doses
  after insert or delete or update of medicine_id, time_of_day on public.repeat_times
  for each row execute function private.after_schedule_changed();

-- The owner's phone must hear of these too.
drop trigger resync_after_medicine_change on public.medicines;
create trigger resync_after_medicine_change
  after update of name, dose_text, start_date, end_date, active, repeat_kind, repeat_every
  on public.medicines
  for each row
  when (
    (old.name, old.dose_text, old.start_date, old.end_date, old.active, old.repeat_kind,
      old.repeat_every)
      is distinct from
    (new.name, new.dose_text, new.start_date, new.end_date, new.active, new.repeat_kind,
      new.repeat_every)
  )
  execute function private.resync_after_medicine();

create trigger resync_after_schedule
  after insert or delete on public.repeat_times
  for each row execute function private.resync_after_schedule();
create trigger resync_after_schedule_change
  after update of time_of_day on public.repeat_times
  for each row
  when (old.time_of_day is distinct from new.time_of_day)
  execute function private.resync_after_schedule();

---------------------------------------------------------------------------
-- Saving
---------------------------------------------------------------------------

drop function public.add_medicine(uuid, uuid, uuid, text, text, date, jsonb, date, text, text, text, text);
drop function public.update_medicine(uuid, text, text, date, jsonb, date, text, text, text, text);

-- As before (20261213000006), plus the kind of repeat. p_schedules holds the times of any
-- kind (days_of_week only for `weekly`; empty for `as_needed`). A caller that sends no kind is
-- from before kinds existed: it may only save a `weekly` medicine (PT426).
create function public.update_medicine(
  p_medicine_id uuid,
  p_name text,
  p_dose_text text,
  p_start_date date,
  p_schedules jsonb,
  p_end_date date default null,
  p_notes text default null,
  p_shape text default null,
  p_colour text default null,
  p_food text default null,
  p_repeat_kind text default null,
  p_repeat_every smallint default null
) returns void
language plpgsql set search_path = '' as $$
declare
  v_active boolean;
  v_was text;
  v_kind text := coalesce(p_repeat_kind, 'weekly');
  v_item record;
  v_id uuid;
  v_kept uuid[] := '{}';
  v_count integer;
begin
  if p_schedules is null or jsonb_typeof(p_schedules) <> 'array' then
    raise exception 'times are required' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_schedules);
  if v_kind not in ('weekly', 'interval', 'monthly', 'as_needed')
    or (v_kind = 'as_needed' and v_count <> 0)
    or (v_kind <> 'as_needed' and v_count not between 1 and 24) then
    raise exception 'between 1 and 24 times are required' using errcode = '22023';
  end if;

  -- One save per medicine at a time; the statements below see the previous one.
  select active, repeat_kind into v_active, v_was from public.medicines
  where id = p_medicine_id
  for no key update;
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;
  if not v_active then
    raise exception 'this medicine has been stopped' using errcode = 'PT409';
  end if;
  if p_repeat_kind is null and v_was <> 'weekly' then
    raise exception 'update the app to edit this medicine' using errcode = 'PT426';
  end if;

  perform set_config('medapp.saving', p_medicine_id::text, true);

  update public.medicines set
    name = btrim(p_name),
    dose_text = btrim(p_dose_text),
    notes = nullif(btrim(p_notes), ''),
    start_date = p_start_date,
    end_date = p_end_date,
    -- Left out (an app from before these existed), they stay as they are.
    shape = coalesce(p_shape, shape),
    colour = coalesce(p_colour, colour),
    food = coalesce(p_food, food),
    repeat_kind = v_kind,
    repeat_every = case when v_kind = 'interval' then p_repeat_every end
  where id = p_medicine_id;

  -- First the times the caller knows, so a new entry cannot claim one of them. One that is
  -- in the other table (the kind changed) moves over with its id.
  for v_item in
    select x.id, x.time_of_day, array(
        select distinct d from unnest(x.days_of_week) as d order by d
      ) as days
    from jsonb_to_recordset(p_schedules)
      as x (id uuid, time_of_day time, days_of_week smallint[])
    where x.id is not null
  loop
    if v_kind = 'weekly' then
      update public.schedules set time_of_day = v_item.time_of_day, days_of_week = v_item.days
      where id = v_item.id and medicine_id = p_medicine_id;
      if not found and exists (
        select 1 from public.repeat_times r
        where r.id = v_item.id and r.medicine_id = p_medicine_id
      ) then
        insert into public.schedules (id, medicine_id, time_of_day, days_of_week)
        values (v_item.id, p_medicine_id, v_item.time_of_day, v_item.days);
      end if;
      if exists (
        select 1 from public.schedules s where s.id = v_item.id and s.medicine_id = p_medicine_id
      ) then
        v_kept := v_kept || v_item.id;
      end if;
    else
      update public.repeat_times set time_of_day = v_item.time_of_day
      where id = v_item.id and medicine_id = p_medicine_id;
      if not found and exists (
        select 1 from public.schedules s where s.id = v_item.id and s.medicine_id = p_medicine_id
      ) then
        insert into public.repeat_times (id, medicine_id, time_of_day)
        values (v_item.id, p_medicine_id, v_item.time_of_day);
      end if;
      if exists (
        select 1 from public.repeat_times r
        where r.id = v_item.id and r.medicine_id = p_medicine_id
      ) then
        v_kept := v_kept || v_item.id;
      end if;
    end if;
  end loop;

  -- Then new entries, and any whose time someone else has removed meanwhile.
  -- An identical unclaimed one is reused, so a repeated save changes nothing.
  for v_item in
    select x.time_of_day, array(
        select distinct d from unnest(x.days_of_week) as d order by d
      ) as days
    from jsonb_to_recordset(p_schedules)
      as x (id uuid, time_of_day time, days_of_week smallint[])
    where x.id is null or x.id <> all (v_kept)
  loop
    if v_kind = 'weekly' then
      select s.id into v_id from public.schedules s
      where s.medicine_id = p_medicine_id
        and s.time_of_day = v_item.time_of_day
        and s.days_of_week = v_item.days
        and s.id <> all (v_kept)
      limit 1;
      if not found then
        insert into public.schedules (medicine_id, time_of_day, days_of_week)
        values (p_medicine_id, v_item.time_of_day, v_item.days)
        returning id into v_id;
      end if;
    else
      select r.id into v_id from public.repeat_times r
      where r.medicine_id = p_medicine_id
        and r.time_of_day = v_item.time_of_day
        and r.id <> all (v_kept)
      limit 1;
      if not found then
        insert into public.repeat_times (medicine_id, time_of_day)
        values (p_medicine_id, v_item.time_of_day)
        returning id into v_id;
      end if;
    end if;
    v_kept := v_kept || v_id;
  end loop;

  delete from public.schedules
  where medicine_id = p_medicine_id and (v_kind <> 'weekly' or id <> all (v_kept));
  delete from public.repeat_times
  where medicine_id = p_medicine_id and (v_kind = 'weekly' or id <> all (v_kept));

  perform set_config('medapp.saving', '', true);
  perform private.regenerate_doses(p_medicine_id);
end;
$$;

-- As before (20261212000006), passing the new values on.
create function public.add_medicine(
  p_medicine_id uuid,
  p_group_id uuid,
  p_for_user_id uuid,
  p_name text,
  p_dose_text text,
  p_start_date date,
  p_schedules jsonb,
  p_end_date date default null,
  p_notes text default null,
  p_shape text default null,
  p_colour text default null,
  p_food text default null,
  p_repeat_kind text default null,
  p_repeat_every smallint default null
) returns void
language plpgsql set search_path = '' as $$
begin
  insert into public.medicines
    (id, group_id, for_user_id, name, dose_text, notes, start_date, end_date)
  values (p_medicine_id, p_group_id, p_for_user_id, btrim(p_name), btrim(p_dose_text),
    nullif(btrim(p_notes), ''), p_start_date, p_end_date)
  on conflict (id) do nothing;

  if not exists (
    select 1 from public.medicines
    where id = p_medicine_id and group_id = p_group_id and for_user_id = p_for_user_id
  ) then
    raise exception 'this medicine was already saved for someone else' using errcode = 'PT409';
  end if;

  perform public.update_medicine(
    p_medicine_id, p_name, p_dose_text, p_start_date, p_schedules, p_end_date, p_notes,
    p_shape, p_colour, p_food, p_repeat_kind, p_repeat_every);
end;
$$;

---------------------------------------------------------------------------
-- As needed
---------------------------------------------------------------------------

-- Records a dose of an `as_needed` medicine as taken now. p_dose_id is chosen by the app, so
-- that repeating a call whose reply was lost records it once. PT429: someone recorded one
-- in the last minute, most likely the same dose.
create function public.record_as_needed_dose(p_dose_id uuid, p_medicine_id uuid)
returns public.doses
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_medicine public.medicines;
  v_dose public.doses;
  v_today date;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_dose_id is null then
    raise exception 'an id is required' using errcode = '22023';
  end if;

  select * into v_medicine from public.medicines
  where id = p_medicine_id and private.is_group_member(group_id)
  for no key update;
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;

  select * into v_dose from public.doses where id = p_dose_id;
  if found then
    if v_dose.medicine_id <> p_medicine_id or not v_dose.as_needed then
      raise exception 'that id is taken' using errcode = '22023';
    end if;
    return v_dose;
  end if;

  select (now() at time zone p.timezone)::date into v_today
  from public.profiles p where p.id = v_medicine.for_user_id;
  if not v_medicine.active or v_medicine.repeat_kind <> 'as_needed'
    or v_today < v_medicine.start_date
    or (v_medicine.end_date is not null and v_today > v_medicine.end_date) then
    raise exception 'this medicine cannot be recorded now' using errcode = 'PT409';
  end if;
  if exists (
    select 1 from public.doses d
    where d.medicine_id = p_medicine_id and d.as_needed and d.status = 'taken'
      and d.acted_at > now() - interval '1 minute'
  ) then
    raise exception 'recorded a moment ago' using errcode = 'PT429';
  end if;

  insert into public.doses (id, medicine_id, group_id, for_user_id, scheduled_at, local_date,
    status, acted_at, acted_by, as_needed)
  values (p_dose_id, v_medicine.id, v_medicine.group_id, v_medicine.for_user_id, now(), v_today,
    'taken', now(), v_uid, true);
  perform private.take_stock(p_dose_id);
  perform private.queue_resync(v_medicine.for_user_id);
  select * into v_dose from public.doses where id = p_dose_id;
  return v_dose;
end;
$$;

-- As in 20261215000001, plus: undoing an as-needed dose removes it, as there is nothing to go
-- back to. The row is returned as pending with a higher revision, which also suits 1.2.0.
create or replace function public.set_dose_status(p_dose_id uuid, p_status text, p_revision integer,
  p_acted_at timestamptz default null)
returns public.doses
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_dose public.doses;
  v_medicine_id uuid;
  v_was text;
  v_owner_correcting boolean;
  v_acted_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_status = 'missed' then
    raise exception 'only the server can mark a dose missed' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('pending', 'taken', 'skipped') or p_revision is null then
    raise exception 'a status and the revision seen are required' using errcode = '22023';
  end if;

  select medicine_id into v_medicine_id from public.doses
  where id = p_dose_id and private.is_group_member(group_id);
  if found then
    perform 1 from public.medicines where id = v_medicine_id for no key update;
  end if;

  -- The row lock makes concurrent calls take turns, each seeing the latest record.
  select * into v_dose from public.doses
  where id = p_dose_id and private.is_group_member(group_id)
  for update;
  if not found then
    raise exception 'dose not found' using errcode = 'PT404';
  end if;

  -- A repeat (double tap, stale confirm) keeps the first record.
  if p_status = v_dose.status then
    return v_dose;
  end if;
  if p_revision <> v_dose.revision then
    raise exception 'this dose changed since you loaded it' using errcode = 'PT409';
  end if;
  v_was := v_dose.status;

  -- The dose owner can always correct a record that someone else made.
  v_owner_correcting := v_dose.status in ('taken', 'skipped')
    and v_dose.for_user_id = v_uid
    and v_dose.acted_by is distinct from v_uid;

  if p_status in ('taken', 'skipped') then
    if v_dose.scheduled_at > now() + interval '1 hour' then
      raise exception 'this dose is not due yet' using errcode = 'PT422';
    end if;
    if v_dose.status not in ('pending', 'missed') and not v_owner_correcting then
      raise exception 'dose already recorded' using errcode = 'PT409';
    end if;
    -- The device's time is trusted only between 1 hour before the dose and now.
    v_acted_at := greatest(
      v_dose.scheduled_at - interval '1 hour',
      least(coalesce(p_acted_at, now()), now())
    );
    update public.doses set status = p_status, acted_by = v_uid, acted_at = v_acted_at
    where id = p_dose_id;
    if v_was = 'taken' then
      perform private.return_stock(p_dose_id);
    end if;
    if p_status = 'taken' then
      perform private.take_stock(p_dose_id);
    end if;
    select * into v_dose from public.doses where id = p_dose_id;
    return v_dose;
  end if;

  -- Undo (back to pending): your own record within 5 minutes, or the owner
  -- correcting someone else's at any time.
  if v_dose.status not in ('taken', 'skipped')
    or (not v_owner_correcting and (
      v_dose.acted_by is distinct from v_uid
      or v_dose.acted_at < now() - interval '5 minutes'
    )) then
    raise exception 'this dose cannot be undone' using errcode = 'PT409';
  end if;

  if v_dose.as_needed then
    perform private.return_stock(p_dose_id);
    delete from public.doses where id = p_dose_id;
    -- Deletes are not published to Realtime; touching the medicine makes screens reload.
    update public.medicines set active = active where id = v_dose.medicine_id;
    perform private.queue_resync(v_dose.for_user_id);
    v_dose.status := 'pending';
    v_dose.acted_by := null;
    v_dose.acted_at := null;
    v_dose.quantity_used := null;
    v_dose.revision := v_dose.revision + 1;
    return v_dose;
  end if;

  update public.doses set
    status = case
      when scheduled_at <= now() - interval '30 minutes' then 'missed'
      else 'pending'
    end,
    acted_by = null,
    acted_at = null
  where id = p_dose_id;
  if v_was = 'taken' then
    perform private.return_stock(p_dose_id);
  end if;
  select * into v_dose from public.doses where id = p_dose_id;
  return v_dose;
end;
$$;

---------------------------------------------------------------------------
-- How much one dose is, in Hindi too
---------------------------------------------------------------------------

-- As in 20261215000001, and also: Devanagari digits, Hindi strength units, and a unit word
-- that may contain vowel signs or dots ("500 मि.ग्रा." is one dose, not 500).
create or replace function private.dose_amount(p_dose_text text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  v_text text := translate(p_dose_text, '०१२३४५६७८९', '0123456789');
  v_match text[];
  v_amount numeric;
  v_word text;
begin
  v_match := regexp_match(v_text,
    '^\s*([0-9]{1,4})\s*/\s*([0-9]{1,4})(?![0-9])\s*([^[:space:]0-9,;:()+/-]*)');
  if v_match is not null and v_match[2]::numeric > 0 then
    v_amount := v_match[1]::numeric / v_match[2]::numeric;
    v_word := v_match[3];
  else
    v_match := regexp_match(v_text,
      '^\s*([0-9]{1,4}(?:\.[0-9]{1,2})?)(?![0-9]|\.[0-9])\s*([^[:space:]0-9,;:()+/-]*)');
    if v_match is not null then
      v_amount := v_match[1]::numeric;
      v_word := v_match[2];
    end if;
  end if;
  if v_amount is null or v_amount <= 0
    or replace(lower(coalesce(v_word, '')), '.', '') in
      ('mg', 'mcg', 'ug', 'g', 'gm', 'gram', 'grams', 'milligram', 'milligrams', 'iu', 'meq', 'mmol', '%',
       'मिग्रा', 'मिलीग्राम', 'एमजी', 'ग्राम', 'ग्रा', 'माइक्रोग्राम', 'एमसीजी', 'आईयू')
  then
    return 1;
  end if;
  return greatest(round(v_amount, 2), 0.01);
end;
$$;

---------------------------------------------------------------------------
-- Access
---------------------------------------------------------------------------

revoke all on function
  private.slots_on(uuid, date),
  private.regenerate_doses(uuid)
from public;
grant execute on function private.regenerate_doses(uuid) to authenticated;

revoke all on function
  public.update_medicine(uuid, text, text, date, jsonb, date, text, text, text, text, text, smallint),
  public.add_medicine(uuid, uuid, uuid, text, text, date, jsonb, date, text, text, text, text, text, smallint),
  public.record_as_needed_dose(uuid, uuid)
from public, anon;
grant execute on function
  public.update_medicine(uuid, text, text, date, jsonb, date, text, text, text, text, text, smallint),
  public.add_medicine(uuid, uuid, uuid, text, text, date, jsonb, date, text, text, text, text, text, smallint),
  public.record_as_needed_dose(uuid, uuid)
to authenticated;
