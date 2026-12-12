-- Access control: table privileges (which operations and columns) plus Row Level
-- Security (which rows). Both must allow a request. `anon` gets nothing.

---------------------------------------------------------------------------
-- Helpers for policies. SECURITY DEFINER so a policy can look at
-- group_members without triggering that table's own policy (no recursion).
---------------------------------------------------------------------------

create function private.is_group_member(p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = auth.uid()
  );
$$;

create function private.is_group_admin(p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = auth.uid() and role = 'admin'
  );
$$;

create function private.shares_group(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs using (group_id)
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  );
$$;

create function private.can_access_medicine(p_medicine_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.medicines m
    where m.id = p_medicine_id and private.is_group_member(m.group_id)
  );
$$;

create function private.can_access_dose(p_dose_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.doses d
    where d.id = p_dose_id and private.is_group_member(d.group_id)
  );
$$;

-- A dose can be nudged by another group member while it is pending or missed.
create function private.can_nudge(p_dose_id uuid, p_to_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.doses d
    where d.id = p_dose_id
      and d.for_user_id = p_to_user_id
      and d.status in ('pending', 'missed')
      and private.is_group_member(d.group_id)
  );
$$;

revoke all on function
  private.is_group_member(uuid),
  private.is_group_admin(uuid),
  private.shares_group(uuid),
  private.can_access_medicine(uuid),
  private.can_access_dose(uuid),
  private.can_nudge(uuid, uuid)
from public;

grant usage on schema private to authenticated;
grant execute on function
  private.is_group_member(uuid),
  private.is_group_admin(uuid),
  private.shares_group(uuid),
  private.can_access_medicine(uuid),
  private.can_access_dose(uuid),
  private.can_nudge(uuid, uuid)
to authenticated;

---------------------------------------------------------------------------
-- Privileges
---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;

-- Edge Functions and server jobs (this role bypasses RLS).
grant select, insert, update, delete on all tables in schema public to service_role;

-- `update (id)` / `update (user_id)` only exist so upserts work; the policies pin
-- both to the signed-in user.
grant select on public.profiles to authenticated;
grant insert (id, display_name, phone, timezone) on public.profiles to authenticated;
grant update (id, display_name, phone, timezone) on public.profiles to authenticated;

-- Groups and memberships change only through the functions in the next migration.
grant select on public.groups to authenticated;
grant select on public.group_members to authenticated;
grant select, delete on public.group_invites to authenticated;

-- Medicines are stopped (active = false), not deleted. group_id, for_user_id and
-- added_by cannot be updated.
grant select on public.medicines to authenticated;
grant insert (group_id, for_user_id, name, dose_text, notes, start_date, end_date, active)
  on public.medicines to authenticated;
grant update (name, dose_text, notes, start_date, end_date, active)
  on public.medicines to authenticated;

grant select, delete on public.schedules to authenticated;
grant insert (medicine_id, time_of_day, days_of_week) on public.schedules to authenticated;
grant update (time_of_day, days_of_week) on public.schedules to authenticated;

-- Doses are created by the server. Users only change the status; acted_by and
-- acted_at are filled in by a trigger.
grant select on public.doses to authenticated;
grant update (status) on public.doses to authenticated;

-- Push nudges are recorded by the server, which rate-limits them. The app records
-- only that it opened WhatsApp.
grant select on public.nudges to authenticated;
grant insert (dose_id, to_user_id, channel) on public.nudges to authenticated;

grant select, delete on public.push_tokens to authenticated;
grant insert (token, user_id, platform) on public.push_tokens to authenticated;
grant update (token, user_id, platform) on public.push_tokens to authenticated;

---------------------------------------------------------------------------
-- Row Level Security. No policy for an operation means no rows.
---------------------------------------------------------------------------

create policy "read own and group members' profiles" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_group(id));
create policy "create own profile" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));
create policy "edit own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "members read their groups" on public.groups
  for select to authenticated
  using (private.is_group_member(id));

create policy "members read memberships" on public.group_members
  for select to authenticated
  using (private.is_group_member(group_id));

create policy "members read invites" on public.group_invites
  for select to authenticated
  using (private.is_group_member(group_id));
create policy "creator or admin revokes invites" on public.group_invites
  for delete to authenticated
  using (
    private.is_group_member(group_id)
    and (created_by = (select auth.uid()) or private.is_group_admin(group_id))
  );

create policy "members read medicines" on public.medicines
  for select to authenticated
  using (private.is_group_member(group_id));
create policy "members add medicines" on public.medicines
  for insert to authenticated
  with check (private.is_group_member(group_id) and added_by = (select auth.uid()));
create policy "members edit medicines" on public.medicines
  for update to authenticated
  using (private.is_group_member(group_id))
  with check (private.is_group_member(group_id));

create policy "members read schedules" on public.schedules
  for select to authenticated
  using (private.can_access_medicine(medicine_id));
create policy "members add schedules" on public.schedules
  for insert to authenticated
  with check (private.can_access_medicine(medicine_id));
create policy "members edit schedules" on public.schedules
  for update to authenticated
  using (private.can_access_medicine(medicine_id))
  with check (private.can_access_medicine(medicine_id));
create policy "members remove schedules" on public.schedules
  for delete to authenticated
  using (private.can_access_medicine(medicine_id));

create policy "members read doses" on public.doses
  for select to authenticated
  using (private.is_group_member(group_id));
create policy "members record doses" on public.doses
  for update to authenticated
  using (private.is_group_member(group_id))
  with check (private.is_group_member(group_id));

create policy "members read nudges" on public.nudges
  for select to authenticated
  using (private.can_access_dose(dose_id));
create policy "members record whatsapp nudges" on public.nudges
  for insert to authenticated
  with check (
    from_user_id = (select auth.uid())
    and channel = 'whatsapp'
    and private.can_nudge(dose_id, to_user_id)
  );

create policy "owner reads push tokens" on public.push_tokens
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "owner adds push tokens" on public.push_tokens
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "owner updates push tokens" on public.push_tokens
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "owner removes push tokens" on public.push_tokens
  for delete to authenticated
  using (user_id = (select auth.uid()));
