create table public.math_topic_worksheets (
  user_id uuid not null references auth.users(id) on delete cascade,
  topic text not null check (topic ~ '^[a-z][a-z0-9-]{0,63}$'),
  paper_code text not null check (paper_code ~ '^[0-9a-f]{8}$'),
  title text not null check (length(trim(title)) between 1 and 120),
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  question_count integer generated always as (jsonb_array_length(questions)) stored
    check (question_count between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (user_id, topic, paper_code)
);

create index math_topic_worksheets_owner_date_idx
  on public.math_topic_worksheets (user_id, created_at desc, topic, paper_code);

alter table public.math_topic_worksheets enable row level security;
revoke all on public.math_topic_worksheets from public, anon, authenticated;
grant select, insert (user_id, topic, paper_code, title, questions)
  on public.math_topic_worksheets to authenticated;

create policy "Read own topic worksheets" on public.math_topic_worksheets
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Save own topic worksheets" on public.math_topic_worksheets
  for insert to authenticated with check (user_id = (select auth.uid()));

notify pgrst, 'reload schema';
