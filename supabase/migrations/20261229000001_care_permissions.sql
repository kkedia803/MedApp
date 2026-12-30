-- One medicine, many groups, clear permissions.
--
-- A medicine belongs to the person who takes it. Who sees it and who may change it is now
-- decided by its owner:
--   see:  the owner, and everyone in a group the owner shows their medicines to;
--   edit: the owner, and people who can see it and have "can edit" from the owner.
--
-- `medicines.group_id` stays as the "home group", only so that phones on 1.2.0 to 1.5.0 can
-- still list medicines and doses by group. It can be empty.
--
-- No function or policy here refuses with 42501 for lack of the new permission: installed
-- apps treat that code as "try again later" and would keep a tap queued for 7 days.

---------------------------------------------------------------------------
-- Data
---------------------------------------------------------------------------

-- Whether `editor_id` may change `owner_id`'s medicines, in every group they share. Only the
-- owner decides. "No" is kept as a row: Realtime publishes no deletes.
create table public.care_permissions (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  editor_id uuid not null references public.profiles (id) on delete cascade,
  can_edit boolean not null,
  updated_at timestamptz not null default now(),
  primary key (owner_id, editor_id),
  check (owner_id <> editor_id)
);
create index care_permissions_editor_id_idx on public.care_permissions (editor_id);
alter table public.care_permissions enable row level security;

create trigger touch_updated_at
  before insert or update on public.care_permissions
  for each row execute function private.touch_updated_at();

-- Whether this member shows their medicines to this group. Null: not asked yet, and then the
-- group sees only the medicines whose home it is, which is what it saw before.
alter table public.group_members add column shares_medicines boolean;

-- 1: an app from before this; 2: one that lists medicines by person.
alter table public.push_tokens
  add column app_level smallint not null default 1 check (app_level between 1 and 2);

-- Nobody gains or loses anything by this migration. People who share a group now could edit
-- each other's medicines, and still can.
insert into public.care_permissions (owner_id, editor_id, can_edit)
select distinct a.user_id, b.user_id, true
from public.group_members a
join public.group_members b on b.group_id = a.group_id and b.user_id <> a.user_id;

-- Someone in one group: all their medicines are in it already. Someone in several is asked.
update public.group_members gm set shares_medicines = true
where (select count(*) from public.group_members o where o.user_id = gm.user_id) = 1;

-- The keys. Until now, leaving a group (or its end) deleted the member's medicines there.
alter table public.doses drop constraint doses_medicine_id_group_id_for_user_id_fkey;
alter table public.medicines
  drop constraint medicines_group_id_fkey,
  drop constraint medicines_group_id_for_user_id_fkey,
  drop constraint medicines_id_group_id_for_user_id_key,
  alter column group_id drop not null,
  -- A home group is always one the owner is in, or none.
  add constraint medicines_home_group_fkey
    foreign key (group_id, for_user_id) references public.group_members (group_id, user_id)
    on delete set null (group_id),
  add constraint medicines_id_for_user_id_key unique (id, for_user_id);
-- Without the group: a key with an empty column is not checked at all, so it would neither
-- refuse an orphan dose nor delete doses with their medicine.
alter table public.doses
  alter column group_id drop not null,
  add constraint doses_medicine_fkey
    foreign key (medicine_id, for_user_id) references public.medicines (id, for_user_id)
    on delete cascade;

-- A dose's group is always its medicine's home, whoever writes the dose.
create function private.set_dose_home() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select m.group_id into new.group_id from public.medicines m where m.id = new.medicine_id;
  return new;
end;
$$;

create trigger set_dose_home
  before insert or update of group_id, medicine_id on public.doses
  for each row execute function private.set_dose_home();

create function private.copy_home_to_doses() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Not while the owner's account is being deleted: the rows are on their way out, and
  -- updating them again would check their keys against the profile that has just gone.
  if exists (select 1 from public.profiles where id = new.for_user_id) then
    update public.doses set group_id = new.group_id
    where medicine_id = new.id and group_id is distinct from new.group_id;
  end if;
  return null;
end;
$$;

create trigger copy_home_to_doses
  after update of group_id on public.medicines
  for each row
  when (old.group_id is distinct from new.group_id)
  execute function private.copy_home_to_doses();

---------------------------------------------------------------------------
-- Who may see, and who may edit
---------------------------------------------------------------------------

-- These two take the viewer, so they are for the server only: a signed-in user could
-- otherwise ask who shares a group with whom.
create function private.user_can_view(p_viewer uuid, p_owner uuid, p_home uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_viewer = p_owner, false) or exists (
    select 1
    from public.group_members theirs
    join public.group_members mine
      on mine.group_id = theirs.group_id and mine.user_id = p_viewer
    where theirs.user_id = p_owner
      -- Shown to the group; or not asked yet, and this is the medicine's home.
      and coalesce(theirs.shares_medicines, theirs.group_id = p_home)
  );
$$;

create function private.user_can_edit(p_viewer uuid, p_owner uuid, p_home uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_viewer = p_owner, false) or (
    private.user_can_view(p_viewer, p_owner, p_home) and exists (
      select 1 from public.care_permissions c
      where c.owner_id = p_owner and c.editor_id = p_viewer and c.can_edit
    )
  );
$$;

-- The same for the signed-in user, for policies and functions.
create function private.can_view(p_owner uuid, p_home uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.user_can_view(auth.uid(), p_owner, p_home);
$$;

create function private.can_edit(p_owner uuid, p_home uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.user_can_edit(auth.uid(), p_owner, p_home);
$$;

create function private.can_view_medicine(p_medicine_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.medicines m
    where m.id = p_medicine_id and private.can_view(m.for_user_id, m.group_id)
  );
$$;

create function private.can_edit_medicine(p_medicine_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.medicines m
    where m.id = p_medicine_id and private.can_edit(m.for_user_id, m.group_id)
  );
$$;

create or replace function private.can_access_dose(p_dose_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.doses d
    where d.id = p_dose_id and private.can_view(d.for_user_id, d.group_id)
  );
$$;

-- A dose can be nudged by anyone who can see it, while it is pending or missed.
create or replace function private.can_nudge(p_dose_id uuid, p_to_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.doses d
    where d.id = p_dose_id
      and d.for_user_id = p_to_user_id
      and d.status in ('pending', 'missed')
      and private.can_view(d.for_user_id, d.group_id)
  );
$$;

---------------------------------------------------------------------------
-- The home group
---------------------------------------------------------------------------

-- The home of a new medicine for `p_owner`, chosen among the groups the caller is in with
-- them: one they show their medicines to, else one where they have not been asked, oldest
-- membership first. Null when there is none.
create function private.home_for(p_owner uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select theirs.group_id
  from public.group_members theirs
  join public.group_members mine
    on mine.group_id = theirs.group_id and mine.user_id = auth.uid()
  where theirs.user_id = p_owner and theirs.shares_medicines is not false
  order by (theirs.shares_medicines is true) desc, theirs.joined_at, theirs.group_id
  limit 1;
$$;

-- Moves `p_owner`'s medicines that have no home, or one they have switched off, to the oldest
-- group they show their medicines to. It never moves one into a group they have not said yes
-- to, and never out of a group that still sees it for want of an answer.
create function private.rehome(p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_target uuid;
begin
  select group_id into v_target from public.group_members
  where user_id = p_owner and shares_medicines
  order by joined_at, group_id
  limit 1;
  if v_target is null then
    return;
  end if;
  -- In id order, as everything that locks several medicines does.
  perform 1 from public.medicines where for_user_id = p_owner order by id for no key update;
  update public.medicines m set group_id = v_target
  where m.for_user_id = p_owner
    and not exists (
      select 1 from public.group_members h
      where h.user_id = p_owner and h.group_id = m.group_id and h.shares_medicines is not false
    );
end;
$$;

-- Deadlock rule, as for account deletion: whatever changes a person's memberships or
-- switches locks all their groups first, in id order, because rehoming reaches a second one.
create function private.lock_groups_of_user(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.groups g
  where g.id in (select group_id from public.group_members where user_id = p_user_id)
  order by g.id
  for update;
end;
$$;

-- As before (20261212000001), and: the person's medicines move to another home, and "can
-- edit" ends between two people who no longer share any group, so that meeting again never
-- restores it unasked.
create or replace function private.after_member_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Serialise with other joins and leaves of this group.
  perform 1 from public.groups where id = old.group_id for update;
  if found then
    if not exists (select 1 from public.group_members where group_id = old.group_id) then
      delete from public.groups where id = old.group_id;
    elsif not exists (
      select 1 from public.group_members where group_id = old.group_id and role = 'admin'
    ) then
      update public.group_members set role = 'admin'
      where group_id = old.group_id and user_id = (
        select user_id from public.group_members
        where group_id = old.group_id
        order by joined_at, user_id
        limit 1
      );
    end if;
  end if;

  -- Nothing more when the account itself is going: everything of theirs goes by cascade.
  if exists (select 1 from public.profiles where id = old.user_id) then
    perform private.rehome(old.user_id);
    delete from public.care_permissions c
    where (c.owner_id = old.user_id or c.editor_id = old.user_id)
      and not exists (
        select 1 from public.group_members a
        join public.group_members b on b.group_id = a.group_id
        where a.user_id = c.owner_id and b.user_id = c.editor_id
      );
  end if;
  return null;
end;
$$;

---------------------------------------------------------------------------
-- Choosing
---------------------------------------------------------------------------

-- The signed-in user decides about their own medicines only.
create function public.set_care_permission(p_user_id uuid, p_can_edit boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_user_id is null or p_can_edit is null or p_user_id = v_uid then
    raise exception 'another person and a choice are required' using errcode = '22023';
  end if;
  -- Held, so that a leave under way cannot slip past the check below.
  perform 1 from public.groups g
  where g.id in (
    select a.group_id from public.group_members a
    join public.group_members b on b.group_id = a.group_id
    where a.user_id = v_uid and b.user_id = p_user_id
  )
  order by g.id
  for share;
  if not exists (
    select 1 from public.group_members a
    join public.group_members b on b.group_id = a.group_id
    where a.user_id = v_uid and b.user_id = p_user_id
  ) then
    raise exception 'person not found' using errcode = 'PT404';
  end if;

  insert into public.care_permissions as c (owner_id, editor_id, can_edit)
  values (v_uid, p_user_id, p_can_edit)
  on conflict (owner_id, editor_id) do update set can_edit = excluded.can_edit
  where c.can_edit is distinct from excluded.can_edit;
end;
$$;

create function public.set_group_sharing(p_group_id uuid, p_share boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_share is null then
    raise exception 'a choice is required' using errcode = '22023';
  end if;
  perform private.lock_groups_of_user(v_uid);
  update public.group_members set shares_medicines = p_share
  where group_id = p_group_id and user_id = v_uid;
  if not found then
    raise exception 'not a member of this group' using errcode = 'PT404';
  end if;
  perform private.rehome(v_uid);
end;
$$;

-- As before (20261212000003). p_adopt: for someone who is in no other group, put their active
-- medicines into this one, as an older app cannot list them otherwise. Not for someone with
-- other groups, whose medicines with no home may be ones they show to nobody. The new app
-- passes false, and asks.
drop function public.create_group(text);

create function public.create_group(p_name text, p_adopt boolean default true)
returns public.groups
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'create your profile first' using errcode = 'P0001';
  end if;

  insert into public.groups (name, created_by)
  values (btrim(p_name), v_uid)
  returning * into v_group;

  insert into public.group_members (group_id, user_id, role)
  values (v_group.id, v_uid, 'admin');

  if p_adopt and not exists (
    select 1 from public.group_members where user_id = v_uid and group_id <> v_group.id
  ) then
    perform 1 from public.medicines where for_user_id = v_uid order by id for no key update;
    -- Stopped ones stay out: they remind nobody, and their history stays private.
    update public.medicines set group_id = v_group.id
    where for_user_id = v_uid and group_id is null and active;
  end if;

  return v_group;
end;
$$;

-- As before (20261212000003), but the medicines stay with their owner.
create or replace function public.leave_group(p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.is_group_member(p_group_id) then
    raise exception 'not a member of this group' using errcode = '42501';
  end if;

  perform private.lock_groups_of_user(v_uid);
  delete from public.group_members where group_id = p_group_id and user_id = v_uid;
end;
$$;

-- As before (20261212000004), but the medicines stay with their owner.
create or replace function public.remove_member(p_group_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.is_group_admin(p_group_id) then
    raise exception 'only a group admin can remove members' using errcode = '42501';
  end if;
  if p_user_id = v_uid then
    raise exception 'use leave_group to leave' using errcode = '22023';
  end if;

  -- This group, and every group of the person being removed, in id order.
  perform 1 from public.groups g
  where g.id = p_group_id or (
    exists (
      select 1 from public.group_members where group_id = p_group_id and user_id = p_user_id
    )
    and g.id in (select group_id from public.group_members where user_id = p_user_id)
  )
  order by g.id
  for update;
  -- The caller may have been removed, or have left, while waiting for the lock.
  if not private.is_group_admin(p_group_id) then
    raise exception 'only a group admin can remove members' using errcode = '42501';
  end if;

  delete from public.group_members where group_id = p_group_id and user_id = p_user_id;
  if not found then
    raise exception 'member not found' using errcode = 'PT404';
  end if;
  delete from public.group_invites where group_id = p_group_id;
end;
$$;

---------------------------------------------------------------------------
-- Policies
---------------------------------------------------------------------------

create policy "the two people read a permission" on public.care_permissions
  for select to authenticated
  using (owner_id = (select auth.uid()) or editor_id = (select auth.uid()));

drop policy "members read medicines" on public.medicines;
drop policy "members add medicines" on public.medicines;
drop policy "members edit medicines" on public.medicines;

create policy "read medicines shown to you" on public.medicines
  for select to authenticated
  using (for_user_id = (select auth.uid()) or private.can_view(for_user_id, group_id));
create policy "add medicines you may edit" on public.medicines
  for insert to authenticated
  with check (
    added_by = (select auth.uid())
    and private.can_edit(for_user_id, group_id)
    -- A home the adder is not in would show the medicine to people they do not know of.
    and (group_id is null or private.is_group_member(group_id))
  );
create policy "edit medicines you may edit" on public.medicines
  for update to authenticated
  using (private.can_edit(for_user_id, group_id))
  with check (private.can_edit(for_user_id, group_id));

drop policy "members read doses" on public.doses;
create policy "read doses shown to you" on public.doses
  for select to authenticated
  using (for_user_id = (select auth.uid()) or private.can_view(for_user_id, group_id));

drop policy "members read schedules" on public.schedules;
drop policy "members add schedules" on public.schedules;
drop policy "members edit schedules" on public.schedules;
drop policy "members remove schedules" on public.schedules;

create policy "read schedules shown to you" on public.schedules
  for select to authenticated using (private.can_view_medicine(medicine_id));
create policy "add schedules" on public.schedules
  for insert to authenticated with check (private.can_edit_medicine(medicine_id));
create policy "change schedules" on public.schedules
  for update to authenticated
  using (private.can_edit_medicine(medicine_id))
  with check (private.can_edit_medicine(medicine_id));
create policy "remove schedules" on public.schedules
  for delete to authenticated using (private.can_edit_medicine(medicine_id));

drop policy "members read repeat times" on public.repeat_times;
drop policy "members add repeat times" on public.repeat_times;
drop policy "members edit repeat times" on public.repeat_times;
drop policy "members remove repeat times" on public.repeat_times;

create policy "read repeat times shown to you" on public.repeat_times
  for select to authenticated using (private.can_view_medicine(medicine_id));
create policy "add repeat times" on public.repeat_times
  for insert to authenticated with check (private.can_edit_medicine(medicine_id));
create policy "change repeat times" on public.repeat_times
  for update to authenticated
  using (private.can_edit_medicine(medicine_id))
  with check (private.can_edit_medicine(medicine_id));
create policy "remove repeat times" on public.repeat_times
  for delete to authenticated using (private.can_edit_medicine(medicine_id));

drop function private.can_access_medicine(uuid);

-- The adder must have been allowed to; the adder may lose that, or leave, later.
create or replace function private.check_added_by() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.added_by is null
      or not private.user_can_edit(new.added_by, new.for_user_id, new.group_id) then
      raise exception 'added_by must be allowed to edit' using errcode = '23514';
    end if;
  elsif new.added_by is distinct from old.added_by and new.added_by is not null then
    raise exception 'added_by cannot change' using errcode = '23514';
  end if;
  return null;
end;
$$;

---------------------------------------------------------------------------
-- Saving medicines
---------------------------------------------------------------------------

-- As in 20261226000001, plus the first check: someone who can see a medicine but not edit it
-- is told so. PT426 because every installed app reads it as "update MedApp", which is what
-- they need; the detail lets the new app say "view only".
create or replace function public.update_medicine(
  p_medicine_id uuid,
  p_name text,
  p_dose_text text,
  p_start_date date,
  p_schedules jsonb,
  p_end_date date default null,
  p_notes text default null,
  p_shape text default null,
  p_colour text default null,
  p_food text default null,
  p_repeat_kind text default null,
  p_repeat_every smallint default null
) returns void
language plpgsql set search_path = '' as $$
declare
  v_active boolean;
  v_was text;
  v_kind text := coalesce(p_repeat_kind, 'weekly');
  v_item record;
  v_id uuid;
  v_kept uuid[] := '{}';
  v_count integer;
begin
  -- The update policy would hide the row below and answer "no longer available".
  if exists (select 1 from public.medicines where id = p_medicine_id)
    and not private.can_edit_medicine(p_medicine_id) then
    raise exception 'you can view but not edit this medicine'
      using errcode = 'PT426', detail = 'view-only';
  end if;

  if p_schedules is null or jsonb_typeof(p_schedules) <> 'array' then
    raise exception 'times are required' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_schedules);
  if v_kind not in ('weekly', 'interval', 'monthly', 'as_needed')
    or (v_kind = 'as_needed' and v_count <> 0)
    or (v_kind <> 'as_needed' and v_count not between 1 and 24) then
    raise exception 'between 1 and 24 times are required' using errcode = '22023';
  end if;

  -- One save per medicine at a time; the statements below see the previous one.
  select active, repeat_kind into v_active, v_was from public.medicines
  where id = p_medicine_id
  for no key update;
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;
  if not v_active then
    raise exception 'this medicine has been stopped' using errcode = 'PT409';
  end if;
  if p_repeat_kind is null and v_was <> 'weekly' then
    raise exception 'update the app to edit this medicine' using errcode = 'PT426';
  end if;

  perform set_config('medapp.saving', p_medicine_id::text, true);

  update public.medicines set
    name = btrim(p_name),
    dose_text = btrim(p_dose_text),
    notes = nullif(btrim(p_notes), ''),
    start_date = p_start_date,
    end_date = p_end_date,
    -- Left out (an app from before these existed), they stay as they are.
    shape = coalesce(p_shape, shape),
    colour = coalesce(p_colour, colour),
    food = coalesce(p_food, food),
    repeat_kind = v_kind,
    repeat_every = case when v_kind = 'interval' then p_repeat_every end
  where id = p_medicine_id;

  -- First the times the caller knows, so a new entry cannot claim one of them. One that is
  -- in the other table (the kind changed) moves over with its id.
  for v_item in
    select x.id, x.time_of_day, array(
        select distinct d from unnest(x.days_of_week) as d order by d
      ) as days
    from jsonb_to_recordset(p_schedules)
      as x (id uuid, time_of_day time, days_of_week smallint[])
    where x.id is not null
  loop
    if v_kind = 'weekly' then
      update public.schedules set time_of_day = v_item.time_of_day, days_of_week = v_item.days
      where id = v_item.id and medicine_id = p_medicine_id;
      if not found and exists (
        select 1 from public.repeat_times r
        where r.id = v_item.id and r.medicine_id = p_medicine_id
      ) then
        insert into public.schedules (id, medicine_id, time_of_day, days_of_week)
        values (v_item.id, p_medicine_id, v_item.time_of_day, v_item.days);
      end if;
      if exists (
        select 1 from public.schedules s where s.id = v_item.id and s.medicine_id = p_medicine_id
      ) then
        v_kept := v_kept || v_item.id;
      end if;
    else
      update public.repeat_times set time_of_day = v_item.time_of_day
      where id = v_item.id and medicine_id = p_medicine_id;
      if not found and exists (
        select 1 from public.schedules s where s.id = v_item.id and s.medicine_id = p_medicine_id
      ) then
        insert into public.repeat_times (id, medicine_id, time_of_day)
        values (v_item.id, p_medicine_id, v_item.time_of_day);
      end if;
      if exists (
        select 1 from public.repeat_times r
        where r.id = v_item.id and r.medicine_id = p_medicine_id
      ) then
        v_kept := v_kept || v_item.id;
      end if;
    end if;
  end loop;

  -- Then new entries, and any whose time someone else has removed meanwhile.
  -- An identical unclaimed one is reused, so a repeated save changes nothing.
  for v_item in
    select x.time_of_day, array(
        select distinct d from unnest(x.days_of_week) as d order by d
      ) as days
    from jsonb_to_recordset(p_schedules)
      as x (id uuid, time_of_day time, days_of_week smallint[])
    where x.id is null or x.id <> all (v_kept)
  loop
    if v_kind = 'weekly' then
      select s.id into v_id from public.schedules s
      where s.medicine_id = p_medicine_id
        and s.time_of_day = v_item.time_of_day
        and s.days_of_week = v_item.days
        and s.id <> all (v_kept)
      limit 1;
      if not found then
        insert into public.schedules (medicine_id, time_of_day, days_of_week)
        values (p_medicine_id, v_item.time_of_day, v_item.days)
        returning id into v_id;
      end if;
    else
      select r.id into v_id from public.repeat_times r
      where r.medicine_id = p_medicine_id
        and r.time_of_day = v_item.time_of_day
        and r.id <> all (v_kept)
      limit 1;
      if not found then
        insert into public.repeat_times (medicine_id, time_of_day)
        values (p_medicine_id, v_item.time_of_day)
        returning id into v_id;
      end if;
    end if;
    v_kept := v_kept || v_id;
  end loop;

  delete from public.schedules
  where medicine_id = p_medicine_id and (v_kind <> 'weekly' or id <> all (v_kept));
  delete from public.repeat_times
  where medicine_id = p_medicine_id and (v_kind = 'weekly' or id <> all (v_kept));

  perform set_config('medapp.saving', '', true);
  perform private.regenerate_doses(p_medicine_id);
end;
$$;

-- As before (20261226000001). p_group_id is empty from the new app: the server chooses the
-- home group. An older app names the group it is showing.
create or replace function public.add_medicine(
  p_medicine_id uuid,
  p_group_id uuid,
  p_for_user_id uuid,
  p_name text,
  p_dose_text text,
  p_start_date date,
  p_schedules jsonb,
  p_end_date date default null,
  p_notes text default null,
  p_shape text default null,
  p_colour text default null,
  p_food text default null,
  p_repeat_kind text default null,
  p_repeat_every smallint default null
) returns void
language plpgsql set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_home uuid := p_group_id;
  v_owner uuid;
begin
  -- Saving again after a lost reply: the medicine is there already, wherever its home now is.
  select for_user_id into v_owner from public.medicines where id = p_medicine_id;
  if found then
    if v_owner is distinct from p_for_user_id then
      raise exception 'this medicine was already saved for someone else' using errcode = 'PT409';
    end if;
  else
    if p_group_id is null then
      v_home := private.home_for(p_for_user_id);
    end if;
    if p_for_user_id <> v_uid then
      -- The owner has gone from the group (older app), or from every shared one.
      if p_group_id is null and not private.shares_group(p_for_user_id) then
        raise exception 'that person is not in your groups' using errcode = '23503';
      end if;
      if p_group_id is not null and private.is_group_member(p_group_id) and not exists (
        select 1 from public.group_members
        where group_id = p_group_id and user_id = p_for_user_id
      ) then
        raise exception 'that person is not in this group' using errcode = '23503';
      end if;
      -- A caller outside the named group is left to the policy below (42501).
      if (p_group_id is null or private.is_group_member(p_group_id))
        and not private.can_edit(p_for_user_id, v_home) then
        -- Older apps read PT426 as "update MedApp". The new app sends no group.
        if p_group_id is null then
          raise exception 'you cannot add medicines for this person'
            using errcode = 'PT409', detail = 'view-only';
        end if;
        raise exception 'you cannot add medicines for this person'
          using errcode = 'PT426', detail = 'view-only';
      end if;
    end if;

    insert into public.medicines
      (id, group_id, for_user_id, name, dose_text, notes, start_date, end_date)
    values (p_medicine_id, v_home, p_for_user_id, btrim(p_name), btrim(p_dose_text),
      nullif(btrim(p_notes), ''), p_start_date, p_end_date)
    on conflict (id) do nothing;

    if not exists (
      select 1 from public.medicines
      where id = p_medicine_id and for_user_id = p_for_user_id
    ) then
      raise exception 'this medicine was already saved for someone else' using errcode = 'PT409';
    end if;
  end if;

  perform public.update_medicine(
    p_medicine_id, p_name, p_dose_text, p_start_date, p_schedules, p_end_date, p_notes,
    p_shape, p_colour, p_food, p_repeat_kind, p_repeat_every);
end;
$$;

create or replace function private.regenerate_doses(p_medicine_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.can_edit_medicine(p_medicine_id) then
    perform private.generate_doses(p_medicine_id);
  end if;
end;
$$;

---------------------------------------------------------------------------
-- Recording doses
---------------------------------------------------------------------------

-- As in 20261226000001, but: seeing the dose is not enough to record it. Someone who can
-- only view is refused with PT409 (final on every installed app), detail `view-only`.
create or replace function public.set_dose_status(p_dose_id uuid, p_status text, p_revision integer,
  p_acted_at timestamptz default null)
returns public.doses
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_dose public.doses;
  v_medicine_id uuid;
  v_was text;
  v_owner_correcting boolean;
  v_acted_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_status = 'missed' then
    raise exception 'only the server can mark a dose missed' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('pending', 'taken', 'skipped') or p_revision is null then
    raise exception 'a status and the revision seen are required' using errcode = '22023';
  end if;

  select medicine_id into v_medicine_id from public.doses
  where id = p_dose_id and private.can_view(for_user_id, group_id);
  if found then
    perform 1 from public.medicines where id = v_medicine_id for no key update;
  end if;

  -- The row lock makes concurrent calls take turns, each seeing the latest record.
  select * into v_dose from public.doses
  where id = p_dose_id and private.can_view(for_user_id, group_id)
  for update;
  if not found then
    raise exception 'dose not found' using errcode = 'PT404';
  end if;
  if not private.can_edit(v_dose.for_user_id, v_dose.group_id) then
    raise exception 'you can view but not edit' using errcode = 'PT409', detail = 'view-only';
  end if;

  -- A repeat (double tap, stale confirm) keeps the first record.
  if p_status = v_dose.status then
    return v_dose;
  end if;
  if p_revision <> v_dose.revision then
    raise exception 'this dose changed since you loaded it' using errcode = 'PT409';
  end if;
  v_was := v_dose.status;

  -- The dose owner can always correct a record that someone else made.
  v_owner_correcting := v_dose.status in ('taken', 'skipped')
    and v_dose.for_user_id = v_uid
    and v_dose.acted_by is distinct from v_uid;

  if p_status in ('taken', 'skipped') then
    if v_dose.scheduled_at > now() + interval '1 hour' then
      raise exception 'this dose is not due yet' using errcode = 'PT422';
    end if;
    if v_dose.status not in ('pending', 'missed') and not v_owner_correcting then
      raise exception 'dose already recorded' using errcode = 'PT409';
    end if;
    -- The device's time is trusted only between 1 hour before the dose and now.
    v_acted_at := greatest(
      v_dose.scheduled_at - interval '1 hour',
      least(coalesce(p_acted_at, now()), now())
    );
    update public.doses set status = p_status, acted_by = v_uid, acted_at = v_acted_at
    where id = p_dose_id;
    if v_was = 'taken' then
      perform private.return_stock(p_dose_id);
    end if;
    if p_status = 'taken' then
      perform private.take_stock(p_dose_id);
    end if;
    select * into v_dose from public.doses where id = p_dose_id;
    return v_dose;
  end if;

  -- Undo (back to pending): your own record within 5 minutes, or the owner
  -- correcting someone else's at any time.
  if v_dose.status not in ('taken', 'skipped')
    or (not v_owner_correcting and (
      v_dose.acted_by is distinct from v_uid
      or v_dose.acted_at < now() - interval '5 minutes'
    )) then
    raise exception 'this dose cannot be undone' using errcode = 'PT409';
  end if;

  if v_dose.as_needed then
    perform private.return_stock(p_dose_id);
    delete from public.doses where id = p_dose_id;
    -- Deletes are not published to Realtime; touching the medicine makes screens reload.
    update public.medicines set active = active where id = v_dose.medicine_id;
    perform private.queue_resync(v_dose.for_user_id);
    v_dose.status := 'pending';
    v_dose.acted_by := null;
    v_dose.acted_at := null;
    v_dose.quantity_used := null;
    v_dose.revision := v_dose.revision + 1;
    return v_dose;
  end if;

  update public.doses set
    status = case
      when scheduled_at <= now() - interval '30 minutes' then 'missed'
      else 'pending'
    end,
    acted_by = null,
    acted_at = null
  where id = p_dose_id;
  if v_was = 'taken' then
    perform private.return_stock(p_dose_id);
  end if;
  select * into v_dose from public.doses where id = p_dose_id;
  return v_dose;
end;
$$;

-- As in 20261226000001, with the same two checks as set_dose_status.
create or replace function public.record_as_needed_dose(p_dose_id uuid, p_medicine_id uuid)
returns public.doses
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_medicine public.medicines;
  v_dose public.doses;
  v_today date;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_dose_id is null then
    raise exception 'an id is required' using errcode = '22023';
  end if;

  select * into v_medicine from public.medicines
  where id = p_medicine_id and private.can_view(for_user_id, group_id)
  for no key update;
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;
  if not private.can_edit(v_medicine.for_user_id, v_medicine.group_id) then
    raise exception 'you can view but not edit' using errcode = 'PT409', detail = 'view-only';
  end if;

  select * into v_dose from public.doses where id = p_dose_id;
  if found then
    if v_dose.medicine_id <> p_medicine_id or not v_dose.as_needed then
      raise exception 'that id is taken' using errcode = '22023';
    end if;
    return v_dose;
  end if;

  select (now() at time zone p.timezone)::date into v_today
  from public.profiles p where p.id = v_medicine.for_user_id;
  if not v_medicine.active or v_medicine.repeat_kind <> 'as_needed'
    or v_today < v_medicine.start_date
    or (v_medicine.end_date is not null and v_today > v_medicine.end_date) then
    raise exception 'this medicine cannot be recorded now' using errcode = 'PT409';
  end if;
  if exists (
    select 1 from public.doses d
    where d.medicine_id = p_medicine_id and d.as_needed and d.status = 'taken'
      and d.acted_at > now() - interval '1 minute'
  ) then
    raise exception 'recorded a moment ago' using errcode = 'PT429';
  end if;

  insert into public.doses (id, medicine_id, group_id, for_user_id, scheduled_at, local_date,
    status, acted_at, acted_by, as_needed)
  values (p_dose_id, v_medicine.id, v_medicine.group_id, v_medicine.for_user_id, now(), v_today,
    'taken', now(), v_uid, true);
  perform private.take_stock(p_dose_id);
  perform private.queue_resync(v_medicine.for_user_id);
  select * into v_dose from public.doses where id = p_dose_id;
  return v_dose;
end;
$$;

-- As in 20261215000001, for whoever may edit.
create or replace function public.set_medicine_stock(p_medicine_id uuid, p_quantity numeric,
  p_expiry_date date, p_set_quantity boolean default true, p_set_expiry boolean default true)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_set_quantity and p_quantity is not null and (p_quantity < 0 or p_quantity > 99999) then
    raise exception 'the quantity must be between 0 and 99999' using errcode = '22023';
  end if;
  update public.medicines
  set quantity = case when p_set_quantity then round(p_quantity, 2) else quantity end,
    expiry_date = case when p_set_expiry then p_expiry_date else expiry_date end
  where id = p_medicine_id and private.can_edit(for_user_id, group_id);
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;
  if p_set_quantity then
    update public.doses set quantity_used = null
    where medicine_id = p_medicine_id and quantity_used is not null;
  end if;
end;
$$;

-- As in 20261215000001: the person the photo function acts for must be allowed to edit.
create or replace function public.set_medicine_photo(p_medicine_id uuid, p_photo_key text,
  p_user_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_photo_key is not null and left(p_photo_key, 10 + 36 + 1) <> 'medicines/' || p_medicine_id || '/' then
    raise exception 'that photo belongs to another medicine' using errcode = '22023';
  end if;
  update public.medicines m set photo_key = p_photo_key
  where m.id = p_medicine_id and private.user_can_edit(p_user_id, m.for_user_id, m.group_id);
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;
  -- The file is in use now, so it is no longer waiting to be swept (reserve_photo_upload).
  delete from private.photo_purges where photo_key = p_photo_key;
end;
$$;

---------------------------------------------------------------------------
-- Nudges and push
---------------------------------------------------------------------------

-- As in 20261213000004, for anyone who can see the dose.
create or replace function public.send_nudge(p_dose_id uuid)
returns table (result text, next_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_dose public.doses;
  v_last timestamptz;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- The row lock makes concurrent calls take turns, so the limit holds.
  select * into v_dose from public.doses
  where id = p_dose_id and private.can_view(for_user_id, group_id)
  for update;
  if not found then
    raise exception 'dose not found' using errcode = 'PT404';
  end if;
  if v_dose.for_user_id = v_uid then
    raise exception 'you cannot nudge yourself' using errcode = 'PT422';
  end if;

  if v_dose.status not in ('pending', 'missed')
    or not private.is_still_scheduled(v_dose.medicine_id, v_dose.schedule_id) then
    return query select 'closed', null::timestamptz;
    return;
  end if;
  -- The app offers today's doses. Without this, each of the coming week's doses
  -- and each old one would allow its own push.
  if v_dose.scheduled_at not between now() - interval '2 days' and now() + interval '1 day' then
    raise exception 'this dose is not for today' using errcode = 'PT422';
  end if;

  select max(created_at) into v_last from public.nudges
  where dose_id = p_dose_id and channel = 'push';
  if v_last > now() - interval '15 minutes' then
    return query select 'limited', v_last + interval '15 minutes';
    return;
  end if;

  if not exists (select 1 from public.push_tokens where user_id = v_dose.for_user_id) then
    return query select 'no-device', null::timestamptz;
    return;
  end if;

  insert into public.nudges (dose_id, from_user_id, to_user_id, channel)
  values (p_dose_id, v_uid, v_dose.for_user_id, 'push');
  insert into private.push_outbox (kind, token, user_id, dose_id)
  select 'nudge', t.token, t.user_id, p_dose_id
  from public.push_tokens t where t.user_id = v_dose.for_user_id;
  perform private.send_pushes();

  return query select 'sent', now() + interval '15 minutes';
end;
$$;

-- As in 20261213000003: a missed alert goes to everyone who can see the dose, once each. A
-- phone with an older app is told only of doses it can list: those of a group it is in.
create or replace function private.run_missed_doses(p_now timestamptz default now()) returns void
language plpgsql set search_path = '' as $$
begin
  update public.doses d set status = 'missed'
  where d.status = 'pending'
    and d.scheduled_at <= p_now - interval '30 minutes'
    and private.is_still_scheduled(d.medicine_id, d.schedule_id);

  -- Too old to be worth sending.
  delete from private.push_outbox where created_at < p_now - interval '6 hours';

  with fresh as (
    insert into private.dose_alerts (dose_id)
    select d.id from public.doses d
    where d.status = 'missed'
      and d.scheduled_at <= p_now - interval '45 minutes'
      and d.scheduled_at > p_now - interval '6 hours'
      and private.is_still_scheduled(d.medicine_id, d.schedule_id)
    on conflict (dose_id) do nothing
    returning dose_id
  )
  insert into private.push_outbox (kind, token, user_id, dose_id)
  -- Once each, however many groups the two share.
  select distinct 'missed', t.token, t.user_id, d.id
  from fresh
  join public.doses d on d.id = fresh.dose_id
  join public.group_members theirs on theirs.user_id = d.for_user_id
  join public.group_members mine
    on mine.group_id = theirs.group_id and mine.user_id <> d.for_user_id
  join public.push_tokens t on t.user_id = mine.user_id
  where private.user_can_view(t.user_id, d.for_user_id, d.group_id)
    and (t.app_level >= 2 or exists (
      select 1 from public.group_members gm
      where gm.group_id = d.group_id and gm.user_id = t.user_id
    ));

  -- Also retries whatever failed before.
  if exists (select 1 from private.push_outbox) then
    perform private.send_pushes();
  end if;
end;
$$;

-- As in 20261226000002: "still wanted" follows who can see, and the group to open is one the
-- recipient is in.
create or replace function public.claim_pushes(p_limit integer default 100)
returns table (id bigint, token text, kind text, dose_id uuid, group_id uuid, language text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- First drop what should no longer be sent: given up, a token that changed
  -- hands, or a dose recorded (or a medicine stopped) since it was queued.
  delete from private.push_outbox o
  where (o.attempts >= 5 and o.claimed_until <= now())
    or not exists (
      select 1 from public.push_tokens t where t.token = o.token and t.user_id = o.user_id
    )
    or (o.kind = 'missed' and not exists (
      select 1
      from public.doses d
      where d.id = o.dose_id
        and d.status = 'missed'
        and private.user_can_view(o.user_id, d.for_user_id, d.group_id)
        and private.is_still_scheduled(d.medicine_id, d.schedule_id)
    ))
    or (o.kind = 'nudge' and (
      o.created_at < now() - interval '15 minutes'
      or not exists (
        select 1 from public.doses d
        where d.id = o.dose_id
          and d.for_user_id = o.user_id
          and d.status in ('pending', 'missed')
          and private.is_still_scheduled(d.medicine_id, d.schedule_id)
      )
    ));

  return query
  with picked as (
    select p.id from private.push_outbox p
    where p.claimed_until <= now() and p.attempts < 5
    order by p.id
    limit p_limit
    for update skip locked
  ), claimed as (
    update private.push_outbox o
    set attempts = o.attempts + 1, claimed_until = now() + interval '2 minutes'
    from picked
    where o.id = picked.id
    returning o.id, o.token, o.user_id, o.kind, o.dose_id
  )
  select c.id, c.token, c.kind, c.dose_id,
    -- The home group if the recipient is in it, else a group they share with the owner.
    (select mine.group_id
      from public.group_members mine
      join public.group_members theirs
        on theirs.group_id = mine.group_id and theirs.user_id = d.for_user_id
      where mine.user_id = c.user_id
        -- A group where they see the dose; any of their own for the owner (a nudge).
        and (c.user_id = d.for_user_id
          or coalesce(theirs.shares_medicines, theirs.group_id = d.group_id))
      order by (mine.group_id = d.group_id) desc nulls last, mine.joined_at, mine.group_id
      limit 1),
    t.language
  from claimed c
  join public.push_tokens t on t.token = c.token
  left join public.doses d on d.id = c.dose_id
  order by c.id;
end;
$$;

-- As in 20261226000002, plus what the app can do.
drop function public.register_push_token(text, text);

create function public.register_push_token(p_token text, p_language text default 'en',
  p_app_level integer default 1)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_language text := case when p_language = 'hi' then 'hi' else 'en' end;
  v_level smallint := case when p_app_level >= 2 then 2 else 1 end;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_token is null or length(p_token) > 200
    or p_token !~ '^Expo(nent)?PushToken\[[^]]+\]$' then
    raise exception 'not an Expo push token' using errcode = 'PT422';
  end if;
  insert into public.push_tokens (token, user_id, language, app_level)
  values (p_token, v_uid, v_language, v_level)
  on conflict (token) do update
    set user_id = excluded.user_id, language = excluded.language, app_level = excluded.app_level;
  delete from public.push_tokens where token in (
    select t.token from public.push_tokens t where t.user_id = v_uid
    order by (t.token = p_token) desc, t.updated_at desc, t.token
    offset 5
  );
end;
$$;

---------------------------------------------------------------------------
-- Access
---------------------------------------------------------------------------

revoke all on public.care_permissions from anon, authenticated;
grant select, insert, update, delete on public.care_permissions to service_role;
-- Written only through set_care_permission.
grant select on public.care_permissions to authenticated;

revoke all on function
  private.set_dose_home(),
  private.copy_home_to_doses(),
  private.user_can_view(uuid, uuid, uuid),
  private.user_can_edit(uuid, uuid, uuid),
  private.can_view(uuid, uuid),
  private.can_edit(uuid, uuid),
  private.can_view_medicine(uuid),
  private.can_edit_medicine(uuid),
  private.home_for(uuid),
  private.rehome(uuid),
  private.lock_groups_of_user(uuid)
from public;

grant execute on function
  private.can_view(uuid, uuid),
  private.can_edit(uuid, uuid),
  private.can_view_medicine(uuid),
  private.can_edit_medicine(uuid),
  private.home_for(uuid)
to authenticated;

revoke all on function
  public.set_care_permission(uuid, boolean),
  public.set_group_sharing(uuid, boolean),
  public.create_group(text, boolean),
  public.register_push_token(text, text, integer)
from public, anon;
grant execute on function
  public.set_care_permission(uuid, boolean),
  public.set_group_sharing(uuid, boolean),
  public.create_group(text, boolean),
  public.register_push_token(text, text, integer)
to authenticated;

alter publication supabase_realtime add table public.care_permissions;
