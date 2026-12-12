-- Never backfill an answer from the time an operation happened to reach the server.
alter table public.math_practice_attempts add column answered_at timestamptz;
alter table vocabulary_private.practice_receipts add column answered_at timestamptz;
alter table public.learning_correct_evidence add column answered_at timestamptz;

create function private.parse_practice_answer_time(raw_time text) returns timestamptz
language plpgsql stable strict security invoker set search_path = '' as $$
declare
  answer_time timestamptz;
begin
  -- Device timestamps include a zone. Bad clocks must not block normal settlement.
  if length(raw_time) > 32 or raw_time !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-5][0-9])$' then
    return null;
  end if;
  answer_time := raw_time::timestamptz;
  if answer_time <= statement_timestamp() then return answer_time; end if;
  return null;
exception when data_exception then return null;
end $$;
revoke all on function private.parse_practice_answer_time(text) from public, anon, authenticated, service_role;

create or replace function private.track_correct_evidence() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_target text;
  v_answered_at timestamptz;
  v_previous_length integer := 0;
begin
  if tg_argv[0] = 'word_entry' then
    if not new.correct or not new.independent then return new; end if;
    v_target := new.word_entry_id::text;
    v_answered_at := new.answered_at;
  else
    if new.correct is null or new.correct <= 0 then return new; end if;
    if tg_op = 'UPDATE' then
      if new.correct <= coalesce(old.correct, 0) then return new; end if;
      if jsonb_typeof(old.review_history) = 'array' then
        v_previous_length := jsonb_array_length(old.review_history);
      end if;
    end if;
    if tg_argv[0] = 'word_key' then v_target := new.word_key;
    else v_target := new.char_key; end if;

    -- Only appended correct entries are evidence. A batch can include later mistakes.
    if jsonb_typeof(new.review_history) = 'array' then
      select max(private.parse_practice_answer_time(item->>'answeredAt')) into v_answered_at
      from jsonb_array_elements(new.review_history) with ordinality h(item, pos)
      where pos > v_previous_length and item->'correct' = 'true'::jsonb;
    end if;
  end if;
  insert into public.learning_correct_evidence as e(user_id, kind, target, recorded_at, answered_at)
    values (new.user_id, tg_argv[0], v_target, statement_timestamp(), v_answered_at)
    on conflict (user_id, kind, target) do update
      set recorded_at = greatest(e.recorded_at, excluded.recorded_at),
          answered_at = greatest(e.answered_at, excluded.answered_at);
  return new;
end $$;

-- The nine-argument entry point and null timestamps use the original receipt hash.
CREATE OR REPLACE FUNCTION public.settle_offline_math_practice(p_operation uuid, p_problem text, p_lesson text, p_section text, p_answer text, p_correct boolean, p_plan text, p_day date, p_assignment text, p_answered_at text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  owner_id uuid := auth.uid();
  payload bytea := sha256(convert_to((jsonb_build_array(
    'math', p_problem, p_lesson, p_section, p_answer, p_correct, p_plan, p_day, p_assignment
  ) || case when p_answered_at is null then '[]'::jsonb else jsonb_build_array(p_answered_at) end)::text, 'UTF8'));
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
    user_id, problem_id, lesson_id, section, correct, objects, answer_snapshot, status, record_origin, answered_at
  ) values (
    owner_id, p_problem, p_lesson, p_section, p_correct, '[]'::jsonb, to_jsonb(p_answer), 'completed', 'native',
    private.parse_practice_answer_time(p_answered_at)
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
$function$
;
revoke all on function public.settle_offline_math_practice(uuid,text,text,text,text,boolean,text,date,text,text)
  from public, anon, authenticated;
grant execute on function public.settle_offline_math_practice(uuid,text,text,text,text,boolean,text,date,text,text)
  to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.settle_offline_math_practice(p_operation uuid, p_problem text, p_lesson text, p_section text, p_answer text, p_correct boolean, p_plan text, p_day date, p_assignment text)
returns void language sql security invoker set search_path = '' as $$
  select public.settle_offline_math_practice(
    p_operation, p_problem, p_lesson, p_section, p_answer, p_correct, p_plan, p_day, p_assignment, null::text
  );
$$;

CREATE OR REPLACE FUNCTION vocabulary_private.record_timed_evidence(p_user uuid, p_receipt text, p_position uuid, p_skill text, p_target uuid, p_correct boolean, p_independent boolean, p_day date, p_answered_at text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_progress public.vocabulary_skill_progress;
  v_stage integer;
  v_due date;
  v_hard boolean;
  v_adjusted date;
begin
  if p_user is null or p_receipt is null or p_position is null or p_skill is null or p_target is null
    or p_correct is null or p_independent is null or p_day is null then return; end if;

  if not (
    (p_skill in ('spelling', 'dictation') and exists (
      select 1 from public.word_entries where id = p_position and spelling_group_id = p_target
    )) or
    (p_skill in ('meaning', 'usage') and exists (
      select 1 from public.vocabulary_position_senses l
      join public.vocabulary_senses s on s.id = l.sense_id and s.verified
      where l.word_entry_id = p_position and (
        s.id = p_target or (p_skill = 'usage' and exists (
          select 1 from public.vocabulary_usages u
          join public.vocabulary_position_usages pu on pu.usage_id = u.id and pu.word_entry_id = p_position
          where u.id = p_target and u.sense_id = s.id
        ))
      )
    ))
  ) then return; end if;

  insert into vocabulary_private.practice_receipts (
    user_id, receipt_key, word_entry_id, skill, target_id, correct, independent, practice_date, answered_at
  ) values
    (p_user, p_receipt, p_position, p_skill, p_target, p_correct, p_independent, p_day,
      private.parse_practice_answer_time(p_answered_at))
    on conflict (user_id, receipt_key) do nothing;
  if not found then
    if p_receipt like 'quiz:%' and not exists (
      select 1 from vocabulary_private.practice_receipts
      where user_id = p_user and receipt_key = p_receipt and word_entry_id = p_position
        and skill = p_skill and target_id = p_target and correct = p_correct and independent = p_independent
    ) then
      raise exception 'Vocabulary attempt ID already used for another answer' using errcode = '40001';
    end if;
    return;
  end if;
  if not p_independent then return; end if;

  insert into public.vocabulary_skill_progress(user_id, skill, target_id)
    values (p_user, p_skill, p_target) on conflict do nothing;
  select * into strict v_progress from public.vocabulary_skill_progress
    where user_id = p_user and skill = p_skill and target_id = p_target for update;

  v_stage := v_progress.stage;
  v_due := v_progress.due_on;
  v_hard := v_progress.is_hard;
  v_adjusted := v_progress.last_adjusted_on;
  if (v_adjusted is null or v_adjusted < p_day) and (not p_correct or (
    (v_due is null and v_stage = 0) or v_due <= p_day
  )) then
    if p_correct then
      v_stage := v_stage + 1;
      v_due := p_day + case when v_hard then (array[1,2,4,7,14,30,60,90])[v_stage + 1]
        else (array[1,3,7,14,30,60,90])[v_stage + 1] end;
    else
      v_stage := case when v_stage <= 1 then 0 when v_stage <= 4 then 1 else 3 end;
      v_hard := true;
      v_due := p_day + case when v_stage <= 1 then 1 else 7 end;
    end if;
    v_adjusted := p_day;
  end if;

  update public.vocabulary_skill_progress set
    correct = correct + p_correct::integer, incorrect = incorrect + (not p_correct)::integer,
    stage = v_stage, due_on = v_due, last_seen = greatest(last_seen, p_day),
    last_adjusted_on = v_adjusted, is_hard = v_hard
    where user_id = p_user and skill = p_skill and target_id = p_target;
end;
$function$
;
revoke all on function vocabulary_private.record_timed_evidence(uuid,text,uuid,text,uuid,boolean,boolean,date,text)
  from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION vocabulary_private.record_evidence(p_user uuid, p_receipt text, p_position uuid, p_skill text, p_target uuid, p_correct boolean, p_independent boolean, p_day date)
returns void language sql security invoker set search_path = '' as $$
  select vocabulary_private.record_timed_evidence(
    p_user, p_receipt, p_position, p_skill, p_target, p_correct, p_independent, p_day, null::text
  );
$$;

-- Change only the calls that persist evidence. Refuse unexpected function bodies
-- instead of silently missing a writer or replacing unrelated business rules.
do $migration$
declare
  writer record;
  body text;
  old_call constant text := 'vocabulary_private.record_evidence(';
begin
  for writer in select * from (values
    ('vocabulary_private.record_practice(uuid,jsonb)', 'false), v_today);', 'v_attempt'),
    ('public.settle_offline_english_weekly(uuid,uuid,date,integer,jsonb)', 'false), p_day);', 'attempt'),
    ('vocabulary_private.ingest_adaptive_evidence(public.adaptive_practice_word_logs)', 'false), v_day);', 'v_outcome'),
    ('vocabulary_private.ingest_pet_evidence(public.pet_practice_sessions)', $pet$(p_row.completed_at at time zone 'Asia/Shanghai')::date);$pet$, 'v_answer')
  ) as writers(signature, ending, source_var)
  loop
    body := pg_get_functiondef(writer.signature::regprocedure);
    if cardinality(string_to_array(body, old_call)) <> 2
      or cardinality(string_to_array(body, writer.ending)) <> 2 then
      raise exception 'Unexpected practice evidence writer %', writer.signature;
    end if;
    body := replace(body, old_call, 'vocabulary_private.record_timed_evidence(');
    execute replace(body, writer.ending, left(writer.ending, -2) || ', ' || writer.source_var || '->>''answeredAt'');');
  end loop;
end $migration$;

-- PET training records the first scored answer. Exam mode scores on submission.
-- A retry or a later session completion must not move this timestamp.
do $migration$
declare
  body text := pg_get_functiondef('pet_private.learning_command(text,jsonb)'::regprocedure);
  first_answer constant text := 'jsonb_build_object(''firstAnswers'', v_values,';
begin
  if cardinality(string_to_array(body, first_answer)) <> 3 then
    raise exception 'Unexpected PET first answer writers';
  end if;
  execute replace(body, first_answer, first_answer || ' ''answeredAt'', statement_timestamp(),');
end $migration$;

-- Online math records the scored submission, including scratchpad completions
-- and re-submissions on a paper. Draft autosaves never assign answered_at.
do $migration$
declare
  body text := pg_get_functiondef('public.submit_math_practice_attempt(uuid,text,text,text,text,jsonb,jsonb,uuid,uuid)'::regprocedure);
  stamp constant text := 'attempted_at = now()';
  columns_at constant text := 'insert into public.math_practice_attempts (';
  values_at constant text := E'record_origin\n    ) values (';
begin
  if cardinality(string_to_array(body, stamp)) <> 4
    or cardinality(string_to_array(body, columns_at)) <> 2
    or cardinality(string_to_array(body, values_at)) <> 2 then
    raise exception 'Unexpected math submission writers';
  end if;
  body := replace(body, stamp, stamp || ', answered_at = statement_timestamp()');
  body := replace(body, columns_at, columns_at || 'answered_at,');
  execute replace(body, values_at, values_at || 'statement_timestamp(),');
end $migration$;
