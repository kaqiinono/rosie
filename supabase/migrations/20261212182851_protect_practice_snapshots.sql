-- Older tabs cannot overwrite a more recent save for the same account and scope.
create function private.guard_pending_snapshot() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.saved_at < old.saved_at or
     (new.saved_at = old.saved_at and new.stash is distinct from old.stash) then
    raise exception 'newer practice snapshot exists' using errcode = 'PT409';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_pending_snapshot() from public, anon, authenticated;
create trigger guard_pending_snapshot before update on public.practice_pending_sessions
  for each row execute function private.guard_pending_snapshot();

CREATE OR REPLACE FUNCTION public.settle_offline_math_practice(p_operation uuid, p_problem text, p_lesson text, p_section text, p_answer text, p_correct boolean, p_plan text, p_day date, p_assignment text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  owner_id uuid := auth.uid();
  payload bytea := sha256(convert_to(jsonb_build_array(
    'math', p_problem, p_lesson, p_section, p_answer, p_correct, p_plan, p_day, p_assignment
  )::text, 'UTF8'));
  plan_data jsonb;
  plan_id uuid;
  day_rows jsonb;
  new_attempt uuid;
begin
  if owner_id is null or p_operation is null or p_correct is null
    or p_day is null or p_day > (now() at time zone 'Asia/Shanghai')::date
    or p_assignment is null or p_answer is null or length(p_answer) not between 1 and 4000 then
    raise exception 'invalid offline math practice' using errcode = '22023';
  end if;
  insert into private.offline_learning_receipts values (owner_id, p_operation, payload)
    on conflict do nothing;
  if not found then
    if not exists (
      select 1 from private.offline_learning_receipts
      where user_id = owner_id and operation_id = p_operation and payload_hash = payload
    ) then raise exception 'offline operation mismatch' using errcode = '22023'; end if;
    return;
  end if;
  select p.plan_data, p.id into plan_data, plan_id
    from public.math_weekly_plans p where p.user_id = owner_id and (p.id::text = p_plan or p.legacy_start::text = p_plan) for update;
  select d->'problems' into day_rows from jsonb_array_elements(plan_data) as d where d->>'date' = p_day::text;
  if not exists (
    select 1 from jsonb_array_elements(day_rows) as q
    where q->>'problemId' = p_problem and q->>'section' = p_section
      and coalesce(q->>'assignmentId', p_day::text || '::' || (q->>'key')) = p_assignment
  ) then raise exception 'offline math assignment changed' using errcode = 'PT409'; end if;

  -- A downloaded question has no link to the user's open online scratchpad.
  -- Preserve that attempt and its objects even when both have the same problem id.
  insert into public.math_practice_attempts (
    user_id, problem_id, lesson_id, section, correct, objects, answer_snapshot, status, record_origin
  ) values (
    owner_id, p_problem, p_lesson, p_section, p_correct, '[]'::jsonb, to_jsonb(p_answer), 'completed', 'native'
  ) returning id into new_attempt;

  if p_correct then
    update public.math_wrong set resolved = true, resolved_at = now()
    where user_id = owner_id and problem_id = p_problem;
  else
    insert into public.math_wrong(user_id, problem_id, resolved, resolved_at, last_wrong_attempt_id)
    values (owner_id, p_problem, false, null, new_attempt)
    on conflict (user_id, problem_id) do update
      set resolved = false, resolved_at = null, added_at = now(), last_wrong_attempt_id = excluded.last_wrong_attempt_id;
  end if;
  if p_correct then
    perform public.complete_math_plan_assignment(plan_id, p_day, p_assignment);
  end if;
end;
$function$;
