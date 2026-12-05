grant delete on public.story_sentence_difficult_words to authenticated;

create policy story_sentence_difficult_words_remove_own
  on public.story_sentence_difficult_words for delete to authenticated
  using ((select auth.uid()) = user_id);
