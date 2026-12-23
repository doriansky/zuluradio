-- ZuluRadio listener accounts (Phase 2). Run after schema.sql.
-- Paste this whole file into Supabase > SQL Editor > New query, then Run.
-- Safe to run again: it keeps existing members and messages.

-- ── Member profiles ────────────────────────────────────────────────
-- Holds only the public display name. Emails stay in Supabase Auth.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(display_name) between 2 and 20
           and display_name = btrim(display_name)
           and display_name !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now()
);
-- "Dub Lover" and "dub lover" count as the same name.
create unique index if not exists profiles_display_name_key
  on public.profiles (lower(display_name));
alter table public.profiles enable row level security;

drop policy if exists "profiles: see own" on public.profiles;
create policy "profiles: see own" on public.profiles
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "profiles: create own" on public.profiles;
create policy "profiles: create own" on public.profiles
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "profiles: rename own" on public.profiles;
create policy "profiles: rename own" on public.profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (user_id, display_name), update (display_name) on public.profiles to authenticated;

-- ── Chat: member names can't be faked ──────────────────────────────
alter table public.chat_messages
  add column if not exists is_member boolean not null default false;

-- The database, not the browser, decides who a message is from.
create or replace function public.chat_set_author()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  member_name text;
begin
  new.user_id := auth.uid();
  new.created_at := now();
  new.is_member := false;
  new.nick := btrim(new.nick);

  select display_name into member_name
    from public.profiles where user_id = auth.uid();

  if member_name is not null then
    new.nick := member_name;
    new.is_member := true;
  elsif exists (select 1 from public.profiles where lower(display_name) = lower(new.nick)) then
    raise exception 'name_taken' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists chat_set_author on public.chat_messages;
create trigger chat_set_author before insert on public.chat_messages
  for each row execute function public.chat_set_author();
