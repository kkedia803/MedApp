-- Database functions the app calls (supabase.rpc) to manage groups and invites.
-- They are the only way to change groups and memberships.
--
-- preview_invite and join_group report bad codes as a status, not an error: an
-- error would roll back the attempt and defeat the rate limit. They return jsonb
-- (a single value) so that no request filter can turn a result into an error.

-- At most 10 invite lookups per user in 15 minutes, preview and join combined.
create function private.allow_invite_attempt(p_user_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  -- One at a time per user, so parallel requests cannot slip past the count.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('invite_attempt:' || p_user_id::text, 0));

  delete from private.invite_attempts
  where user_id = p_user_id and attempted_at <= now() - interval '15 minutes';

  if (select count(*) from private.invite_attempts where user_id = p_user_id) >= 10 then
    return false;
  end if;

  insert into private.invite_attempts (user_id) values (p_user_id);
  return true;
end;
$$;
revoke all on function private.allow_invite_attempt(uuid) from public;

create function public.create_group(p_name text) returns public.groups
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

  return v_group;
end;
$$;

-- Any member can invite. One use and 7 days unless asked otherwise.
create function public.create_invite(
  p_group_id uuid,
  p_max_uses integer default 1,
  p_expires_in_hours integer default 168
) returns public.group_invites
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.group_invites;
begin
  if v_uid is null or not private.is_group_member(p_group_id) then
    raise exception 'not a member of this group' using errcode = '42501';
  end if;
  if p_max_uses is null or p_max_uses not between 1 and 20 then
    raise exception 'max uses must be between 1 and 20' using errcode = '22023';
  end if;
  if p_expires_in_hours is null or p_expires_in_hours not between 1 and 720 then
    raise exception 'expiry must be between 1 and 720 hours' using errcode = '22023';
  end if;

  insert into public.group_invites (group_id, created_by, expires_at, max_uses)
  values (p_group_id, v_uid, now() + make_interval(hours => p_expires_in_hours), p_max_uses)
  returning * into v_invite;

  return v_invite;
end;
$$;

-- {status, group_name?}. status: valid | member | invalid | expired | used_up |
-- rate_limited. group_name only for valid and member. Changes no membership.
create function public.preview_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.group_invites;
  v_status text;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not private.allow_invite_attempt(v_uid) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  select * into v_invite from public.group_invites where code = lower(btrim(p_code));
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  if private.is_group_member(v_invite.group_id) then
    v_status := 'member';
  elsif v_invite.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  elsif v_invite.uses >= v_invite.max_uses then
    return jsonb_build_object('status', 'used_up');
  else
    v_status := 'valid';
  end if;

  return jsonb_build_object(
    'status', v_status,
    'group_name', (select name from public.groups where id = v_invite.group_id)
  );
end;
$$;

-- {status, group_id?}. status: joined | member | invalid | expired | used_up |
-- rate_limited. group_id only for joined and member.
create function public.join_group(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := lower(btrim(p_code));
  v_group_id uuid;
  v_invite public.group_invites;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'create your profile first' using errcode = 'P0001';
  end if;
  if not private.allow_invite_attempt(v_uid) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  select group_id into v_group_id from public.group_invites where code = v_code;
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  -- Lock the group, then the invite (same order as leaving, so no deadlock).
  -- The invite lock makes concurrent joins count uses one at a time.
  perform 1 from public.groups where id = v_group_id for key share;
  select * into v_invite from public.group_invites where code = v_code for update;
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  if private.is_group_member(v_group_id) then
    return jsonb_build_object('status', 'member', 'group_id', v_group_id);
  end if;
  if v_invite.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;
  if v_invite.uses >= v_invite.max_uses then
    return jsonb_build_object('status', 'used_up');
  end if;

  insert into public.group_members (group_id, user_id)
  values (v_group_id, v_uid)
  on conflict do nothing;
  if not found then
    return jsonb_build_object('status', 'member', 'group_id', v_group_id);
  end if;

  update public.group_invites set uses = uses + 1 where code = v_code;

  return jsonb_build_object('status', 'joined', 'group_id', v_group_id);
end;
$$;

-- Removes your medicines, doses and invite codes in that group (by cascade). The
-- last member leaving deletes the group; the last admin leaving promotes another.
create function public.leave_group(p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not private.is_group_member(p_group_id) then
    raise exception 'not a member of this group' using errcode = '42501';
  end if;

  perform 1 from public.groups where id = p_group_id for update;
  delete from public.group_members where group_id = p_group_id and user_id = v_uid;
end;
$$;

revoke all on function
  public.create_group(text),
  public.create_invite(uuid, integer, integer),
  public.preview_invite(text),
  public.join_group(text),
  public.leave_group(uuid)
from public, anon;

grant execute on function
  public.create_group(text),
  public.create_invite(uuid, integer, integer),
  public.preview_invite(text),
  public.join_group(text),
  public.leave_group(uuid)
to authenticated;
