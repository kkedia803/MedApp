-- add_medicine and update_medicine: doses appear for the right person, edits keep
-- schedule rows, nothing is left half saved, and RLS applies.
begin;
\ir fixtures.psql

create function tests.med() returns uuid language sql immutable as
  $$ select 'c2000000-0000-4000-8000-000000000001'::uuid $$;

-- A date n days from now; the doses of the next few days are compared by count.
create function tests.day(n integer) returns date language sql stable as
  $$ select (now() at time zone 'UTC')::date + n $$;

create function tests.times(p_medicine uuid) returns setof text language sql as $$
  select to_char(time_of_day, 'HH24:MI') || ' ' || days_of_week::text
  from public.schedules where medicine_id = p_medicine order by time_of_day, days_of_week;
$$;

create function tests.schedule_at(p_time time) returns uuid language sql as
  $$ select id from public.schedules where medicine_id = tests.med() and time_of_day = p_time $$;

-- Alice adds or repeats adding tests.med() for bob.
create function tests.add(p_schedules jsonb, p_name text default 'Evening tablet') returns void
language sql as $$
  select public.add_medicine(tests.med(), tests.fern(), tests.bob(), p_name, ' 1 tablet ',
    tests.day(2), p_schedules, tests.day(4), '  ');
$$;

select plan(33);

---------------------------------------------------------------------------
-- Adding for another member
---------------------------------------------------------------------------
select tests.login(tests.alice());
select lives_ok($$select tests.add('[{"time_of_day":"08:00"},
  {"time_of_day":"20:00","days_of_week":[7,6,5,4,3,2,1,1]}]', ' Evening tablet ')$$,
  'a member adds a medicine for another member');
select results_eq(
  $$select for_user_id, added_by, name, dose_text, notes, active from public.medicines where id = tests.med()$$,
  $$values (tests.bob(), tests.alice(), 'Evening tablet', '1 tablet', null::text, true)$$,
  'owner and adder are recorded, text is trimmed, blank notes are null');
select results_eq($$select tests.times(tests.med())$$,
  $$values ('08:00 {}'), ('20:00 {1,2,3,4,5,6,7}')$$, 'weekdays are sorted without repeats');
select results_eq(
  $$select for_user_id, count(*)::int from public.doses where medicine_id = tests.med() group by 1$$,
  $$values (tests.bob(), 6)$$, 'doses are generated for the owner: 2 times on 3 days');

---------------------------------------------------------------------------
-- A repeated add (lost reply) does not duplicate anything
---------------------------------------------------------------------------
select set_config('tests.schedules', (select string_agg(id::text, ',' order by id)
  from public.schedules where medicine_id = tests.med()), true);
select set_config('tests.doses', (select string_agg(id::text, ',' order by id)
  from public.doses where medicine_id = tests.med()), true);
select lives_ok($$select tests.add('[{"time_of_day":"08:00"},
  {"time_of_day":"20:00","days_of_week":[1,2,3,4,5,6,7]}]')$$, 'adding again succeeds');
select is((select string_agg(id::text, ',' order by id) from public.schedules where medicine_id = tests.med()),
  current_setting('tests.schedules'), 'and keeps the same schedules');
select is((select string_agg(id::text, ',' order by id) from public.doses where medicine_id = tests.med()),
  current_setting('tests.doses'), 'and the same doses');
select throws_ok($$select public.add_medicine(tests.med(), tests.fern(), tests.alice(), 'x', 'x',
  tests.day(2), '[{"time_of_day":"08:00"}]')$$, 'PT409', null, 'the id cannot be reused for someone else');

---------------------------------------------------------------------------
-- Editing
---------------------------------------------------------------------------
select tests.login(tests.bob());
select set_config('tests.morning', tests.schedule_at('08:00')::text, true);
select lives_ok($$select public.update_medicine(tests.med(), 'Renamed', '2 tablets', tests.day(2),
  jsonb_build_array(
    jsonb_build_object('id', current_setting('tests.morning'), 'time_of_day', '09:30'),
    jsonb_build_object('id', null, 'time_of_day', '13:00')),
  tests.day(4), 'With food')$$, 'another member edits it');
select results_eq($$select name, dose_text, notes, added_by, for_user_id from public.medicines where id = tests.med()$$,
  $$values ('Renamed', '2 tablets', 'With food', tests.alice(), tests.bob())$$,
  'the details change, not who added it or who it is for');
select is(tests.schedule_at('09:30')::text, current_setting('tests.morning'),
  'a changed time updates its schedule instead of replacing it');
select results_eq($$select tests.times(tests.med())$$, $$values ('09:30 {}'), ('13:00 {}')$$,
  'a removed time is gone and a new one added');
select results_eq(
  $$select to_char(scheduled_at at time zone 'Asia/Kolkata', 'HH24:MI'), count(*)::int
    from public.doses where medicine_id = tests.med() group by 1 order by 1$$,
  $$values ('09:30', 3), ('13:00', 3)$$, 'the doses follow');

select lives_ok($$select public.update_medicine(tests.med(), 'Renamed', '2 tablets', tests.day(2),
  '[{"id":"d9999999-0000-4000-8000-000000000009","time_of_day":"09:30"}]', tests.day(4))$$,
  'an id that no longer exists is treated as a new time');
select is(tests.schedule_at('09:30')::text, current_setting('tests.morning'),
  'and reuses an identical schedule');

---------------------------------------------------------------------------
-- All or nothing
---------------------------------------------------------------------------
select throws_ok($$select public.add_medicine('c2000000-0000-4000-8000-000000000002', tests.fern(),
  tests.bob(), 'x', 'x', tests.day(2), '[{"time_of_day":"08:00"},{"time_of_day":"09:00","days_of_week":[8]}]')$$,
  '23514', null, 'an invalid second time is refused');
select is_empty($$select 1 from public.medicines where id = 'c2000000-0000-4000-8000-000000000002'$$,
  'and leaves no medicine behind');
select throws_ok($$select public.update_medicine(tests.med(), 'Broken', 'x', tests.day(2),
  '[{"time_of_day":"10:00"},{"days_of_week":[1]}]')$$, '23502', null, 'a time without a time of day is refused');
select results_eq($$select m.name, t from public.medicines m, tests.times(m.id) t where m.id = tests.med()$$,
  $$values ('Renamed', '09:30 {}')$$, 'and leaves the medicine and its times as they were');
select throws_ok($$select public.update_medicine(tests.med(), 'x', 'x', tests.day(2), '[]')$$,
  '22023', null, 'at least one time is required');
select throws_ok($$select public.update_medicine(tests.med(), 'x', 'x', tests.day(2),
  '[{"time_of_day":"08:00"}]', tests.day(1))$$, '23514', null, 'the end date cannot be before the start');

---------------------------------------------------------------------------
-- Who may
---------------------------------------------------------------------------
select throws_ok($$select public.add_medicine(gen_random_uuid(), tests.fern(), tests.carol(), 'x', 'x',
  tests.day(2), '[{"time_of_day":"08:00"}]')$$, '23503', null, 'the owner must be a group member');

select tests.login(tests.carol());
select throws_ok($$select public.add_medicine(gen_random_uuid(), tests.fern(), tests.bob(), 'x', 'x',
  tests.day(2), '[{"time_of_day":"08:00"}]')$$, '42501', null, 'an outsider cannot add');
select throws_ok($$select public.update_medicine(tests.med(), 'x', 'x', tests.day(2),
  '[{"time_of_day":"08:00"}]')$$, 'PT404', null, 'an outsider cannot edit');
select throws_ok($$select public.add_medicine(tests.med(), tests.oak(), tests.carol(), 'x', 'x',
  tests.day(2), '[{"time_of_day":"08:00"}]')$$, 'PT409', null, 'nor take over the id in their own group');

select tests.anon();
select throws_ok($$select public.update_medicine(tests.med(), 'x', 'x', tests.day(2),
  '[{"time_of_day":"08:00"}]')$$, '42501', null, 'a visitor cannot run it');

---------------------------------------------------------------------------
-- Stopping
---------------------------------------------------------------------------
select tests.login(tests.alice());
update public.medicines set active = false where id = tests.med();
select is_empty($$select 1 from public.doses where medicine_id = tests.med()$$,
  'stopping removes the doses still to come');
select throws_ok($$select public.update_medicine(tests.med(), 'x', 'x', tests.day(2),
  '[{"time_of_day":"08:00"}]')$$, 'PT409', null, 'a stopped medicine cannot be edited');
select throws_ok($$select tests.add('[{"time_of_day":"08:00"}]')$$,
  'PT409', null, 'nor brought back by repeating the add');

---------------------------------------------------------------------------
-- Shape, colour and food
---------------------------------------------------------------------------
select tests.login(tests.alice());
select lives_ok($$select public.add_medicine('c2000000-0000-4000-8000-0000000000f1', tests.fern(),
  tests.bob(), 'Looks', '1', tests.day(1), '[{"time_of_day":"08:00"}]',
  p_shape => 'capsule', p_colour => 'coral', p_food => 'after')$$, 'a medicine can have a look');
select lives_ok($$select public.update_medicine('c2000000-0000-4000-8000-0000000000f1', 'Looks', '2',
  tests.day(1), '[{"time_of_day":"08:00"}]')$$, 'saving without them, as an older app does');
select results_eq(
  $$select shape, colour, food, dose_text from public.medicines
    where id = 'c2000000-0000-4000-8000-0000000000f1'$$,
  $$values ('capsule', 'coral', 'after', '2')$$, 'keeps them');
select throws_ok($$select public.update_medicine('c2000000-0000-4000-8000-0000000000f1', 'Looks', '2',
  tests.day(1), '[{"time_of_day":"08:00"}]', p_colour => 'pink')$$, '23514', null,
  'an unknown colour is refused');

select * from finish();
rollback;
