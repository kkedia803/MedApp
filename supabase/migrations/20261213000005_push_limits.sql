-- Limits on push: which tokens are accepted, how many one person keeps, and how
-- often one phone is sent a resync.

---------------------------------------------------------------------------
-- Tokens
---------------------------------------------------------------------------

-- register_push_token is now the only way in, so its checks cannot be skipped.
revoke insert (token, user_id, platform), update (token, user_id, platform)
  on public.push_tokens from authenticated;

-- As before, plus: only an Expo push token, and each person keeps the 5 most
-- recently registered.
create or replace function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_token is null or length(p_token) > 200
    or p_token !~ '^Expo(nent)?PushToken\[[^]]+\]$' then
    raise exception 'not an Expo push token' using errcode = 'PT422';
  end if;
  insert into public.push_tokens (token, user_id) values (p_token, v_uid)
  on conflict (token) do update set user_id = excluded.user_id;
  delete from public.push_tokens where token in (
    select t.token from public.push_tokens t where t.user_id = v_uid
    order by (t.token = p_token) desc, t.updated_at desc, t.token
    offset 5
  );
end;
$$;

---------------------------------------------------------------------------
-- Resync: at most one a minute to each phone.
---------------------------------------------------------------------------

-- When the latest resync for a device could first be sent. The outbox cannot
-- say: rows are deleted once sent.
create table private.resync_times (
  token text primary key references public.push_tokens (token) on delete cascade,
  send_at timestamptz not null
);
alter table private.resync_times enable row level security;

-- As before, but one following another within 60 seconds is held until the 60
-- seconds are over, not dropped: the phone may have synced before this change.
-- Further changes meanwhile share the held one.
create or replace function private.queue_resync(p_user_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_due boolean;
begin
  -- Own changes are already on the phone; server jobs have no user.
  if auth.uid() is null or auth.uid() = p_user_id then
    return;
  end if;
  -- Updating a waiting row locks it, so it cannot be sent before this change commits.
  with queued as (
    insert into private.push_outbox as o (kind, token, user_id, claimed_until)
    select 'resync', t.token, t.user_id, coalesce(r.send_at + interval '60 seconds', '-infinity')
    from public.push_tokens t
    left join private.resync_times r on r.token = t.token
    where t.user_id = p_user_id
    on conflict (token) where kind = 'resync' and attempts = 0
    do update set user_id = excluded.user_id, created_at = now()
    returning o.token, o.claimed_until
  ), noted as (
    insert into private.resync_times (token, send_at)
    select q.token, greatest(q.claimed_until, now()) from queued q
    on conflict (token) do update set send_at = excluded.send_at
    returning send_at
  )
  select bool_or(n.send_at <= now()) into v_due from noted n;
  -- One call per transaction is enough.
  if v_due and current_setting('medapp.push_called', true) is distinct from 'yes' then
    perform set_config('medapp.push_called', 'yes', true);
    perform private.send_pushes();
  end if;
end;
$$;

-- Nothing else runs when a held resync falls due.
select cron.schedule('held-resyncs', '* * * * *', $job$
  select private.send_pushes() where exists (
    select 1 from private.push_outbox
    where kind = 'resync' and attempts = 0 and claimed_until <= now()
  )
$job$);
