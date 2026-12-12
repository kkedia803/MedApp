-- Moving a dose time from later today to one that has already passed used to
-- remove today's dose without a replacement: the new time only applies from
-- tomorrow. Today's pending dose now stays, at its old time.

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
      from public.schedules s
      join public.profiles p on p.id = v_medicine.for_user_id
      where s.id = d.schedule_id
        and s.medicine_id = p_medicine_id
        and v_medicine.active
        and d.local_date >= v_medicine.start_date
        and (v_medicine.end_date is null or d.local_date <= v_medicine.end_date)
        and (
          cardinality(s.days_of_week) = 0
          or extract(isodow from d.local_date)::smallint = any (s.days_of_week)
        )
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
