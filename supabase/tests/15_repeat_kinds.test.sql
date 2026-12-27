-- Every N days, monthly and "only when needed": what is generated, what a save keeps, what a
-- 1.2.0 phone may do, and recording a dose when needed.
begin;
\ir fixtures.psql

create function tests.med(p_n integer) returns uuid language sql immutable as $$
  select ('c5000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid
$$;
create function tests.make(p_n integer, p_start date, p_kind text, p_every integer default null,
  p_end date default null) returns void language sql as $$
  insert into public.medicines
    (id, group_id, for_user_id, added_by, name, dose_text, start_date, end_date, repeat_kind, repeat_every)
  values (tests.med(p_n), tests.fern(), tests.bob(), tests.alice(), 'Test', '2 tablets', p_start,
    p_end, p_kind, p_every);
  insert into public.repeat_times (medicine_id, time_of_day)
  select tests.med(p_n), time '20:00' where p_kind <> 'as_needed';
$$;
-- The local days (bob, Kolkata) with a dose, generated as if it were p_now.
create function tests.days(p_n integer, p_now timestamptz) returns text language sql as $$
  delete from public.doses where medicine_id = tests.med(p_n);
  select private.generate_doses(tests.med(p_n), p_now);
  select string_agg(local_date::text, ' ' order by local_date)
  from public.doses where medicine_id = tests.med(p_n);
$$;
create function tests.local_today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;
-- alice saves through the app's functions.
create function tests.save(p_n integer, p_kind text, p_every integer, p_times jsonb,
  p_start date default tests.local_today() + 1) returns void language sql as $$
  select public.add_medicine(tests.med(p_n), tests.fern(), tests.bob(), 'Test', '2 tablets',
    p_start, p_times, p_repeat_kind => p_kind, p_repeat_every => p_every::smallint);
$$;
create function tests.ids(p_n integer) returns text language sql as $$
  select string_agg(local_date || ':' || id, ' ' order by local_date)
  from public.doses
  where medicine_id = tests.med(p_n) and (local_date - tests.local_today()) in (1, 3, 5)
$$;
create function tests.stock(p_n integer) returns numeric language sql as $$
  select quantity from public.medicines where id = tests.med(p_n)
$$;

select plan(38);

---------------------------------------------------------------------------
-- Generation. 2031-06-10 06:30 UTC is 12:00 the same day in Kolkata.
---------------------------------------------------------------------------
select tests.make(1, '2031-06-08', 'interval', 3);
select is(tests.days(1, '2031-06-10 06:30Z'), '2031-06-11 2031-06-14',
  'every 3 days counts from the start date');
select tests.make(2, '2031-06-12', 'interval', 3, '2031-06-14');
select is(tests.days(2, '2031-06-10 06:30Z'), '2031-06-12',
  'nothing before the start date or after the end date');
select tests.make(3, '2031-01-31', 'monthly');
select is(tests.days(3, '2031-02-25 06:30Z'), '2031-02-28', 'monthly on the 31st: end of February');
select is(tests.days(3, '2031-04-28 06:30Z'), '2031-04-30', 'and the end of a 30-day month');
select is(tests.days(3, '2031-05-28 06:30Z'), '2031-05-31', 'and the 31st where there is one');
select is(tests.days(3, '2032-02-27 06:30Z'), '2032-02-29', 'and the leap day');
select tests.make(4, '2031-01-05', 'as_needed');
select is(tests.days(4, '2031-06-10 06:30Z'), null, 'nothing is generated when needed');

select throws_ok($$select tests.make(5, '2031-01-01', 'interval')$$, '23514', null,
  'an interval needs its number of days');
select throws_ok($$select tests.make(5, '2031-01-01', 'weekly', 2)$$, '23514', null,
  'and only an interval has one');
select throws_ok($$select tests.make(5, '2031-01-01', 'interval', 1)$$, '23514', null,
  'every day is weekly, not an interval');

---------------------------------------------------------------------------
-- Saving
---------------------------------------------------------------------------
select tests.login(tests.alice());
select tests.save(10, 'weekly', null, '[{"time_of_day":"20:00","days_of_week":[]}]');
select set_config('tests.ids', tests.ids(10), true);
select set_config('tests.time', (select id::text from public.schedules where medicine_id = tests.med(10)), true);

select tests.save(10, 'interval', 2, jsonb_build_array(jsonb_build_object(
  'id', current_setting('tests.time'), 'time_of_day', '20:00', 'days_of_week', '[]'::jsonb)));
select is(tests.ids(10), current_setting('tests.ids'),
  'changing the kind keeps the doses that are still asked for, with their ids');
select is((select count(*)::int from public.schedules where medicine_id = tests.med(10)), 0,
  'no weekly times are left for a 1.2.0 phone to read as daily');
select is((select id::text from public.repeat_times where medicine_id = tests.med(10)),
  current_setting('tests.time'), 'the time kept its id');
select is((select count(*)::int from public.doses where medicine_id = tests.med(10)
  and (local_date - tests.local_today()) % 2 = 0), 0, 'the days in between are gone');

select throws_ok(
  $$select public.update_medicine(tests.med(10), 'Test', '1', tests.local_today(),
    '[{"time_of_day":"09:00","days_of_week":[]}]')$$,
  'PT426', null, 'a phone that does not know the kind cannot save over it');

select tests.save(10, 'weekly', null, jsonb_build_array(jsonb_build_object(
  'id', current_setting('tests.time'), 'time_of_day', '20:00', 'days_of_week', '[]'::jsonb)));
select is(tests.ids(10), current_setting('tests.ids'), 'and back again');
select lives_ok(
  $$select public.update_medicine(tests.med(10), 'Renamed', '1', tests.local_today(),
    '[{"time_of_day":"20:00","days_of_week":[]}]')$$,
  'a 1.2.0 phone still saves a weekly medicine');

select tests.save(11, 'as_needed', null, '[]');
select is((select count(*)::int from public.doses where medicine_id = tests.med(11)), 0,
  'an as-needed medicine is saved without times or doses');
select throws_ok($$select tests.save(12, 'as_needed', null, '[{"time_of_day":"20:00"}]')$$,
  '22023', null, 'it takes no times');
select throws_ok($$select tests.save(12, 'monthly', null, '[]')$$,
  '22023', null, 'the other kinds need one');

select tests.login(tests.carol());
select throws_ok(
  $$insert into public.repeat_times (medicine_id, time_of_day) values (tests.med(10), '10:00')$$,
  '42501', null, 'an outsider cannot add a time');

---------------------------------------------------------------------------
-- As needed
---------------------------------------------------------------------------
select tests.login(tests.bob());
select public.set_medicine_stock(tests.med(11), 10, null);
select tests.logout();
delete from private.push_outbox;
select tests.login(tests.bob());

-- The medicine starts tomorrow, so it cannot be recorded yet.
select throws_ok(
  $$select public.record_as_needed_dose('e5000000-0000-4000-8000-000000000001', tests.med(11))$$,
  'PT409', null, 'not before its start date');
select tests.logout();
update public.medicines set start_date = tests.local_today() where id = tests.med(11);
select tests.login(tests.bob());

select results_eq(
  $$select status, as_needed, acted_by, local_date from public.record_as_needed_dose(
    'e5000000-0000-4000-8000-000000000001', tests.med(11))$$,
  $$select 'taken'::text, true, tests.bob(), tests.local_today()$$, 'recorded as taken now');
select is(tests.stock(11), 8::numeric, 'it takes from the stock');
select lives_ok(
  $$select public.record_as_needed_dose('e5000000-0000-4000-8000-000000000001', tests.med(11))$$,
  'the same id again is the same dose');
select is(tests.stock(11), 8::numeric, 'taken once');
select throws_ok(
  $$select public.record_as_needed_dose('e5000000-0000-4000-8000-000000000002', tests.med(11))$$,
  'PT429', null, 'another within a minute is most likely the same dose');
select throws_ok(
  $$select public.record_as_needed_dose('e5000000-0000-4000-8000-000000000003', tests.med(10))$$,
  'PT409', null, 'a scheduled medicine is not recorded this way');
select tests.login(tests.carol());
select throws_ok(
  $$select public.record_as_needed_dose('e5000000-0000-4000-8000-000000000004', tests.med(11))$$,
  'PT404', null, 'nor by an outsider');

select tests.logout();
select throws_ok(
  $$update public.doses set status = 'missed' where id = 'e5000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'an as-needed dose can never be missed or pending');
delete from private.push_outbox;

select tests.login(tests.bob());
select results_eq(
  $$select status, revision > 0 from public.set_dose_status(
    'e5000000-0000-4000-8000-000000000001', 'pending',
    (select revision from public.doses where id = 'e5000000-0000-4000-8000-000000000001'))$$,
  $$values ('pending'::text, true)$$, 'undo answers with a newer pending row');
select is((select count(*)::int from public.doses where medicine_id = tests.med(11)), 0,
  'and removes the dose');
select is(tests.stock(11), 10::numeric, 'giving the stock back');
select tests.logout();
delete from private.push_outbox;
select tests.login(tests.alice());
select lives_ok(
  $$select public.record_as_needed_dose('e5000000-0000-4000-8000-000000000005', tests.med(11))$$,
  'someone else in the group may record it');
select tests.logout();
select ok(exists (select 1 from private.push_outbox where user_id = tests.bob() and kind = 'resync'),
  'and the owner''s phone is told');

---------------------------------------------------------------------------
-- A dose in Hindi
---------------------------------------------------------------------------
select results_eq($$
  select t, private.dose_amount(t) from unnest(array[
    '२ गोलियां', '1/2 गोली', '५०० मिग्रा', '500 मि.ग्रा.', '250 मिलीग्राम', '२ बूंदें', '१.५ मिली', '100 आईयू'
  ]) as t
$$, $$ values
  ('२ गोलियां', 2::numeric), ('1/2 गोली', 0.5), ('५०० मिग्रा', 1), ('500 मि.ग्रा.', 1),
  ('250 मिलीग्राम', 1), ('२ बूंदें', 2), ('१.५ मिली', 1.5), ('100 आईयू', 1)
$$, 'Devanagari digits and Hindi strength units');

---------------------------------------------------------------------------
-- Push language
---------------------------------------------------------------------------
select tests.login(tests.bob());
select public.register_push_token('ExponentPushToken[hindi]', 'hi');
select public.register_push_token('ExponentPushToken[old]');
select public.register_push_token('ExponentPushToken[other]', 'fr');
select results_eq(
  $$select token, language from public.push_tokens where token like 'Expo%' order by token$$,
  $$values ('ExponentPushToken[hindi]', 'hi'), ('ExponentPushToken[old]', 'en'),
    ('ExponentPushToken[other]', 'en')$$,
  'each phone has its language, English unless it is one we have');

select tests.logout();
delete from private.push_outbox;
insert into private.push_outbox (token, user_id, kind)
values ('ExponentPushToken[hindi]', tests.bob(), 'resync');
select results_eq($$select token, language from public.claim_pushes(10)$$,
  $$values ('ExponentPushToken[hindi]', 'hi')$$, 'the sender is told the language');

select * from finish();
rollback;
