-- What Realtime sends. Row Level Security on these tables decides who receives it
-- (02_read_access).
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select set_eq(
  $$select schemaname || '.' || tablename from pg_publication_tables
    where pubname = 'supabase_realtime'$$,
  $$values ('public.doses'), ('public.medicines'), ('public.care_permissions')$$,
  'doses, medicines and permissions are published');

select results_eq(
  $$select pubinsert, pubupdate, pubdelete, pubtruncate from pg_publication
    where pubname = 'supabase_realtime'$$,
  $$values (true, true, false, false)$$,
  'deletes, which row level security cannot check, are not published');

select is_empty(
  $$select 1 from pg_publication_tables t
    join pg_class c on c.oid = format('%I.%I', t.schemaname, t.tablename)::regclass
    where t.pubname = 'supabase_realtime' and not c.relrowsecurity$$,
  'every published table has row level security');

select * from finish();
rollback;
