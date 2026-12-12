-- An admin removes another member. Like leave_group, this deletes their medicines,
-- doses and invite codes in the group (by cascade).
--
-- It also revokes every other invite of the group: members can read all of them,
-- so the removed person may hold an unused code and could otherwise rejoin.

create function public.remove_member(p_group_id uuid, p_user_id uuid) returns void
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

  -- Group first, as in leave_group and join_group, so they cannot deadlock.
  perform 1 from public.groups where id = p_group_id for update;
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

revoke all on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
