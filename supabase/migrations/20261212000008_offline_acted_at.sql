-- A Taken or Skipped queued offline records when it was tapped, not when it arrived.
-- p_acted_at is optional. Everything else in set_dose_status is unchanged. The old
-- function is dropped so that a call without the new argument is not ambiguous.
drop function public.set_dose_status(uuid, text, integer);

create function public.set_dose_status(p_dose_id uuid, p_status text, p_revision integer,
  p_acted_at timestamptz default null)
returns public.doses
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_dose public.doses;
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

  -- The row lock makes concurrent calls take turns, each seeing the latest record.
  select * into v_dose from public.doses
  where id = p_dose_id and private.is_group_member(group_id)
  for update;
  if not found then
    raise exception 'dose not found' using errcode = 'PT404';
  end if;

  -- A repeat (double tap, stale confirm) keeps the first record.
  if p_status = v_dose.status then
    return v_dose;
  end if;
  if p_revision <> v_dose.revision then
    raise exception 'this dose changed since you loaded it' using errcode = 'PT409';
  end if;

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
    where id = p_dose_id
    returning * into v_dose;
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
  update public.doses set
    status = case
      when scheduled_at <= now() - interval '30 minutes' then 'missed'
      else 'pending'
    end,
    acted_by = null,
    acted_at = null
  where id = p_dose_id
  returning * into v_dose;
  return v_dose;
end;
$$;

revoke all on function public.set_dose_status(uuid, text, integer, timestamptz) from public, anon;
grant execute on function public.set_dose_status(uuid, text, integer, timestamptz) to authenticated;
