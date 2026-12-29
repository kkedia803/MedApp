-- Create, invite, preview, join, revoke, leave, and the invite rate limit.
begin;
\ir fixtures.psql
select plan(53);

-- Create
select tests.login(tests.erin());
select throws_ok($$select public.create_group('Elm family')$$, 'P0001', null, 'a profile is needed to create a group');
select throws_ok($$select public.join_group('fern-code')$$, 'P0001', null, 'and to join one');

select tests.login(tests.dave());
select throws_ok($$select public.create_group('   ')$$, '23514', null, 'a group needs a name');
select lives_ok($$select public.create_group('  Elm family ')$$, 'a user creates a group');
select results_eq($$select g.name, g.created_by, m.role from public.groups g
  join public.group_members m on m.group_id = g.id and m.user_id = tests.dave()$$,
  $$values ('Elm family', tests.dave(), 'admin')$$, 'and is its admin');

-- Create invites
select tests.login(tests.bob());
select throws_ok($$select public.create_invite(tests.fern(), 0)$$, '22023', null, 'max uses at least 1');
select throws_ok($$select public.create_invite(tests.fern(), 21)$$, '22023', null, 'max uses at most 20');
select throws_ok($$select public.create_invite(tests.fern(), 1, 721)$$, '22023', null, 'expiry at most 30 days');
select throws_ok($$select public.create_invite(tests.fern(), 1, 0)$$, '22023', null, 'expiry at least an hour');
select lives_ok($$select public.create_invite(tests.fern())$$, 'any member can invite');
select results_eq($$select code ~ '^[0-9a-f]{32}$', max_uses, uses, expires_at = now() + interval '7 days'
  from public.group_invites where created_by = tests.bob()$$,
  $$values (true, 1, 0, true)$$, 'long random code, single use, 7 days by default');
select isnt((public.create_invite(tests.fern(), 2, 1)).code, (public.create_invite(tests.fern(), 2, 1)).code,
  'codes differ');

-- Preview
select tests.login(tests.dave());
select is(public.preview_invite('fern-code'), '{"status":"valid","group_name":"Fern family"}'::jsonb,
  'preview returns only status and name');
select is(public.preview_invite('  FERN-Code ') ->> 'status', 'valid', 'codes ignore case and spaces');
select is(public.preview_invite('nope'), '{"status":"invalid"}'::jsonb, 'unknown code');
select is(public.preview_invite(null), '{"status":"invalid"}'::jsonb, 'null code');
select is_empty('select 1 from public.group_members where group_id = tests.fern()', 'previewing does not join');

-- Join
select is(public.join_group('fern-code'),
  jsonb_build_object('status', 'joined', 'group_id', tests.fern()), 'join with a good code');
select results_eq($$select role from public.group_members where group_id = tests.fern() and user_id = tests.dave()$$,
  $$values ('member')$$, 'joins as a plain member');
select isnt_empty('select 1 from public.medicines where id = tests.fern_med()', 'and can now read the group');
select results_eq($$select uses from public.group_invites where code = 'fern-code'$$, 'values (1)', 'one use counted');
select is(public.join_group('fern-code'),
  jsonb_build_object('status', 'member', 'group_id', tests.fern()), 'joining again only reports membership');
select results_eq($$select uses from public.group_invites where code = 'fern-code'$$, 'values (1)',
  'without using the code');
select is(public.preview_invite('fern-code') ->> 'status', 'member', 'preview shows membership');

select tests.logout();
delete from private.invite_attempts;
select tests.login(tests.carol());
select is(public.preview_invite('fern-code'), '{"status":"used_up"}'::jsonb, 'used-up code: no group name');
select is(public.join_group('fern-code'), '{"status":"used_up"}'::jsonb, 'used-up code cannot join');
select tests.logout();
update public.group_invites set expires_at = now() where code = 'fern-code';
update public.group_invites set uses = 0 where code = 'fern-code';
select tests.login(tests.carol());
select is(public.preview_invite('fern-code'), '{"status":"expired"}'::jsonb, 'expired code: no group name');
select is(public.join_group('fern-code'), '{"status":"expired"}'::jsonb, 'expired code cannot join');
select is_empty('select 1 from public.group_members where group_id = tests.fern()', 'still an outsider');

-- Rate limit: carol has made 4 attempts above; 6 more are allowed.
select is(
  (select count(*)::int from generate_series(1, 6) where public.preview_invite('guess') ->> 'status' = 'invalid'),
  6, 'attempts up to the limit are answered');
select is(public.preview_invite('guess'), '{"status":"rate_limited"}'::jsonb, '11th attempt is refused');
select is(public.join_group('oak-code'), '{"status":"rate_limited"}'::jsonb, 'join shares the limit');
select tests.login(tests.bob());
select is(public.preview_invite('oak-code') ->> 'status', 'valid', 'the limit is per user');
select tests.logout();
select is((select count(*)::int from private.invite_attempts where user_id = tests.carol()), 10,
  'refused attempts are not stored');
update private.invite_attempts set attempted_at = now() - interval '15 minutes' where user_id = tests.carol();
select tests.login(tests.carol());
select is(public.preview_invite('fern-code') ->> 'status', 'expired', 'allowed again after 15 minutes');

-- Revoke
select tests.login(tests.dave());
select is_empty($$delete from public.group_invites where code = 'fern-code' returning 1$$,
  'a plain member cannot revoke someone else''s invite');
select tests.login(tests.bob());
select isnt_empty($$delete from public.group_invites where created_by = tests.bob() and max_uses = 1 returning 1$$,
  'the creator can revoke');
select tests.login(tests.alice());
select isnt_empty($$delete from public.group_invites where code = 'fern-code' returning 1$$,
  'an admin can revoke');

-- Leave: a plain member
select tests.login(tests.bob());
select lives_ok('select public.leave_group(tests.fern())', 'a member leaves');
select is_empty($$
  select 1 from public.groups union all select 1 from public.group_invites
  union all select 1 from public.medicines where for_user_id <> tests.bob()
$$, 'and can no longer read it');
select throws_ok('select public.leave_group(tests.fern())', '42501', null, 'cannot leave twice');
select tests.logout();
select results_eq($$select group_id from public.medicines where for_user_id = tests.bob()$$,
  'values (null::uuid)', 'their medicines stay theirs, in no group');
select results_eq($$select distinct group_id from public.doses where for_user_id = tests.bob()$$,
  'values (null::uuid)', 'and so do their doses');
select is_empty($$select 1 from public.group_invites where created_by = tests.bob()$$,
  'and the invite codes they made');

-- Leave: the only admin, then the last member
select tests.login(tests.dave());
select public.set_care_permission(tests.alice(), true);
select tests.login(tests.alice());
insert into public.medicines (group_id, for_user_id, name, dose_text, start_date)
values (tests.fern(), tests.dave(), 'Added by Alice', '1', current_date);
select lives_ok('select public.leave_group(tests.fern())', 'the admin leaves');
select tests.login(tests.dave());
select results_eq($$select role from public.group_members where group_id = tests.fern() and user_id = tests.dave()$$,
  $$values ('admin')$$, 'the remaining member becomes admin');
select isnt_empty($$update public.medicines set name = 'Still editable' where added_by = tests.alice() returning 1$$,
  'a medicine whose adder left can still be edited');
select lives_ok('select public.leave_group(tests.fern())', 'the last member leaves');
select tests.logout();
select is_empty('select 1 from public.groups where id = tests.fern()', 'an empty group is deleted');
select isnt_empty($$select 1 from public.medicines where name = 'Still editable' and group_id is null$$,
  'but the medicines in it stay with their owner');
select isnt_empty('select 1 from public.groups where id = tests.oak()', 'other groups are untouched');

-- A group with several members keeps exactly one admin: the earliest to join.
insert into public.group_members (group_id, user_id, joined_at) values
  (tests.oak(), tests.bob(), now() - interval '2 hours'),
  (tests.oak(), tests.alice(), now() - interval '1 hour');
select tests.login(tests.carol());
select lives_ok('select public.leave_group(tests.oak())', 'admin leaves a larger group');
select tests.logout();
select results_eq($$select user_id from public.group_members where group_id = tests.oak() and role = 'admin'$$,
  'values (tests.bob())', 'the longest-standing member is promoted');

select * from finish();
rollback;
