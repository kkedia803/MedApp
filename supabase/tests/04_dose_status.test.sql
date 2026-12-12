-- Taken / skipped / undo through set_dose_status; missed only by the server.
begin;
\ir fixtures.psql

-- A caller who has just loaded the dose.
create function tests.mark(p_dose uuid, p_status text) returns public.doses language sql as $$
  select public.set_dose_status(p_dose, p_status,
    (select revision from public.doses where id = p_dose));
$$;

select plan(57);

select tests.login(tests.bob());
select throws_ok($$select tests.mark(tests.pending_dose(), 'missed')$$,
  '42501', null, 'a user cannot mark a dose missed');
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'owner takes a dose');
select results_eq($$select acted_by, acted_at = now() from public.doses where id = tests.pending_dose()$$,
  'values (tests.bob(), true)', 'who and when are recorded');

select tests.login(tests.alice());
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$,
  'a repeated Taken is accepted');
select results_eq('select acted_by from public.doses where id = tests.pending_dose()',
  'values (tests.bob())', 'and keeps the first record');
select throws_ok($$select tests.mark(tests.pending_dose(), 'skipped')$$,
  'PT409', null, 'a stale Skip cannot overwrite Taken');
select throws_ok($$select tests.mark(tests.pending_dose(), 'pending')$$,
  'PT409', null, 'only the person who recorded it can undo');
select lives_ok($$select tests.mark(tests.missed_dose(), 'skipped')$$,
  'another member records a missed dose');
select results_eq('select status, acted_by from public.doses where id = tests.missed_dose()',
  $$values ('skipped', tests.alice())$$, 'marked by the other member');
select lives_ok($$select tests.mark(tests.missed_dose(), 'pending')$$,
  'undo of an overdue dose');
select results_eq('select status, acted_by, acted_at from public.doses where id = tests.missed_dose()',
  $$values ('missed', null::uuid, null::timestamptz)$$, 'goes back to missed, set by the server');
select throws_ok($$select tests.mark(tests.missed_dose(), 'pending')$$,
  'PT409', null, 'missed cannot be reset to pending');

select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'owner undoes');
select results_eq('select status, acted_by, acted_at from public.doses where id = tests.pending_dose()',
  $$values ('pending', null::uuid, null::timestamptz)$$, 'record is cleared');
select lives_ok($$select tests.mark(tests.pending_dose(), 'skipped')$$, 'owner skips');

select tests.logout();
update public.doses set acted_at = now() - interval '6 minutes' where id = tests.pending_dose();
select tests.login(tests.bob());
select throws_ok($$select tests.mark(tests.pending_dose(), 'pending')$$,
  'PT409', null, 'undo closes after 5 minutes');
select throws_ok($$select tests.mark(tests.missed_dose(), 'nonsense')$$,
  '22023', null, 'unknown status is rejected');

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
select throws_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000a', 'taken')$$,
  'PT422', null, 'owner cannot take a dose more than 1 hour early');
select throws_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000a', 'skipped')$$,
  'PT422', null, 'or skip it');
select tests.login(tests.alice());
select throws_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000a', 'taken')$$,
  'PT422', null, 'nor can another member');
select lives_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000b', 'taken')$$,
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
select lives_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000c', 'skipped')$$,
  'owner switches Taken to Skipped');
select results_eq($$select status, acted_by, acted_at = now() from public.doses
  where id = 'e0000000-0000-4000-8000-00000000000c'$$,
  $$values ('skipped', tests.bob(), true)$$, 'and is recorded as the actor, now');
select tests.login(tests.alice());
select throws_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000c', 'taken')$$,
  'PT409', null, 'the other member cannot switch it back');
select throws_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000c', 'pending')$$,
  'PT409', null, 'or undo it');

select tests.login(tests.bob());
select lives_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000d', 'taken')$$,
  'owner switches Skipped to Taken, a day later');
select results_eq($$select status, acted_by, acted_at = now() from public.doses
  where id = 'e0000000-0000-4000-8000-00000000000d'$$,
  $$values ('taken', tests.bob(), true)$$, 'with the new actor and time');

select tests.logout();
update public.doses set acted_by = tests.alice(), acted_at = now() - interval '1 day'
where id = 'e0000000-0000-4000-8000-00000000000d';
select tests.login(tests.bob());
select lives_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000d', 'pending')$$,
  'owner undoes someone else''s record after the undo window');
select results_eq($$select status, acted_by, acted_at from public.doses
  where id = 'e0000000-0000-4000-8000-00000000000d'$$,
  $$values ('missed', null::uuid, null::timestamptz)$$, 'an overdue dose becomes missed');

select tests.logout();
update public.doses set status = 'taken', acted_by = tests.alice(), acted_at = now() - interval '9 minutes'
where id = 'e0000000-0000-4000-8000-00000000000c';
select tests.login(tests.bob());
select lives_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000c', 'pending')$$,
  'owner undoes a record on a dose that is not yet overdue');
select results_eq($$select status, acted_by, acted_at from public.doses
  where id = 'e0000000-0000-4000-8000-00000000000c'$$,
  $$values ('pending', null::uuid, null::timestamptz)$$, 'it goes back to pending');

select lives_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000e', 'skipped')$$,
  'owner corrects a record whose actor no longer exists');

-- The owner's own records keep the normal rules.
select tests.logout();
update public.doses set acted_at = now() - interval '6 minutes'
where id = 'e0000000-0000-4000-8000-00000000000e';
select tests.login(tests.bob());
select throws_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000e', 'taken')$$,
  'PT409', null, 'owner cannot switch their own record');
select throws_ok($$select tests.mark('e0000000-0000-4000-8000-00000000000e', 'pending')$$,
  'PT409', null, 'or undo it after 5 minutes');

---------------------------------------------------------------------------
-- A stale request never overwrites a newer record
---------------------------------------------------------------------------
select tests.logout();
insert into public.doses (id, medicine_id, group_id, for_user_id, scheduled_at) values
  ('e0000000-0000-4000-8000-000000000010', tests.fern_med(), tests.fern(), tests.bob(),
    now() - interval '5 minutes');

-- Bob (owner) and alice (caregiver) both load it as Pending, at revision 0.
select tests.login(tests.alice());
select results_eq($$select status, revision from
  public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'taken', 0)$$,
  $$values ('taken', 1)$$, 'the caregiver marks it, and gets the new revision back');
select tests.login(tests.bob());
select throws_ok($$select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'skipped', 0)$$,
  'PT409', null, 'the owner''s stale Skip fails');
select results_eq($$select status, acted_by, revision from
  public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'taken', 0)$$,
  $$values ('taken', tests.alice(), 1)$$, 'a stale Taken changes nothing');

-- Bob has now loaded alice's record (revision 1). She undoes it and records Skipped.
select tests.login(tests.alice());
select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'pending', 1);
select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'skipped', 2);
select tests.login(tests.bob());
select throws_ok($$select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'pending', 1)$$,
  'PT409', null, 'the owner''s stale undo fails');
select throws_ok($$select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'taken', 1)$$,
  'PT409', null, 'and so does a stale correction');
select results_eq($$select status, acted_by, revision from public.doses
  where id = 'e0000000-0000-4000-8000-000000000010'$$,
  $$values ('skipped', tests.alice(), 3)$$, 'the newer record is intact');
select lives_ok($$select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'taken', 3)$$,
  'after reloading, the owner can correct it');

-- A caller's own stale undo: bob undoes, alice records, bob's first screen retries.
select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'pending', 4);
select tests.login(tests.alice());
select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'taken', 5);
select tests.login(tests.bob());
select throws_ok($$select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'pending', 4)$$,
  'PT409', null, 'a repeated undo cannot clear a later record');
select throws_ok($$select public.set_dose_status('e0000000-0000-4000-8000-000000000010', 'pending', null)$$,
  '22023', null, 'the revision is required');

-- The server marking a dose missed records nothing, so it keeps the revision.
select tests.logout();
insert into public.doses (id, medicine_id, group_id, for_user_id, scheduled_at) values
  ('e0000000-0000-4000-8000-000000000011', tests.fern_med(), tests.fern(), tests.bob(),
    now() - interval '31 minutes');
set local role service_role;
update public.doses set status = 'missed' where id = 'e0000000-0000-4000-8000-000000000011';
select tests.login(tests.bob());
select results_eq($$select status, revision from
  public.set_dose_status('e0000000-0000-4000-8000-000000000011', 'taken', 0)$$,
  $$values ('taken', 1)$$, 'Taken from the Pending view still works once missed');
select results_eq($$select status, revision from
  public.set_dose_status('e0000000-0000-4000-8000-000000000011', 'pending', 1)$$,
  $$values ('missed', 2)$$, 'an undo that lands on missed is a new revision');
select throws_ok($$select public.set_dose_status('e0000000-0000-4000-8000-000000000011', 'skipped', 1)$$,
  'PT409', null, 'so a request made before that undo fails');

---------------------------------------------------------------------------
-- A mark sent late keeps the time it was made, within limits
---------------------------------------------------------------------------
select tests.logout();
insert into public.doses (id, medicine_id, group_id, for_user_id, scheduled_at)
select ('e0000000-0000-4000-8000-00000000002' || n)::uuid, tests.fern_med(), tests.fern(),
  tests.bob(), now() - interval '3 hours' - n * interval '1 minute'
from generate_series(0, 3) as n;

select tests.login(tests.bob());
select is((public.set_dose_status('e0000000-0000-4000-8000-000000000020', 'taken', 0,
    now() - interval '2 hours')).acted_at,
  now() - interval '2 hours', 'the time it was made is recorded');
select is((public.set_dose_status('e0000000-0000-4000-8000-000000000021', 'taken', 0,
    now() - interval '2 days')).acted_at,
  now() - interval '4 hours 1 minute', 'no earlier than 1 hour before the dose');
select is((public.set_dose_status('e0000000-0000-4000-8000-000000000022', 'skipped', 0,
    now() + interval '1 day')).acted_at,
  now(), 'never in the future');
select is((public.set_dose_status('e0000000-0000-4000-8000-000000000023', 'taken', 0,
    null)).acted_at,
  now(), 'now when no time is given');

select * from finish();
rollback;
