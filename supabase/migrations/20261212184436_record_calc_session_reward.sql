-- Emergency compatibility path when unified calc settlement is disabled.
-- Reuse the draft UUID as the legacy session primary key. Leave runtime revision
-- and idempotency_key to settle_calc_session, which owns the main path.
create function public.record_calc_session_reward(p_session jsonb, p_coins integer)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  r public.calc_sessions;
  owner_id uuid := auth.uid();
begin
  r := jsonb_populate_record(null::public.calc_sessions, p_session);
  if owner_id is null or r.user_id is distinct from owner_id then
    raise sqlstate '42501' using message = 'Owner mismatch';
  end if;
  if r.id is null or p_coins is null or p_coins < 0
    or jsonb_array_length(r.question_log) is distinct from r.count::integer then
    raise sqlstate '22023' using message = 'Invalid session';
  end if;
  insert into public.calc_sessions (
    id, user_id, date, started_at, finished_at, count, correct_count, retry_count, wrong_count,
    challenge_correct, time_spent_sec, mode, max_streak, top_level, question_times_ms, question_log
  ) values (
    r.id, owner_id, r.date, r.started_at, r.finished_at, r.count, r.correct_count, r.retry_count, r.wrong_count,
    r.challenge_correct, r.time_spent_sec, r.mode, r.max_streak, r.top_level, r.question_times_ms, r.question_log
  ) on conflict (id) do nothing;
  if not found then
    if not exists (
      select 1 from public.calc_sessions c
      where c.user_id = owner_id and c.id = r.id and c.started_at = r.started_at
        and c.question_log = r.question_log and c.mode = r.mode
        and coalesce((select s.coins_earned from public.star_sessions s
                      where s.user_id = owner_id and s.source = 'calc' and s.ref_id = c.id), 0) = p_coins
    ) then raise sqlstate 'PT409' using message = 'Different session already saved'; end if;
    return;
  end if;
  if p_coins > 0 then
    insert into public.star_sessions (user_id, date, source, coins_earned, ref_id)
      values (owner_id, r.date::text, 'calc', p_coins, r.id);
  end if;
end
$$;
revoke all on function public.record_calc_session_reward(jsonb, integer) from public, anon;
grant execute on function public.record_calc_session_reward(jsonb, integer) to authenticated;
