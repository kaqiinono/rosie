-- Private writing notes and the current book layout. A layout references only
-- collected works belonging to its author, and never stores their text.
create table public.english_writing_materials (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  kind text not null check (kind in ('word', 'sentence', 'observation', 'reading')),
  excerpt text not null check (char_length(btrim(excerpt)) between 1 and 500),
  source text not null default '' check (char_length(source) <= 240),
  note text not null default '' check (char_length(note) <= 240),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index english_writing_materials_recent
  on public.english_writing_materials (user_id, created_at desc, id);
create unique index english_writing_materials_once
  on public.english_writing_materials (user_id, kind, md5(excerpt), md5(source), md5(note));

alter table public.english_writing_materials enable row level security;
revoke all on public.english_writing_materials from public, anon, authenticated;
grant select, insert (user_id, kind, excerpt, source, note), delete
  on public.english_writing_materials to authenticated;
create policy writing_material_owner on public.english_writing_materials
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table public.english_writing_books (
  user_id uuid primary key references auth.users(id) on delete cascade,
  title text not null check (char_length(title) <= 80),
  author text not null check (char_length(author) <= 40),
  work_ids uuid[] not null check (coalesce(array_ndims(work_ids), 1) = 1),
  revision integer not null default 1 check (revision > 0)
);
alter table public.english_writing_books enable row level security;
revoke all on public.english_writing_books from public, anon, authenticated;
grant select, insert (user_id, title, author, work_ids), update (title, author, work_ids, revision)
  on public.english_writing_books to authenticated;
create policy writing_book_owner on public.english_writing_books
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid()) and work_ids <@ array(
      select w.id from public.english_writing_works w
      where w.user_id = (select auth.uid()) and w.finished
    )
  );

notify pgrst, 'reload schema';
