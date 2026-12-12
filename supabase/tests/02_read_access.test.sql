-- Members read their group; outsiders, users without a group and visitors do not.
begin;
\ir fixtures.psql
select plan(32);

-- A member
select tests.login(tests.bob());
select results_eq('select id from public.groups', 'values (tests.fern())', 'member reads only their group');
select set_eq('select user_id from public.group_members',
  'values (tests.alice()), (tests.bob())', 'member reads their group''s members');
select set_eq('select id from public.profiles',
  'values (tests.alice()), (tests.bob())', 'member reads own and group members'' profiles');
select results_eq('select code from public.group_invites', $$values ('fern-code')$$, 'member reads group invites');
select results_eq('select id from public.medicines', 'values (tests.fern_med())', 'member reads group medicines');
select results_eq('select id from public.schedules', 'values (tests.fern_schedule())', 'member reads group schedules');
select set_eq('select id from public.doses',
  'values (tests.pending_dose()), (tests.missed_dose())', 'member reads group doses');
select results_eq('select dose_id from public.nudges', 'values (tests.pending_dose())', 'member reads group nudges');
select results_eq('select token from public.push_tokens', $$values ('test-token-bob')$$,
  'member reads only their own push token');

-- An outsider with a group of their own
select tests.login(tests.carol());
select is_empty('select 1 from public.groups where id = tests.fern()', 'outsider: no group');
select is_empty('select 1 from public.group_members where group_id = tests.fern()', 'outsider: no memberships');
select is_empty('select 1 from public.profiles where id in (tests.alice(), tests.bob())', 'outsider: no profiles or phones');
select is_empty('select 1 from public.group_invites where group_id = tests.fern()', 'outsider: no invite codes');
select is_empty('select 1 from public.medicines where group_id = tests.fern()', 'outsider: no medicines');
select is_empty('select 1 from public.schedules where medicine_id = tests.fern_med()', 'outsider: no schedules');
select is_empty('select 1 from public.doses where group_id = tests.fern()', 'outsider: no doses');
select is_empty('select 1 from public.nudges', 'outsider: no nudges');
select is_empty($$select 1 from public.push_tokens where user_id <> tests.carol()$$, 'outsider: no push tokens');

-- Signed in, in no group
select tests.login(tests.dave());
select results_eq('select id from public.profiles', 'values (tests.dave())', 'no group: only own profile');
select is_empty($$
  select 1 from public.groups union all select 1 from public.group_members
  union all select 1 from public.group_invites union all select 1 from public.medicines
  union all select 1 from public.schedules union all select 1 from public.doses
  union all select 1 from public.nudges union all select 1 from public.push_tokens
$$, 'no group: nothing else');

-- Not signed in
select tests.anon();
select throws_ok('select 1 from public.profiles', '42501', null, 'anon: profiles denied');
select throws_ok('select 1 from public.groups', '42501', null, 'anon: groups denied');
select throws_ok('select 1 from public.group_members', '42501', null, 'anon: group_members denied');
select throws_ok('select 1 from public.group_invites', '42501', null, 'anon: group_invites denied');
select throws_ok('select 1 from public.medicines', '42501', null, 'anon: medicines denied');
select throws_ok('select 1 from public.schedules', '42501', null, 'anon: schedules denied');
select throws_ok('select 1 from public.doses', '42501', null, 'anon: doses denied');
select throws_ok('select 1 from public.nudges', '42501', null, 'anon: nudges denied');
select throws_ok('select 1 from public.push_tokens', '42501', null, 'anon: push_tokens denied');
select throws_ok($$select public.preview_invite('fern-code')$$, '42501', null, 'anon: cannot preview');
select throws_ok($$select public.join_group('fern-code')$$, '42501', null, 'anon: cannot join');
select throws_ok($$select public.create_group('x')$$, '42501', null, 'anon: cannot create a group');

select * from finish();
rollback;
