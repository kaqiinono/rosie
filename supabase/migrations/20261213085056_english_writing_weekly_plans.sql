-- One Write Source schedule per owner and Shanghai calendar week.
-- Each Monday–Sunday entry is a lesson count. Zero means rest.
-- Completion remains in english_writing_works.content.lessonDates.
create table public.english_writing_weekly_plans (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  grade smallint not null check (grade between 1 and 6),
  goals smallint[] not null check ((
    array_dims(goals) = '[1:7]' and goals <@ array[0,1,2,3,4,5]::smallint[]
  ) is true),
  revision integer not null default 1 check (revision > 0),
  primary key (user_id, week_start)
);

alter table public.english_writing_weekly_plans enable row level security;
revoke all on public.english_writing_weekly_plans from public, anon, authenticated;
grant select, insert, update (grade, goals, revision)
  on public.english_writing_weekly_plans to authenticated;
create policy english_writing_week_owner on public.english_writing_weekly_plans
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

notify pgrst, 'reload schema';
