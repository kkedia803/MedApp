-- One medicine, many groups: who may see and who may edit, and every way in must agree.
--
-- Bob owns the medicine. Alice may edit it. Dave is in the same group and may only view.
-- Carol is in another group. Later Bob joins that group too.
begin;
\ir fixtures.psql
select plan(174);

-- Helpers. Each acts as whoever is signed in.
create function tests.meds() returns setof text language sql as
  $$ select name from public.medicines where for_user_id = tests.bob() order by name $$;
create function tests.sees(p_med uuid) returns boolean language sql as
  $$ select exists (select 1 from public.medicines where id = p_med) $$;
create function tests.mark(p_dose uuid, p_status text) returns text language sql as
  $$ select (public.set_dose_status(p_dose, p_status,
       coalesce((select revision from public.doses where id = p_dose), 0))).status $$;
create function tests.sched(p_time text) returns jsonb language sql immutable as
  $$ select jsonb_build_array(jsonb_build_object('id', null, 'time_of_day', p_time, 'days_of_week', '[]'::jsonb)) $$;
-- The new app sends no group; an older one names the group it shows.
create function tests.add(p_id uuid, p_group uuid, p_for uuid, p_name text) returns void language sql as
  $$ select public.add_medicine(p_id, p_group, p_for, p_name, '1 tablet', current_date,
       tests.sched('08:00'), p_repeat_kind => 'weekly') $$;
create function tests.home(p_med uuid) returns uuid language sql security definer set search_path = '' as
  $$ select group_id from public.medicines where id = p_med $$;
create function tests.dose_homes(p_med uuid) returns setof uuid language sql security definer set search_path = '' as
  $$ select distinct group_id from public.doses where medicine_id = p_med $$;
create function tests.id(p_n int) returns uuid language sql immutable as
  $$ select ('c6000000-0000-4000-8000-0000000000' || lpad(p_n::text, 2, '0'))::uuid $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- Dave joins Fern, and was never given "can edit".
insert into public.group_members (group_id, user_id, shares_medicines) values (tests.fern(), tests.dave(), true);
insert into public.repeat_times (medicine_id, time_of_day) values (tests.fern_med(), '22:00');
insert into public.push_tokens (token, user_id) values ('test-token-dave', tests.dave());
update public.medicines set quantity = 10 where id = tests.fern_med();
delete from public.doses where id not in (tests.pending_dose(), tests.missed_dose(), tests.oak_dose());
-- The fixtures' nudge is old enough for another to be sent.
update public.nudges set created_at = now() - interval '1 hour';

---------------------------------------------------------------------------
-- Who sees what
---------------------------------------------------------------------------
select tests.login(tests.bob());
select ok(tests.sees(tests.fern_med()), 'the owner sees their medicine');
select tests.login(tests.alice());
select ok(tests.sees(tests.fern_med()), 'so does the editor');
select tests.login(tests.dave());
select ok(tests.sees(tests.fern_med()), 'and someone who may only view');
select is((select count(*)::int from public.doses where for_user_id = tests.bob()), 2, 'viewer: reads doses');
select is((select count(*)::int from public.schedules where medicine_id = tests.fern_med()), 1, 'viewer: reads schedules');
select is((select count(*)::int from public.repeat_times where medicine_id = tests.fern_med()), 1, 'viewer: reads repeat times');
select is((select count(*)::int from public.nudges), 1, 'viewer: reads nudges');
select tests.login(tests.carol());
select ok(not tests.sees(tests.fern_med()), 'outsider: no medicine');
select is_empty($$select 1 from public.doses where for_user_id = tests.bob()
  union all select 1 from public.schedules where medicine_id = tests.fern_med()
  union all select 1 from public.repeat_times where medicine_id = tests.fern_med()
  union all select 1 from public.nudges$$, 'outsider: no doses, times or nudges');
select tests.anon();
select throws_ok('select 1 from public.care_permissions', '42501', null, 'anon: no permissions table');
select throws_ok($$select public.set_care_permission(tests.bob(), true)$$, '42501', null, 'anon: cannot set a permission');
select throws_ok($$select public.set_group_sharing(tests.fern(), true)$$, '42501', null, 'anon: cannot set sharing');

---------------------------------------------------------------------------
-- A viewer is refused everywhere, with codes installed apps treat as final
---------------------------------------------------------------------------
select tests.login(tests.dave());
select throws_ok($$select tests.mark(tests.pending_dose(), 'taken')$$,
  'PT409', 'you can view but not edit', 'viewer cannot mark taken');
select throws_ok($$select tests.mark(tests.pending_dose(), 'skipped')$$, 'PT409', null, 'nor skip');
select throws_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'PT409', null,
  'nor repeat the status it has');
select throws_ok($$select public.set_dose_status(tests.pending_dose(), 'taken', 0, now())$$, 'PT409', null,
  'nor send a queued tap');
select throws_ok($$select public.record_as_needed_dose(gen_random_uuid(), tests.fern_med())$$,
  'PT409', 'you can view but not edit', 'viewer cannot record a dose when needed');
select throws_ok($$select public.set_medicine_stock(tests.fern_med(), 99, null)$$, 'PT404', null,
  'viewer cannot set stock or expiry');
select throws_ok($$select public.update_medicine(tests.fern_med(), 'Hacked', '1', current_date, tests.sched('09:00'),
  p_repeat_kind => 'weekly')$$, 'PT426', null, 'viewer cannot save changes (1.4.0 and later)');
select throws_ok($$select public.update_medicine(tests.fern_med(), 'Hacked', '1', current_date, tests.sched('09:00'))$$,
  'PT426', null, 'nor with the 1.2.0 call');
select throws_ok($$select tests.add(tests.id(1), null, tests.bob(), 'By viewer')$$, 'PT409', null,
  'viewer cannot add for the owner (new app)');
select throws_ok($$select tests.add(tests.id(1), tests.fern(), tests.bob(), 'By viewer')$$, 'PT426', null,
  'nor from an older app');
select throws_ok($$insert into public.medicines (group_id, for_user_id, name, dose_text, start_date)
  values (tests.fern(), tests.bob(), 'x', 'x', current_date)$$, '42501', null, 'nor by writing the row');
select throws_ok($$insert into public.medicines (for_user_id, name, dose_text, start_date)
  values (tests.bob(), 'x', 'x', current_date)$$, '42501', null, 'nor without a group');
select is_empty($$update public.medicines set active = false where id = tests.fern_med() returning 1$$,
  'viewer cannot stop it');
select is_empty($$update public.medicines set name = 'x', notes = 'x' where id = tests.fern_med() returning 1$$,
  'viewer cannot edit the row');
select throws_ok($$insert into public.schedules (medicine_id, time_of_day) values (tests.fern_med(), '10:00')$$,
  '42501', null, 'viewer cannot add a time');
select is_empty($$update public.schedules set time_of_day = '10:00' where medicine_id = tests.fern_med() returning 1$$,
  'viewer cannot change a time');
select is_empty($$delete from public.schedules where medicine_id = tests.fern_med() returning 1$$,
  'viewer cannot remove a time');
select throws_ok($$insert into public.repeat_times (medicine_id, time_of_day) values (tests.fern_med(), '10:00')$$,
  '42501', null, 'viewer cannot add a repeat time');
select is_empty($$update public.repeat_times set time_of_day = '10:00' where medicine_id = tests.fern_med() returning 1$$,
  'viewer cannot change a repeat time');
select is_empty($$delete from public.repeat_times where medicine_id = tests.fern_med() returning 1$$,
  'viewer cannot remove a repeat time');
select lives_ok($$select private.regenerate_doses(tests.fern_med())$$, 'viewer asking for doses');
select lives_ok($$insert into public.nudges (dose_id, to_user_id, channel)
  values (tests.pending_dose(), tests.bob(), 'whatsapp')$$, 'viewer can record a WhatsApp nudge');
select is((select result from public.send_nudge(tests.pending_dose())), 'sent', 'viewer can send a reminder');
select tests.logout();
select results_eq($$select status, revision from public.doses where id = tests.pending_dose()$$,
  $$values ('pending', 0)$$, 'the dose is as it was');
select results_eq($$select name, active, quantity from public.medicines where id = tests.fern_med()$$,
  $$values ('Morning tablet', true, 10::numeric)$$, 'so is the medicine');
select throws_ok($$select public.set_medicine_photo(tests.fern_med(), null, tests.dave())$$,
  'PT404', null, 'the photo function cannot record a viewer''s photo');
select lives_ok($$select public.set_medicine_photo(tests.fern_med(), null, tests.alice())$$,
  'but an editor''s');
select throws_ok($$select public.set_medicine_photo(tests.fern_med(), null, tests.carol())$$,
  'PT404', null, 'nor an outsider''s');
select throws_ok($$select public.set_medicine_photo(tests.fern_med(), null, null)$$,
  'PT404', null, 'nor nobody''s');

---------------------------------------------------------------------------
-- An outsider cannot tell a medicine exists
---------------------------------------------------------------------------
select tests.login(tests.carol());
select throws_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'PT404', null, 'outsider: dose not found');
select throws_ok($$select public.record_as_needed_dose(gen_random_uuid(), tests.fern_med())$$, 'PT404', null,
  'outsider: medicine not found');
select throws_ok($$select public.update_medicine(tests.fern_med(), 'x', '1', current_date, tests.sched('09:00'),
  p_repeat_kind => 'weekly')$$, 'PT404', null, 'outsider: save finds nothing');
select throws_ok($$select * from public.send_nudge(tests.pending_dose())$$, 'PT404', null, 'outsider: no nudge');
select throws_ok($$select tests.add(tests.id(1), null, tests.bob(), 'x')$$, '23503', null,
  'outsider cannot add for someone who shares no group');
select throws_ok($$select tests.add(tests.fern_med(), null, tests.carol(), 'x')$$, 'PT409', null,
  'outsider cannot reuse a medicine''s id');

---------------------------------------------------------------------------
-- Only the owner decides
---------------------------------------------------------------------------
select tests.login(tests.dave());
select throws_ok($$insert into public.care_permissions values (tests.bob(), tests.dave(), true)$$,
  '42501', null, 'permission cannot be written directly');
select throws_ok($$update public.care_permissions set can_edit = true$$, '42501', null, 'nor changed');
select throws_ok($$delete from public.care_permissions$$, '42501', null, 'nor deleted');
select throws_ok($$update public.group_members set shares_medicines = true$$, '42501', null,
  'the sharing switch cannot be written directly');
select throws_ok($$select public.set_care_permission(tests.dave(), true)$$, '22023', null, 'not about yourself');
select throws_ok($$select public.set_care_permission(null, true)$$, '22023', null, 'a person is needed');
select throws_ok($$select public.set_care_permission(tests.bob(), null)$$, '22023', null, 'and a choice');
select throws_ok($$select public.set_care_permission(tests.carol(), true)$$, 'PT404', null,
  'only for someone you share a group with');
select lives_ok($$select public.set_care_permission(tests.bob(), true)$$, 'dave lets bob edit dave''s own');
select throws_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'PT409', null,
  'which gives dave nothing over bob');
select tests.login(tests.alice());
select lives_ok($$select public.set_care_permission(tests.dave(), true)$$, 'an admin decides only for themselves');
select tests.login(tests.dave());
select throws_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'PT409', null,
  'so the admin cannot grant over another''s medicines');
select is_empty($$select 1 from public.care_permissions where owner_id = tests.bob() and editor_id = tests.alice()$$,
  'a third person cannot read a permission');
select tests.login(tests.bob());
select lives_ok($$select public.set_care_permission(tests.dave(), true)$$, 'the owner allows editing');
select tests.login(tests.dave());
select is(tests.mark(tests.pending_dose(), 'taken'), 'taken', 'now dave records the dose');
select is((select quantity from public.medicines where id = tests.fern_med()), 9::numeric, 'and stock follows');
select tests.login(tests.bob());
select lives_ok($$select public.set_care_permission(tests.dave(), false)$$, 'and takes it back');
select results_eq($$select can_edit from public.care_permissions where owner_id = tests.bob() and editor_id = tests.dave()$$,
  'values (false)', '"no" is kept as a row, so that it can be published');
select tests.login(tests.dave());
select throws_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'PT409', null,
  'dave can no longer undo even their own record');
select tests.login(tests.bob());
select is(tests.mark(tests.pending_dose(), 'pending'), 'pending', 'the owner corrects it');

---------------------------------------------------------------------------
-- Probing
---------------------------------------------------------------------------
select tests.login(tests.carol());
select throws_ok($$select private.user_can_view(tests.alice(), tests.bob(), tests.fern())$$, '42501', null,
  'nobody can ask what another person may see');
select throws_ok($$select private.user_can_edit(tests.alice(), tests.bob(), tests.fern())$$, '42501', null,
  'or edit');
select throws_ok($$select private.rehome(tests.bob())$$, '42501', null, 'or move their medicines');
select is(private.home_for(tests.bob()), null, 'no home is offered for a stranger');
select ok(not private.can_view(tests.bob(), tests.fern()), 'can_view says no to a stranger');

---------------------------------------------------------------------------
-- Two groups. Bob joins Oak, where Carol is, and has not answered yet.
---------------------------------------------------------------------------
select tests.logout();
insert into public.group_members (group_id, user_id) values (tests.oak(), tests.bob());
select tests.login(tests.carol());
select ok(not tests.sees(tests.fern_med()), 'not answered: a new group sees nothing from elsewhere');
select is_empty($$select 1 from public.doses where for_user_id = tests.bob()
  union all select 1 from public.nudges$$, 'no doses or nudges either');
select throws_ok($$select public.set_care_permission(tests.bob(), true); select tests.mark(tests.pending_dose(), 'taken')$$,
  'PT404', null, 'and nothing to record');

-- Older app, adding "in Oak".
select tests.login(tests.bob());
select lives_ok($$select tests.add(tests.id(2), tests.oak(), tests.bob(), 'Added in Oak')$$, 'bob adds one in Oak');
select tests.login(tests.carol());
select results_eq('select tests.meds()', $$values ('Added in Oak')$$, 'Oak sees that one only');
select tests.login(tests.alice());
select results_eq('select tests.meds()', $$values ('Added in Oak'), ('Morning tablet')$$,
  'Fern, shown all, sees both');

-- A new-app add goes to a group that is shown everything.
select tests.login(tests.bob());
select lives_ok($$select tests.add(tests.id(3), null, tests.bob(), 'New in app')$$, 'bob adds in the new app');
select is(tests.home(tests.id(3)), tests.fern(), 'its home is the group he shows medicines to');
select tests.login(tests.carol());
select ok(not tests.sees(tests.id(3)), 'so Oak does not see it');

-- Carol cannot be given edit over what she cannot see.
select tests.login(tests.bob());
select lives_ok($$select public.set_care_permission(tests.carol(), true)$$, 'bob lets carol edit');
select tests.login(tests.carol());
select throws_ok($$select public.set_medicine_stock(tests.fern_med(), 1, null)$$, 'PT404', null,
  'still nothing on a hidden medicine');
select throws_ok($$select public.update_medicine(tests.fern_med(), 'x', '1', current_date, tests.sched('09:00'),
  p_repeat_kind => 'weekly')$$, 'PT404', null, 'nor a save');
select lives_ok($$select public.set_medicine_stock(tests.id(2), 5, null)$$, 'but on the one she sees');
select throws_ok($$insert into public.medicines (group_id, for_user_id, name, dose_text, start_date)
  values (tests.fern(), tests.bob(), 'x', 'x', current_date)$$, '42501', null,
  'an editor cannot choose a home group they are not in');
select lives_ok($$select tests.add(tests.id(4), null, tests.bob(), 'By carol')$$, 'carol adds for bob');
select is(tests.home(tests.id(4)), tests.oak(), 'in the group they share');

---------------------------------------------------------------------------
-- The switch
---------------------------------------------------------------------------
select tests.login(tests.carol());
select throws_ok($$select public.set_group_sharing(tests.fern(), true)$$, 'PT404', null,
  'only your own switch in your own groups');
select throws_ok($$select public.set_group_sharing(tests.oak(), null)$$, '22023', null, 'a choice is needed');

select tests.login(tests.bob());
select lives_ok($$select public.set_group_sharing(tests.oak(), true)$$, 'bob shows Oak');
select tests.login(tests.carol());
select ok(tests.sees(tests.fern_med()) and tests.sees(tests.id(3)), 'Oak sees everything now');
select is(tests.mark(tests.pending_dose(), 'skipped'), 'skipped', 'and the editor there records it');
select is(tests.home(tests.fern_med()), tests.fern(), 'the home group does not move');

-- Fern switched off: everything homed there moves to a shown group.
select tests.login(tests.bob());
select lives_ok($$select public.set_group_sharing(tests.fern(), false)$$, 'bob stops showing Fern');
select is(tests.home(tests.fern_med()), tests.oak(), 'the home moves to the group still shown');
select results_eq($$select tests.dose_homes(tests.fern_med())$$, 'values (tests.oak())', 'its doses with it');
select tests.login(tests.alice());
select is_empty('select tests.meds()', 'Fern sees none of them');
select is_empty($$select 1 from public.doses where for_user_id = tests.bob()
  union all select 1 from public.nudges$$, 'no doses or nudges');
select throws_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'PT404', null,
  'and "can edit" means nothing while hidden');
select throws_ok($$select tests.add(tests.id(5), null, tests.bob(), 'x')$$, 'PT409', null,
  'nor can the editor add');
select throws_ok($$select tests.add(tests.id(5), tests.fern(), tests.bob(), 'x')$$, 'PT426', null,
  'nor from an older app');

-- Off everywhere: the owner keeps them all.
select tests.login(tests.bob());
select lives_ok($$select public.set_group_sharing(tests.oak(), false)$$, 'bob shows nobody');
select is((select count(*)::int from public.medicines where for_user_id = tests.bob()), 4, 'the owner keeps all');
select tests.login(tests.carol());
select is_empty('select tests.meds()', 'Oak sees none');
select tests.login(tests.bob());
select lives_ok($$select tests.add(tests.id(6), null, tests.bob(), 'Private')$$, 'adding while showing nobody');
select is(tests.home(tests.id(6)), null, 'it has no home');

-- A home is only ever taken where the answer is yes.
select lives_ok($$select public.set_group_sharing(tests.fern(), true)$$, 'bob shows Fern again');
select is(tests.home(tests.id(6)), tests.fern(), 'the homeless one moves there');
select is(tests.home(tests.fern_med()), tests.fern(), 'and those homed in a switched-off group');
select tests.logout();
update public.group_members set shares_medicines = null where user_id = tests.bob() and group_id = tests.fern();
update public.group_members set shares_medicines = null where user_id = tests.bob() and group_id = tests.oak();
select tests.login(tests.bob());
select lives_ok($$select public.set_group_sharing(tests.oak(), true)$$, 'yes to Oak while Fern is unanswered');
select is(tests.home(tests.fern_med()), tests.fern(), 'a medicine stays where an unanswered group sees it');
select tests.login(tests.alice());
select ok(tests.sees(tests.fern_med()), 'so Fern does not lose sight of it');
select tests.login(tests.bob());
select lives_ok($$select public.set_group_sharing(tests.oak(), false)$$, 'no to Oak');
select tests.logout();
update public.medicines set group_id = null where id = tests.id(6);
update public.group_members set shares_medicines = null where user_id = tests.bob();
select tests.login(tests.bob());
select lives_ok($$select public.set_group_sharing(tests.oak(), false)$$, 'no to Oak, Fern unanswered');
select is(tests.home(tests.id(6)), null, 'nothing is moved into an unanswered group');
select tests.login(tests.alice());
select ok(not tests.sees(tests.id(6)), 'so it stays unseen there');

---------------------------------------------------------------------------
-- No home at all: everything still works for the owner
---------------------------------------------------------------------------
select tests.login(tests.bob());
select lives_ok($$select public.update_medicine(tests.id(6), 'Private', '1 tablet', current_date,
  tests.sched('23:59'), p_repeat_kind => 'weekly')$$, 'the owner edits it');
select isnt_empty($$select 1 from public.doses where medicine_id = tests.id(6) and group_id is null$$,
  'doses are generated with no group');
select lives_ok($$select public.set_medicine_stock(tests.id(6), 8, null)$$, 'stock');
select tests.logout();
select lives_ok($$select public.set_medicine_photo(tests.id(6), 'medicines/' || tests.id(6) || '/' || repeat('a', 32) || '.jpg', tests.bob())$$,
  'and photo');
insert into public.doses (id, medicine_id, for_user_id, scheduled_at)
values (tests.id(60), tests.id(6), tests.bob(), now() - interval '5 minutes');
select tests.login(tests.bob());
select is(tests.mark(tests.id(60), 'taken'), 'taken', 'and records a dose');
select tests.logout();
select throws_ok($$insert into public.doses (medicine_id, for_user_id, scheduled_at)
  values (gen_random_uuid(), tests.bob(), now())$$, '23503', null, 'no dose without a medicine, group or not');
select throws_ok($$insert into public.doses (medicine_id, for_user_id, scheduled_at)
  values (tests.id(6), tests.carol(), now())$$, '23503', null, 'nor for another person');
select lives_ok($$delete from public.medicines where id = tests.id(6)$$, 'deleting it');
select is_empty($$select 1 from public.doses where medicine_id = tests.id(6)$$, 'takes its doses');
select isnt_empty($$select 1 from private.photo_purges where photo_key like '%' || tests.id(6) || '%'$$,
  'and queues its photo');

---------------------------------------------------------------------------
-- Creating a group, with and without taking in medicines that have none
---------------------------------------------------------------------------
select tests.login(tests.bob());
select tests.add(tests.id(7), null, tests.bob(), 'Loose');
select tests.add(tests.id(8), null, tests.bob(), 'Loose stopped');
select tests.logout();
update public.medicines set group_id = null where id in (tests.id(7), tests.id(8));
update public.medicines set active = false where id = tests.id(8);
select tests.login(tests.bob());
select lives_ok($$select public.create_group('Quiet')$$, 'an older app creates a group, for someone with others');
select is(tests.home(tests.id(7)), null, 'taking nothing in: it may be one they show to nobody');
-- Someone with no other group: erin, whose one medicine has none.
select tests.logout();
insert into public.profiles (id, display_name, timezone) values (tests.erin(), 'Erin Test', 'UTC');
insert into public.medicines (id, for_user_id, added_by, name, dose_text, start_date, active) values
  (tests.id(20), tests.erin(), tests.erin(), 'Loose', '1', current_date, true),
  (tests.id(21), tests.erin(), tests.erin(), 'Loose stopped', '1', current_date, false),
  (tests.id(22), tests.erin(), tests.erin(), 'Loose too', '1', current_date, true);
select tests.login(tests.erin());
select lives_ok($$select public.create_group('Quiet Erin', false)$$, 'the new app creates a group');
select is(tests.home(tests.id(20)), null, 'taking nothing in');
select public.leave_group((select id from public.groups where name = 'Quiet Erin'));
select lives_ok($$select public.create_group('Elm')$$, 'an older app creates one');
select is(tests.home(tests.id(20)), (select id from public.groups where name = 'Elm'), 'the loose medicines join it');
select is(tests.home(tests.id(21)), null, 'but not a stopped one');

---------------------------------------------------------------------------
-- Leaving and being removed
---------------------------------------------------------------------------
select tests.logout();
update public.group_members set shares_medicines = true where user_id = tests.bob() and group_id = tests.fern();
update public.group_members set shares_medicines = null where user_id = tests.bob() and group_id = tests.oak();
update public.medicines set group_id = tests.fern() where id in (tests.fern_med(), tests.id(3));
insert into public.care_permissions values (tests.bob(), tests.dave(), true)
on conflict (owner_id, editor_id) do update set can_edit = true;

select tests.login(tests.bob());
select lives_ok('select public.leave_group(tests.fern())', 'bob leaves Fern');
select is((select count(*)::int from public.medicines where id in (tests.fern_med(), tests.id(3))), 2,
  'keeping his medicines');
select isnt_empty($$select 1 from public.doses where medicine_id = tests.fern_med()$$, 'and their history');
select is(tests.home(tests.fern_med()), null, 'no home: Oak has not been asked');
select tests.login(tests.carol());
select ok(not tests.sees(tests.fern_med()), 'and Oak gains nothing');
select tests.login(tests.alice());
select is_empty('select tests.meds()', 'Fern sees nothing of his');
select tests.logout();
select is_empty($$select 1 from public.care_permissions
  where (owner_id, editor_id) in ((tests.bob(), tests.alice()), (tests.alice(), tests.bob()), (tests.bob(), tests.dave()))$$,
  'permissions between people with no group left are gone');
select isnt_empty($$select 1 from public.care_permissions where owner_id = tests.bob() and editor_id = tests.carol()$$,
  'those with a group left stay');

-- Meeting again restores nothing unasked.
insert into public.group_members (group_id, user_id, shares_medicines) values (tests.fern(), tests.bob(), true);
select tests.login(tests.alice());
select is_empty($$select 1 from public.care_permissions where owner_id = tests.bob() and editor_id = tests.alice()$$,
  'rejoining: no permission comes back');
select throws_ok($$select tests.add(tests.id(9), null, tests.bob(), 'x')$$, 'PT409', null,
  'so the former editor cannot add');

-- Admin removes: the same.
select lives_ok('select public.remove_member(tests.fern(), tests.bob())', 'the admin removes bob');
select tests.logout();
select is((select count(*)::int from public.medicines where for_user_id = tests.bob()), 6,
  'an admin destroys nobody''s records');

-- Two shared groups: leaving one keeps the permission.
insert into public.group_members (group_id, user_id) values (tests.fern(), tests.bob()), (tests.oak(), tests.alice());
insert into public.care_permissions values (tests.bob(), tests.alice(), true);
select tests.login(tests.bob());
select lives_ok('select public.leave_group(tests.fern())', 'leaving one of two shared groups');
select tests.logout();
select isnt_empty($$select 1 from public.care_permissions where owner_id = tests.bob() and editor_id = tests.alice()$$,
  'keeps "can edit"');
delete from public.group_members where group_id = tests.oak() and user_id = tests.alice();

---------------------------------------------------------------------------
-- Missed alerts
---------------------------------------------------------------------------
delete from private.push_outbox;
delete from private.dose_alerts;
delete from public.doses;
delete from public.push_tokens;
update public.group_members set shares_medicines = true where user_id = tests.bob();
insert into public.group_members (group_id, user_id, shares_medicines) values
  (tests.fern(), tests.bob(), true) on conflict do nothing;
-- Alice shares both groups with bob; dave only Fern; carol only Oak.
insert into public.group_members (group_id, user_id) values (tests.oak(), tests.alice());
update public.medicines set group_id = tests.fern() where id = tests.fern_med();

select tests.login(tests.alice());
select public.register_push_token('ExponentPushToken[alice-new]', 'en', 2);
select tests.login(tests.carol());
select public.register_push_token('ExponentPushToken[carol-old]', 'en');
select tests.login(tests.dave());
select public.register_push_token('ExponentPushToken[dave-old]');
select tests.logout();
insert into public.doses (id, medicine_id, for_user_id, scheduled_at, status)
values (tests.id(61), tests.fern_med(), tests.bob(), now() - interval '1 hour', 'missed');
select private.run_missed_doses();
select results_eq($$select token from private.push_outbox where kind = 'missed' order by token collate "C"$$,
  $$values ('ExponentPushToken[alice-new]'), ('ExponentPushToken[dave-old]')$$,
  'once each: a new phone for any shared group, an old phone only for a group it can list');
select tests.logout();
delete from private.push_outbox;
delete from private.dose_alerts;
update public.push_tokens set app_level = 2 where token = 'ExponentPushToken[carol-old]';
select private.run_missed_doses();
select results_eq($$select token from private.push_outbox order by token collate "C"$$,
  $$values ('ExponentPushToken[alice-new]'), ('ExponentPushToken[carol-old]'), ('ExponentPushToken[dave-old]')$$,
  'a new phone in another group hears too');
create temp table claimed as select * from public.claim_pushes(1000);
select is((select group_id from claimed where token = 'ExponentPushToken[carol-old]'), tests.oak(),
  'each is given a group they are in');
select is((select group_id from claimed where token = 'ExponentPushToken[dave-old]'), tests.fern(),
  'the home group where they can');
select is((select group_id from claimed where token = 'ExponentPushToken[alice-new]'), tests.fern(),
  'also for someone in both');

-- Switched off between queueing and sending.
delete from private.push_outbox;
delete from private.dose_alerts;
select private.run_missed_doses();
select tests.login(tests.bob());
select public.set_group_sharing(tests.fern(), false);
select tests.logout();
select results_eq($$select token from public.claim_pushes(1000) order by token collate "C"$$,
  $$values ('ExponentPushToken[alice-new]'), ('ExponentPushToken[carol-old]')$$,
  'whoever can no longer see is not told');

-- A medicine shown to nobody alerts nobody.
delete from private.push_outbox;
delete from private.dose_alerts;
select tests.login(tests.bob());
select public.set_group_sharing(tests.oak(), false);
select tests.logout();
select private.run_missed_doses();
select is_empty('select 1 from private.push_outbox where kind = ''missed''', 'nobody is shown it, nobody is told');

---------------------------------------------------------------------------
-- Device registration, as each app version calls it
---------------------------------------------------------------------------
select is((select app_level::int from public.push_tokens where token = 'ExponentPushToken[dave-old]'), 1,
  '1.2.0 (token only) is an old app');
select tests.login(tests.dave());
select lives_ok($$select public.register_push_token('ExponentPushToken[dave-old]', 'hi', 2)$$, 'it updates');
select is((select app_level::int from public.push_tokens where token = 'ExponentPushToken[dave-old]'), 2,
  'and says so');
select public.register_push_token('ExponentPushToken[dave-old]', 'hi');
select is((select app_level::int from public.push_tokens where token = 'ExponentPushToken[dave-old]'), 1,
  'an older app on the same phone is old again');
select public.register_push_token('ExponentPushToken[dave-old]', 'en', 99);
select is((select app_level::int from public.push_tokens where token = 'ExponentPushToken[dave-old]'), 2,
  'an unknown level is the newest known');

---------------------------------------------------------------------------
-- The older calls of an editor still work
---------------------------------------------------------------------------
select tests.logout();
update public.group_members set shares_medicines = true where user_id = tests.bob();
insert into public.group_members (group_id, user_id) values (tests.fern(), tests.bob()) on conflict do nothing;
update public.group_members set shares_medicines = true where user_id = tests.bob();
insert into public.care_permissions values (tests.bob(), tests.alice(), true)
on conflict (owner_id, editor_id) do update set can_edit = true;
select tests.login(tests.alice());
select lives_ok($$select public.add_medicine(tests.id(10), tests.fern(), tests.bob(), 'From 1.2.0', '1 tablet',
  current_date, tests.sched('07:00'))$$, '1.2.0 add');
select lives_ok($$select public.add_medicine(tests.id(10), tests.fern(), tests.bob(), 'From 1.2.0', '1 tablet',
  current_date, tests.sched('07:00'))$$, 'saved twice after a lost reply');
select tests.logout();
update public.medicines set group_id = tests.oak() where id = tests.id(10);
select tests.login(tests.alice());
select lives_ok($$select public.add_medicine(tests.id(10), tests.fern(), tests.bob(), 'From 1.2.0', '1 tablet',
  current_date, tests.sched('07:00'))$$, 'also once its home has moved');
select is((select count(*)::int from public.medicines where id = tests.id(10)), 1, 'still one medicine');
select lives_ok($$select public.update_medicine(tests.id(10), 'From 1.2.0', '2 tablets', current_date,
  tests.sched('07:00'))$$, '1.2.0 save');
select tests.logout();
update public.medicines set group_id = tests.fern() where id = tests.id(10);
insert into public.doses (id, medicine_id, for_user_id, scheduled_at)
values (tests.id(62), tests.id(10), tests.bob(), now());
select tests.login(tests.alice());
select is((public.set_dose_status(tests.id(62), 'taken', 0)).status, 'taken', '1.2.0 record');
select throws_ok($$select public.add_medicine(tests.id(11), tests.fern(), tests.carol(), 'x', '1', current_date,
  tests.sched('07:00'))$$, '23503', null, 'older app: the person has left the group');

---------------------------------------------------------------------------
-- Account deletion
---------------------------------------------------------------------------
select tests.logout();
update public.medicines set group_id = null where id = tests.id(7);
select tests.login(tests.alice());
select lives_ok('select public.delete_account()', 'an editor deletes their account');
select tests.logout();
select is_empty($$select 1 from public.care_permissions where tests.alice() in (owner_id, editor_id)$$,
  'their permissions go, on both sides');
select results_eq($$select added_by from public.medicines where id = tests.id(10)$$, 'values (null::uuid)',
  'what they added stays with its owner');
select results_eq($$select status, acted_by from public.doses where id = tests.id(62)$$,
  $$values ('taken', null::uuid)$$, 'and so does the record they made');
select tests.login(tests.bob());
select lives_ok('select public.delete_account()', 'an owner with homed and homeless medicines deletes theirs');
select tests.logout();
select is_empty($$select 1 from public.medicines where for_user_id = tests.bob()
  union all select 1 from public.doses where for_user_id = tests.bob()
  union all select 1 from public.group_members where user_id = tests.bob()
  union all select 1 from public.care_permissions where tests.bob() in (owner_id, editor_id)$$,
  'nothing of theirs is left');
select is_empty($$select 1 from public.doses d
  where not exists (select 1 from public.medicines m where m.id = d.medicine_id)$$, 'and no orphan dose');

select * from finish();
rollback;
