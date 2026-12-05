create table public.story_sentence_difficult_words (
  user_id uuid not null references auth.users(id) on delete cascade,
  series_slug text not null check (char_length(series_slug) between 1 and 160),
  volume_slug text not null check (char_length(volume_slug) between 1 and 160),
  chapter_key text not null check (char_length(chapter_key) between 1 and 160),
  sentence_index integer not null check (sentence_index >= 0),
  sentence_text text not null check (char_length(sentence_text) between 1 and 12000),
  sentence_fingerprint text generated always as (md5(sentence_text)) stored,
  term text not null check (char_length(term) between 1 and 48 and term = btrim(term)),
  term_key text generated always as (lower(term)) stored,
  primary key (user_id, series_slug, volume_slug, chapter_key, sentence_index, sentence_fingerprint, term_key)
);

alter table public.story_sentence_difficult_words enable row level security;
revoke all on public.story_sentence_difficult_words from public, anon, authenticated;
grant select, insert on public.story_sentence_difficult_words to authenticated;

create policy story_sentence_difficult_words_read_own
  on public.story_sentence_difficult_words for select to authenticated
  using ((select auth.uid()) = user_id);

create policy story_sentence_difficult_words_add_own
  on public.story_sentence_difficult_words for insert to authenticated
  with check ((select auth.uid()) = user_id);
