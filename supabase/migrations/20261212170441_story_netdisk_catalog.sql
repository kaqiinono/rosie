-- Shared library metadata only. Never put chapter bodies or timing files in these tables.
create table public.story_series (
  account_id text not null,
  slug text not null check (slug ~ '^[a-z0-9-]{1,120}$'),
  language text not null check (language in ('en','zh')),
  title text not null,
  author text not null,
  description text not null,
  season_number integer,
  sort_order integer not null,
  primary key (account_id, slug)
);

create table public.story_volumes (
  account_id text not null,
  series_slug text not null,
  slug text not null check (slug ~ '^[a-z0-9-]{1,120}$'),
  sort_order integer not null,
  contents jsonb not null check (
    contents ?& array['slug','title','number','chapters','hasPinyin']
    and contents->>'slug' = slug and jsonb_typeof(contents->'chapters') = 'array'
    and not jsonb_path_exists(contents, '$.chapters[*].paragraphs')
    and not jsonb_path_exists(contents, '$.chapters[*].pinyin')
    and not jsonb_path_exists(contents, '$.chapters[*].glossary')
  ),
  version text not null check (version ~ '^[0-9a-f]{64}$'),
  file_id text not null check (file_id ~ '^[1-9][0-9]{0,19}$'),
  published boolean not null default true,
  primary key (account_id, series_slug, slug),
  foreign key (account_id, series_slug) references public.story_series(account_id, slug)
);

alter table public.story_series enable row level security;
alter table public.story_volumes enable row level security;
revoke all on public.story_series, public.story_volumes from public, anon, authenticated, service_role;
grant select, insert, update on public.story_series, public.story_volumes to service_role;
