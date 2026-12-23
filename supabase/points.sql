-- ZuluRadio: Zulu Points and song requests (Phase 3). Run after accounts.sql.
-- Paste this whole file into Supabase > SQL Editor > New query, then Run.
-- Safe to run again: it keeps everyone's points and requests.
--
-- The numbers, if you ever want to change them (then run this file again):
--   welcome gift  50   the column default in "wallets", and the insert below it
--   per minute     1   earn_points()
--   per request   60   request_song(), and REQUEST_COST in js/app.js

-- Lets the database ask AzuraCast whether the show is live.
create extension if not exists http with schema extensions;

-- ── Points ─────────────────────────────────────────────────────────
-- Listeners can read their own balance. Only the functions below change it.
create table if not exists public.wallets (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  points int not null default 50 check (points >= 0),
  last_earned_at timestamptz
);
alter table public.wallets alter column points set default 50;
alter table public.wallets enable row level security;

drop policy if exists "wallets: see own" on public.wallets;
create policy "wallets: see own" on public.wallets
  for select to authenticated using (user_id = auth.uid());

revoke all on public.wallets from anon, authenticated;
grant select on public.wallets to authenticated;

-- The welcome gift: a wallet is opened when a member first saves a name.
create or replace function public.open_wallet()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.wallets (user_id) values (new.user_id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists open_wallet on public.profiles;
create trigger open_wallet after insert on public.profiles
  for each row execute function public.open_wallet();

-- Members who joined before points existed get the gift too, once.
insert into public.wallets (user_id)
  select user_id from public.profiles on conflict do nothing;

-- ── Is the show live? ──────────────────────────────────────────────
-- The last answer from AzuraCast, so it is asked at most every 30 seconds.
create table if not exists public.station_status (
  id int primary key default 1 check (id = 1),
  is_live boolean not null default false,
  checked_at timestamptz not null default '-infinity'
);
insert into public.station_status (id) values (1) on conflict do nothing;
alter table public.station_status enable row level security;
revoke all on public.station_status from anon, authenticated;

create or replace function public.show_is_live()
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  known public.station_status;
  answer text;
  live boolean;
begin
  select * into known from public.station_status where id = 1;
  if known.checked_at > now() - interval '30 seconds' then
    return known.is_live;
  end if;
  begin
    select content into answer
      from extensions.http_get('https://zuluradio.duckdns.org/api/nowplaying/zuluradio')
      where status = 200;
    live := (answer::jsonb -> 'live' ->> 'is_live')::boolean;
  exception when others then
    live := null;
  end;
  if live is null then
    -- AzuraCast didn't answer: trust the last answer for a few minutes.
    return known.is_live and known.checked_at > now() - interval '3 minutes';
  end if;
  update public.station_status set is_live = live, checked_at = now() where id = 1;
  return live;
end $$;

-- ── Earning ────────────────────────────────────────────────────────
-- The page calls this once a minute while the stream plays. Calling it more
-- often, or from several tabs, earns nothing extra.
create or replace function public.earn_points()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  balance int;
begin
  if exists (select 1 from public.wallets
             where user_id = auth.uid()
               and (last_earned_at is null or last_earned_at <= now() - interval '55 seconds'))
     and public.show_is_live() then
    update public.wallets
      set points = points + 1, last_earned_at = now()
      where user_id = auth.uid()
        and (last_earned_at is null or last_earned_at <= now() - interval '55 seconds');
  end if;
  select points into balance from public.wallets where user_id = auth.uid();
  return balance;
end $$;

-- ── Song requests ──────────────────────────────────────────────────
create table if not exists public.song_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  display_name text not null,
  record_id int not null check (record_id > 0),          -- id in data/records.json
  side text not null check (side in ('', 'A', 'B')),     -- '' when the list has no sides
  cost int not null check (cost >= 0),
  status text not null default 'pending' check (status in ('pending', 'played', 'declined')),
  handled_at timestamptz
);
-- The same person can't have the same song waiting twice (double clicks).
create unique index if not exists song_requests_waiting_key
  on public.song_requests (user_id, record_id, side) where status = 'pending';
alter table public.song_requests enable row level security;

drop policy if exists "requests: see own, admins see all" on public.song_requests;
create policy "requests: see own, admins see all" on public.song_requests
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

revoke all on public.song_requests from anon, authenticated;
grant select on public.song_requests to authenticated;

-- Pays and files the request in one step: both happen, or neither does.
create or replace function public.request_song(p_record_id int, p_side text)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  price constant int := 60;
  balance int;
begin
  update public.wallets set points = points - price
    where user_id = auth.uid() and points >= price
    returning points into balance;
  if balance is null then
    raise exception 'not_enough_points' using errcode = 'P0001';
  end if;
  insert into public.song_requests (user_id, display_name, record_id, side, cost)
    select user_id, display_name, p_record_id, p_side, price
      from public.profiles where user_id = auth.uid();
  return balance;
end $$;

-- Admins mark a request played or declined. Declining gives the points back.
create or replace function public.handle_request(p_id bigint, p_status text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  req public.song_requests;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('played', 'declined') then
    raise exception 'bad_status' using errcode = '22023';
  end if;
  update public.song_requests set status = p_status, handled_at = now()
    where id = p_id and status = 'pending'
    returning * into req;
  if req.id is null then
    raise exception 'already_handled' using errcode = 'P0001';
  end if;
  if p_status = 'declined' then
    update public.wallets set points = points + req.cost where user_id = req.user_id;
  end if;
end $$;

-- ── Member list for the admin page (empty for everyone else) ───────
create or replace function public.admin_members()
returns table (display_name text, joined_at timestamptz, points int)
language sql stable security definer set search_path = public
as $$
  select p.display_name, p.created_at, w.points
    from public.profiles p left join public.wallets w using (user_id)
    where public.is_admin()
    order by p.created_at desc
$$;

-- ── Who may call what ──────────────────────────────────────────────
revoke all on function public.open_wallet(), public.show_is_live(), public.earn_points(),
  public.request_song(int, text), public.handle_request(bigint, text), public.admin_members()
  from public, anon, authenticated;
grant execute on function public.earn_points(), public.request_song(int, text),
  public.handle_request(bigint, text), public.admin_members() to authenticated;

-- ── Realtime ───────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'song_requests') then
    alter publication supabase_realtime add table public.song_requests;
  end if;
end $$;
