-- Shared teaching decisions. Only the server can read notes or change a decision.
create table public.chinese_unit_reviews (
  book text not null check (book in ('g1b','g2a','g2b')),
  unit smallint not null check (unit between 1 and 8),
  item_key text not null check (length(item_key) between 1 and 300),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  decision text not null check (decision in ('approved','revise')),
  note text not null default '' check (length(note) <= 500),
  reviewer uuid not null,
  reviewed_at timestamptz not null default now(),
  version uuid not null default gen_random_uuid(),
  primary key (book, unit, item_key)
);
alter table public.chinese_unit_reviews enable row level security;
revoke all on public.chinese_unit_reviews from public, anon, authenticated;
grant select,insert,update on public.chinese_unit_reviews to service_role;

-- A signed-in learner needs only the exclusion keys, never reviewer metadata.
create function public.chinese_review_holds()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(book, keys), '{}'::jsonb)
  from (
    select book, jsonb_agg(item_key order by item_key) as keys
    from public.chinese_unit_reviews where decision = 'revise'
    group by book
  ) grouped
$$;
revoke all on function public.chinese_review_holds() from public, anon;
grant execute on function public.chinese_review_holds() to authenticated, service_role;

-- 二上教材第19页（《树之歌》课后），保留既有录入。
update public.chinese_lessons
set recall_phrases = array['十年树木，百年树人。','树高百尺，叶落归根。','树无根不长，人无志不立。'],
    updated_at = now()
where lesson_key = 'g2a::u2-l2' and lesson_title = '树之歌'
  and cardinality(recall_phrases) = 0;
