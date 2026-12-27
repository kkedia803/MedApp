-- Push text in the recipient's language, which is the language of the phone it is sent to.
-- 1.2.0 sends no language (English), and a deployed send-push that predates this ignores the
-- extra column, so either can be updated first.

alter table public.push_tokens
  add column language text not null default 'en' check (language in ('en', 'hi'));

drop function public.register_push_token(text);

-- As in 20261213000005, plus the language. An unknown one is English.
create function public.register_push_token(p_token text, p_language text default 'en')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_language text := case when p_language = 'hi' then 'hi' else 'en' end;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_token is null or length(p_token) > 200
    or p_token !~ '^Expo(nent)?PushToken\[[^]]+\]$' then
    raise exception 'not an Expo push token' using errcode = 'PT422';
  end if;
  insert into public.push_tokens (token, user_id, language) values (p_token, v_uid, v_language)
  on conflict (token) do update set user_id = excluded.user_id, language = excluded.language;
  delete from public.push_tokens where token in (
    select t.token from public.push_tokens t where t.user_id = v_uid
    order by (t.token = p_token) desc, t.updated_at desc, t.token
    offset 5
  );
end;
$$;

drop function public.claim_pushes(integer);

-- As in 20261213000004, also returning the device's language.
create function public.claim_pushes(p_limit integer default 100)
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
  select c.id, c.token, c.kind, c.dose_id, d.group_id, t.language
  from claimed c
  join public.push_tokens t on t.token = c.token
  left join public.doses d on d.id = c.dose_id
  order by c.id;
end;
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
revoke all on function public.claim_pushes(integer) from public, anon, authenticated;
grant execute on function public.claim_pushes(integer) to service_role;
