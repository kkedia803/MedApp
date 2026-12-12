-- Who may write what: outsiders, forgery, and rows that must agree with each other.
begin;
\ir fixtures.psql
select plan(67);

---------------------------------------------------------------------------
-- Outsider writes against Fern
---------------------------------------------------------------------------
select tests.login(tests.carol());

select throws_ok($$insert into public.medicines (group_id, for_user_id, name, dose_text, start_date)
  values (tests.fern(), tests.bob(), 'x', 'x', current_date)$$, '42501', null, 'outsider cannot add a medicine');
select throws_ok($$insert into public.medicines (group_id, for_user_id, name, dose_text, start_date)
  values (tests.fern(), tests.carol(), 'x', 'x', current_date)$$, '42501', null, 'outsider cannot add one for themselves');
select is_empty($$update public.medicines set name = 'x' where id = tests.fern_med() returning 1$$,
  'outsider cannot edit a medicine');
select throws_ok($$insert into public.schedules (medicine_id, time_of_day) values (tests.fern_med(), '10:00')$$,
  '42501', null, 'outsider cannot add a schedule');
select is_empty($$update public.schedules set time_of_day = '10:00' where id = tests.fern_schedule() returning 1$$,
  'outsider cannot edit a schedule');
select is_empty($$delete from public.schedules where id = tests.fern_schedule() returning 1$$,
  'outsider cannot delete a schedule');
select throws_ok($$select public.set_dose_status(tests.pending_dose(), 'taken', 0)$$,
  'PT404', null, 'outsider cannot record a dose');
select throws_ok($$insert into public.nudges (dose_id, to_user_id, channel)
  values (tests.pending_dose(), tests.bob(), 'whatsapp')$$, '42501', null, 'outsider cannot nudge');
select is_empty($$delete from public.group_invites where code = 'fern-code' returning 1$$,
  'outsider cannot revoke an invite');
select throws_ok($$select public.create_invite(tests.fern())$$, '42501', null, 'outsider cannot create an invite');
select throws_ok($$select public.leave_group(tests.fern())$$, '42501', null, 'outsider cannot use leave_group on it');
select is_empty($$update public.profiles set display_name = 'x' where id = tests.bob() returning 1$$,
  'cannot edit another profile');
select is_empty($$update public.push_tokens set token = 'x' where user_id = tests.bob() returning 1$$,
  'cannot edit another push token');
select is_empty($$delete from public.push_tokens where user_id = tests.bob() returning 1$$,
  'cannot delete another push token');
select throws_ok($$insert into public.push_tokens (token, user_id) values ('x', tests.bob())$$,
  '42501', null, 'cannot add a push token for someone else');
select throws_ok($$insert into public.push_tokens (token) values ('test-token-bob')$$,
  '23505', null, 'cannot register a token someone else holds');
select throws_ok($$insert into public.push_tokens (token) values ('test-token-bob')
  on conflict (token) do update set user_id = excluded.user_id$$,
  '42501', null, 'cannot take over a token by upsert');

---------------------------------------------------------------------------
-- Forgery by signed-in users
---------------------------------------------------------------------------
select tests.login(tests.dave());
select throws_ok($$insert into public.group_members (group_id, user_id) values (tests.fern(), tests.dave())$$,
  '42501', null, 'cannot join by inserting a membership');
select throws_ok($$insert into public.groups (name) values ('x')$$,
  '42501', null, 'cannot insert a group directly');
select throws_ok($$insert into public.profiles (id, display_name, timezone) values (tests.erin(), 'x', 'UTC')$$,
  '42501', null, 'cannot create another user''s profile');
select throws_ok($$update public.profiles set id = tests.erin() where id = tests.dave()$$,
  '42501', null, 'cannot move own profile to another user');

select tests.login(tests.bob());
select throws_ok($$update public.group_members set role = 'admin' where user_id = tests.bob()$$,
  '42501', null, 'cannot make yourself admin');
select throws_ok($$delete from public.group_members where user_id = tests.alice()$$,
  '42501', null, 'cannot remove a member');
select throws_ok($$update public.groups set name = 'x'$$, '42501', null, 'cannot edit a group');
select throws_ok($$delete from public.groups$$, '42501', null, 'cannot delete a group');
select throws_ok($$insert into public.group_invites (group_id, created_by, expires_at, max_uses)
  values (tests.fern(), tests.bob(), now() + interval '1 day', 5)$$, '42501', null, 'cannot write an invite directly');
select throws_ok($$update public.group_invites set uses = 0$$, '42501', null, 'cannot reset invite uses');
select throws_ok($$insert into public.medicines (group_id, for_user_id, added_by, name, dose_text, start_date)
  values (tests.fern(), tests.bob(), tests.alice(), 'x', 'x', current_date)$$, '42501', null, 'cannot forge added_by');
select throws_ok($$update public.medicines set added_by = tests.bob()$$, '42501', null, 'cannot rewrite added_by');
select throws_ok($$update public.medicines set group_id = tests.oak()$$, '42501', null, 'cannot move a medicine to another group');
select throws_ok($$update public.medicines set for_user_id = tests.alice()$$, '42501', null, 'cannot reassign a medicine');
select throws_ok($$delete from public.medicines$$, '42501', null, 'cannot delete a medicine');
select throws_ok($$insert into public.medicines (group_id, for_user_id, name, dose_text, start_date)
  values (tests.fern(), tests.carol(), 'x', 'x', current_date)$$, '23503', null, 'medicine owner must be a group member');
select throws_ok($$insert into public.medicines (group_id, for_user_id, name, dose_text, start_date)
  values (tests.oak(), tests.carol(), 'x', 'x', current_date)$$, '42501', null, 'member cannot write into another group');
select throws_ok($$update public.schedules set medicine_id = tests.oak_med()$$,
  '42501', null, 'cannot move a schedule to another medicine');
select throws_ok($$insert into public.doses (medicine_id, group_id, for_user_id, scheduled_at)
  values (tests.fern_med(), tests.fern(), tests.bob(), now() + interval '1 day')$$, '42501', null, 'cannot create doses');
select throws_ok($$delete from public.doses$$, '42501', null, 'cannot delete doses');
select throws_ok($$update public.doses set status = 'taken'$$,
  '42501', null, 'cannot set a status without saying which revision was seen');
select throws_ok($$update public.doses set revision = 0$$, '42501', null, 'cannot rewind the revision');
select throws_ok($$update public.doses set acted_by = tests.alice()$$, '42501', null, 'cannot forge acted_by');
select throws_ok($$update public.doses set acted_at = now()$$, '42501', null, 'cannot forge acted_at');
select throws_ok($$update public.doses set for_user_id = tests.alice()$$, '42501', null, 'cannot reassign a dose');
select throws_ok($$update public.doses set scheduled_at = now()$$, '42501', null, 'cannot move a dose in time');
select throws_ok($$insert into public.nudges (dose_id, from_user_id, to_user_id, channel)
  values (tests.pending_dose(), tests.alice(), tests.bob(), 'whatsapp')$$, '42501', null, 'cannot forge from_user_id');
select throws_ok($$select 1 from private.invite_attempts$$, '42501', null, 'cannot read rate-limit data');
select throws_ok($$delete from private.invite_attempts$$, '42501', null, 'cannot reset the rate limit');

select tests.login(tests.alice());
select throws_ok($$insert into public.nudges (dose_id, to_user_id, channel)
  values (tests.pending_dose(), tests.bob(), 'push')$$, '42501', null, 'push nudges are recorded by the server only');
select throws_ok($$insert into public.nudges (dose_id, to_user_id, channel)
  values (tests.pending_dose(), tests.carol(), 'whatsapp')$$, '42501', null, 'can only nudge the dose owner');
select throws_ok($$insert into public.nudges (dose_id, to_user_id, channel)
  values (tests.oak_dose(), tests.carol(), 'whatsapp')$$, '42501', null, 'cannot nudge in another group');

---------------------------------------------------------------------------
-- Allowed writes
---------------------------------------------------------------------------
select lives_ok($$insert into public.nudges (dose_id, to_user_id, channel)
  values (tests.pending_dose(), tests.bob(), 'whatsapp') returning *$$, 'member records a WhatsApp nudge');
select results_eq($$select from_user_id from public.nudges where channel = 'whatsapp'$$,
  'values (tests.alice())', 'the sender is the signed-in user');
select lives_ok($$update public.medicines set dose_text = '2 tablets', active = false
  where id = tests.fern_med() returning *$$, 'member edits and stops another member''s medicine');

select tests.login(tests.bob());
select lives_ok($$insert into public.medicines (group_id, for_user_id, name, dose_text, start_date)
  values (tests.fern(), tests.alice(), 'Evening tablet', '1 tablet', current_date) returning *$$,
  'member adds a medicine for another member');
select results_eq($$select added_by from public.medicines where name = 'Evening tablet'$$,
  'values (tests.bob())', 'added_by is the signed-in user');
select lives_ok($$insert into public.schedules (medicine_id, time_of_day, days_of_week)
  select id, '20:00', '{1,3,5}' from public.medicines where name = 'Evening tablet' returning *$$,
  'member adds a schedule');
select isnt_empty($$update public.schedules set time_of_day = '21:00' where time_of_day = '20:00' returning 1$$,
  'member edits a schedule');
select isnt_empty($$delete from public.schedules where time_of_day = '21:00' returning 1$$,
  'member removes a schedule');
select lives_ok($$insert into public.push_tokens (token, user_id) values ('test-token-bob', tests.bob())
  on conflict (token) do update set user_id = excluded.user_id returning *$$, 'owner upserts their token');
select lives_ok($$insert into public.profiles (id, display_name, timezone) values (tests.bob(), 'Bobby', 'Asia/Calcutta')
  on conflict (id) do update set id = excluded.id, display_name = excluded.display_name, timezone = excluded.timezone$$,
  'owner upserts their profile');

select tests.login(tests.erin());
select lives_ok($$insert into public.profiles (id, display_name, timezone)
  values (tests.erin(), 'Erin Test', 'America/New_York') returning *$$, 'new user creates their profile');

---------------------------------------------------------------------------
-- Integrity that holds even for the server
---------------------------------------------------------------------------
select tests.logout();
select throws_ok($$insert into public.doses (medicine_id, group_id, for_user_id, scheduled_at)
  values (tests.fern_med(), tests.fern(), tests.alice(), now() + interval '1 day')$$,
  '23503', null, 'a dose must match its medicine''s user');
select throws_ok($$insert into public.doses (medicine_id, group_id, for_user_id, scheduled_at)
  values (tests.fern_med(), tests.oak(), tests.bob(), now() + interval '1 day')$$,
  '23503', null, 'a dose must match its medicine''s group');
select throws_ok($$insert into public.medicines (group_id, for_user_id, added_by, name, dose_text, start_date)
  values (tests.fern(), tests.bob(), tests.carol(), 'x', 'x', current_date)$$,
  '23514', null, 'added_by must be a group member');
select throws_ok($$update public.medicines set added_by = tests.bob() where id = tests.fern_med()$$,
  '23514', null, 'added_by never changes');
select throws_ok($$insert into public.nudges (dose_id, from_user_id, to_user_id, channel)
  values (tests.pending_dose(), tests.bob(), tests.alice(), 'push')$$,
  '23503', null, 'a nudge goes to the dose owner');
select throws_ok($$update public.profiles set timezone = 'Mars/Base' where id = tests.bob()$$,
  '22023', null, 'time zone must exist');
select throws_ok($$insert into public.schedules (medicine_id, time_of_day, days_of_week)
  values (tests.fern_med(), '07:00', '{0,8}')$$, '23514', null, 'weekdays are 1 to 7');

select * from finish();
rollback;
