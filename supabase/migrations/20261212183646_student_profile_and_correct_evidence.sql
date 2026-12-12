-- Do not backfill historical totals: they have no reliable answer timestamp.
create table public.learning_correct_evidence (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  target text not null,
  recorded_at timestamptz not null,
  primary key (user_id, kind, target)
);
alter table public.learning_correct_evidence enable row level security;
revoke all on public.learning_correct_evidence from public, anon, authenticated;
grant select on public.learning_correct_evidence to authenticated;
create policy read_own on public.learning_correct_evidence for select to authenticated
  using (user_id = (select auth.uid()));

create function private.track_correct_evidence() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_target text;
begin
  if tg_argv[0] = 'word_entry' then
    if not new.correct or not new.independent then return new; end if;
    v_target := new.word_entry_id::text;
  else
    if new.correct is null or new.correct <= 0 then return new; end if;
    if tg_op = 'UPDATE' and new.correct <= coalesce(old.correct, 0) then return new; end if;
    if tg_argv[0] = 'word_key' then v_target := new.word_key;
    else v_target := new.char_key; end if;
  end if;
  insert into public.learning_correct_evidence as e(user_id, kind, target, recorded_at)
    values (new.user_id, tg_argv[0], v_target, statement_timestamp())
    on conflict (user_id, kind, target) do update
      set recorded_at = greatest(e.recorded_at, excluded.recorded_at);
  return new;
end
$$;
revoke all on function private.track_correct_evidence() from public, anon, authenticated;
create trigger record_correct_evidence after insert or update of correct on public.word_mastery
  for each row execute function private.track_correct_evidence('word_key');
create trigger record_correct_evidence after insert or update of correct on public.chinese_char_mastery
  for each row execute function private.track_correct_evidence('char_key');
create trigger record_correct_evidence after insert on vocabulary_private.practice_receipts
  for each row execute function private.track_correct_evidence('word_entry');

-- One RLS-scoped snapshot for counters and recent samples. Never return answer payloads.
create function public.student_profile_counts(p_owner uuid, p_day date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with english_mastery as (
    select p_owner as user_id, coalesce(o.word_key, m.word_key) as word_key,
      case when o.word_key is null then m.is_hard else o.is_hard end as is_hard,
      case when o.word_key is null then m.next_review_date else o.next_review_date end as next_review_date,
      greatest(m.updated_at, o.last_seen::timestamptz) as updated_at
    from (select * from public.word_mastery where user_id = p_owner) m
    full join (select * from public.vocabulary_mastery_overlay where user_id = p_owner) o using (word_key)
  ), adaptive as (
    select id, title, mode, new_words_per_day from public.adaptive_word_plans
    where user_id = p_owner and status = 'active' and archived_at is null
    order by updated_at desc limit 1
  )
  select jsonb_build_object(
    'english', jsonb_build_object(
      'mastery', (select jsonb_build_object(
          'tracked', count(*), 'due', count(*) filter (where next_review_date <= p_day),
          'hard', count(*) filter (where is_hard),
          'hardKeys', coalesce((array_agg(word_key order by updated_at desc, word_key) filter (where is_hard))[1:8], '{}')
        ) from english_mastery where user_id = p_owner),
      'unresolved', (select jsonb_build_object(
          'count', count(*), 'keys', coalesce((array_agg(word_key order by added_at desc, word_key))[1:8], '{}')
        ) from public.english_wrong where user_id = p_owner and resolved = false)
    ),
    'math', jsonb_build_object(
      'mastery', (select jsonb_build_object(
          'tracked', count(*), 'due', count(*) filter (where next_review_date <= p_day),
          'hard', count(*) filter (where is_hard),
          'hardKeys', coalesce((array_agg(problem_key order by updated_at desc, problem_key) filter (where is_hard))[1:8], '{}')
        ) from public.problem_mastery where user_id = p_owner),
      'unresolved', (select jsonb_build_object(
          'count', count(*), 'keys', coalesce((array_agg(problem_id order by added_at desc, problem_id))[1:8], '{}')
        ) from public.math_wrong where user_id = p_owner and resolved = false)
    ),
    'chinese', jsonb_build_object(
      'mastery', (select jsonb_build_object(
          'tracked', count(*), 'due', count(*) filter (where next_review_date <= p_day),
          'hard', count(*) filter (where is_hard),
          'hardKeys', coalesce((array_agg(char_key order by updated_at desc, char_key) filter (where is_hard))[1:8], '{}')
        ) from public.chinese_char_mastery where user_id = p_owner),
      'unresolved', (select jsonb_build_object(
          'count', count(*), 'keys', coalesce((array_agg(item_key || ':' || wrong_kind order by added_at desc, item_key || ':' || wrong_kind))[1:8], '{}')
        ) from public.chinese_wrong_items where user_id = p_owner and resolved = false)
    ),
    'calc', (select jsonb_build_object(
      'unresolvedCount', count(*), 'recentSignatures', coalesce((array_agg(signature order by last_wrong_at desc, signature))[1:8], '{}')
    ) from public.calc_problem_state where user_id = p_owner and needs_remediation),
    'adaptive', (select jsonb_build_object(
      'kind', 'english_adaptive', 'title', a.title, 'mode', a.mode, 'newWordsPerDay', a.new_words_per_day,
      'total', count(p.id), 'pending', count(*) filter (where p.status = 'LEARNING_PENDING'),
      'learning', count(*) filter (where p.status = 'LEARNING'),
      'mastered', count(*) filter (where p.status = 'MASTERED'),
      'dueToday', count(*) filter (where p.status = 'LEARNING' and p.next_review_date <= p_day)
    ) from adaptive a left join public.adaptive_plan_word_progress p
      on p.user_id = p_owner and p.plan_id = a.id and p.archived_at is null
    group by a.id, a.title, a.mode, a.new_words_per_day)
  ) where p_owner = (select auth.uid())
$$;
revoke all on function public.student_profile_counts(uuid, date) from public, anon;
grant execute on function public.student_profile_counts(uuid, date) to authenticated;
