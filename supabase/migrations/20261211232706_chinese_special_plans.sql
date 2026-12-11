create table public.chinese_special_plans (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  book_slug text not null check (book_slug in ('g1b', 'g2a', 'g2b')),
  units integer[] not null check (
    cardinality(units) between 1 and 8
    and array_position(units, null) is null
    and units <@ array[1, 2, 3, 4, 5, 6, 7, 8]
  ),
  kinds text[] not null check (
    cardinality(kinds) between 1 and 5
    and array_position(kinds, null) is null
    and kinds <@ array['pinyin', 'character', 'word', 'accumulation', 'poem']
  ),
  practice_order text not null check (practice_order in ('lesson', 'kind')),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  primary key (user_id, id)
);

create index chinese_special_plans_active_idx
  on public.chinese_special_plans (user_id, created_at desc)
  where archived_at is null;

alter table public.chinese_special_plans enable row level security;
revoke all on table public.chinese_special_plans from public, anon, authenticated;
grant select on table public.chinese_special_plans to authenticated;
grant insert (user_id, id, title, book_slug, units, kinds, practice_order)
  on table public.chinese_special_plans to authenticated;
grant update (archived_at) on table public.chinese_special_plans to authenticated;

create policy "Read own Chinese special plans" on public.chinese_special_plans
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own Chinese special plans" on public.chinese_special_plans
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Archive own Chinese special plans" on public.chinese_special_plans
  for update to authenticated
  using ((select auth.uid()) = user_id and archived_at is null)
  with check ((select auth.uid()) = user_id and archived_at is not null);
