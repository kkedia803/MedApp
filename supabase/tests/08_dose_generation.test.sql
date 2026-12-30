-- Doses generated from schedules: daily, weekdays, time zones and clock changes,
-- what a change may and may not touch, and who may run the generator.
begin;
\ir fixtures.psql

-- A date n days from now. From n = 2 it is in the future in every time zone, and
-- up to n = 4 it is inside the 7-day window in every time zone.
create function tests.day(n integer) returns date language sql stable as
  $$ select (now() at time zone 'UTC')::date + n $$;

-- A medicine of bob's in Fern, without schedules.
create function tests.medicine(p_id uuid, p_start date, p_end date default null)
returns void language sql as $$
  insert into public.medicines (id, group_id, for_user_id, added_by, name, dose_text, start_date, end_date)
  values (p_id, tests.fern(), tests.bob(), tests.alice(), 'Test', '1', p_start, p_end);
$$;

-- Generate as if it were p_now, replacing whatever the triggers made.
create function tests.generate_at(p_medicine uuid, p_now timestamptz) returns void
language sql as $$
  delete from public.doses where medicine_id = p_medicine;
  select private.generate_doses(p_medicine, p_now);
$$;

-- A medicine's doses as "local date and time" in a zone.
create function tests.local_doses(p_medicine uuid, p_zone text) returns setof text
language sql as $$
  select to_char(scheduled_at at time zone p_zone, 'YYYY-MM-DD HH24:MI')
  from public.doses where medicine_id = p_medicine order by scheduled_at;
$$;

-- The same, in UTC.
create function tests.utc_doses(p_medicine uuid) returns setof text language sql as
  $$ select tests.local_doses(p_medicine, 'UTC') $$;

select plan(54);

---------------------------------------------------------------------------
-- Daily. 2031-06-10 is a Tuesday; 06:30 UTC is 12:00 in Kolkata (bob).
---------------------------------------------------------------------------
select tests.medicine('c1000000-0000-4000-8000-000000000001', '2031-01-01');
insert into public.schedules (medicine_id, time_of_day)
values ('c1000000-0000-4000-8000-000000000001', '20:00');
select tests.generate_at('c1000000-0000-4000-8000-000000000001', '2031-06-10 06:30Z');

select results_eq(
  $$select tests.local_doses('c1000000-0000-4000-8000-000000000001', 'Asia/Kolkata')$$,
  $$select to_char(timestamp '2031-06-10 20:00' + make_interval(days => n), 'YYYY-MM-DD HH24:MI')
    from generate_series(0, 6) n$$,
  'daily: today and the 6 days after, at the local time');
select results_eq(
  $$select distinct group_id, for_user_id, status, local_date = (scheduled_at at time zone 'Asia/Kolkata')::date
    from public.doses where medicine_id = 'c1000000-0000-4000-8000-000000000001'$$,
  $$values (tests.fern(), tests.bob(), 'pending', true)$$,
  'for the medicine''s owner and group, pending');

select set_config('tests.ids', (select string_agg(id::text, ',' order by scheduled_at)
  from public.doses where medicine_id = 'c1000000-0000-4000-8000-000000000001'), true);
select private.generate_doses('c1000000-0000-4000-8000-000000000001', '2031-06-10 06:30Z');
select is(
  (select string_agg(id::text, ',' order by scheduled_at)
    from public.doses where medicine_id = 'c1000000-0000-4000-8000-000000000001'),
  current_setting('tests.ids'), 'running again changes nothing');

select private.generate_doses('c1000000-0000-4000-8000-000000000001', '2031-06-11 06:30Z');
select is((select count(*)::int from public.doses where medicine_id = 'c1000000-0000-4000-8000-000000000001'),
  8, 'a day later the window gains one day and keeps the earlier dose');

-- Times already past today, and two schedules that are the same time.
select tests.medicine('c1000000-0000-4000-8000-000000000002', '2031-01-01');
insert into public.schedules (medicine_id, time_of_day) values
  ('c1000000-0000-4000-8000-000000000002', '08:00'),
  ('c1000000-0000-4000-8000-000000000002', '08:00'),
  ('c1000000-0000-4000-8000-000000000002', '12:00');
select tests.generate_at('c1000000-0000-4000-8000-000000000002', '2031-06-10 06:30Z');
select results_eq(
  $$select tests.local_doses('c1000000-0000-4000-8000-000000000002', 'Asia/Kolkata') limit 3$$,
  $$values ('2031-06-11 08:00'), ('2031-06-11 12:00'), ('2031-06-12 08:00')$$,
  'no dose for a time that has passed (or is now), one dose for a doubled time');
select is((select count(*)::int from public.doses where medicine_id = 'c1000000-0000-4000-8000-000000000002'),
  12, 'six days of two doses');

---------------------------------------------------------------------------
-- Weekdays, start and end dates
---------------------------------------------------------------------------
select tests.medicine('c1000000-0000-4000-8000-000000000003', '2031-01-01');
insert into public.schedules (medicine_id, time_of_day, days_of_week)
values ('c1000000-0000-4000-8000-000000000003', '20:00', '{1,3,7}');
select tests.generate_at('c1000000-0000-4000-8000-000000000003', '2031-06-10 06:30Z');
select results_eq(
  $$select tests.local_doses('c1000000-0000-4000-8000-000000000003', 'Asia/Kolkata')$$,
  $$values ('2031-06-11 20:00'), ('2031-06-15 20:00'), ('2031-06-16 20:00')$$,
  'weekday-only: Wednesday, Sunday and Monday');

-- Sunday 20:00 UTC is already Monday 01:30 in Kolkata.
select tests.generate_at('c1000000-0000-4000-8000-000000000003', '2031-06-15 20:00Z');
select results_eq(
  $$select tests.local_doses('c1000000-0000-4000-8000-000000000003', 'Asia/Kolkata')$$,
  $$values ('2031-06-16 20:00'), ('2031-06-18 20:00'), ('2031-06-22 20:00')$$,
  'the weekday and "today" are the local ones');

select tests.medicine('c1000000-0000-4000-8000-000000000004', '2031-06-12', '2031-06-14');
insert into public.schedules (medicine_id, time_of_day)
values ('c1000000-0000-4000-8000-000000000004', '20:00');
select tests.generate_at('c1000000-0000-4000-8000-000000000004', '2031-06-10 06:30Z');
select results_eq(
  $$select tests.local_doses('c1000000-0000-4000-8000-000000000004', 'Asia/Kolkata')$$,
  $$values ('2031-06-12 20:00'), ('2031-06-13 20:00'), ('2031-06-14 20:00')$$,
  'start and end dates are inclusive');
select tests.generate_at('c1000000-0000-4000-8000-000000000004', '2031-06-15 06:30Z');
select is_empty($$select 1 from public.doses where medicine_id = 'c1000000-0000-4000-8000-000000000004'$$,
  'nothing after the end date');
select tests.generate_at('c1000000-0000-4000-8000-000000000004', '2031-06-01 06:30Z');
select is_empty($$select 1 from public.doses where medicine_id = 'c1000000-0000-4000-8000-000000000004'$$,
  'nothing when the start is beyond the window');

---------------------------------------------------------------------------
-- Time zones and clock changes
---------------------------------------------------------------------------
select tests.medicine('c1000000-0000-4000-8000-000000000005', '2031-01-01');
insert into public.schedules (medicine_id, time_of_day)
values ('c1000000-0000-4000-8000-000000000005', '08:00');
select tests.generate_at('c1000000-0000-4000-8000-000000000005', '2031-06-10 00:00Z');
select is((select tests.utc_doses('c1000000-0000-4000-8000-000000000005') limit 1),
  '2031-06-10 02:30', '08:00 in Kolkata is 02:30 UTC');

update public.profiles set timezone = 'America/New_York' where id = tests.bob();
select tests.generate_at('c1000000-0000-4000-8000-000000000005', '2031-06-10 00:00Z');
select results_eq(
  $$select tests.utc_doses('c1000000-0000-4000-8000-000000000005') limit 2$$,
  $$values ('2031-06-10 12:00'), ('2031-06-11 12:00')$$,
  '08:00 in New York in summer is 12:00 UTC, and today there is still 9 June');

-- Clocks go forward in New York on 9 March 2031: 02:00 to 03:00.
select tests.medicine('c1000000-0000-4000-8000-000000000006', '2031-03-08', '2031-03-10');
insert into public.schedules (medicine_id, time_of_day) values
  ('c1000000-0000-4000-8000-000000000006', '02:30'),
  ('c1000000-0000-4000-8000-000000000006', '08:00');
select tests.generate_at('c1000000-0000-4000-8000-000000000006', '2031-03-08 00:00Z');
select results_eq(
  $$select tests.utc_doses('c1000000-0000-4000-8000-000000000006')$$,
  $$values ('2031-03-08 07:30'), ('2031-03-08 13:00'), ('2031-03-09 07:30'), ('2031-03-09 12:00'),
    ('2031-03-10 06:30'), ('2031-03-10 12:00')$$,
  'spring forward: local times hold across the change');
select is(
  (select to_char(scheduled_at at time zone 'America/New_York', 'HH24:MI') from public.doses
    where medicine_id = 'c1000000-0000-4000-8000-000000000006' and scheduled_at = '2031-03-09 07:30Z'),
  '03:30', 'a time skipped that night moves forward an hour');

-- Clocks go back on 2 November 2031: 01:00 to 02:00 happens twice.
select tests.medicine('c1000000-0000-4000-8000-000000000007', '2031-11-01', '2031-11-03');
insert into public.schedules (medicine_id, time_of_day)
values ('c1000000-0000-4000-8000-000000000007', '01:30');
select tests.generate_at('c1000000-0000-4000-8000-000000000007', '2031-11-01 00:00Z');
select results_eq(
  $$select tests.utc_doses('c1000000-0000-4000-8000-000000000007')$$,
  $$values ('2031-11-01 05:30'), ('2031-11-02 06:30'), ('2031-11-03 06:30')$$,
  'fall back: a repeated time gives one dose');
update public.profiles set timezone = 'Asia/Kolkata' where id = tests.bob();

---------------------------------------------------------------------------
-- A time moved from later today to one already past keeps today's dose.
-- The triggers are off so that the run can be given a time: 2031-06-10 06:30Z
-- is Tuesday 12:00 in Kolkata (bob).
---------------------------------------------------------------------------
select tests.medicine('c3000000-0000-4000-8000-000000000001', '2031-01-01');
insert into public.schedules (id, medicine_id, time_of_day) values
  ('d3000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000001', '20:00');
select tests.generate_at('c3000000-0000-4000-8000-000000000001', '2031-06-10 06:30Z');
select set_config('tests.today', (select id::text from public.doses
  where medicine_id = 'c3000000-0000-4000-8000-000000000001' and local_date = '2031-06-10'), true);
alter table public.schedules disable trigger generate_doses;
alter table public.profiles disable trigger generate_doses;

-- The first three doses as local date and time, after a change and a run.
create function tests.moved(p_time time, p_days smallint[] default '{}') returns setof text
language sql as $$
  update public.schedules set time_of_day = p_time, days_of_week = p_days
  where id = 'd3000000-0000-4000-8000-000000000001';
  select private.generate_doses('c3000000-0000-4000-8000-000000000001', '2031-06-10 06:30Z');
  select tests.local_doses('c3000000-0000-4000-8000-000000000001', 'Asia/Kolkata') limit 3;
$$;

select results_eq($$select tests.moved('08:00')$$,
  $$values ('2031-06-10 20:00'), ('2031-06-11 08:00'), ('2031-06-12 08:00')$$,
  'today keeps its dose at the old time; the new time starts tomorrow');
select results_eq(
  $$select id::text, status from public.doses
    where medicine_id = 'c3000000-0000-4000-8000-000000000001' and local_date = '2031-06-10'$$,
  $$values (current_setting('tests.today'), 'pending')$$,
  'it is the same pending row, and the only one that day');
select results_eq($$select tests.moved('09:00')$$,
  $$values ('2031-06-10 20:00'), ('2031-06-11 09:00'), ('2031-06-12 09:00')$$,
  'and survives further runs and changes');
select results_eq($$select tests.moved('21:00')$$,
  $$values ('2031-06-10 21:00'), ('2031-06-11 21:00'), ('2031-06-12 21:00')$$,
  'a time still to come replaces it');
select results_eq($$select tests.moved('08:00', '{3,4}')$$,
  $$values ('2031-06-11 08:00'), ('2031-06-12 08:00')$$,
  'a past time on weekdays that exclude today removes it');

-- Another time zone can put today's time in the past too. At 12:00Z, 20:00 is
-- still to come in Kolkata (14:30Z) but has passed in Tokyo (11:00Z).
select tests.moved('20:00');
select tests.generate_at('c3000000-0000-4000-8000-000000000001', '2031-06-10 12:00Z');
select set_config('tests.today', (select id::text from public.doses
  where medicine_id = 'c3000000-0000-4000-8000-000000000001' and local_date = '2031-06-10'), true);
update public.profiles set timezone = 'Asia/Tokyo' where id = tests.bob();
select private.generate_doses('c3000000-0000-4000-8000-000000000001', '2031-06-10 12:00Z');
select is(
  (select id::text from public.doses
    where medicine_id = 'c3000000-0000-4000-8000-000000000001' and local_date = '2031-06-10'
      and scheduled_at = '2031-06-10 14:30Z'),
  current_setting('tests.today'), 'a move to a zone where the time has passed keeps it');
update public.profiles set timezone = 'Asia/Kolkata' where id = tests.bob();
alter table public.schedules enable trigger generate_doses;
alter table public.profiles enable trigger generate_doses;

-- Through the app, on the real clock: an owner in a zone where it is now about
-- noon, so that 14:00 is later today and 10:00 has passed.
update public.profiles set timezone = (
  select case
      when 12 - h.hour > 0 then 'Etc/GMT-' || (12 - h.hour)
      when 12 - h.hour < 0 then 'Etc/GMT+' || (h.hour - 12)
      else 'Etc/GMT'
    end
  from (select extract(hour from now() at time zone 'UTC')::int as hour) h
) where id = tests.bob();
create function tests.noon_today() returns date language sql stable as $$
  select (now() at time zone timezone)::date from public.profiles where id = tests.bob()
$$;
create function tests.noon_doses() returns setof text language sql as $$
  select tests.local_doses('c3000000-0000-4000-8000-000000000002', timezone)
  from public.profiles where id = tests.bob()
$$;

create function tests.save(p_time text, p_end date default null) returns void language sql as $$
  select public.update_medicine('c3000000-0000-4000-8000-000000000002', 'Test', '1',
    tests.noon_today(), jsonb_build_array(jsonb_build_object(
      'id', current_setting('tests.schedule'), 'time_of_day', p_time,
      'days_of_week', '[]'::jsonb)), p_end);
$$;

select tests.login(tests.bob());
select public.add_medicine('c3000000-0000-4000-8000-000000000002', tests.fern(), tests.bob(),
  'Test', '1', tests.noon_today(), '[{"id": null, "time_of_day": "14:00", "days_of_week": []}]');
select is((select tests.noon_doses() limit 1), tests.noon_today() || ' 14:00',
  'a dose later today');
select set_config('tests.schedule', (select id::text from public.schedules
  where medicine_id = 'c3000000-0000-4000-8000-000000000002'), true);
select tests.save('10:00');
select results_eq($$select tests.noon_doses() limit 2$$,
  $$values (tests.noon_today() || ' 14:00'), (tests.noon_today() + 1 || ' 10:00')$$,
  'saving a passed time keeps it');
select public.update_medicine('c3000000-0000-4000-8000-000000000002', 'Test', '1',
  tests.noon_today(), '[{"id": null, "time_of_day": "09:00", "days_of_week": []}]');
select is((select tests.noon_doses() limit 1), tests.noon_today() + 1 || ' 09:00',
  'removing that time removes today''s dose');

select set_config('tests.schedule', (select id::text from public.schedules
  where medicine_id = 'c3000000-0000-4000-8000-000000000002'), true);
select tests.save('14:00');
select tests.save('10:00');
select is((select tests.noon_doses() limit 1), tests.noon_today() || ' 14:00', 'kept again');
select tests.save('10:00', tests.noon_today() + 1);
select is((select tests.noon_doses() limit 1), tests.noon_today() || ' 14:00',
  'an end date of tomorrow leaves it');
update public.medicines set active = false where id = 'c3000000-0000-4000-8000-000000000002';
select is_empty($$select tests.noon_doses()$$, 'stopping the medicine removes it');
select tests.logout();
update public.profiles set timezone = 'Asia/Kolkata' where id = tests.bob();

---------------------------------------------------------------------------
-- Through the app: changes regenerate. These use the real clock.
---------------------------------------------------------------------------
select tests.medicine('c2000000-0000-4000-8000-000000000001', tests.day(2), tests.day(4));
select tests.login(tests.bob());
select lives_ok($$insert into public.schedules (medicine_id, time_of_day)
  values ('c2000000-0000-4000-8000-000000000001', '08:00') returning *$$, 'a member adds a schedule');
select set_config('tests.schedule', (select id::text from public.schedules
  where medicine_id = 'c2000000-0000-4000-8000-000000000001'), true);
select results_eq(
  $$select tests.local_doses('c2000000-0000-4000-8000-000000000001', 'Asia/Kolkata')$$,
  $$select tests.day(n) || ' 08:00' from generate_series(2, 4) n$$,
  'and its doses appear');

select throws_ok($$select private.generate_doses('c2000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'a member cannot call the generator');
select throws_ok($$select private.generate_all_doses()$$, '42501', null, 'or the daily run');
select tests.login(tests.carol());
select throws_ok($$select private.generate_doses(tests.fern_med(), now() + interval '30 days')$$,
  '42501', null, 'an outsider cannot run it on another group');
select throws_ok($$select * from private.wanted_doses(tests.fern_med(), now())$$,
  '42501', null, 'or read another group''s times through it');
select tests.anon();
select throws_ok($$select private.generate_doses(tests.fern_med())$$,
  '42501', null, 'nor can a visitor');

-- The first day's dose is recorded; then the time changes.
select tests.logout();
update public.doses set status = 'taken', acted_at = now(), acted_by = tests.bob()
where medicine_id = 'c2000000-0000-4000-8000-000000000001' and local_date = tests.day(2);
select tests.login(tests.alice());
update public.schedules set time_of_day = '09:00' where id = current_setting('tests.schedule')::uuid;
select results_eq(
  $$select tests.local_doses('c2000000-0000-4000-8000-000000000001', 'Asia/Kolkata')$$,
  $$values (tests.day(2) || ' 08:00'), (tests.day(3) || ' 09:00'), (tests.day(4) || ' 09:00')$$,
  'a new time moves pending doses; the recorded day gets no second one');

-- The owner moves to another zone.
select tests.login(tests.bob());
update public.profiles set timezone = 'Europe/London' where id = tests.bob();
select results_eq(
  $$select tests.local_doses('c2000000-0000-4000-8000-000000000001', 'Europe/London') offset 1$$,
  $$values (tests.day(3) || ' 09:00'), (tests.day(4) || ' 09:00')$$,
  'a new time zone moves pending doses');
select results_eq(
  $$select status, to_char(scheduled_at at time zone 'Asia/Kolkata', 'HH24:MI') from public.doses
    where medicine_id = 'c2000000-0000-4000-8000-000000000001' and local_date = tests.day(2)$$,
  $$values ('taken', '08:00')$$, 'and leaves the recorded one where it was, alone for that day');

-- Past doses, pending or missed, survive every kind of change.
select tests.logout();
insert into public.doses (medicine_id, group_id, for_user_id, scheduled_at, status, schedule_id, local_date)
select 'c2000000-0000-4000-8000-000000000001', tests.fern(), tests.bob(), v.at, v.status,
  current_setting('tests.schedule')::uuid, tests.day(v.day)
from (values
  (now() - interval '1 day', 'missed', -1),
  (now() - interval '1 minute', 'pending', 0)) v (at, status, day);
-- The third day's dose has just come due.
update public.doses set scheduled_at = now()
where medicine_id = 'c2000000-0000-4000-8000-000000000001' and local_date = tests.day(3);
select set_config('tests.kept', (select string_agg(id::text || status || scheduled_at, ',' order by id)
  from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000001'
    and (status <> 'pending' or scheduled_at <= now())), true);

create function tests.kept() returns text language sql as $$
  select string_agg(id::text || status || scheduled_at, ',' order by id)
  from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000001'
    and (status <> 'pending' or scheduled_at <= now());
$$;

select tests.login(tests.bob());
update public.schedules set time_of_day = '10:00' where id = current_setting('tests.schedule')::uuid;
select results_eq(
  $$select local_date from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000001'
    and status = 'pending' and scheduled_at > now()$$,
  $$values (tests.day(4))$$, 'a day whose dose is due gets no second one');
select is(tests.kept(), current_setting('tests.kept'), 'a new time keeps past and recorded doses');

update public.medicines set active = false where id = 'c2000000-0000-4000-8000-000000000001';
select is_empty($$select 1 from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000001'
  and status = 'pending' and scheduled_at > now()$$, 'stopping removes future pending doses');
select is(tests.kept(), current_setting('tests.kept'), 'and nothing else');

update public.medicines set active = true where id = 'c2000000-0000-4000-8000-000000000001';
select isnt_empty($$select 1 from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000001'
  and status = 'pending' and scheduled_at > now()$$, 'resuming brings them back');

update public.medicines set end_date = tests.day(3) where id = 'c2000000-0000-4000-8000-000000000001';
select is_empty($$select 1 from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000001'
  and local_date > tests.day(3)$$, 'an earlier end date removes later doses');
update public.medicines set end_date = tests.day(4) where id = 'c2000000-0000-4000-8000-000000000001';

update public.schedules set days_of_week = array[extract(isodow from tests.day(5))]::smallint[]
where id = current_setting('tests.schedule')::uuid;
select is_empty($$select 1 from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000001'
  and status = 'pending' and scheduled_at > now()$$, 'changing the weekdays removes other days');
update public.schedules set days_of_week = '{}' where id = current_setting('tests.schedule')::uuid;

-- A replacement schedule at the same time keeps the dose rows.
select set_config('tests.id', (select id::text from public.doses
  where medicine_id = 'c2000000-0000-4000-8000-000000000001' and local_date = tests.day(4)), true);
insert into public.schedules (medicine_id, time_of_day)
values ('c2000000-0000-4000-8000-000000000001', '10:00');
delete from public.schedules where id = current_setting('tests.schedule')::uuid;
select is((select id::text from public.doses
    where medicine_id = 'c2000000-0000-4000-8000-000000000001' and local_date = tests.day(4)),
  current_setting('tests.id'), 'replacing a schedule with the same time keeps the dose');
select is(tests.kept(), current_setting('tests.kept'), 'removing a schedule keeps past and recorded doses');

delete from public.schedules where medicine_id = 'c2000000-0000-4000-8000-000000000001';
select is_empty($$select 1 from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000001'
  and status = 'pending' and scheduled_at > now()$$, 'removing the last schedule removes future doses');

---------------------------------------------------------------------------
-- The daily run, and removing people who have generated doses
---------------------------------------------------------------------------
select tests.logout();
select results_eq(
  $$select schedule, command, active from cron.job where jobname = 'generate-doses'$$,
  $$values ('15 0 * * *', 'select private.generate_all_doses()', true)$$,
  'the daily job is scheduled');

select tests.medicine('c2000000-0000-4000-8000-000000000002', tests.day(2), tests.day(4));
insert into public.schedules (medicine_id, time_of_day)
values ('c2000000-0000-4000-8000-000000000002', '08:00');
delete from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000002';
select private.generate_all_doses();
select is((select count(*)::int from public.doses where medicine_id = 'c2000000-0000-4000-8000-000000000002'),
  3, 'the daily run creates missing doses');

select tests.login(tests.bob());
select lives_ok('select public.leave_group(tests.fern())', 'a member with scheduled doses can leave');
select tests.logout();
select lives_ok('delete from auth.users where id = tests.carol()',
  'an account with scheduled medicines can be deleted');
select is_empty('select 1 from public.doses where for_user_id = tests.carol()',
  'the deleted account''s doses are gone');
select isnt_empty('select 1 from public.doses where for_user_id = tests.bob() and group_id is null',
  'those of the member who left stay, with no group');

select * from finish();
rollback;
