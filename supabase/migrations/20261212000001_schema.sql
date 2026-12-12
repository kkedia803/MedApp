-- Tables and row integrity. Who may read or write them is in the next migration.

-- Nothing in `public` is reachable by app users unless a migration grants it.
-- (Functions also default to EXECUTE for PUBLIC: revoke that on each new function.)
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- Internal helpers and data. Not exposed through the API.
create schema private;
revoke all on schema private from public;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (display_name ~ '\S' and char_length(display_name) <= 60),
  -- International format, needed for wa.me links.
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  timezone text not null,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name ~ '\S' and char_length(name) <= 60),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.groups enable row level security;

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_id_idx on public.group_members (user_id);
alter table public.group_members enable row level security;

create table public.group_invites (
  -- 128 random bits.
  code text primary key default encode(extensions.gen_random_bytes(16), 'hex'),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null,
  expires_at timestamptz not null,
  max_uses integer not null check (max_uses between 1 and 20),
  uses integer not null default 0 check (uses >= 0 and uses <= max_uses),
  -- A code stops working when the person who made it leaves the group.
  foreign key (group_id, created_by)
    references public.group_members (group_id, user_id) on delete cascade
);
create index group_invites_member_idx on public.group_invites (group_id, created_by);
alter table public.group_invites enable row level security;

create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  for_user_id uuid not null references public.profiles (id) on delete cascade,
  -- Required on insert (trigger below); null only after that account is deleted.
  added_by uuid default auth.uid() references public.profiles (id) on delete set null,
  name text not null check (name ~ '\S' and char_length(name) <= 100),
  dose_text text not null check (dose_text ~ '\S' and char_length(dose_text) <= 100),
  notes text check (char_length(notes) <= 500),
  start_date date not null,
  end_date date check (end_date >= start_date),
  active boolean not null default true,
  -- The medicine's owner is a member; leaving the group removes their medicines there.
  foreign key (group_id, for_user_id)
    references public.group_members (group_id, user_id) on delete cascade,
  -- Target for doses, so a dose cannot disagree with its medicine.
  unique (id, group_id, for_user_id)
);
create index medicines_group_member_idx on public.medicines (group_id, for_user_id);
create index medicines_for_user_id_idx on public.medicines (for_user_id);
create index medicines_added_by_idx on public.medicines (added_by);
alter table public.medicines enable row level security;

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines (id) on delete cascade,
  -- Local time in the member's timezone.
  time_of_day time(0) not null,
  -- ISO weekdays, 1 = Monday to 7 = Sunday. Empty means every day.
  days_of_week smallint[] not null default '{}'
    check (
      days_of_week <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
      and cardinality(days_of_week) <= 7
      and coalesce(array_ndims(days_of_week), 1) = 1
    )
);
create index schedules_medicine_id_idx on public.schedules (medicine_id);
alter table public.schedules enable row level security;

create table public.doses (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null,
  group_id uuid not null,
  for_user_id uuid not null references public.profiles (id) on delete cascade,
  scheduled_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'taken', 'skipped', 'missed')),
  acted_at timestamptz,
  acted_by uuid references public.profiles (id) on delete set null,
  foreign key (medicine_id, group_id, for_user_id)
    references public.medicines (id, group_id, for_user_id) on delete cascade,
  unique (medicine_id, scheduled_at),
  -- Target for nudges, so a nudge can only go to the dose's owner.
  unique (id, for_user_id),
  check ((status in ('taken', 'skipped')) = (acted_at is not null)),
  check (status in ('taken', 'skipped') or acted_by is null)
);
create index doses_group_scheduled_idx on public.doses (group_id, scheduled_at);
create index doses_for_user_id_idx on public.doses (for_user_id);
create index doses_acted_by_idx on public.doses (acted_by);
create index doses_pending_idx on public.doses (scheduled_at) where status = 'pending';
alter table public.doses enable row level security;

create table public.nudges (
  id uuid primary key default gen_random_uuid(),
  dose_id uuid not null,
  from_user_id uuid not null default auth.uid()
    references public.profiles (id) on delete cascade,
  to_user_id uuid not null references public.profiles (id) on delete cascade,
  channel text not null check (channel in ('push', 'whatsapp')),
  created_at timestamptz not null default now(),
  foreign key (dose_id, to_user_id)
    references public.doses (id, for_user_id) on delete cascade,
  check (from_user_id <> to_user_id)
);
create index nudges_dose_idx on public.nudges (dose_id, created_at);
create index nudges_from_user_id_idx on public.nudges (from_user_id);
create index nudges_to_user_id_idx on public.nudges (to_user_id);
alter table public.nudges enable row level security;

create table public.push_tokens (
  -- One owner per device token, so a shared phone cannot get two people's pushes.
  token text primary key check (token ~ '\S' and char_length(token) <= 512),
  user_id uuid not null default auth.uid()
    references public.profiles (id) on delete cascade,
  platform text not null default 'android' check (platform in ('android')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_id_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;

-- Invite lookups per user, for rate limiting. Only the functions touch it.
create table private.invite_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index invite_attempts_user_idx on private.invite_attempts (user_id, attempted_at);
alter table private.invite_attempts enable row level security;

---------------------------------------------------------------------------
-- Triggers
---------------------------------------------------------------------------

create function private.check_timezone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'unknown time zone' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger check_timezone
  before insert or update of timezone on public.profiles
  for each row execute function private.check_timezone();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger touch_updated_at
  before insert or update on public.push_tokens
  for each row execute function private.touch_updated_at();

-- added_by must be a member when the medicine is added, and never changes.
-- It is not a foreign key to group_members: the adder may leave later.
-- An AFTER trigger, so Row Level Security rejects outsiders first.
create function private.check_added_by() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.group_members
      where group_id = new.group_id and user_id = new.added_by
    ) then
      raise exception 'added_by must be a member of the group' using errcode = '23514';
    end if;
  elsif new.added_by is distinct from old.added_by and new.added_by is not null then
    raise exception 'added_by cannot change' using errcode = '23514';
  end if;
  return null;
end;
$$;

create trigger check_added_by
  after insert or update of added_by on public.medicines
  for each row execute function private.check_added_by();

-- What app users may do to a dose. Server jobs (service_role, pg_cron and
-- SECURITY DEFINER functions) are not restricted: only they set `missed`.
create function private.guard_dose_status() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_owner_correcting boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  -- A repeat (double tap, stale confirm) keeps the first record.
  if new.status = old.status then
    return old;
  end if;

  if new.status = 'missed' then
    raise exception 'only the server can mark a dose missed' using errcode = '42501';
  end if;

  -- The dose owner can always correct a record that someone else made.
  v_owner_correcting := old.status in ('taken', 'skipped')
    and old.for_user_id = auth.uid()
    and old.acted_by is distinct from auth.uid();

  if new.status in ('taken', 'skipped') then
    if old.scheduled_at > now() + interval '1 hour' then
      raise exception 'this dose is not due yet' using errcode = 'PT422';
    end if;
    if old.status not in ('pending', 'missed') and not v_owner_correcting then
      raise exception 'dose already recorded' using errcode = 'PT409';
    end if;
    new.acted_by := auth.uid();
    new.acted_at := now();
    return new;
  end if;

  if new.status is distinct from 'pending' then
    return new; -- Not a status: the check constraint rejects it.
  end if;

  -- Undo (back to pending): your own record within 5 minutes, or the owner
  -- correcting someone else's at any time.
  if old.status not in ('taken', 'skipped')
    or (not v_owner_correcting and (
      old.acted_by is distinct from auth.uid()
      or old.acted_at < now() - interval '5 minutes'
    )) then
    raise exception 'this dose cannot be undone' using errcode = 'PT409';
  end if;
  new.acted_by := null;
  new.acted_at := null;
  if old.scheduled_at <= now() - interval '30 minutes' then
    new.status := 'missed';
  end if;
  return new;
end;
$$;

create trigger guard_dose_status
  before update on public.doses
  for each row execute function private.guard_dose_status();

-- Covers leaving and account deletion: drop an empty group, and keep an admin.
create function private.after_member_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Serialise with other joins and leaves of this group.
  perform 1 from public.groups where id = old.group_id for update;
  if not found then
    return null;
  end if;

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
  return null;
end;
$$;

create trigger after_member_removed
  after delete on public.group_members
  for each row execute function private.after_member_removed();

revoke all on function
  private.check_timezone(),
  private.touch_updated_at(),
  private.check_added_by(),
  private.guard_dose_status(),
  private.after_member_removed()
from public;
