-- Two users ending up in one group, and an admin removing a member.
begin;
\ir fixtures.psql
select plan(25);

-- Two users, from nothing to the same group.
select tests.login(tests.dave());
select lives_ok($$select public.create_group('Elm family')$$, 'the first user creates a group');
select set_config('tests.elm', (select id::text from public.groups where name = 'Elm family'), true);
select set_config('tests.code', (public.create_invite(current_setting('tests.elm')::uuid)).code, true);
select tests.login(tests.carol());
select is(public.join_group(current_setting('tests.code')) ->> 'status', 'joined',
  'the second user joins with the invite');
select results_eq($$select user_id from public.group_members
  where group_id = current_setting('tests.elm')::uuid order by user_id$$,
  $$values (tests.carol()), (tests.dave())$$, 'both see each other in the group');
select results_eq($$select display_name from public.profiles where id = tests.dave()$$,
  $$values ('Dave Test')$$, 'and each other''s names');

-- Who may remove.
select throws_ok($$select public.remove_member(current_setting('tests.elm')::uuid, tests.dave())$$,
  '42501', null, 'a plain member cannot remove the admin');
select throws_ok($$select public.remove_member(tests.fern(), tests.bob())$$,
  '42501', null, 'nor can the admin of another group');
select tests.login(tests.bob());
select throws_ok($$select public.remove_member(tests.fern(), tests.alice())$$,
  '42501', null, 'a plain member cannot remove anyone');
select tests.anon();
select throws_ok($$select public.remove_member(tests.fern(), tests.bob())$$,
  '42501', null, 'signed-out visitors cannot call it');

select tests.login(tests.alice());
select throws_ok($$select public.remove_member(tests.fern(), tests.alice())$$,
  '22023', null, 'an admin leaves with leave_group instead');
select throws_ok($$select public.remove_member(tests.fern(), tests.dave())$$,
  'PT404', null, 'someone who is not a member cannot be removed');
select throws_ok($$select public.remove_member(tests.fern(), null)$$, 'PT404', null, 'nor nobody');
select throws_ok($$select public.remove_member(null, tests.bob())$$, '42501', null, 'a group is required');

-- Bob is also in Oak, added a medicine for Alice, and holds an unused code of hers.
select tests.logout();
insert into public.group_members (group_id, user_id) values (tests.oak(), tests.bob());
insert into public.medicines (group_id, for_user_id, added_by, name, dose_text, start_date) values
  (tests.fern(), tests.alice(), tests.bob(), 'Added by Bob', '1', current_date),
  (tests.oak(), tests.bob(), tests.bob(), 'Bob in Oak', '1', current_date);
select tests.login(tests.bob());
select lives_ok($$select public.create_invite(tests.fern())$$, 'the member makes an invite');

select tests.login(tests.alice());
select lives_ok($$select public.remove_member(tests.fern(), tests.bob())$$, 'an admin removes a member');

select tests.logout();
select is_empty($$select 1 from public.group_members where group_id = tests.fern() and user_id = tests.bob()$$,
  'the membership is gone');
select is_empty($$select 1 from public.medicines where group_id = tests.fern() and for_user_id = tests.bob()$$,
  'with their medicines');
select is_empty($$select 1 from public.doses where group_id = tests.fern() and for_user_id = tests.bob()$$,
  'and doses');
select is_empty($$select 1 from public.group_invites where group_id = tests.fern()$$,
  'every invite of the group is revoked');
select isnt_empty($$select 1 from public.group_invites where group_id = tests.oak()$$,
  'other groups keep their invites');
select isnt_empty($$select 1 from public.medicines where name = 'Added by Bob'$$,
  'medicines they added for others stay');
select isnt_empty($$select 1 from public.medicines where group_id = tests.oak() and for_user_id = tests.bob()$$,
  'their data in other groups stays');

select tests.login(tests.bob());
select is_empty($$select 1 from public.groups where id = tests.fern()$$, 'they can no longer read the group');
select is(public.join_group('fern-code'), '{"status":"invalid"}'::jsonb, 'or rejoin with an old code');

-- A second admin can be removed too; the group keeps the caller as admin.
select tests.logout();
insert into public.group_members (group_id, user_id, role) values (tests.fern(), tests.dave(), 'admin');
select tests.login(tests.alice());
select lives_ok($$select public.remove_member(tests.fern(), tests.dave())$$, 'an admin can remove another admin');
select results_eq($$select user_id, role from public.group_members where group_id = tests.fern()$$,
  $$values (tests.alice(), 'admin')$$, 'and remains in charge');

select * from finish();
rollback;
