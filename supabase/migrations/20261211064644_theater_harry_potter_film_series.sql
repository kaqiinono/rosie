alter table public.theater_collections
  add column kind text not null default 'tv_series'
  check (kind in ('tv_series', 'film_series'));

-- Only group the original published bindings. Fresh installations may have no such films.
do $$
declare
  titles constant text[] := array[
    '哈利波特1魔法石', '哈利波特2消失的密室', '哈利波特3阿兹卡班的囚徒',
    '哈利波特4火焰杯', '哈利波特5凤凰令', '哈利波特6混血王子'
  ];
  account text;
  generation uuid;
  collection uuid;
  season uuid;
  film_count integer;
  distinct_titles integer;
begin
  select account_id, account_generation into account, generation
  from public.baidu_oauth_credentials where id = 'primary' for share;

  perform f.id from public.theater_films f
  where f.account_id = account and f.account_generation = generation
    and f.archived_at is null and f.title = any(titles)
  order by f.id for update;
  if not found then return; end if;

  select count(*), count(distinct f.title) into film_count, distinct_titles
  from public.theater_films f
  where f.account_id = account and f.account_generation = generation
    and f.archived_at is null and f.published and f.season_id is null
    and f.title = any(titles);
  if film_count <> cardinality(titles) or distinct_titles <> cardinality(titles) then
    raise exception 'Harry Potter standalone films differ from the expected six published titles';
  end if;

  insert into public.theater_collections (account_id, account_generation, slug, title, kind)
  values (account, generation, 'harry-potter', '哈利·波特', 'film_series') returning id into collection;
  insert into public.theater_seasons (collection_id, sort_order, title)
  values (collection, 1, '电影系列') returning id into season;

  update public.theater_films f
  set season_id = season, episode_number = array_position(titles, f.title), revision = gen_random_uuid()
  where f.account_id = account and f.account_generation = generation
    and f.archived_at is null and f.published and f.season_id is null and f.title = any(titles);
  perform public.publish_theater_collection(collection, account, generation, cardinality(titles));
end
$$;

notify pgrst, 'reload schema';
