-- Missed doses, the push queue and who may use it. The local database may hold
-- other rows, so checks look only at the made-up test data.
begin;
\ir fixtures.psql
select plan(49);

-- The outbox for the made-up tokens: "kind token".
create function tests.queued() returns setof text language sql as $$
  select kind || ' ' || token from private.push_outbox
  where token like 'test-token-%' order by 1;
$$;
create function tests.status(p_dose uuid) returns text language sql as
  $$ select status from public.doses where id = p_dose $$;
create function tests.clear_queue() returns void language sql as $$
  delete from private.push_outbox where token like 'test-token-%';
  select set_config('medapp.push_called', '', true);
$$;
-- A pending dose of bob's, due this many minutes ago.
create function tests.due(p_id uuid, p_minutes integer) returns void language sql as $$
  insert into public.doses (id, medicine_id, group_id, for_user_id, scheduled_at, schedule_id)
  values (p_id, tests.fern_med(), tests.fern(), tests.bob(),
    now() - make_interval(mins => p_minutes), tests.fern_schedule());
$$;

delete from public.doses where id in (tests.pending_dose(), tests.missed_dose(), tests.oak_dose());
select tests.due('e2000000-0000-4000-8000-000000000001', 29);
select tests.due('e2000000-0000-4000-8000-000000000002', 31);
select tests.due('e2000000-0000-4000-8000-000000000003', 46);
select tests.due('e2000000-0000-4000-8000-000000000004', 600);
select private.run_missed_doses();

select is(tests.status('e2000000-0000-4000-8000-000000000001'), 'pending', 'not missed before 30 minutes');
select is(tests.status('e2000000-0000-4000-8000-000000000002'), 'missed', 'missed after 30 minutes');
select is(tests.status('e2000000-0000-4000-8000-000000000004'), 'missed', 'an old dose is missed too');
select is((select revision from public.doses where id = 'e2000000-0000-4000-8000-000000000002'), 0,
  'marking missed keeps the revision, so a late Taken still works');
select results_eq($$select tests.queued()$$, $$values ('missed test-token-alice')$$,
  'one alert: for the dose 46 minutes old, to the rest of the group only');
select results_eq(
  $$select dose_id from private.push_outbox where token = 'test-token-alice'$$,
  $$values ('e2000000-0000-4000-8000-000000000003'::uuid)$$,
  'neither the fresh one (grace for offline taps) nor the very old one');

select private.run_missed_doses();
select is((select count(*)::int from private.push_outbox where token = 'test-token-alice'), 1,
  'running again queues nothing more');
select private.run_missed_doses(now() + interval '15 minutes');
select is((select count(*)::int from private.push_outbox where token = 'test-token-alice'), 2,
  'the other dose is alerted once its grace is over');

-- Claiming, finishing and retrying.
create temp table claimed as select * from public.claim_pushes(1000) where token like 'test-token-%';
select is((select count(*)::int from claimed), 2, 'both are claimed');
select is((select distinct group_id from claimed), tests.fern(), 'with the group to open');
select is_empty($$select 1 from public.claim_pushes(1000) where token like 'test-token-%'$$,
  'a claimed push is not handed out again at once');
update private.push_outbox set claimed_until = now() where token = 'test-token-alice';
select is((select count(*)::int from public.claim_pushes(1000) where token = 'test-token-alice'), 2,
  'an unfinished one is retried after its hold');
update private.push_outbox set claimed_until = now(), attempts = 5 where token = 'test-token-alice';
select is_empty($$select 1 from public.claim_pushes(1000) where token like 'test-token-%'$$,
  'but not for ever');
select is_empty($$select tests.queued()$$, 'it is dropped');
select private.run_missed_doses(now() + interval '15 minutes');
select is_empty($$select tests.queued()$$, 'and the dose is not alerted a second time');

-- Recorded between queueing and sending (an offline Taken arriving).
delete from private.dose_alerts where dose_id = 'e2000000-0000-4000-8000-000000000003';
select private.run_missed_doses();
select tests.login(tests.bob());
select public.set_dose_status('e2000000-0000-4000-8000-000000000003', 'taken', 0);
select tests.logout();
select is_empty($$select 1 from public.claim_pushes(1000) where token like 'test-token-%'$$,
  'a dose recorded meanwhile is not alerted');

-- Stopped medicines and removed times.
select tests.clear_queue();
select tests.due('e2000000-0000-4000-8000-000000000005', 50);
update public.medicines set active = false where id = tests.fern_med();
select private.run_missed_doses();
select is(tests.status('e2000000-0000-4000-8000-000000000005'), 'pending', 'a stopped medicine is skipped');
update public.medicines set active = true where id = tests.fern_med();
update public.doses set schedule_id = gen_random_uuid() where id = 'e2000000-0000-4000-8000-000000000005';
select private.run_missed_doses();
select is(tests.status('e2000000-0000-4000-8000-000000000005'), 'pending', 'a removed time is skipped');
select is_empty($$select tests.queued()$$, 'and nobody is alerted');

---------------------------------------------------------------------------
-- Resync
---------------------------------------------------------------------------
delete from public.doses where medicine_id = tests.fern_med();
select tests.due('e2000000-0000-4000-8000-000000000006', 5);
select tests.clear_queue();

select tests.login(tests.bob());
select public.set_dose_status('e2000000-0000-4000-8000-000000000006', 'taken', 0);
update public.medicines set dose_text = '2 tablets' where id = tests.fern_med();
select tests.logout();
select is_empty($$select tests.queued()$$, 'your own changes send nothing to your phone');

select tests.login(tests.bob());
select public.set_dose_status('e2000000-0000-4000-8000-000000000006', 'pending', 1);
select tests.login(tests.alice());
select public.set_dose_status('e2000000-0000-4000-8000-000000000006', 'taken', 2);
select tests.logout();
select results_eq($$select tests.queued()$$, $$values ('resync test-token-bob')$$,
  'someone else recording your dose resyncs your phone');

select tests.login(tests.alice());
update public.medicines set name = 'Evening tablet' where id = tests.fern_med();
update public.schedules set time_of_day = '21:00' where id = tests.fern_schedule();
select tests.logout();
select results_eq($$select tests.queued()$$, $$values ('resync test-token-bob')$$,
  'further changes share the one waiting push');

select tests.clear_queue();
select tests.login(tests.alice());
update public.schedules set time_of_day = '21:00' where id = tests.fern_schedule();
update public.medicines set notes = 'x' where id = tests.fern_med();
select tests.logout();
select is_empty($$select tests.queued()$$, 'a save that changes no reminder sends nothing');

select tests.login(tests.alice());
insert into public.schedules (medicine_id, time_of_day) values (tests.fern_med(), '07:00');
select tests.logout();
select results_eq($$select tests.queued()$$, $$values ('resync test-token-bob')$$, 'an added time');

select tests.clear_queue();
select tests.login(tests.alice());
update public.medicines set active = false where id = tests.fern_med();
select tests.logout();
select results_eq($$select tests.queued()$$, $$values ('resync test-token-bob')$$, 'a stopped medicine');

select tests.clear_queue();
select tests.login(tests.alice());
select public.remove_member(tests.fern(), tests.bob());
select tests.logout();
select results_eq($$select tests.queued()$$, $$values ('resync test-token-bob')$$,
  'being removed from a group, which removes the medicines there');

---------------------------------------------------------------------------
-- Tokens and who may do what
---------------------------------------------------------------------------
delete from public.push_tokens where token = 'test-token-bob';
select is_empty($$select tests.queued()$$, 'removing a token drops what waited for it');

---------------------------------------------------------------------------
-- Resync throttle. now() stands still here, so time is moved by hand.
---------------------------------------------------------------------------
select tests.clear_queue();
delete from private.resync_times where token = 'test-token-bob';
insert into public.medicines (id, group_id, for_user_id, added_by, name, dose_text, start_date)
values ('c2000000-0000-4000-8000-000000000001', tests.oak(), tests.carol(), tests.carol(),
  'Test syrup', '1 spoon', current_date);
insert into public.group_members (group_id, user_id) values (tests.oak(), tests.alice());
-- Alice changes carol's medicine.
create function tests.change(p_text text) returns void language sql as $$
  select tests.login(tests.alice());
  update public.medicines set dose_text = p_text where id = 'c2000000-0000-4000-8000-000000000001';
  select tests.logout();
$$;
delete from private.resync_times where token = 'test-token-carol';
select tests.clear_queue();

select tests.change('2 spoons');
select is((select count(*)::int from public.claim_pushes(1000) where token = 'test-token-carol'), 1,
  'the first resync goes at once');
delete from private.push_outbox where token = 'test-token-carol';
select tests.change('3 spoons');
select is_empty($$select 1 from public.claim_pushes(1000) where token = 'test-token-carol'$$,
  'one following within a minute is held');
select tests.change('4 spoons');
select results_eq(
  $$select claimed_until from private.push_outbox where token = 'test-token-carol'$$,
  $$values (now() + interval '60 seconds')$$,
  'not dropped: it and later changes share one, due a minute after the first');

-- That minute passes.
update private.push_outbox set claimed_until = now() where token = 'test-token-carol';
select is((select count(*)::int from public.claim_pushes(1000) where token = 'test-token-carol'), 1,
  'and then it goes');
delete from private.push_outbox where token = 'test-token-carol';
update private.resync_times set send_at = now() - interval '60 seconds'
where token = 'test-token-carol';
select tests.change('5 spoons');
select is((select count(*)::int from public.claim_pushes(1000) where token = 'test-token-carol'), 1,
  'after a quiet minute the next goes at once');
select results_eq(
  $$select schedule, active from cron.job where jobname = 'held-resyncs'$$,
  $$values ('* * * * *', true)$$,
  'a job sends held ones');

select tests.login(tests.alice());
select lives_ok($$select public.register_push_token('ExponentPushToken[test-new]')$$, 'registers a device');
select public.register_push_token('ExponentPushToken[test-new]');
select tests.login(tests.carol());
select public.register_push_token('ExponentPushToken[test-new]');
select tests.logout();
select results_eq($$select user_id from public.push_tokens where token = 'ExponentPushToken[test-new]'$$,
  $$values (tests.carol())$$, 'the device moves to whoever signs in on it');

select tests.login(tests.alice());
select lives_ok($$select public.register_push_token('ExpoPushToken[test-short]')$$, 'the short form too');
select throws_ok($$select public.register_push_token('test-token-x')$$, 'PT422', null,
  'only Expo tokens');
select throws_ok($$select public.register_push_token('ExponentPushToken[]')$$, 'PT422', null,
  'not an empty one');
select throws_ok($$select public.register_push_token('ExponentPushToken[a]b')$$, 'PT422', null,
  'nothing after it');
select throws_ok($$select public.register_push_token('ExponentPushToken[' || repeat('a', 200) || ']')$$,
  'PT422', null, 'nor an overlong one');
select throws_ok($$select public.register_push_token(null)$$, 'PT422', null, 'nor none');
select tests.logout();

-- Alice has two; four more, each older than the last (without the timestamp trigger).
alter table public.push_tokens disable trigger touch_updated_at;
delete from public.push_tokens where user_id = tests.alice();
insert into public.push_tokens (token, user_id, updated_at)
select 'ExponentPushToken[test-old-' || n || ']', tests.alice(), now() - make_interval(days => n)
from generate_series(1, 5) n;
alter table public.push_tokens enable trigger touch_updated_at;
select tests.login(tests.alice());
select public.register_push_token('ExponentPushToken[test-sixth]');
select tests.logout();
select results_eq(
  $$select token from public.push_tokens where user_id = tests.alice() order by updated_at desc$$,
  $$values ('ExponentPushToken[test-sixth]'), ('ExponentPushToken[test-old-1]'),
    ('ExponentPushToken[test-old-2]'), ('ExponentPushToken[test-old-3]'),
    ('ExponentPushToken[test-old-4]')$$,
  'each person keeps the newest 5');

select tests.login(tests.alice());
select throws_ok($$select * from public.claim_pushes()$$, '42501', null, 'users cannot claim pushes');
select throws_ok($$select public.finish_pushes('{}')$$, '42501', null, 'or finish them');
select throws_ok($$select private.run_missed_doses()$$, '42501', null, 'or run the job');
select tests.anon();
select throws_ok($$select public.register_push_token('test-token-x')$$, '42501', null,
  'visitors cannot register a device');
select tests.logout();

set local role service_role;
select lives_ok($$select public.finish_pushes('{}', '{ExponentPushToken[test-new]}')$$, 'the server can finish');
reset role;
select is_empty($$select 1 from public.push_tokens where token = 'ExponentPushToken[test-new]'$$,
  'and forget a dead device');

select results_eq(
  $$select schedule, command, active from cron.job where jobname = 'missed-doses'$$,
  $$values ('*/5 * * * *', 'select private.run_missed_doses()', true)$$,
  'the job is scheduled');

select * from finish();
rollback;
