-- delete_account: a signed-in user deletes their own account and data, nobody else's.
begin;
\ir fixtures.psql
select plan(18);

-- Alice has a medicine of her own, and recorded Bob's dose.
insert into public.medicines (id, group_id, for_user_id, added_by, name, dose_text, start_date)
values ('c0000000-0000-4000-8000-000000000003', tests.fern(), tests.alice(), tests.alice(),
  'Evening tablet', '1 tablet', current_date);
insert into public.schedules (medicine_id, time_of_day)
values ('c0000000-0000-4000-8000-000000000003', '20:00');
update public.doses set status = 'taken', acted_at = now(), acted_by = tests.alice()
where id = tests.pending_dose();

select tests.anon();
select throws_ok('select public.delete_account()', '42501', null, 'a visitor cannot call it');

select tests.logout();
select set_config('role', 'authenticated', true);
select throws_ok('select public.delete_account()', '42501', 'not signed in',
  'nor can a request without a user');

select tests.login(tests.alice());
select throws_ok('delete from auth.users', '42501', null,
  'users cannot delete accounts directly');
select lives_ok('select public.delete_account()', 'a user can delete their account');

select tests.logout();
select is_empty('select 1 from auth.users where id = tests.alice()', 'sign-in removed');
select is_empty('select 1 from public.profiles where id = tests.alice()', 'profile removed');
select is_empty('select 1 from public.group_members where user_id = tests.alice()',
  'memberships removed');
select is_empty('select 1 from public.medicines where for_user_id = tests.alice()',
  'their medicines removed');
select is_empty('select 1 from public.doses where for_user_id = tests.alice()',
  'their doses removed');
select results_eq('select added_by from public.medicines where id = tests.fern_med()',
  'values (null::uuid)', 'a medicine they added for someone else stays');
select results_eq('select status, acted_by from public.doses where id = tests.pending_dose()',
  $$values ('taken', null::uuid)$$, 'so does the record they made');
select results_eq('select user_id, role from public.group_members where group_id = tests.fern()',
  $$values (tests.bob(), 'admin')$$, 'the other member stays and becomes admin');
select results_eq('select count(*) from auth.users where id in (tests.bob(), tests.carol(), tests.dave())',
  'values (3::bigint)', 'no other account is touched');

-- Their token stays valid until it expires.
select tests.login(tests.alice());
select lives_ok('select public.delete_account()', 'a repeat succeeds');
select is_empty('select 1 from public.groups', 'the old token reads no group');
select throws_ok(
  $$insert into public.profiles (id, display_name, timezone) values (tests.alice(), 'Back', 'UTC')$$,
  '23503', null, 'and cannot recreate the profile');

select tests.login(tests.carol());
select lives_ok('select public.delete_account()', 'the only member of a group can delete theirs');
select tests.logout();
select is_empty('select 1 from public.groups where id = tests.oak()', 'and the group goes');

select * from finish();
rollback;
