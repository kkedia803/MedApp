-- How a medicine looks, to tell it apart, and whether to take it with food. All optional.
alter table public.medicines
  add column shape text check (shape in ('capsule', 'tablet', 'softgel', 'drops')),
  add column colour text check (colour in ('indigo', 'white', 'coral', 'amber', 'green', 'blue')),
  add column food text check (food in ('before', 'after', 'any'));

grant insert (shape, colour, food), update (shape, colour, food) on public.medicines to authenticated;

-- The two saving functions again, with the new values. Both stay SECURITY INVOKER.
drop function public.add_medicine(uuid, uuid, uuid, text, text, date, jsonb, date, text);
drop function public.update_medicine(uuid, text, text, date, jsonb, date, text);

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
  p_food text default null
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
    end_date = p_end_date,
    -- Left out (an app from before these existed), they stay as they are.
    shape = coalesce(p_shape, shape),
    colour = coalesce(p_colour, colour),
    food = coalesce(p_food, food)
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
  p_food text default null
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
    p_shape, p_colour, p_food);
end;
$$;

revoke all on function
  public.update_medicine(uuid, text, text, date, jsonb, date, text, text, text, text),
  public.add_medicine(uuid, uuid, uuid, text, text, date, jsonb, date, text, text, text, text)
from public, anon;

grant execute on function
  public.update_medicine(uuid, text, text, date, jsonb, date, text, text, text, text),
  public.add_medicine(uuid, uuid, uuid, text, text, date, jsonb, date, text, text, text, text)
to authenticated;
