-- Quantity left, expiry, the photo's name, and what a taken dose takes out of the quantity.
begin;
\ir fixtures.psql

-- A caller who has just loaded the dose.
create function tests.mark(p_dose uuid, p_status text) returns public.doses language sql as $$
  select public.set_dose_status(p_dose, p_status,
    (select revision from public.doses where id = p_dose));
$$;
create function tests.stock() returns numeric language sql as $$
  select quantity from public.medicines where id = tests.fern_med()
$$;
create function tests.key(p_char text) returns text language sql immutable as $$
  select 'medicines/' || tests.fern_med() || '/' || repeat(p_char, 32) || '.jpg'
$$;

select plan(79);

-- Whatever a developer's database already has waiting must not disturb the counts below.
delete from private.photo_purges;

-- How much a dose is.
select results_eq($$
  select t, private.dose_amount(t) from unnest(array[
    '1 tablet', '2 tablets', '5 drops', '2.5 ml', '1/2 tablet', '3/4', '10 units', '2tablets',
    '500 mg', '0.5 g', '250mg', '100 IU', 'one tablet', 'a spoon', '0 tablets', '', '1.5',
    '60000 IU', '12345/2', '2.555 ml'
  ]) as t
$$, $$ values
  ('1 tablet', 1::numeric), ('2 tablets', 2), ('5 drops', 5), ('2.5 ml', 2.5), ('1/2 tablet', 0.5),
  ('3/4', 0.75), ('10 units', 10), ('2tablets', 2),
  ('500 mg', 1), ('0.5 g', 1), ('250mg', 1), ('100 IU', 1),
  ('one tablet', 1), ('a spoon', 1), ('0 tablets', 1), ('', 1), ('1.5', 1.5),
  ('60000 IU', 1), ('12345/2', 1), ('2.555 ml', 1)
$$, 'a dose is the number it starts with, or 1, never a piece of a longer number');

-- Setting the stock.
select tests.login(tests.alice());
select is(tests.stock(), null, 'no quantity until one is entered');
select lives_ok($$select public.set_medicine_stock(tests.fern_med(), 10, current_date + 30)$$,
  'a member of the group sets quantity and expiry');
select results_eq($$select quantity, expiry_date from public.medicines where id = tests.fern_med()$$,
  $$values (10::numeric, current_date + 30)$$, 'both are saved');
select lives_ok($$select public.set_medicine_stock(tests.fern_med(), 7.255, null)$$, 'clearing the expiry');
select results_eq($$select quantity, expiry_date from public.medicines where id = tests.fern_med()$$,
  $$values (7.26::numeric, null::date)$$, 'saved with two decimals, expiry cleared');
select throws_ok($$select public.set_medicine_stock(tests.fern_med(), -1, null)$$,
  '22023', null, 'a negative quantity is refused');
select throws_ok($$select public.set_medicine_stock(tests.fern_med(), 100000, null)$$,
  '22023', null, 'so is an absurd one');
select throws_ok($$select public.set_medicine_stock(tests.oak_med(), 5, null)$$,
  'PT404', null, 'outside the medicine''s group nothing is found');
select throws_ok($$update public.medicines set quantity = 5 where id = tests.fern_med()$$,
  '42501', null, 'the quantity cannot be written directly');
select throws_ok($$update public.medicines set photo_key = 'x' where id = tests.fern_med()$$,
  '42501', null, 'nor the photo');
select tests.login(tests.carol());
select is((select count(*)::int from public.medicines where id = tests.fern_med()), 0,
  'an outsider cannot see the medicine or its stock');
select tests.anon();
select throws_ok($$select public.set_medicine_stock(tests.fern_med(), 5, null)$$,
  '42501', null, 'a visitor cannot set stock');
select tests.logout();

-- Without a quantity nothing is counted.
update public.medicines set quantity = null where id = tests.fern_med();
select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'a dose is taken with no quantity set');
select results_eq($$select quantity_used from public.doses where id = tests.pending_dose()$$,
  $$values (null::numeric)$$, 'nothing was counted');
select lives_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'and undone');

-- Taking and undoing.
select tests.logout();
update public.medicines set quantity = 10 where id = tests.fern_med();
select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'taking a dose');
select is(tests.stock(), 9::numeric, 'takes one tablet out');
select results_eq($$select quantity_used from public.doses where id = tests.pending_dose()$$,
  $$values (1::numeric)$$, 'and records how much');
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'a repeated Taken');
select is(tests.stock(), 9::numeric, 'takes nothing more');
select lives_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'undo');
select is(tests.stock(), 10::numeric, 'puts it back');
select results_eq($$select quantity_used from public.doses where id = tests.pending_dose()$$,
  $$values (null::numeric)$$, 'and clears the record');
select lives_ok($$select tests.mark(tests.pending_dose(), 'skipped')$$, 'skipping');
select is(tests.stock(), 10::numeric, 'takes nothing');
select lives_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'undoing the skip');
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'then taking it');
select is(tests.stock(), 9::numeric, 'takes one out');

-- Two tablets per dose, and the dose changing afterwards.
select tests.logout();
update public.medicines set dose_text = '2 tablets', quantity = 10 where id = tests.fern_med();
update public.doses set status = 'pending', acted_at = null, acted_by = null, quantity_used = null
where id = tests.pending_dose();
select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'taking a two tablet dose');
select is(tests.stock(), 8::numeric, 'takes two out');
select tests.logout();
update public.medicines set dose_text = '5 tablets' where id = tests.fern_med();
select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'undone after the dose text changed');
select is(tests.stock(), 10::numeric, 'puts back what was taken then');

-- Someone else records it; the owner corrects it to skipped.
select tests.logout();
update public.medicines set dose_text = '1 tablet', quantity = 4 where id = tests.fern_med();
select tests.login(tests.alice());
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'another member records the dose');
select is(tests.stock(), 3::numeric, 'it counts for the owner''s medicine');
select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.pending_dose(), 'skipped')$$, 'the owner corrects it to skipped');
select is(tests.stock(), 4::numeric, 'which puts it back');

-- Never below zero, and undo gives back only what came out.
select tests.logout();
update public.medicines set dose_text = '3 tablets', quantity = 1 where id = tests.fern_med();
update public.doses set status = 'pending', acted_at = null, acted_by = null, quantity_used = null
where id = tests.pending_dose();
select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.pending_dose(), 'taken')$$, 'taking more than is left');
select is(tests.stock(), 0::numeric, 'leaves none, not less');
select lives_ok($$select tests.mark(tests.pending_dose(), 'pending')$$, 'undo');
select is(tests.stock(), 1::numeric, 'gives back only the one that came out');

-- A missed dose counts when it is taken late.
select tests.logout();
update public.medicines set dose_text = '1 tablet', quantity = 5 where id = tests.fern_med();
select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.missed_dose(), 'taken')$$, 'a missed dose is taken late');
select is(tests.stock(), 4::numeric, 'and counted');

-- Editing one field leaves the other as it is, and a new count voids old refunds.
select tests.login(tests.alice());
select lives_ok($$select public.set_medicine_stock(tests.fern_med(), 99, current_date + 90, false, true)$$,
  'only the expiry is set');
select results_eq($$select quantity, expiry_date from public.medicines where id = tests.fern_med()$$,
  $$values (4::numeric, current_date + 90)$$, 'the quantity kept the dose taken meanwhile');
select lives_ok($$select public.set_medicine_stock(tests.fern_med(), 30, null, true, false)$$,
  'only the quantity is set');
select results_eq($$select quantity, expiry_date from public.medicines where id = tests.fern_med()$$,
  $$values (30::numeric, current_date + 90)$$, 'the expiry stays');
select is((select quantity_used from public.doses where id = tests.missed_dose()), null,
  'doses recorded before the new count no longer give anything back');
select tests.login(tests.bob());
select lives_ok($$select tests.mark(tests.missed_dose(), 'pending')$$, 'that dose is corrected');
select is(tests.stock(), 30::numeric, 'and the new count is not raised');

-- The photo. Only the Edge Function names a file; it acts for the signed-in person.
select tests.login(tests.alice());
select throws_ok($$select public.set_medicine_photo(tests.fern_med(), tests.key('a'), tests.alice())$$,
  '42501', null, 'the app cannot choose a medicine''s file, not even for its own medicine');
select throws_ok($$select public.reserve_photo_upload(tests.key('a'))$$,
  '42501', null, 'nor add to the queue of files');
select tests.logout();
select throws_ok($$select public.set_medicine_photo(tests.fern_med(), 'medicines/' || tests.oak_med() || '/' || repeat('a', 32) || '.jpg', tests.alice())$$,
  '22023', null, 'a photo under another medicine''s folder is refused');
select throws_ok($$select public.set_medicine_photo(tests.fern_med(), 'x.jpg', tests.alice())$$,
  '22023', null, 'a name of the wrong shape is refused');
select throws_ok($$update public.medicines set photo_key = 'medicines/x.jpg' where id = tests.fern_med()$$,
  '23514', null, 'also by the table''s own check');
select lives_ok($$select public.set_medicine_photo(tests.fern_med(), tests.key('a'), tests.alice())$$,
  'a member''s upload is recorded');
select throws_ok($$select public.set_medicine_photo(tests.fern_med(), tests.key('b'), tests.carol())$$,
  'PT404', null, 'not for someone outside the group');

select is((select count(*)::int from private.photo_purges), 0, 'nothing waits to be deleted yet');
select public.set_medicine_photo(tests.fern_med(), tests.key('b'), tests.alice());
select results_eq($$select photo_key from private.photo_purges$$, $$values (tests.key('a'))$$,
  'replacing a photo queues the old file');
select public.set_medicine_photo(tests.fern_med(), null, tests.alice());
select is((select count(*)::int from private.photo_purges), 2, 'removing one queues that file too');

select public.reserve_photo_upload(tests.key('c'));
select ok((select claimed_until > now() + interval '59 minutes' from private.photo_purges where photo_key = tests.key('c')),
  'a file being uploaded is swept only if still unrecorded an hour later');
select public.set_medicine_photo(tests.fern_med(), tests.key('c'), tests.alice());
select is((select count(*)::int from private.photo_purges where photo_key = tests.key('c')), 0,
  'once recorded it is no longer waiting');
delete from public.medicines where id = tests.fern_med();
select is((select count(*)::int from private.photo_purges where photo_key = tests.key('c')), 1,
  'deleting a medicine queues its photo');

-- The queue.
select tests.login(tests.alice());
select throws_ok($$select * from public.claim_photo_purges(10)$$, '42501', null,
  'the app cannot read the queue');
select tests.logout();
set local role service_role;
select is(
  (select count(*)::int from unnest(string_to_array(
    set_config('tests.ids', (select string_agg(id::text, ',') from public.claim_photo_purges(10)), true), ','))),
  3, 'the function claims everything waiting');
select is((select count(*)::int from public.claim_photo_purges(10)), 0, 'a claimed file is not handed out again at once');
select lives_ok($$select public.finish_photo_purges(string_to_array(current_setting('tests.ids'), ',')::bigint[])$$, 'finished');
reset role;
select is((select count(*)::int from private.photo_purges), 0, 'finished files leave the queue');
select ok(exists (select 1 from cron.job where jobname = 'photo-purge'), 'a job clears the queue');
select lives_ok($$select private.purge_photos()$$, 'it does nothing, quietly, until the function is set up');

-- A file that could not be deleted is kept and tried again later, not forgotten.
insert into private.photo_purges (photo_key, attempts, claimed_until)
values (tests.key('e'), 9, now() - interval '1 minute');
set local role service_role;
select is((select count(*)::int from public.claim_photo_purges(10)), 1, 'a file that failed many times is still handed out');
reset role;
select is((select count(*)::int from private.photo_purges where photo_key = tests.key('e')), 1, 'and is still recorded');

-- Whatever the queue says, a file a medicine points at is not handed out.
update public.medicines set photo_key = 'medicines/' || id || '/' || repeat('f', 32) || '.jpg' where id = tests.oak_med();
insert into private.photo_purges (photo_key)
select photo_key from public.medicines where id = tests.oak_med();
select is((select count(*)::int from public.claim_photo_purges(10) c join public.medicines m on m.photo_key = c.photo_key), 0,
  'a file in use is never claimed');
select is((select count(*)::int from private.photo_purges p join public.medicines m on m.photo_key = p.photo_key), 0,
  'and leaves the queue');

-- What the schedule sends to the function carries the action, or the function answers 400.
-- (A developer's own secrets are set aside; the transaction is rolled back.)
delete from vault.secrets where name in ('photo_function_url', 'photo_function_secret');
select vault.create_secret('http://example.test/functions/v1/medicine-photo', 'photo_function_url');
select vault.create_secret('a-test-secret-that-is-long-enough-0123', 'photo_function_secret');
update private.photo_purges set claimed_until = now() - interval '1 minute';
select private.purge_photos();
select is((select headers->>'x-action' from net.http_request_queue order by id desc limit 1), 'purge',
  'the scheduled request names the purge action');

-- The bucket the files are in: private, small JPEGs only, and closed to the app.
select results_eq($$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'medicine-photos'$$,
  $$values (false, 1048576::bigint, array['image/jpeg'])$$, 'the photo bucket is private, 1 MB, JPEG only');
insert into storage.objects (bucket_id, name) values ('medicine-photos', 'medicines/x/y.jpg');
select tests.login(tests.alice());
select is((select count(*)::int from storage.objects where bucket_id = 'medicine-photos'), 0,
  'a signed-in person cannot see the files directly');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('medicine-photos', 'medicines/x/z.jpg')$$,
  '42501', null, 'nor add one');
select tests.anon();
select is((select count(*)::int from storage.objects where bucket_id = 'medicine-photos'), 0,
  'a visitor sees nothing either');
select tests.logout();

select * from finish();
rollback;
