-- Dose generation: `doses` rows for the next 7 days (today and 6 more) come from
-- each medicine's schedules, in its owner's time zone. Runs when a medicine, a
-- schedule or the owner's time zone changes, and daily. Only future pending doses
-- are ever removed or replaced; recorded and past ones are left alone.

create extension if not exists pg_cron with schema pg_catalog;

-- Which schedule and local day a generated dose is for. No foreign key: deleting
-- a schedule must not rewrite recorded doses.
alter table public.doses
  add column schedule_id uuid,
  add column local_date date;
create index doses_schedule_day_idx on public.doses (schedule_id, local_date);

-- The doses a medicine should have after p_now.
--
-- Clock changes: a local time that is skipped that day moves forward by the gap
-- (02:30 becomes 03:30), and one that happens twice counts once (the later one).
-- Schedules that land on the same instant share one dose.
create function private.wanted_doses(p_medicine_id uuid, p_now timestamptz)
returns table (scheduled_at timestamptz, schedule_id uuid, local_date date)
language sql stable set search_path = '' as $$
  select distinct on (slot.scheduled_at) slot.scheduled_at, slot.schedule_id, slot.local_date
  from (
    select s.id as schedule_id, days.local_date,
      (days.local_date + s.time_of_day) at time zone p.timezone as scheduled_at
    from public.medicines m
    join public.profiles p on p.id = m.for_user_id
    join public.schedules s on s.medicine_id = m.id
    cross join lateral (
      select (p_now at time zone p.timezone)::date + n as local_date
      from generate_series(0, 6) as n
    ) as days
    where m.id = p_medicine_id
      and m.active
      and days.local_date >= m.start_date
      and (m.end_date is null or days.local_date <= m.end_date)
      and (
        cardinality(s.days_of_week) = 0
        or extract(isodow from days.local_date)::smallint = any (s.days_of_week)
      )
  ) as slot
  where slot.scheduled_at > p_now
    -- One dose per schedule and day. Once it is recorded or due, a later change of
    -- time or time zone must not ask for it a second time.
    and not exists (
      select 1 from public.doses d
      where d.schedule_id = slot.schedule_id
        and d.local_date = slot.local_date
        and (d.status <> 'pending' or d.scheduled_at <= p_now)
    )
  order by slot.scheduled_at, slot.schedule_id;
$$;

-- Makes a medicine's future pending doses match its schedules. Safe to repeat:
-- doses that are still wanted keep their rows. p_now is only passed by tests.
create function private.generate_doses(p_medicine_id uuid, p_now timestamptz default now())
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

-- The daily run, which moves the 7-day window forward.
create function private.generate_all_doses() returns void
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  for v_id in select id from public.medicines order by id loop
    perform private.generate_doses(v_id);
  end loop;
end;
$$;

---------------------------------------------------------------------------
-- Triggers. SECURITY DEFINER because app users cause the changes but may not
-- write doses or call the generator.
---------------------------------------------------------------------------

create function private.after_medicine_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.generate_doses(new.id);
  return null;
end;
$$;

-- A new medicine has no schedules yet, so only updates matter.
create trigger generate_doses
  after update of active, start_date, end_date on public.medicines
  for each row
  when (
    (old.active, old.start_date, old.end_date)
      is distinct from (new.active, new.start_date, new.end_date)
  )
  execute function private.after_medicine_changed();

create function private.after_schedule_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform private.generate_doses(old.medicine_id);
    return null;
  end if;

  perform private.generate_doses(new.medicine_id);
  if tg_op = 'UPDATE' then
    if old.medicine_id <> new.medicine_id then
      perform private.generate_doses(old.medicine_id);
    end if;
  end if;
  return null;
end;
$$;

create trigger generate_doses
  after insert or delete or update of medicine_id, time_of_day, days_of_week
  on public.schedules
  for each row execute function private.after_schedule_changed();

create function private.after_timezone_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  for v_id in select id from public.medicines where for_user_id = new.id order by id loop
    perform private.generate_doses(v_id);
  end loop;
  return null;
end;
$$;

create trigger generate_doses
  after update of timezone on public.profiles
  for each row
  when (old.timezone is distinct from new.timezone)
  execute function private.after_timezone_changed();

-- No grants: only the triggers above and the database's own jobs run these.
revoke all on function
  private.wanted_doses(uuid, timestamptz),
  private.generate_doses(uuid, timestamptz),
  private.generate_all_doses(),
  private.after_medicine_changed(),
  private.after_schedule_changed(),
  private.after_timezone_changed()
from public;

select cron.schedule('generate-doses', '15 0 * * *', 'select private.generate_all_doses()');

-- Medicines that existed before this migration.
select private.generate_all_doses();
