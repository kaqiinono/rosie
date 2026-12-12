-- Personal dictionary entries are independent of source marks and practice history.
create table public.english_hard_word_definitions (
  user_id uuid not null references auth.users(id) on delete cascade,
  term_key text not null check (char_length(term_key) between 1 and 512 and term_key = btrim(term_key)),
  ipa text check (char_length(ipa) <= 512),
  part_of_speech text check (char_length(part_of_speech) <= 256),
  meaning_en text check (char_length(meaning_en) <= 12000),
  meaning_cn text check (char_length(meaning_cn) <= 12000),
  generated boolean not null default false,
  check (coalesce(nullif(btrim(meaning_en), ''), nullif(btrim(meaning_cn), '')) is not null),
  primary key (user_id, term_key)
);

alter table public.english_hard_word_definitions enable row level security;
revoke all on public.english_hard_word_definitions from public, anon, authenticated;
grant select, insert, update on public.english_hard_word_definitions to authenticated;

create policy hard_word_definitions_read_own on public.english_hard_word_definitions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy hard_word_definitions_insert_own on public.english_hard_word_definitions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy hard_word_definitions_update_own on public.english_hard_word_definitions
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
