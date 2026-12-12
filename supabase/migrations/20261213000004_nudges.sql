-- Push nudges: recorded and rate-limited here, sent through the push queue.
-- (WhatsApp nudges are a plain insert by the app; see the access migration.)

alter table private.push_outbox
  drop constraint push_outbox_kind_check,
  drop constraint push_outbox_check,
  add constraint push_outbox_kind_check check (kind in ('missed', 'resync', 'nudge')),
  add constraint push_outbox_check check ((kind = 'resync') = (dose_id is null));

-- The only way to record a push nudge. One per dose per 15 minutes, whoever sends
-- it. `result` is 'sent', 'limited' (try again at `next_at`), 'no-device' (the
-- person has no phone registered) or 'closed' (recorded or no longer scheduled).
-- Only 'sent' records anything or counts towards the limit.
create function public.send_nudge(p_dose_id uuid)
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
  where id = p_dose_id and private.is_group_member(group_id)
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

revoke all on function public.send_nudge(uuid) from public, anon;
grant execute on function public.send_nudge(uuid) to authenticated;

-- As before, plus: a nudge is dropped once its dose is closed, or if it could not
-- be sent within 15 minutes.
create or replace function public.claim_pushes(p_limit integer default 100)
returns table (id bigint, token text, kind text, dose_id uuid, group_id uuid)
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
      join public.group_members gm on gm.group_id = d.group_id and gm.user_id = o.user_id
      where d.id = o.dose_id
        and d.status = 'missed'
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
    returning o.id, o.token, o.kind, o.dose_id
  )
  select c.id, c.token, c.kind, c.dose_id, d.group_id
  from claimed c
  left join public.doses d on d.id = c.dose_id
  order by c.id;
end;
$$;
