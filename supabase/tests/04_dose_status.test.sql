-- Taken / skipped / undo by members; missed only by the server.
begin;
\ir fixtures.psql
select plan(41);

select tests.login(tests.bob());
select throws_ok($$update public.doses set status = 'missed' where id = tests.pending_dose()$$,
  '42501', null, 'a user cannot mark a dose missed');
select lives_ok($$update public.doses set status = 'taken' where id = tests.pending_dose()$$, 'owner takes a dose');
select results_eq($$select acted_by, acted_at = now() from public.doses where id = tests.pending_dose()$$,
  'values (tests.bob(), true)', 'who and when are recorded');

select tests.login(tests.alice());
select lives_ok($$update public.doses set status = 'taken' where id = tests.pending_dose()$$,
  'a repeated Taken is accepted');
select results_eq('select acted_by from public.doses where id = tests.pending_dose()',
  'values (tests.bob())', 'and keeps the first record');
select throws_ok($$update public.doses set status = 'skipped' where id = tests.pending_dose()$$,
  'PT409', null, 'a stale Skip cannot overwrite Taken');
select throws_ok($$update public.doses set status = 'pending' where id = tests.pending_dose()$$,
  'PT409', null, 'only the person who recorded it can undo');
select lives_ok($$update public.doses set status = 'skipped' where id = tests.missed_dose()$$,
  'another member records a missed dose');
select results_eq('select status, acted_by from public.doses where id = tests.missed_dose()',
  $$values ('skipped', tests.alice())$$, 'marked by the other member');
select lives_ok($$update public.doses set status = 'pending' where id = tests.missed_dose()$$,
  'undo of an overdue dose');
select results_eq('select status, acted_by, acted_at from public.doses where id = tests.missed_dose()',
  $$values ('missed', null::uuid, null::timestamptz)$$, 'goes back to missed, set by the server');
select throws_ok($$update public.doses set status = 'pending' where id = tests.missed_dose()$$,
  'PT409', null, 'missed cannot be reset to pending');

select tests.login(tests.bob());
select lives_ok($$update public.doses set status = 'pending' where id = tests.pending_dose()$$, 'owner undoes');
select results_eq('select status, acted_by, acted_at from public.doses where id = tests.pending_dose()',
  $$values ('pending', null::uuid, null::timestamptz)$$, 'record is cleared');
select lives_ok($$update public.doses set status = 'skipped' where id = tests.pending_dose()$$, 'owner skips');

select tests.logout();
update public.doses set acted_at = now() - interval '6 minutes' where id = tests.pending_dose();
select tests.login(tests.bob());
select throws_ok($$update public.doses set status = 'pending' where id = tests.pending_dose()$$,
  'PT409', null, 'undo closes after 5 minutes');
select throws_ok($$update public.doses set status = 'nonsense' where id = tests.missed_dose()$$,
  '23514', null, 'unknown status is rejected');

select tests.login(tests.alice());
select throws_ok($$insert into public.nudges (dose_id, to_user_id, channel)
  values (tests.pending_dose(), tests.bob(), 'whatsapp')$$, '42501', null, 'a recorded dose cannot be nudged');
select lives_ok($$insert into public.nudges (dose_id, to_user_id, channel)
  values (tests.missed_dose(), tests.bob(), 'whatsapp')$$, 'a missed dose can be nudged');

select tests.logout();
select lives_ok($$set local role service_role;
  update public.doses set status = 'missed' where id = tests.oak_dose()$$, 'the server marks a dose missed');
select tests.logout();
select is((select status from public.doses where id = tests.oak_dose()), 'missed', 'and it is stored');
select throws_ok($$update public.doses set status = 'taken' where id = tests.oak_dose()$$,
  '23514', null, 'even the server must record when a dose was taken');
select throws_ok($$update public.doses set acted_by = tests.carol() where id = tests.oak_dose()$$,
  '23514', null, 'no actor on an unrecorded dose');
select is((select count(*)::int from public.doses where acted_by = tests.carol()), 0, 'nothing attributed to carol');

---------------------------------------------------------------------------
-- Not due yet: no Taken or Skipped more than 1 hour ahead
---------------------------------------------------------------------------
insert into public.doses (id, medicine_id, group_id, for_user_id, scheduled_at) values
  ('e0000000-0000-4000-8000-00000000000a', tests.fern_med(), tests.fern(), tests.bob(),
    now() + interval '1 hour 1 second'),
  ('e0000000-0000-4000-8000-00000000000b', tests.fern_med(), tests.fern(), tests.bob(),
    now() + interval '1 hour');

select tests.login(tests.bob());
select throws_ok($$update public.doses set status = 'taken' where id = 'e0000000-0000-4000-8000-00000000000a'$$,
  'PT422', null, 'owner cannot take a dose more than 1 hour early');
select throws_ok($$update public.doses set status = 'skipped' where id = 'e0000000-0000-4000-8000-00000000000a'$$,
  'PT422', null, 'or skip it');
select tests.login(tests.alice());
select throws_ok($$update public.doses set status = 'taken' where id = 'e0000000-0000-4000-8000-00000000000a'$$,
  'PT422', null, 'nor can another member');
select lives_ok($$update public.doses set status = 'taken' where id = 'e0000000-0000-4000-8000-00000000000b'$$,
  'a dose 1 hour ahead can be recorded');

---------------------------------------------------------------------------
-- The owner can always correct a record someone else made
---------------------------------------------------------------------------
select tests.logout();
insert into public.doses (id, medicine_id, group_id, for_user_id, scheduled_at, status, acted_at, acted_by) values
  -- Due earlier today and recorded by alice a while ago.
  ('e0000000-0000-4000-8000-00000000000c', tests.fern_med(), tests.fern(), tests.bob(),
    now() - interval '10 minutes', 'taken', now() - interval '9 minutes', tests.alice()),
  -- Overdue, recorded by alice.
  ('e0000000-0000-4000-8000-00000000000d', tests.fern_med(), tests.fern(), tests.bob(),
    now() - interval '1 day', 'skipped', now() - interval '1 day', tests.alice()),
  -- Recorded by someone whose account is gone.
  ('e0000000-0000-4000-8000-00000000000e', tests.fern_med(), tests.fern(), tests.bob(),
    now() - interval '2 days', 'taken', now() - interval '2 days', null);

select tests.login(tests.bob());
select lives_ok($$update public.doses set status = 'skipped' where id = 'e0000000-0000-4000-8000-00000000000c'$$,
  'owner switches Taken to Skipped');
select results_eq($$select status, acted_by, acted_at = now() from public.doses
  where id = 'e0000000-0000-4000-8000-00000000000c'$$,
  $$values ('skipped', tests.bob(), true)$$, 'and is recorded as the actor, now');
select tests.login(tests.alice());
select throws_ok($$update public.doses set status = 'taken' where id = 'e0000000-0000-4000-8000-00000000000c'$$,
  'PT409', null, 'the other member cannot switch it back');
select throws_ok($$update public.doses set status = 'pending' where id = 'e0000000-0000-4000-8000-00000000000c'$$,
  'PT409', null, 'or undo it');

select tests.login(tests.bob());
select lives_ok($$update public.doses set status = 'taken' where id = 'e0000000-0000-4000-8000-00000000000d'$$,
  'owner switches Skipped to Taken, a day later');
select results_eq($$select status, acted_by, acted_at = now() from public.doses
  where id = 'e0000000-0000-4000-8000-00000000000d'$$,
  $$values ('taken', tests.bob(), true)$$, 'with the new actor and time');

select tests.logout();
update public.doses set acted_by = tests.alice(), acted_at = now() - interval '1 day'
where id = 'e0000000-0000-4000-8000-00000000000d';
select tests.login(tests.bob());
select lives_ok($$update public.doses set status = 'pending' where id = 'e0000000-0000-4000-8000-00000000000d'$$,
  'owner undoes someone else''s record after the undo window');
select results_eq($$select status, acted_by, acted_at from public.doses
  where id = 'e0000000-0000-4000-8000-00000000000d'$$,
  $$values ('missed', null::uuid, null::timestamptz)$$, 'an overdue dose becomes missed');

select tests.logout();
update public.doses set status = 'taken', acted_by = tests.alice(), acted_at = now() - interval '9 minutes'
where id = 'e0000000-0000-4000-8000-00000000000c';
select tests.login(tests.bob());
select lives_ok($$update public.doses set status = 'pending' where id = 'e0000000-0000-4000-8000-00000000000c'$$,
  'owner undoes a record on a dose that is not yet overdue');
select results_eq($$select status, acted_by, acted_at from public.doses
  where id = 'e0000000-0000-4000-8000-00000000000c'$$,
  $$values ('pending', null::uuid, null::timestamptz)$$, 'it goes back to pending');

select lives_ok($$update public.doses set status = 'skipped' where id = 'e0000000-0000-4000-8000-00000000000e'$$,
  'owner corrects a record whose actor no longer exists');

-- The owner's own records keep the normal rules.
select tests.logout();
update public.doses set acted_at = now() - interval '6 minutes'
where id = 'e0000000-0000-4000-8000-00000000000e';
select tests.login(tests.bob());
select throws_ok($$update public.doses set status = 'taken' where id = 'e0000000-0000-4000-8000-00000000000e'$$,
  'PT409', null, 'owner cannot switch their own record');
select throws_ok($$update public.doses set status = 'pending' where id = 'e0000000-0000-4000-8000-00000000000e'$$,
  'PT409', null, 'or undo it after 5 minutes');

select * from finish();
rollback;
