-- The shape of access control, so a later migration cannot widen it unnoticed.
begin;
\ir fixtures.psql
select plan(8);

select is_empty($$
  select n.nspname, c.relname
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and c.relkind in ('r', 'p')
    and not c.relrowsecurity
$$, 'every table has row level security');

select is_empty($$
  select n.nspname, c.relname
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and (has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
      or has_any_column_privilege('anon', c.oid, 'select, insert, update, references'))
$$, 'anon has no privilege on any table');

select is_empty($$
  select p.oid::regprocedure
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')
$$, 'anon can execute no function');

select is_empty($$
  select p.oid::regprocedure
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.prosecdef
    and not coalesce(p.proconfig @> array['search_path=""'], false)
$$, 'every SECURITY DEFINER function has an empty search_path');

select results_eq($$
  select p.oid::regprocedure::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('authenticated', p.oid, 'execute')
  order by p.oid::regprocedure::text collate "C"
$$, $$ values
  ('add_medicine(uuid,uuid,uuid,text,text,date,jsonb,date,text,text,text,text,text,smallint)'),
  ('create_group(text,boolean)'),
  ('create_invite(uuid,integer,integer)'),
  ('delete_account()'),
  ('join_group(text)'),
  ('leave_group(uuid)'),
  ('preview_invite(text)'),
  ('private.can_access_dose(uuid)'),
  ('private.can_edit(uuid,uuid)'),
  ('private.can_edit_medicine(uuid)'),
  ('private.can_nudge(uuid,uuid)'),
  ('private.can_view(uuid,uuid)'),
  ('private.can_view_medicine(uuid)'),
  ('private.home_for(uuid)'),
  ('private.is_group_admin(uuid)'),
  ('private.is_group_member(uuid)'),
  ('private.regenerate_doses(uuid)'),
  ('private.shares_group(uuid)'),
  ('record_as_needed_dose(uuid,uuid)'),
  ('register_push_token(text,text,integer)'),
  ('remove_member(uuid,uuid)'),
  ('send_nudge(uuid)'),
  ('set_care_permission(uuid,boolean)'),
  ('set_dose_status(uuid,text,integer,timestamp with time zone)'),
  ('set_group_sharing(uuid,boolean)'),
  ('set_medicine_stock(uuid,numeric,date,boolean,boolean)'),
  ('update_medicine(uuid,text,text,date,jsonb,date,text,text,text,text,text,smallint)')
$$, 'signed-in users can execute only these functions');

-- Exactly which operations, on which columns.
select results_eq($$
  select c.relname::text collate "default", op.name,
    case when op.name = 'delete' then '*' else (
      select string_agg(a.attname::text collate "default", ',' order by a.attnum)
      from pg_attribute a
      where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
        and has_column_privilege('authenticated', c.oid, a.attnum, op.name)
    ) end
  from pg_class c
  cross join (values (1, 'select'), (2, 'insert'), (3, 'update'), (4, 'delete')) as op (n, name)
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and case when op.name = 'delete' then has_table_privilege('authenticated', c.oid, 'delete')
      else has_any_column_privilege('authenticated', c.oid, op.name) end
  order by c.relname::text collate "C", op.n
$$, $$ values
  ('care_permissions', 'select', 'owner_id,editor_id,can_edit,updated_at'),
  ('doses', 'select', 'id,medicine_id,group_id,for_user_id,scheduled_at,status,acted_at,acted_by,revision,schedule_id,local_date,quantity_used,as_needed'),
  ('group_invites', 'select', 'code,group_id,created_by,expires_at,max_uses,uses'),
  ('group_invites', 'delete', '*'),
  ('group_members', 'select', 'group_id,user_id,role,joined_at,shares_medicines'),
  ('groups', 'select', 'id,name,created_by,created_at'),
  ('medicines', 'select', 'id,group_id,for_user_id,added_by,name,dose_text,notes,start_date,end_date,active,shape,colour,food,expiry_date,quantity,photo_key,repeat_kind,repeat_every'),
  ('medicines', 'insert', 'id,group_id,for_user_id,name,dose_text,notes,start_date,end_date,active,shape,colour,food,repeat_kind,repeat_every'),
  ('medicines', 'update', 'name,dose_text,notes,start_date,end_date,active,shape,colour,food,repeat_kind,repeat_every'),
  ('nudges', 'select', 'id,dose_id,from_user_id,to_user_id,channel,created_at'),
  ('nudges', 'insert', 'dose_id,to_user_id,channel'),
  ('profiles', 'select', 'id,display_name,phone,timezone,created_at'),
  ('profiles', 'insert', 'id,display_name,phone,timezone'),
  ('profiles', 'update', 'id,display_name,phone,timezone'),
  ('push_tokens', 'select', 'token,user_id,platform,updated_at,language,app_level'),
  ('push_tokens', 'delete', '*'),
  ('repeat_times', 'select', 'id,medicine_id,time_of_day'),
  ('repeat_times', 'insert', 'id,medicine_id,time_of_day'),
  ('repeat_times', 'update', 'time_of_day'),
  ('repeat_times', 'delete', '*'),
  ('schedules', 'select', 'id,medicine_id,time_of_day,days_of_week'),
  ('schedules', 'insert', 'id,medicine_id,time_of_day,days_of_week'),
  ('schedules', 'update', 'time_of_day,days_of_week'),
  ('schedules', 'delete', '*')
$$, 'signed-in users have only these table privileges');

select is_empty($$
  select c.relname from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and has_table_privilege('authenticated', c.oid, 'truncate, references, trigger')
$$, 'signed-in users cannot truncate, reference or add triggers');

select is_empty($$
  select tablename, policyname from pg_policies
  where schemaname in ('public', 'private') and roles <> '{authenticated}'
$$, 'every policy applies to signed-in users only');

select * from finish();
rollback;
