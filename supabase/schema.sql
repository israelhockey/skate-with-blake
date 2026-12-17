-- Skate With Blake: bookings backend (Supabase / Postgres)
-- No sign-in. Tables are fully locked; everything goes through functions:
--   * submit_lesson_request(payload)  - public booking form (add only)
--   * get_prices() is public (the website reads prices).
--   * coach_load(key) / coach_save_board(key, data) / coach_delete_request(key, id)
--     and coach_save_prices(key, prices)
--     need the coach's private link key. Only a SHA-256 hash of the key is stored.

create table if not exists public.coach_keys (
  key_hash text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.lesson_requests (
  id uuid primary key default gen_random_uuid(),
  public_id text unique not null,
  created_at timestamptz not null default now(),
  status text not null default 'pending',
  data jsonb not null
);
create index if not exists lesson_requests_created_at on public.lesson_requests (created_at desc);

-- One row holding the coach board (groupings, confirmations, paid / texted flags).
create table if not exists public.board_state (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{"lessons":{}}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.board_state (id) values (1) on conflict (id) do nothing;

alter table public.coach_keys enable row level security;
alter table public.lesson_requests enable row level security;
alter table public.board_state enable row level security;
revoke all on public.lesson_requests, public.board_state, public.coach_keys from anon, authenticated;

create or replace function public.coach_key_ok(k text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select k is not null and length(k) >= 32 and exists (
    select 1 from public.coach_keys where key_hash = encode(extensions.digest(k, 'sha256'), 'hex')
  );
$$;

-- Public booking form: the only way to add a request.
create or replace function public.submit_lesson_request(payload jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare pid text;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then raise exception 'invalid request'; end if;
  if octet_length(payload::text) > 20000 then raise exception 'request too large'; end if;
  if coalesce(payload #>> '{player,first}', '') = '' or coalesce(payload #>> '{contact,phone}', '') = '' then
    raise exception 'missing details';
  end if;
  if coalesce(payload ->> 'track', '') not in ('adult', 'youth') then raise exception 'invalid track'; end if;
  if coalesce(payload #>> '{lesson,format}', '') not in ('private', 'semi', 'group') then raise exception 'invalid lesson type'; end if;
  if (select count(*) from public.lesson_requests where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'too many requests, please try again in a few minutes';
  end if;
  pid := 'SWB-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  insert into public.lesson_requests (public_id, data) values (pid, payload - 'id' - 'status' - 'demo');
  return pid;
end;
$$;

-- Coach: load every request plus the board.
create or replace function public.coach_load(k text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'requests', coalesce((
      select jsonb_agg(r.data || jsonb_build_object('id', r.public_id, 'submittedAt', r.created_at, 'status', r.status) order by r.created_at)
      from public.lesson_requests r), '[]'::jsonb),
    'board', (select b.data from public.board_state b where b.id = 1),
    'boardUpdatedAt', (select b.updated_at from public.board_state b where b.id = 1)
  );
end;
$$;

-- Coach: save the board (groupings, confirmations, paid, texted).
create or replace function public.coach_save_board(k text, board jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare ts timestamptz;
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  if board is null or jsonb_typeof(board) <> 'object' or octet_length(board::text) > 500000 then raise exception 'invalid board'; end if;
  update public.board_state set data = board, updated_at = now() where id = 1 returning updated_at into ts;
  return ts;
end;
$$;

-- Coach: remove a request (spam, duplicates, cancellations).
create or replace function public.coach_delete_request(k text, request_id text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  delete from public.lesson_requests where public_id = request_id;
  return found;
end;
$$;

revoke all on function public.coach_key_ok(text) from public, anon, authenticated;
revoke all on function public.submit_lesson_request(jsonb) from public;
revoke all on function public.coach_load(text) from public;
revoke all on function public.coach_save_board(text, jsonb) from public;
revoke all on function public.coach_delete_request(text, text) from public;
grant execute on function public.submit_lesson_request(jsonb) to anon, authenticated;
grant execute on function public.coach_load(text) to anon, authenticated;
grant execute on function public.coach_save_board(text, jsonb) to anon, authenticated;
grant execute on function public.coach_delete_request(text, text) to anon, authenticated;
-- ---------- Prices (edited on the coach page, read by the website) ----------
create table if not exists public.site_prices (
  id int primary key default 1 check (id = 1),
  prices jsonb not null default '{"private":150,"semi":100,"group":80}',
  updated_at timestamptz not null default now()
);
insert into public.site_prices (id) values (1) on conflict (id) do nothing;
alter table public.site_prices enable row level security;
revoke all on public.site_prices from anon, authenticated;

create or replace function public.get_prices() returns jsonb
language sql stable security definer set search_path = public as $$
  select prices from public.site_prices where id = 1;
$$;

create or replace function public.coach_save_prices(k text, prices jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare clean jsonb := '{}'; f text; v numeric;
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  foreach f in array array['private','semi','group'] loop
    if coalesce(jsonb_typeof(prices -> f), '') <> 'number' then raise exception 'invalid price'; end if;
    v := (prices ->> f)::numeric;
    if v <> trunc(v) or v < 1 or v > 2000 then raise exception 'invalid price'; end if;
    clean := clean || jsonb_build_object(f, v::int);
  end loop;
  update public.site_prices set prices = clean, updated_at = now() where id = 1;
  return clean;
end $$;

revoke all on function public.get_prices() from public;
revoke all on function public.coach_save_prices(text, jsonb) from public;
grant execute on function public.get_prices() to anon, authenticated;
grant execute on function public.coach_save_prices(text, jsonb) to anon, authenticated;
-- ---------- Northlake Pro Time (ice times) ----------
-- Every hour the database reads the rink's Finnly page for Hockey Pro Time
-- (activity 31928) and keeps the session list. The website reads it with get_pro_time().
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.pro_time (
  id int primary key default 1 check (id = 1),
  sessions jsonb not null default '[]',
  fetched_at timestamptz,
  last_request bigint,
  last_error text,
  source_url text not null default 'https://scmultisportfb.finnlyconnect.com/registration/activityitemv2/31928'
);
insert into public.pro_time (id) values (1) on conflict (id) do nothing;
alter table public.pro_time enable row level security;
revoke all on public.pro_time from anon, authenticated;

-- Read the last fetched page (if it has arrived) into the session list.
create or replace function public.pro_time_collect() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare rid bigint; r record; arr text; clean jsonb;
begin
  select last_request into rid from public.pro_time where id = 1;
  if rid is null then return 'nothing pending'; end if;
  select status_code, content, error_msg into r from net._http_response where id = rid;
  if not found then return 'still waiting'; end if;
  if r.status_code is distinct from 200 then
    update public.pro_time set last_error = coalesce(r.error_msg, 'HTTP ' || r.status_code), last_request = null where id = 1;
    return 'error';
  end if;
  arr := substring(r.content from 'registrationScheduleList: (\[[^' || chr(10) || ']*\]),');
  if arr is null then
    update public.pro_time set last_error = 'schedule not found on page', last_request = null where id = 1;
    return 'not found';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'date',  to_char((x->>'Start')::timestamp, 'YYYY-MM-DD'),
           'start', to_char((x->>'Start')::timestamp, 'HH24:MI'),
           'end',   to_char((x->>'End')::timestamp, 'HH24:MI'),
           'spots', nullif(x->>'RemainingSpots','')::int,
           'rink',  x->>'DisplayFacility') order by (x->>'Start')), '[]')
    into clean from jsonb_array_elements(arr::jsonb) x;
  update public.pro_time set sessions = clean, fetched_at = now(), last_error = null, last_request = null where id = 1;
  return 'ok: ' || jsonb_array_length(clean) || ' sessions';
end $$;

-- Ask for a fresh copy of the page (the answer arrives a few seconds later).
create or replace function public.pro_time_request() returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare rid bigint; url text;
begin
  perform public.pro_time_collect();
  select source_url into url from public.pro_time where id = 1;
  select net.http_get(
    url := url,
    headers := jsonb_build_object('User-Agent', 'Mozilla/5.0 (compatible; SkateWithBlake schedule check)', 'Accept', 'text/html'),
    timeout_milliseconds := 30000) into rid;
  update public.pro_time set last_request = rid where id = 1;
  return rid;
end $$;

-- Public: upcoming sessions for the website.
create or replace function public.get_pro_time() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'fetched_at', fetched_at,
    'sessions', coalesce((select jsonb_agg(s) from jsonb_array_elements(sessions) s
                          where (s->>'date')::date >= (now() at time zone 'America/Chicago')::date), '[]'))
  from public.pro_time where id = 1;
$$;

revoke all on function public.pro_time_collect() from public, anon, authenticated;
revoke all on function public.pro_time_request() from public, anon, authenticated;
revoke all on function public.get_pro_time() from public;
grant execute on function public.get_pro_time() to anon, authenticated;

-- Hourly: fetch at :00, read it in at :03.
select cron.unschedule(jobid) from cron.job where jobname in ('swb-protime-fetch', 'swb-protime-collect');
select cron.schedule('swb-protime-fetch', '0 * * * *', $$select public.pro_time_request()$$);
select cron.schedule('swb-protime-collect', '3 * * * *', $$select public.pro_time_collect()$$);

-- First fetch now.
select public.pro_time_request() as first_request;
-- ---------- New-booking emails (sent by the database) ----------
-- The email carries a one-tap link that opens the request on the coach board,
-- so the coach key lives here (locked, never readable from the website).
create table if not exists public.coach_secret (
  id int primary key default 1 check (id = 1),
  coach_key text not null,
  notify_email text not null default 'Skatewithblake7@gmail.com'
);
alter table public.coach_secret enable row level security;
revoke all on public.coach_secret from anon, authenticated;

create or replace function public.send_booking_email(pid text, mail jsonb) returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare sec record; body jsonb; n int := 0; e jsonb; lbl text; val text;
begin
  select * into sec from public.coach_secret where id = 1;
  if not found then return null; end if;
  -- FormSubmit lists fields in the order received; jsonb sorts keys by length,
  -- so each label is padded one space longer than the last (spaces don't show).
  body := jsonb_build_object(
    '_subject', left(coalesce(nullif(mail->>'subject',''), 'New lesson request'), 150),
    '_template', 'table', '_captcha', 'false');
  if coalesce(mail->>'replyto','') ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    body := body || jsonb_build_object('_replyto', mail->>'replyto');
  end if;
  body := body || jsonb_build_object(rpad('Open this request', 60 + n),
    'https://skatewithblake.com/coach.html#k=' || sec.coach_key || '&r=' || pid); n := n + 1;
  body := body || jsonb_build_object(rpad('Request ID', 60 + n), pid); n := n + 1;
  for e in select x from jsonb_array_elements(coalesce(mail->'rows','[]')) with ordinality t(x, i) order by i limit 20 loop
    lbl := left(coalesce(e->>0, ''), 40); val := left(coalesce(e->>1, ''), 1000);
    continue when lbl = '' or left(lbl, 1) = '_';
    body := body || jsonb_build_object(rpad(lbl, 60 + n), val); n := n + 1;
  end loop;
  body := body || jsonb_build_object(rpad('Next steps', 60 + n),
    '1) Tap the link at the top. 2) Pick the time and tap Confirm. 3) Send the text that opens. Book the Pro Time with Northlake too.');
  return net.http_post(
    url := 'https://formsubmit.co/ajax/' || sec.notify_email,
    body := body,
    headers := jsonb_build_object('Content-Type','application/json','Accept','application/json',
                                  'Origin','https://skatewithblake.com','Referer','https://skatewithblake.com/'),
    timeout_milliseconds := 150000);
end $$;
revoke all on function public.send_booking_email(text, jsonb) from public, anon, authenticated;

create or replace function public.submit_lesson_request(payload jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare pid text;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then raise exception 'invalid request'; end if;
  if octet_length(payload::text) > 20000 then raise exception 'request too large'; end if;
  if coalesce(payload #>> '{player,first}', '') = '' or coalesce(payload #>> '{contact,phone}', '') = '' then
    raise exception 'missing details';
  end if;
  if coalesce(payload ->> 'track', '') not in ('adult', 'youth') then raise exception 'invalid track'; end if;
  if coalesce(payload #>> '{lesson,format}', '') not in ('private', 'semi', 'group') then raise exception 'invalid lesson type'; end if;
  if (select count(*) from public.lesson_requests where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'too many requests, please try again in a few minutes';
  end if;
  pid := 'SWB-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  insert into public.lesson_requests (public_id, data) values (pid, payload - 'id' - 'status' - 'demo' - '_email');
  if jsonb_typeof(payload -> '_email') = 'object' then
    begin
      perform public.send_booking_email(pid, payload -> '_email');
    exception when others then null; -- never lose a booking over an email
    end;
  end if;
  return pid;
end;
$$;
-- ---------- Email outbox with automatic retries ----------
-- FormSubmit sometimes answers "Server Error"; every minute the database checks
-- each email and resends it (up to 5 tries) until FormSubmit says it was sent.
create table if not exists public.email_outbox (
  id bigserial primary key,
  pid text,
  url text not null,
  body jsonb not null,
  attempts int not null default 0,
  request_id bigint,
  status text not null default 'pending',
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon, authenticated;

create or replace function public.email_outbox_try(oid bigint) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare o record; rid bigint;
begin
  select * into o from public.email_outbox where id = oid;
  if not found or o.status <> 'pending' then return; end if;
  select net.http_post(url := o.url, body := o.body,
    headers := jsonb_build_object('Content-Type','application/json','Accept','application/json',
                                  'Origin','https://skatewithblake.com','Referer','https://skatewithblake.com/'),
    timeout_milliseconds := 150000) into rid;
  update public.email_outbox set request_id = rid, attempts = attempts + 1 where id = oid;
end $$;

create or replace function public.email_outbox_process() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare o record; r record; done int := 0; retried int := 0;
begin
  for o in select * from public.email_outbox where status = 'pending' order by id loop
    if o.request_id is null then perform public.email_outbox_try(o.id); retried := retried + 1; continue; end if;
    select status_code, content, error_msg, timed_out into r from net._http_response where id = o.request_id;
    if not found then continue; end if;  -- still waiting for FormSubmit
    if r.status_code = 200 and r.content like '%"success":"true"%' then
      update public.email_outbox set status = 'sent', sent_at = now(), last_error = null where id = o.id; done := done + 1;
    elsif o.attempts >= 5 then
      update public.email_outbox set status = 'failed', last_error = coalesce(r.error_msg, 'HTTP ' || r.status_code || ' ' || left(r.content, 200)) where id = o.id;
    else
      update public.email_outbox set last_error = coalesce(r.error_msg, 'HTTP ' || r.status_code || ' ' || left(r.content, 200)) where id = o.id;
      perform public.email_outbox_try(o.id); retried := retried + 1;
    end if;
  end loop;
  return done || ' sent, ' || retried || ' tried';
end $$;

-- Booking email now goes through the outbox.
create or replace function public.send_booking_email(pid text, mail jsonb) returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare sec record; body jsonb; n int := 0; e jsonb; lbl text; val text; oid bigint;
begin
  select * into sec from public.coach_secret where id = 1;
  if not found then return null; end if;
  -- FormSubmit lists fields in the order received; jsonb sorts keys by length,
  -- so each label is padded one space longer than the last (spaces don't show).
  body := jsonb_build_object(
    '_subject', left(coalesce(nullif(mail->>'subject',''), 'New lesson request'), 150),
    '_template', 'table', '_captcha', 'false');
  if coalesce(mail->>'replyto','') ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    body := body || jsonb_build_object('_replyto', mail->>'replyto');
  end if;
  body := body || jsonb_build_object(rpad('Open this request', 60 + n),
    'https://skatewithblake.com/coach.html#k=' || sec.coach_key || '&r=' || pid); n := n + 1;
  body := body || jsonb_build_object(rpad('Request ID', 60 + n), pid); n := n + 1;
  for e in select x from jsonb_array_elements(coalesce(mail->'rows','[]')) with ordinality t(x, i) order by i limit 20 loop
    lbl := left(coalesce(e->>0, ''), 40); val := left(coalesce(e->>1, ''), 1000);
    continue when lbl = '' or left(lbl, 1) = '_';
    body := body || jsonb_build_object(rpad(lbl, 60 + n), val); n := n + 1;
  end loop;
  body := body || jsonb_build_object(rpad('Next steps', 60 + n),
    '1) Tap the link at the top. 2) Pick the time and tap Confirm. 3) Send the text that opens. Book the Pro Time with Northlake too.');
  insert into public.email_outbox (pid, url, body) values (pid, 'https://formsubmit.co/ajax/' || sec.notify_email, body) returning id into oid;
  perform public.email_outbox_try(oid);
  return oid;
end $$;

revoke all on function public.email_outbox_try(bigint) from public, anon, authenticated;
revoke all on function public.email_outbox_process() from public, anon, authenticated;
revoke all on function public.send_booking_email(text, jsonb) from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'swb-email-outbox';
select cron.schedule('swb-email-outbox', '* * * * *', $$select public.email_outbox_process()$$);
-- ---------- Coach: add a player by hand (no email) ----------
create or replace function public.coach_add_request(k text, payload jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare pid text;
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  if payload is null or jsonb_typeof(payload) <> 'object' or octet_length(payload::text) > 20000 then raise exception 'invalid request'; end if;
  if coalesce(payload #>> '{player,first}', '') = '' then raise exception 'missing details'; end if;
  if coalesce(payload ->> 'track', '') not in ('adult', 'youth') then raise exception 'invalid track'; end if;
  if coalesce(payload #>> '{lesson,format}', '') not in ('private', 'semi', 'group') then raise exception 'invalid lesson type'; end if;
  pid := 'SWB-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  insert into public.lesson_requests (public_id, data)
    values (pid, (payload - 'id' - 'status' - 'demo' - '_email') || jsonb_build_object('source', 'coach'));
  return pid;
end $$;
revoke all on function public.coach_add_request(text, jsonb) from public;
grant execute on function public.coach_add_request(text, jsonb) to anon, authenticated;
select 'ok' as coach_add_request;
-- ---------- Player profiles, notes and videos ----------
create table if not exists public.player_profiles (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.player_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.player_profiles(id) on delete cascade,
  kind text not null check (kind in ('note', 'video')),
  entry_date date not null default (now() at time zone 'America/Chicago')::date,
  body text not null default '',
  video_path text,
  shared boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists player_entries_profile on public.player_entries(profile_id, entry_date desc);
create table if not exists public.upload_tickets (
  path text primary key,
  expires_at timestamptz not null
);
alter table public.player_profiles enable row level security;
alter table public.player_entries enable row level security;
alter table public.upload_tickets enable row level security;
revoke all on public.player_profiles, public.player_entries, public.upload_tickets from anon, authenticated;

-- Make a profile for every booking that doesn't have one (same name + phone = same player).
create or replace function public.link_requests_to_profiles() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare r record; mk text; pid uuid;
begin
  for r in select lr.public_id, lr.data from public.lesson_requests lr
           where not exists (select 1 from public.player_profiles p where p.data->'requestIds' ? lr.public_id)
           order by lr.created_at loop
    mk := lower(trim(coalesce(r.data#>>'{player,first}','')) || ' ' || trim(coalesce(r.data#>>'{player,last}','')))
          || '|' || right(regexp_replace(coalesce(r.data#>>'{contact,phone}',''), '\D', '', 'g'), 10);
    select id into pid from public.player_profiles where data->>'matchKey' = mk limit 1;
    if pid is not null then
      update public.player_profiles
        set data = jsonb_set(data, '{requestIds}', coalesce(data->'requestIds','[]') || to_jsonb(r.public_id)), updated_at = now()
        where id = pid;
    else
      insert into public.player_profiles (data) values (jsonb_build_object(
        'matchKey', mk, 'requestIds', jsonb_build_array(r.public_id),
        'first', r.data#>>'{player,first}', 'last', coalesce(r.data#>>'{player,last}',''),
        'track', r.data->>'track', 'level', r.data#>>'{player,level}', 'age', r.data#>'{player,age}',
        'position', r.data#>>'{player,position}', 'shoots', r.data#>>'{player,shoots}',
        'contact', r.data->'contact', 'goals', '[]'::jsonb, 'skills', '{}'::jsonb));
    end if;
  end loop;
end $$;

create or replace function public.coach_players(k text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  perform public.link_requests_to_profiles();
  return jsonb_build_object(
    'profiles', coalesce((select jsonb_agg(p.data || jsonb_build_object('id', p.id, 'token', p.token, 'createdAt', p.created_at) order by p.created_at) from public.player_profiles p), '[]'),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'profileId', e.profile_id, 'kind', e.kind, 'date', e.entry_date,
        'body', e.body, 'videoPath', e.video_path, 'shared', e.shared, 'createdAt', e.created_at) order by e.entry_date desc, e.created_at desc)
      from public.player_entries e), '[]'));
end $$;

create or replace function public.coach_save_player(k text, profile jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pid uuid; clean jsonb;
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  if jsonb_typeof(profile) <> 'object' or octet_length(profile::text) > 20000 then raise exception 'invalid profile'; end if;
  if coalesce(trim(profile->>'first'), '') = '' then raise exception 'missing name'; end if;
  clean := profile - 'id' - 'token' - 'createdAt';
  if profile ? 'id' then
    update public.player_profiles set data = (data - 'matchKey' - 'requestIds') || (clean - 'matchKey' - 'requestIds')
        || jsonb_build_object('matchKey', data->'matchKey', 'requestIds', coalesce(data->'requestIds','[]')), updated_at = now()
      where id = (profile->>'id')::uuid returning id into pid;
    if pid is null then raise exception 'player not found'; end if;
  else
    insert into public.player_profiles (data) values (clean || jsonb_build_object('requestIds', '[]'::jsonb)) returning id into pid;
  end if;
  return (select p.data || jsonb_build_object('id', p.id, 'token', p.token, 'createdAt', p.created_at) from public.player_profiles p where p.id = pid);
end $$;

create or replace function public.coach_delete_player(k text, profile_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare paths jsonb;
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  select coalesce(jsonb_agg(video_path), '[]') into paths from public.player_entries where player_entries.profile_id = coach_delete_player.profile_id and video_path is not null;
  insert into public.upload_tickets (path, expires_at)
    select p, now() + interval '15 minutes' from jsonb_array_elements_text(paths) p on conflict (path) do update set expires_at = excluded.expires_at;
  delete from public.player_profiles where id = coach_delete_player.profile_id;
  return paths;  -- the board then deletes these video files
end $$;

create or replace function public.coach_save_entry(k text, entry jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  if jsonb_typeof(entry) <> 'object' or length(coalesce(entry->>'body','')) > 5000 then raise exception 'invalid entry'; end if;
  if entry ? 'id' then
    update public.player_entries set body = coalesce(entry->>'body', body),
        entry_date = coalesce((entry->>'date')::date, entry_date), shared = coalesce((entry->>'shared')::boolean, shared)
      where id = (entry->>'id')::uuid returning id into eid;
  else
    if coalesce(entry->>'kind','') not in ('note','video') then raise exception 'invalid entry'; end if;
    if entry->>'kind' = 'video' and coalesce(entry->>'videoPath','') !~ '^v/[0-9a-f]{32}\.(mp4|mov|webm|m4v)$' then raise exception 'invalid video'; end if;
    insert into public.player_entries (profile_id, kind, entry_date, body, video_path, shared)
      values ((entry->>'profileId')::uuid, entry->>'kind',
              coalesce((entry->>'date')::date, (now() at time zone 'America/Chicago')::date),
              coalesce(entry->>'body',''), nullif(entry->>'videoPath',''), coalesce((entry->>'shared')::boolean, true))
      returning id into eid;
  end if;
  return (select jsonb_build_object('id', e.id, 'profileId', e.profile_id, 'kind', e.kind, 'date', e.entry_date, 'body', e.body,
            'videoPath', e.video_path, 'shared', e.shared, 'createdAt', e.created_at) from public.player_entries e where e.id = eid);
end $$;

create or replace function public.coach_delete_entry(k text, entry_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare vp text;
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  delete from public.player_entries where id = entry_id returning video_path into vp;
  if vp is not null then
    insert into public.upload_tickets (path, expires_at) values (vp, now() + interval '15 minutes')
      on conflict (path) do update set expires_at = excluded.expires_at;
  end if;
  return vp;  -- the board then deletes the video file
end $$;

-- A one-time upload slot for a video (valid 30 minutes).
create or replace function public.coach_upload_ticket(k text, ext text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare p text;
begin
  if not public.coach_key_ok(k) then raise exception 'not allowed'; end if;
  if ext not in ('mp4','mov','webm','m4v') then raise exception 'invalid file type'; end if;
  delete from public.upload_tickets where expires_at < now();
  p := 'v/' || encode(extensions.gen_random_bytes(16), 'hex') || '.' || ext;
  insert into public.upload_tickets (path, expires_at) values (p, now() + interval '30 minutes');
  return p;
end $$;

-- Used by the storage rules below: is this file path allowed right now?
create or replace function public.upload_ticket_ok(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.upload_tickets where path = p and expires_at > now());
$$;

-- Public: a player's progress page (only notes and videos Chris shared).
create or replace function public.player_page(t text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'first', p.data->>'first', 'last', p.data->>'last', 'track', p.data->>'track', 'level', p.data->>'level',
    'position', p.data->>'position', 'goals', coalesce(p.data->'goals','[]'), 'skills', coalesce(p.data->'skills','{}'),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'date', e.entry_date, 'body', e.body, 'videoPath', e.video_path)
                         order by e.entry_date desc, e.created_at desc)
                         from public.player_entries e where e.profile_id = p.id and e.shared), '[]'))
  from public.player_profiles p where p.token = t and length(t) >= 32;
$$;

revoke all on function public.link_requests_to_profiles() from public, anon, authenticated;
revoke all on function public.coach_players(text), public.coach_save_player(text, jsonb), public.coach_delete_player(text, uuid),
  public.coach_save_entry(text, jsonb), public.coach_delete_entry(text, uuid), public.coach_upload_ticket(text, text),
  public.upload_ticket_ok(text), public.player_page(text) from public;
grant execute on function public.coach_players(text), public.coach_save_player(text, jsonb), public.coach_delete_player(text, uuid),
  public.coach_save_entry(text, jsonb), public.coach_delete_entry(text, uuid), public.coach_upload_ticket(text, text),
  public.upload_ticket_ok(text), public.player_page(text) to anon, authenticated;

-- Video files: public bucket (files are only reachable by their random path),
-- uploads and deletes only through a ticket from the coach board. 50 MB max.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-videos', 'player-videos', true, 52428800, array['video/mp4','video/quicktime','video/webm','video/x-m4v'])
on conflict (id) do update set public = true, file_size_limit = 52428800, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "swb videos upload" on storage.objects;
drop policy if exists "swb videos read ticket" on storage.objects;
drop policy if exists "swb videos delete" on storage.objects;
create policy "swb videos upload" on storage.objects for insert to anon
  with check (bucket_id = 'player-videos' and public.upload_ticket_ok(name));
create policy "swb videos read ticket" on storage.objects for select to anon
  using (bucket_id = 'player-videos' and public.upload_ticket_ok(name));
create policy "swb videos delete" on storage.objects for delete to anon
  using (bucket_id = 'player-videos' and public.upload_ticket_ok(name));

select 'ok' as players_setup;
