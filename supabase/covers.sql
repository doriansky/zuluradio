-- ZuluRadio: record pictures from Discogs for the Crate. Run after points.sql.
--
-- 1. First, once, store your Discogs token (Discogs > Settings > Developers).
--    Run this line on its own, with your token between the first quotes:
--
--      select vault.create_secret('YOUR-TOKEN', 'discogs_token');
--
-- 2. Then paste this whole file into a new query and Run. The answer at the
--    bottom says how it went. Safe to run again.
--
-- Discogs' rules: pictures may be at most 6 hours old and need a link to their
-- Discogs page. So only the picture's address is kept here, and it is renewed
-- every 3 hours.

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.covers (
  record_id int primary key,          -- id in data/records.json
  release_id int not null,            -- the number in the Discogs address
  image_url text,                     -- null: Discogs has no picture
  fetched_at timestamptz,             -- last time Discogs answered
  tried_at timestamptz
);
alter table public.covers enable row level security;

drop policy if exists "covers: anyone reads fresh ones" on public.covers;
create policy "covers: anyone reads fresh ones" on public.covers
  for select to anon, authenticated
  using (image_url is not null and fetched_at > now() - interval '6 hours');

revoke all on public.covers from anon, authenticated;
grant select on public.covers to anon, authenticated;

-- Copies the record list from the website, so new records get a picture too.
create or replace function public.sync_cover_list()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  list jsonb;
begin
  select content::jsonb into list
    from extensions.http_get('https://doriansky.github.io/zuluradio/data/records.json')
    where status = 200;
  if list is null then return; end if;

  insert into public.covers as c (record_id, release_id)
    select (r ->> 'id')::int, (r ->> 'discogs')::int
      from jsonb_array_elements(list) r where r ->> 'discogs' is not null
    on conflict (record_id) do update
      set release_id = excluded.release_id, image_url = null, fetched_at = null, tried_at = null
      where c.release_id <> excluded.release_id;
  delete from public.covers c where not exists (
    select 1 from jsonb_array_elements(list) r
      where (r ->> 'id')::int = c.record_id and r ->> 'discogs' is not null);
end $$;

-- Renews up to 20 pictures. Runs every minute; most minutes nothing is due.
create or replace function public.refresh_covers()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  token text;
  cover record;
  reply record;
  pics jsonb;
  started timestamptz := clock_timestamp();
  loaded int := 0;
begin
  select decrypted_secret into token from vault.decrypted_secrets where name = 'discogs_token';
  if token is null then
    return 'No Discogs token yet. Do step 1 at the top of covers.sql, then run this again.';
  end if;

  -- Once an hour, or while the list is still empty.
  if extract(minute from now()) = 0 or not exists (select 1 from public.covers) then
    begin
      perform public.sync_cover_list();
    exception when others then
      if not exists (select 1 from public.covers) then
        return 'Could not read the record list from the website: ' || sqlerrm;
      end if;
    end;
  end if;

  for cover in
    select record_id, release_id from public.covers
      where tried_at is null or tried_at < now() - interval '3 hours'
      order by tried_at nulls first, record_id limit 20
  loop
    exit when clock_timestamp() > started + interval '40 seconds';
    begin
      select status, content into reply from extensions.http((
        'GET', 'https://api.discogs.com/releases/' || cover.release_id,
        array[extensions.http_header('Authorization', 'Discogs token=' || token),
              extensions.http_header('User-Agent', 'RecordCrate/1.0')],
        null, null)::extensions.http_request);
      if reply.status = 401 then
        return 'Discogs did not accept the token. Check it and store it again.';
      elsif reply.status = 429 then
        exit; -- too many questions: go on next minute
      elsif reply.status = 200 then
        pics := coalesce(reply.content::jsonb -> 'images', '[]');
        update public.covers set
          image_url = (select nullif(p ->> 'uri150', '') from jsonb_array_elements(pics) p
                         order by (p ->> 'type' = 'primary') desc limit 1),
          fetched_at = now(), tried_at = now()
          where record_id = cover.record_id;
        loaded := loaded + 1;
      else
        update public.covers set tried_at = now() where record_id = cover.record_id;
      end if;
    exception when others then
      update public.covers set tried_at = now() where record_id = cover.record_id;
    end;
  end loop;

  return 'Renewed ' || loaded || ' now. ' ||
    (select count(*) filter (where image_url is not null) || ' records have a picture, ' ||
            count(*) filter (where tried_at is null) || ' are still waiting.' from public.covers);
end $$;

revoke all on function public.sync_cover_list(), public.refresh_covers()
  from public, anon, authenticated;

select cron.schedule('refresh-covers', '* * * * *', 'select public.refresh_covers()');

select public.refresh_covers() as result;
