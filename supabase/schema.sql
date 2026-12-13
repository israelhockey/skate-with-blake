-- Skate With Blake: bookings backend (Supabase / Postgres)
-- No sign-in. Tables are fully locked; everything goes through functions:
--   * submit_lesson_request(payload)  - public booking form (add only)
--   * coach_load(key) / coach_save_board(key, data) / coach_delete_request(key, id)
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
