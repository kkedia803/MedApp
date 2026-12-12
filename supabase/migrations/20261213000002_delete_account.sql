-- Account deletion, asked for by the account's owner.
--
-- Deleting the auth user cascades: their profile, memberships, medicines and doses,
-- invite codes, nudges and push tokens go. Medicines and dose records they made for
-- others stay without their id, an empty group is dropped and a group left without
-- an admin gets one (see the triggers in the schema).

-- It takes no argument, so that nobody can name another account. A repeat by the
-- same, already deleted, user deletes nothing and succeeds.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
