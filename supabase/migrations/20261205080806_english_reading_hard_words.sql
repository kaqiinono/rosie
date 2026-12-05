create table public.english_reading_hard_words (
  user_id uuid not null references auth.users(id) on delete cascade,
  passage_key text not null check (char_length(passage_key) between 1 and 160),
  passage_title text not null check (char_length(passage_title) between 1 and 300),
  sentence_text text not null check (char_length(sentence_text) between 1 and 12000),
  sentence_fingerprint text generated always as (md5(sentence_text)) stored,
  term text not null check (char_length(term) between 1 and 120 and term = btrim(term)),
  term_key text generated always as (lower(term)) stored,
  primary key (user_id, passage_key, sentence_fingerprint, term_key)
);

alter table public.english_reading_hard_words enable row level security;
revoke all on public.english_reading_hard_words from public, anon, authenticated;
grant select, insert on public.english_reading_hard_words to authenticated;

create policy english_reading_hard_words_read_own
  on public.english_reading_hard_words for select to authenticated
  using ((select auth.uid()) = user_id);

create policy english_reading_hard_words_add_own
  on public.english_reading_hard_words for insert to authenticated
  with check ((select auth.uid()) = user_id);
