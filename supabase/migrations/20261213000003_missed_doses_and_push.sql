-- Marking doses missed, and push: a queue in the database, sent by the
-- `send-push` Edge Function. Two kinds of push: `missed` tells the rest of a group
-- about a missed dose, `resync` silently tells a phone that someone else changed
-- its owner's doses or medicines.

create extension if not exists pg_net with schema extensions;

---------------------------------------------------------------------------
-- The queue
---------------------------------------------------------------------------

-- One row per dose that has had its missed alert, so it never gets a second one.
create table private.dose_alerts (
  dose_id uuid primary key references public.doses (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.dose_alerts enable row level security;

-- One row per push still to send to one device. Deleted once sent. Removing a
-- token (sign out, account deletion) removes what was waiting for it.
create table private.push_outbox (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('missed', 'resync')),
  token text not null references public.push_tokens (token) on delete cascade,
  -- Who it was meant for: the token may since have moved to someone else.
  user_id uuid not null,
  dose_id uuid references public.doses (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- A claimed row is left alone until this time, then retried.
  claimed_until timestamptz not null default '-infinity',
  attempts smallint not null default 0,
  check ((kind = 'missed') = (dose_id is not null))
);
create index push_outbox_token_idx on private.push_outbox (token);
create index push_outbox_dose_idx on private.push_outbox (dose_id);
-- Many changes in a row need only one resync.
create unique index push_outbox_resync_idx on private.push_outbox (token)
  where kind = 'resync' and attempts = 0;
alter table private.push_outbox enable row level security;

-- Calls the Edge Function, after the current transaction commits. Does nothing
-- until both secrets are in Vault (docs/SETUP.md). Never fails the caller: a push
-- problem must not undo someone's dose record.
create function private.send_pushes() returns void
language plpgsql set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets
  where name = 'push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets
  where name = 'push_function_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 30000
  );
exception when others then
  raise warning 'could not call the push function (%)', sqlstate;
end;
$$;

---------------------------------------------------------------------------
-- Missed doses
---------------------------------------------------------------------------

-- False once the medicine is stopped or the dose's time has been removed.
create function private.is_still_scheduled(p_medicine_id uuid, p_schedule_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.medicines m
    where m.id = p_medicine_id
      and m.active
      and (p_schedule_id is null or exists (
        select 1 from public.schedules s where s.id = p_schedule_id and s.medicine_id = m.id
      ))
  );
$$;

-- Marks doses missed 30 minutes after they were due. The group is told 15 minutes
-- later: a phone that was offline sends its queued Taken about that often. A dose
-- due over 6 hours ago (the server was down) is marked without an alert. p_now is
-- only passed by tests.
create function private.run_missed_doses(p_now timestamptz default now()) returns void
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
  select 'missed', t.token, t.user_id, d.id
  from fresh
  join public.doses d on d.id = fresh.dose_id
  join public.group_members gm on gm.group_id = d.group_id and gm.user_id <> d.for_user_id
  join public.push_tokens t on t.user_id = gm.user_id;

  -- Also retries whatever failed before.
  if exists (select 1 from private.push_outbox) then
    perform private.send_pushes();
  end if;
end;
$$;

---------------------------------------------------------------------------
-- Resync: someone else changed this person's doses or medicines.
---------------------------------------------------------------------------

create function private.queue_resync(p_user_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  -- Own changes are already on the phone; server jobs have no user.
  if auth.uid() is null or auth.uid() = p_user_id then
    return;
  end if;
  -- Updating a waiting row locks it, so it cannot be sent before this change commits.
  insert into private.push_outbox (kind, token, user_id)
  select 'resync', t.token, t.user_id from public.push_tokens t where t.user_id = p_user_id
  on conflict (token) where kind = 'resync' and attempts = 0
  do update set user_id = excluded.user_id, created_at = now();
  -- One call per transaction is enough.
  if found and current_setting('medapp.push_called', true) is distinct from 'yes' then
    perform set_config('medapp.push_called', 'yes', true);
    perform private.send_pushes();
  end if;
end;
$$;

create function private.resync_after_dose() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.queue_resync(new.for_user_id);
  return null;
end;
$$;

create trigger resync_after_dose
  after update of status on public.doses
  for each row
  when (old.status is distinct from new.status)
  execute function private.resync_after_dose();

create function private.resync_after_medicine() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform private.queue_resync(old.for_user_id);
  else
    perform private.queue_resync(new.for_user_id);
  end if;
  return null;
end;
$$;

create trigger resync_after_medicine
  after insert or delete on public.medicines
  for each row execute function private.resync_after_medicine();
create trigger resync_after_medicine_change
  after update of name, dose_text, start_date, end_date, active on public.medicines
  for each row
  when (
    (old.name, old.dose_text, old.start_date, old.end_date, old.active)
      is distinct from (new.name, new.dose_text, new.start_date, new.end_date, new.active)
  )
  execute function private.resync_after_medicine();

create function private.resync_after_schedule() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid;
begin
  -- Nothing is found when the medicine itself is being deleted (handled above).
  select for_user_id into v_user_id from public.medicines
  where id = case when tg_op = 'DELETE' then old.medicine_id else new.medicine_id end;
  if found then
    perform private.queue_resync(v_user_id);
  end if;
  return null;
end;
$$;

create trigger resync_after_schedule
  after insert or delete on public.schedules
  for each row execute function private.resync_after_schedule();
create trigger resync_after_schedule_change
  after update of time_of_day, days_of_week on public.schedules
  for each row
  when (
    (old.time_of_day, old.days_of_week) is distinct from (new.time_of_day, new.days_of_week)
  )
  execute function private.resync_after_schedule();

---------------------------------------------------------------------------
-- For the Edge Function only (service_role).
---------------------------------------------------------------------------

-- Takes up to p_limit pushes to send now. Each is held for 2 minutes; one that is
-- not reported done is handed out again, 5 times at most.
create function public.claim_pushes(p_limit integer default 100)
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

-- p_done: sent, or never going to be. p_dead_tokens: devices Expo no longer knows.
create function public.finish_pushes(p_done bigint[], p_dead_tokens text[] default '{}')
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_outbox where id = any (p_done);
  delete from public.push_tokens where token = any (p_dead_tokens);
end;
$$;

---------------------------------------------------------------------------
-- Registering a device
---------------------------------------------------------------------------

-- A token belongs to whoever is signed in on that phone. It moves here even when
-- the previous person's sign out could not remove it (offline), which a direct
-- upsert may not do. Only someone who has the token can name it.
create function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.push_tokens (token, user_id) values (p_token, v_uid)
  on conflict (token) do update set user_id = excluded.user_id;
end;
$$;

revoke all on function
  private.send_pushes(),
  private.is_still_scheduled(uuid, uuid),
  private.run_missed_doses(timestamptz),
  private.queue_resync(uuid),
  private.resync_after_dose(),
  private.resync_after_medicine(),
  private.resync_after_schedule()
from public;

revoke all on function
  public.claim_pushes(integer),
  public.finish_pushes(bigint[], text[]),
  public.register_push_token(text)
from public, anon, authenticated;

grant execute on function
  public.claim_pushes(integer),
  public.finish_pushes(bigint[], text[])
to service_role;
grant execute on function public.register_push_token(text) to authenticated;

select cron.schedule('missed-doses', '*/5 * * * *', 'select private.run_missed_doses()');
