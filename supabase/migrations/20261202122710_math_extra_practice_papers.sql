create table public.math_extra_practice_papers (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  sections jsonb not null check (jsonb_typeof(sections) = 'array' and jsonb_array_length(sections) between 1 and 20),
  question_count integer not null check (question_count between 1 and 600),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  result jsonb check (result is null or jsonb_typeof(result) = 'object'),
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  check ((submitted_at is null) = (result is null))
);

create index math_extra_practice_papers_owner_date_idx
  on public.math_extra_practice_papers (user_id, created_at desc, id);

alter table public.math_extra_practice_papers enable row level security;
revoke all on public.math_extra_practice_papers from public, anon, authenticated;
grant select, insert, update on public.math_extra_practice_papers to service_role;

notify pgrst, 'reload schema';
