-- Push nudges: who may send one, the 15-minute limit, and what reaches the queue.
-- The local database may hold other rows, so checks look only at the made-up data.
begin;
\ir fixtures.psql
select plan(22);

-- The result of a nudge as the signed-in user.
create function tests.nudge(p_dose uuid) returns text language sql as
  $$ select result from public.send_nudge(p_dose) $$;
create function tests.queued() returns bigint language sql security definer as
  $$ select count(*) from private.push_outbox where kind = 'nudge' and token like 'test-token-%' $$;
create function tests.push_nudges(p_dose uuid) returns bigint language sql security definer as
  $$ select count(*) from public.nudges where dose_id = p_dose and channel = 'push' $$;
-- Makes the earlier nudges this many seconds old.
create function tests.age(p_seconds integer) returns void language sql security definer as $$
  update public.nudges set created_at = now() - make_interval(secs => p_seconds)
  where dose_id in (tests.pending_dose(), tests.missed_dose());
$$;
grant execute on all functions in schema tests to authenticated;

delete from public.nudges where dose_id = tests.pending_dose();

select tests.anon();
select throws_ok($$select public.send_nudge(tests.pending_dose())$$, '42501', null,
  'a visitor cannot nudge');
select tests.login(tests.carol());
select throws_ok($$select public.send_nudge(tests.pending_dose())$$, 'PT404', null,
  'nor someone outside the group');
select tests.login(tests.bob());
select throws_ok($$select public.send_nudge(tests.pending_dose())$$, 'PT422', null,
  'nor the person the dose is for');

select tests.login(tests.alice());
select results_eq(
  $$select result, next_at from public.send_nudge(tests.pending_dose())$$,
  $$values ('sent', now() + interval '15 minutes')$$,
  'a group member can');
select is(tests.queued(), 1::bigint, 'it is queued for the one phone');
select results_eq(
  $$select from_user_id, to_user_id from public.nudges where dose_id = tests.pending_dose()$$,
  $$values (tests.alice(), tests.bob())$$, 'and recorded');

select tests.age(899);
select results_eq(
  $$select result, next_at from public.send_nudge(tests.pending_dose())$$,
  $$values ('limited', now() + interval '1 second')$$,
  'a second one within 15 minutes is refused, saying when to try again');
select is(tests.queued(), 1::bigint, 'and queues nothing');
select is(tests.push_nudges(tests.pending_dose()), 1::bigint, 'and records nothing');
select is(tests.nudge(tests.missed_dose()), 'sent', 'the limit is per dose');
select tests.age(900);
select is(tests.nudge(tests.pending_dose()), 'sent', 'allowed again after 15 minutes');

select throws_ok(
  $$insert into public.nudges (dose_id, to_user_id, channel)
    values (tests.pending_dose(), tests.bob(), 'push')$$,
  '42501', null, 'the app cannot record a push nudge around the limit');
select lives_ok(
  $$insert into public.nudges (dose_id, to_user_id, channel)
    values (tests.pending_dose(), tests.bob(), 'whatsapp')$$,
  'but records that it opened WhatsApp');

-- A WhatsApp nudge does not count towards the push limit.
select tests.logout();
delete from public.nudges where dose_id = tests.pending_dose() and channel = 'push';
select tests.login(tests.alice());
select is(tests.nudge(tests.pending_dose()), 'sent', 'WhatsApp does not count towards the limit');

-- What the sender is given.
select tests.logout();
delete from private.push_outbox where token like 'test-token-%';
delete from public.nudges where dose_id = tests.pending_dose();
select tests.login(tests.alice());
select tests.nudge(tests.pending_dose());
select tests.logout();
select results_eq(
  $$select kind, token, dose_id, group_id from public.claim_pushes(1000)
    where token like 'test-token-%'$$,
  $$values ('nudge', 'test-token-bob', tests.pending_dose(), tests.fern())$$,
  'the claimed nudge has ids only');

update private.push_outbox set claimed_until = now(), created_at = now() - interval '16 minutes'
where token = 'test-token-bob';
select is_empty($$select 1 from public.claim_pushes(1000) where token like 'test-token-%'$$,
  'a nudge that could not be sent in time is dropped');

-- Recorded between queueing and sending.
delete from public.nudges where dose_id = tests.pending_dose();
select tests.login(tests.alice());
select tests.nudge(tests.pending_dose());
select public.set_dose_status(tests.pending_dose(), 'taken', 0);
select is(tests.nudge(tests.pending_dose()), 'closed', 'a recorded dose cannot be nudged');
select tests.logout();
select is_empty(
  $$select 1 from public.claim_pushes(1000) where token like 'test-token-%' and kind = 'nudge'$$,
  'and its waiting nudge is not sent');

-- Stopped medicine, a dose far from today, no phone.
delete from public.nudges where dose_id = tests.missed_dose();
update public.medicines set active = false where id = tests.fern_med();
select tests.login(tests.alice());
select is(tests.nudge(tests.missed_dose()), 'closed', 'nor a stopped medicine''s');
select tests.logout();
update public.medicines set active = true where id = tests.fern_med();
update public.doses set scheduled_at = now() + interval '25 hours' where id = tests.missed_dose();
select tests.login(tests.alice());
select throws_ok($$select public.send_nudge(tests.missed_dose())$$, 'PT422', null,
  'nor one that is not for today');
select tests.logout();
update public.doses set scheduled_at = now() - interval '2 hours' where id = tests.missed_dose();

delete from public.push_tokens where user_id = tests.bob();
select tests.login(tests.alice());
select is(tests.nudge(tests.missed_dose()), 'no-device', 'someone with no phone is reported');
select is(tests.push_nudges(tests.missed_dose()), 0::bigint, 'and nothing is recorded');

select * from finish();
rollback;
