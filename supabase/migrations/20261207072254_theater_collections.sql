create table public.theater_collections (
  id uuid primary key default gen_random_uuid(),
  account_id text not null,
  account_generation uuid not null,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 64),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  published boolean not null default false,
  unique (account_id, account_generation, slug)
);

create table public.theater_seasons (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.theater_collections(id),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  sort_order integer not null check (sort_order > 0),
  unique (collection_id, sort_order)
);

alter table public.theater_films
  add column season_id uuid references public.theater_seasons(id),
  add column episode_number integer,
  add constraint theater_films_episode_position check (
    (season_id is null and episode_number is null) or
    (season_id is not null and episode_number is not null and episode_number > 0)
  );

create unique index theater_films_active_episode
  on public.theater_films(season_id, episode_number)
  where season_id is not null and archived_at is null;
create index theater_films_season on public.theater_films(season_id) where season_id is not null;

alter table public.theater_collections enable row level security;
alter table public.theater_seasons enable row level security;
revoke all on public.theater_collections, public.theater_seasons from public, anon, authenticated, service_role;
grant select, insert, update on public.theater_collections, public.theater_seasons to service_role;

create function public.publish_theater_collection(
  p_collection_id uuid, p_account_id text, p_account_generation uuid, p_expected_count integer
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_count integer;
begin
  perform 1 from public.theater_collections
  where id = p_collection_id and account_id = p_account_id and account_generation = p_account_generation
  for update;
  if not found or coalesce(p_expected_count, 0) < 1 then
    raise exception 'theater_collection_conflict';
  end if;

  perform 1
  from public.theater_films film
  join public.theater_seasons season on season.id = film.season_id
  where season.collection_id = p_collection_id and film.archived_at is null
  order by film.id
  for update of film;

  select count(*) into v_count
  from public.theater_films film
  join public.theater_seasons season on season.id = film.season_id
  join public.baidu_sync_directories directory on directory.id = film.directory_id
  where season.collection_id = p_collection_id and film.archived_at is null
    and film.account_id = p_account_id and film.account_generation = p_account_generation
    and directory.account_id = p_account_id
    and (directory.path = '/' or film.directory_path = directory.path
      or left(film.directory_path, length(directory.path) + 1) = directory.path || '/')
    and film.file_fingerprints ? 'video'
    and (film.subtitle_en_file_id is not null or film.subtitle_zh_file_id is not null);

  if v_count <> p_expected_count or v_count <> (
    select count(*) from public.theater_films film
    join public.theater_seasons season on season.id = film.season_id
    where season.collection_id = p_collection_id and film.archived_at is null
  ) then
    raise exception 'theater_collection_incomplete';
  end if;

  update public.theater_films film
  set published = true, revision = pg_catalog.gen_random_uuid()
  from public.theater_seasons season
  where season.id = film.season_id and season.collection_id = p_collection_id
    and film.archived_at is null and not film.published;

  update public.theater_collections set published = true where id = p_collection_id;
  return v_count;
end;
$$;

revoke all on function public.publish_theater_collection(uuid, text, uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.publish_theater_collection(uuid, text, uuid, integer) to service_role;
notify pgrst, 'reload schema';
