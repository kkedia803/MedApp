-- Expiry date, quantity left and a photo for a medicine, all optional; the quantity goes
-- down when a dose is recorded as taken. Nothing here changes what an installed app sends.
alter table public.medicines
  add column expiry_date date,
  -- In whatever the dose text counts: tablets, drops, ml.
  add column quantity numeric(8, 2) check (quantity >= 0 and quantity <= 99999),
  -- The photo's name in the private storage bucket; only the medicine-photo Edge Function
  -- reads or writes the file. Always under the medicine's own folder.
  add column photo_key text check (photo_key ~ '^medicines/[0-9a-f-]{36}/[0-9a-f]{32}\.jpg$');

-- What a taken dose took out of the quantity, so undoing it puts back exactly that.
alter table public.doses
  add column quantity_used numeric(8, 2) check (quantity_used >= 0);

-- No insert or update grant for the three new columns: set_medicine_stock and
-- set_medicine_photo below are the only ways in. Selecting needs no new grant (table-wide).

---------------------------------------------------------------------------
-- Deduction
---------------------------------------------------------------------------

-- How much one dose is: the number the dose text starts with ("2 tablets" is 2, "1/2 tablet"
-- is 0.5, "2.5 ml" is 2.5). 1 when there is no number ("one tablet", "a spoon"), and also
-- when the number is a strength, not a count ("500 mg" is one 500 mg tablet), or too long to be
-- a count ("60000 IU": the whole number must match, never a prefix of it).
create function private.dose_amount(p_dose_text text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  v_match text[];
  v_amount numeric;
  v_word text;
begin
  v_match := regexp_match(p_dose_text, '^\s*(\d{1,4})\s*/\s*(\d{1,4})(?!\d)\s*([[:alpha:]%]*)');
  if v_match is not null and v_match[2]::numeric > 0 then
    v_amount := v_match[1]::numeric / v_match[2]::numeric;
    v_word := v_match[3];
  else
    v_match := regexp_match(p_dose_text, '^\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d|\.\d)\s*([[:alpha:]%]*)');
    if v_match is not null then
      v_amount := v_match[1]::numeric;
      v_word := v_match[2];
    end if;
  end if;
  if v_amount is null or v_amount <= 0
    or lower(coalesce(v_word, '')) in
      ('mg', 'mcg', 'ug', 'g', 'gm', 'gram', 'grams', 'milligram', 'milligrams', 'iu', 'meq', 'mmol', '%')
  then
    return 1;
  end if;
  return greatest(round(v_amount, 2), 0.01);
end;
$$;

-- Called by set_dose_status with the dose and its medicine already locked.
create function private.take_stock(p_dose_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_medicine_id uuid;
  v_dose_text text;
  v_quantity numeric;
  v_used numeric;
begin
  select m.id, m.dose_text, m.quantity into v_medicine_id, v_dose_text, v_quantity
  from public.doses d join public.medicines m on m.id = d.medicine_id
  where d.id = p_dose_id;
  -- No quantity entered: nothing is counted.
  if v_quantity is null then
    return;
  end if;
  v_used := least(v_quantity, private.dose_amount(v_dose_text));
  update public.medicines set quantity = quantity - v_used where id = v_medicine_id;
  update public.doses set quantity_used = v_used where id = p_dose_id;
end;
$$;

create function private.return_stock(p_dose_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_medicine_id uuid;
  v_used numeric;
begin
  select medicine_id, quantity_used into v_medicine_id, v_used
  from public.doses where id = p_dose_id;
  if v_used is null then
    return;
  end if;
  -- Not if the quantity was cleared meanwhile.
  update public.medicines set quantity = least(99999, quantity + v_used)
  where id = v_medicine_id and quantity is not null;
  update public.doses set quantity_used = null where id = p_dose_id;
end;
$$;

-- As in 20261212000008, plus the quantity: a dose becoming Taken takes its amount out,
-- one leaving Taken (Skipped, or undone) puts it back. A repeat changes nothing. The
-- medicine is locked before the dose, the order update_medicine uses.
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
  where id = p_dose_id and private.is_group_member(group_id);
  if found then
    perform 1 from public.medicines where id = v_medicine_id for no key update;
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

---------------------------------------------------------------------------
-- Changing the stock and the photo
---------------------------------------------------------------------------

-- Sets the quantity and/or the expiry date exactly as given; null clears one. Only a field
-- whose p_set_ flag is true is touched, so editing one never overwrites the other with a stale
-- value (a dose recorded meanwhile has already lowered the quantity). Any member of the group
-- can, like editing a medicine. A new quantity replaces the old one, whatever was recorded
-- since, and doses recorded before it no longer give anything back when corrected.
create function public.set_medicine_stock(p_medicine_id uuid, p_quantity numeric, p_expiry_date date,
  p_set_quantity boolean default true, p_set_expiry boolean default true)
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
  where id = p_medicine_id and private.is_group_member(group_id);
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;
  if p_set_quantity then
    update public.doses set quantity_used = null
    where medicine_id = p_medicine_id and quantity_used is not null;
  end if;
end;
$$;

-- Records which stored file is the medicine's photo (null: none). Only the medicine-photo
-- Edge Function can call this, after checking the sign-in: the app must never choose a file
-- name, or an old one could be attached again under another group. p_user_id is the person
-- the function acts for; they must be in the medicine's group.
create function public.set_medicine_photo(p_medicine_id uuid, p_photo_key text, p_user_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_photo_key is not null and left(p_photo_key, 10 + 36 + 1) <> 'medicines/' || p_medicine_id || '/' then
    raise exception 'that photo belongs to another medicine' using errcode = '22023';
  end if;
  update public.medicines m set photo_key = p_photo_key
  where m.id = p_medicine_id and exists (
    select 1 from public.group_members gm where gm.group_id = m.group_id and gm.user_id = p_user_id
  );
  if not found then
    raise exception 'medicine not found' using errcode = 'PT404';
  end if;
  -- The file is in use now, so it is no longer waiting to be swept (reserve_photo_upload).
  delete from private.photo_purges where photo_key = p_photo_key;
end;
$$;

---------------------------------------------------------------------------
-- Deleting stored photos
---------------------------------------------------------------------------

-- A photo nobody points at any more (replaced, removed, its medicine deleted, its owner
-- left the group or deleted their account) waits here until the Edge Function has deleted
-- the file. Not reachable from the app.
create table private.photo_purges (
  id bigint generated always as identity primary key,
  photo_key text not null,
  attempts integer not null default 0,
  claimed_until timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table private.photo_purges enable row level security;

create function private.queue_photo_purge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.photo_key is not null
    and (tg_op = 'DELETE' or new.photo_key is distinct from old.photo_key) then
    insert into private.photo_purges (photo_key) values (old.photo_key);
  end if;
  return null;
end;
$$;

-- Called before a file is stored. If the upload is never recorded (a lost answer, a crash,
-- a refusal), the file is deleted an hour later like any other unused one.
create function public.reserve_photo_upload(p_photo_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.photo_purges (photo_key, claimed_until)
  values (p_photo_key, now() + interval '1 hour');
end;
$$;

create trigger queue_photo_purge_on_delete
  after delete on public.medicines
  for each row execute function private.queue_photo_purge();
create trigger queue_photo_purge_on_change
  after update of photo_key on public.medicines
  for each row
  when (old.photo_key is not null and new.photo_key is distinct from old.photo_key)
  execute function private.queue_photo_purge();

-- Takes up to p_limit files to delete now. Each is held for 5 minutes; one not reported done
-- is handed out again, each time after a longer wait (up to about 2 days), and never dropped:
-- a storage outage must not leave a private photo behind with no record of it.
create function public.claim_photo_purges(p_limit integer default 50)
returns table (id bigint, photo_key text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- Never hand out a file a medicine points at.
  delete from private.photo_purges p using public.medicines m where m.photo_key = p.photo_key;
  return query
  with picked as (
    select p.id from private.photo_purges p
    where p.claimed_until <= now()
    order by p.id
    limit p_limit
    for update skip locked
  )
  update private.photo_purges o
  set attempts = o.attempts + 1,
    claimed_until = now() + interval '5 minutes' * power(3, least(o.attempts, 6))
  from picked
  where o.id = picked.id
  returning o.id, o.photo_key;
end;
$$;

create function public.finish_photo_purges(p_done bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.photo_purges where id = any (p_done);
end;
$$;

-- Calls the Edge Function when something waits. Does nothing until both secrets are in
-- Vault (docs/SETUP.md). Never fails the caller.
create function private.purge_photos() returns void
language plpgsql set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (
    select 1 from private.photo_purges where claimed_until <= now()
  ) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets
  where name = 'photo_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets
  where name = 'photo_function_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-action', 'purge',
      'x-photo-secret', v_secret),
    timeout_milliseconds := 30000
  );
exception when others then
  raise warning 'could not call the photo function (%)', sqlstate;
end;
$$;

---------------------------------------------------------------------------
-- Where the photos are
---------------------------------------------------------------------------

-- Private, JPEG only, 1 MB a file. There are deliberately no policies on storage.objects for
-- it: the app cannot list, read or write it, only the medicine-photo function (service role)
-- can, after checking the caller's group.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('medicine-photos', 'medicine-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

---------------------------------------------------------------------------
-- Access
---------------------------------------------------------------------------

revoke all on function
  private.dose_amount(text),
  private.take_stock(uuid),
  private.return_stock(uuid),
  private.queue_photo_purge(),
  private.purge_photos()
from public;

revoke all on function public.set_medicine_stock(uuid, numeric, date, boolean, boolean)
from public, anon;
grant execute on function public.set_medicine_stock(uuid, numeric, date, boolean, boolean)
to authenticated;

-- Only the Edge Function (service role) calls these.
revoke all on function
  public.set_medicine_photo(uuid, text, uuid),
  public.reserve_photo_upload(text),
  public.claim_photo_purges(integer),
  public.finish_photo_purges(bigint[])
from public, anon, authenticated;
grant execute on function
  public.set_medicine_photo(uuid, text, uuid),
  public.reserve_photo_upload(text),
  public.claim_photo_purges(integer),
  public.finish_photo_purges(bigint[])
to service_role;

select cron.schedule('photo-purge', '*/10 * * * *', 'select private.purge_photos()');
