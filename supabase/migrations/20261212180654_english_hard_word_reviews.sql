create table public.english_hard_word_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  term_key text not null check (char_length(term_key) between 1 and 512 and term_key = btrim(term_key)),
  reviewed_on date not null,
  due_on date not null check (due_on > reviewed_on),
  streak smallint not null check (streak between 0 and 5),
  independent boolean not null,
  primary key (user_id, term_key)
);

alter table public.english_hard_word_reviews enable row level security;
revoke all on public.english_hard_word_reviews from public, anon, authenticated;
grant select, insert, update on public.english_hard_word_reviews to authenticated;

create policy hard_reviews_read_own on public.english_hard_word_reviews
  for select to authenticated using ((select auth.uid()) = user_id);
create policy hard_reviews_add_own on public.english_hard_word_reviews
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy hard_reviews_change_own on public.english_hard_word_reviews
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Only the first answer per Beijing day schedules a review. A successful
-- early practice cannot postpone a due date. A miss comes back tomorrow.
create function public.review_english_hard_word(
  p_user_id uuid, p_term_key text, p_independent boolean
) returns setof public.english_hard_word_reviews
language plpgsql security invoker set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Shanghai')::date;
  prior public.english_hard_word_reviews;
  next_streak smallint;
begin
  insert into public.english_hard_word_reviews
    (user_id, term_key, reviewed_on, due_on, streak, independent)
  values (p_user_id, p_term_key, today, today + 1, case when p_independent then 1 else 0 end, p_independent)
  on conflict (user_id, term_key) do nothing;

  select * into strict prior from public.english_hard_word_reviews
    where user_id = p_user_id and term_key = p_term_key for update;
  if prior.reviewed_on >= today then
    return next prior;
    return;
  end if;

  next_streak := case
    when not p_independent then 0
    when prior.due_on > today then prior.streak
    else least(prior.streak + 1, 5)
  end;
  return query
    update public.english_hard_word_reviews
    set reviewed_on = today, independent = p_independent, streak = next_streak,
      due_on = case
        when p_independent and prior.due_on > today then prior.due_on
        else today + (array[1, 1, 3, 7, 14, 30])[next_streak + 1]
      end
    where user_id = p_user_id and term_key = p_term_key
    returning *;
end;
$$;

revoke all on function public.review_english_hard_word(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.review_english_hard_word(uuid, text, boolean) to authenticated;
