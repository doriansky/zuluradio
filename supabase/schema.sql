-- ZuluRadio database setup (Phase 1: live show text, chat, admin).
-- Paste this whole file into Supabase > SQL Editor > New query, then Run.
-- Safe to run again: it only creates what is missing.

-- ── Admins ─────────────────────────────────────────────────────────
-- Accounts allowed to change the now-playing text and delete chat messages.
-- Add yourself after your first sign-in (see docs/setup-guide.md, step 5).
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;

drop policy if exists "admins: see own row" on public.admins;
create policy "admins: see own row" on public.admins
  for select to authenticated using (user_id = auth.uid());

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

-- ── Show state (now playing text) ──────────────────────────────────
create table if not exists public.show_state (
  id int primary key default 1 check (id = 1),
  title text not null default '' check (char_length(title) <= 200),
  artist text not null default '' check (char_length(artist) <= 200),
  updated_at timestamptz not null default now()
);
insert into public.show_state (id) values (1) on conflict (id) do nothing;
alter table public.show_state enable row level security;

drop policy if exists "show_state: anyone reads" on public.show_state;
create policy "show_state: anyone reads" on public.show_state
  for select to anon, authenticated using (true);

drop policy if exists "show_state: admins update" on public.show_state;
create policy "show_state: admins update" on public.show_state
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── Chat ───────────────────────────────────────────────────────────
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  nick text not null check (char_length(nick) between 1 and 20),
  body text not null default '' check (char_length(body) <= 500),
  sticker text check (sticker is null or char_length(sticker) <= 200),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  check (body <> '' or sticker is not null)
);
create index if not exists chat_messages_created_at on public.chat_messages (created_at desc);
alter table public.chat_messages enable row level security;

drop policy if exists "chat: anyone reads" on public.chat_messages;
create policy "chat: anyone reads" on public.chat_messages
  for select to anon, authenticated using (true);

-- Guests and signed-in listeners can post; nobody can post as someone else.
drop policy if exists "chat: anyone posts" on public.chat_messages;
create policy "chat: anyone posts" on public.chat_messages
  for insert to anon, authenticated
  with check (user_id is not distinct from auth.uid());

drop policy if exists "chat: admins delete" on public.chat_messages;
create policy "chat: admins delete" on public.chat_messages
  for delete to authenticated using (public.is_admin());

-- ── Table permissions (the policies above narrow these down) ──────
grant select on public.admins to authenticated;
grant select on public.show_state to anon, authenticated;
grant update (title, artist, updated_at) on public.show_state to authenticated;
grant select on public.chat_messages to anon, authenticated;
grant insert (nick, body, sticker) on public.chat_messages to anon, authenticated;
grant delete on public.chat_messages to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- ── Realtime ───────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'show_state') then
    alter publication supabase_realtime add table public.show_state;
  end if;
end $$;
