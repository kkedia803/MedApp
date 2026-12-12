-- Saving a medicine and its times in one transaction, so a failure part way can
-- never leave a medicine with missing or old times.
--
-- Both functions are SECURITY INVOKER (the default): the caller's privileges and
-- Row Level Security apply to every statement, as for direct table writes.

-- The app chooses the id of a new medicine, so that repeating an add whose reply
-- was lost cannot create a second medicine (and a second set of doses).
grant insert (id) on public.medicines to authenticated;

-- Makes a medicine and its schedules match what is passed. Stops at PT404 when
-- the medicine is not the caller's to see, and PT409 when it has been stopped.
--
-- p_schedules: [{"id": uuid or null, "time_of_day": "08:00", "days_of_week": [1, 3]}].
-- A schedule with an id is updated in place, so that it keeps the doses already
-- recorded for it. Schedules left out are removed.
create function public.update_medicine(
  p_medicine_id uuid,
  p_name text,
  p_dose_text text,
  p_start_date date,
  p_schedules jsonb,
  p_end_date date default null,
  p_notes text default null
) returns void
language plpgsql set search_path = '' as $$
declare
  v_active boolean;
  v_item record;
  v_id uuid;
  v_kept uuid[] := '{}';
begin
  if p_schedules is null or jsonb_typeof(p_schedules) <> 'array'
    or jsonb_array_length(p_schedules) not between 1 and 24 then
    raise exception 'between 1 and 24 times are required' using errcode = '22023';
  end if;

  -- One save per medicine at a time; the statements below see the previous one.
  select active into v_active from public.medicines where id = p_medicine_id
  for no key update;
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;
  if not v_active then
    raise exception 'this medicine has been stopped' using errcode = 'PT409';
  end if;

  update public.medicines set
    name = btrim(p_name),
    dose_text = btrim(p_dose_text),
    notes = nullif(btrim(p_notes), ''),
    start_date = p_start_date,
    end_date = p_end_date
  where id = p_medicine_id;

  -- First the schedules the caller knows, so a new entry cannot claim one of them.
  for v_item in
    select x.id, x.time_of_day, array(
        select distinct d from unnest(x.days_of_week) as d order by d
      ) as days
    from jsonb_to_recordset(p_schedules)
      as x (id uuid, time_of_day time, days_of_week smallint[])
    where x.id is not null
  loop
    update public.schedules set time_of_day = v_item.time_of_day, days_of_week = v_item.days
    where id = v_item.id and medicine_id = p_medicine_id;
    if found then
      v_kept := v_kept || v_item.id;
    end if;
  end loop;

  -- Then new entries, and any whose schedule someone else has removed meanwhile.
  -- An identical unclaimed schedule is reused, so a repeated save changes nothing.
  for v_item in
    select x.time_of_day, array(
        select distinct d from unnest(x.days_of_week) as d order by d
      ) as days
    from jsonb_to_recordset(p_schedules)
      as x (id uuid, time_of_day time, days_of_week smallint[])
    where x.id is null or not exists (
      select 1 from public.schedules s where s.id = x.id and s.medicine_id = p_medicine_id
    )
  loop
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
    v_kept := v_kept || v_id;
  end loop;

  delete from public.schedules where medicine_id = p_medicine_id and id <> all (v_kept);
end;
$$;

-- Adds a medicine for a group member (RLS: the caller is one too). Repeating it
-- with the same id saves the latest values; PT409 if that id belongs to a
-- medicine of another person or group, or one that has since been stopped.
create function public.add_medicine(
  p_medicine_id uuid,
  p_group_id uuid,
  p_for_user_id uuid,
  p_name text,
  p_dose_text text,
  p_start_date date,
  p_schedules jsonb,
  p_end_date date default null,
  p_notes text default null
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
    p_medicine_id, p_name, p_dose_text, p_start_date, p_schedules, p_end_date, p_notes);
end;
$$;

revoke all on function
  public.update_medicine(uuid, text, text, date, jsonb, date, text),
  public.add_medicine(uuid, uuid, uuid, text, text, date, jsonb, date, text)
from public, anon;

grant execute on function
  public.update_medicine(uuid, text, text, date, jsonb, date, text),
  public.add_medicine(uuid, uuid, uuid, text, text, date, jsonb, date, text)
to authenticated;
