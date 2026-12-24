create table public.chinese_picture_works (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  story text not null check (story ~ '^[a-z][a-z-]{0,39}$'),
  answer text not null default '' check (char_length(answer) <= 1600),
  photo_id uuid,
  feedback jsonb check (jsonb_typeof(feedback) = 'object' and octet_length(feedback::text) <= 16384),
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  check (photo_id is not null or btrim(answer) <> '')
);

create index chinese_picture_works_history on public.chinese_picture_works (user_id, created_at desc, id desc);
alter table public.chinese_picture_works enable row level security;
revoke all on public.chinese_picture_works from public, anon, authenticated;
grant select, insert, delete on public.chinese_picture_works to service_role;
grant update (feedback) on public.chinese_picture_works to service_role;
