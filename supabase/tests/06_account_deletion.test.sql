-- Deleting an auth user removes their data and leaves other people's consistent.
begin;
\ir fixtures.psql
select plan(11);

update public.doses set status = 'taken', acted_at = now(), acted_by = tests.alice()
where id = tests.pending_dose();

-- Concurrency cannot be tested in one session: this only checks the lock is wired up.
select has_trigger('public', 'profiles', 'lock_groups_of_profile',
  'deleting an account locks its groups first');
-- A group alice created and then left.
insert into public.groups (id, name, created_by)
values ('b0000000-0000-4000-8000-000000000003', 'Elm family', tests.alice());
insert into public.group_members (group_id, user_id, role)
values ('b0000000-0000-4000-8000-000000000003', tests.dave(), 'admin');

select lives_ok('delete from auth.users where id = tests.alice()', 'an account can be deleted');
select is_empty('select 1 from public.profiles where id = tests.alice()', 'profile removed');
select is_empty('select 1 from public.push_tokens where user_id = tests.alice()', 'push tokens removed');
select results_eq('select added_by from public.medicines where id = tests.fern_med()',
  'values (null::uuid)', 'medicines they added for others stay');
select results_eq('select status, acted_by from public.doses where id = tests.pending_dose()',
  $$values ('taken', null::uuid)$$, 'dose history stays without their id');
select results_eq('select role from public.group_members where group_id = tests.fern()',
  $$values ('admin')$$, 'the group keeps an admin');
select results_eq($$select created_by from public.groups where name = 'Elm family'$$,
  'values (null::uuid)', 'a group they had left stays, without their id');

select lives_ok('delete from auth.users where id = tests.carol()', 'the only member can delete their account');
select is_empty('select 1 from public.groups where id = tests.oak()', 'their group goes');
select is_empty('select 1 from public.medicines where group_id = tests.oak()', 'with its medicines');

select * from finish();
rollback;
