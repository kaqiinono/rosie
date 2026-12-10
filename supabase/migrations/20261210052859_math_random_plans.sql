alter table public.math_weekly_plans
  drop constraint math_weekly_plans_user_id_week_start_key,
  add column legacy_start date,
  add column random_mode text check (random_mode in ('rotation', 'all')),
  add column random_status text check (random_status in ('paused', 'active', 'completed')),
  add column random_batches jsonb,
  add column batch_index integer not null default -1,
  add constraint math_random_config check (
    (random_mode is null and random_status is null and random_batches is null)
    or (random_mode is not null and random_status is not null and random_batches is not null
      and jsonb_typeof(random_batches) = 'array' and jsonb_array_length(random_batches) > 0
      and batch_index >= -1 and batch_index < jsonb_array_length(random_batches))
  );

-- Keep pre-migration links and already downloaded offline packs unambiguous.
update public.math_weekly_plans set legacy_start = week_start;
create unique index math_plans_legacy_start on public.math_weekly_plans(user_id, legacy_start)
  where legacy_start is not null;
create unique index math_plans_one_active_random on public.math_weekly_plans(user_id)
  where random_status = 'active';
create index math_plans_owner_date on public.math_weekly_plans(user_id, week_start);

create function public.prepare_math_random_day(p_timezone text default 'Asia/Shanghai') returns void
language plpgsql security invoker set search_path = '' as $$
declare
  p public.math_weekly_plans;
  today date := (now() at time zone p_timezone)::date;
  last_day jsonb;
  problems jsonb;
  done_keys jsonb;
begin
  select * into p from public.math_weekly_plans
    where user_id = auth.uid() and random_status = 'active'
      and coalesce((plan_data -> -1 ->> 'date')::date < today, true) for update;
  if not found then return; end if;
  last_day := p.plan_data -> -1;
  done_keys := coalesce(p.progress_data #> array[last_day->>'date','doneKeys'], '[]');
  select jsonb_agg(q order by n) into problems
    from jsonb_array_elements(last_day->'problems') with ordinality as items(q,n)
    where not (done_keys ? (q->>'assignmentId'));
  if problems is null then
    p.batch_index := p.batch_index + 1;
    problems := p.random_batches -> p.batch_index;
  end if;
  if problems is null then
    update public.math_weekly_plans set random_status = 'completed', updated_at = now() where id = p.id;
    return;
  end if;
  update public.math_weekly_plans set batch_index = p.batch_index,
    plan_data = plan_data || jsonb_build_array(jsonb_build_object(
      'date', today, 'problems', problems, 'optionalProblems', jsonb_build_array())),
    updated_at = now() where id = p.id;
end;
$$;

create function public.set_math_random_active(p_id uuid, p_active boolean, p_timezone text default 'Asia/Shanghai') returns void
language plpgsql security invoker set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null or p_active is null then raise exception 'invalid activation'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  perform 1 from public.math_weekly_plans where user_id = owner_id and id = p_id
    and random_status in ('paused','active') for update;
  if not found then raise exception '随机计划已结束或不存在'; end if;
  if p_active then
    update public.math_weekly_plans set random_status = 'paused', updated_at = now()
      where user_id = owner_id and random_status = 'active' and id <> p_id;
  end if;
  update public.math_weekly_plans set random_status = case when p_active then 'active' else 'paused' end,
    updated_at = now() where id = p_id;
  if p_active then perform public.prepare_math_random_day(p_timezone); end if;
end;
$$;

create function public.complete_math_plan_assignment(p_id uuid, p_date date, p_assignment text, p_timezone text default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  p public.math_weekly_plans;
  day_row jsonb;
  day_key text;
  keys jsonb;
  progress jsonb;
  finished boolean;
begin
  select * into strict p from public.math_weekly_plans where user_id = auth.uid() and id = p_id for update;
  if p.random_status = 'active' and p_timezone is not null
    and (p.plan_data -> -1 ->> 'date')::date < (now() at time zone p_timezone)::date then
    perform public.prepare_math_random_day(p_timezone);
    select * into strict p from public.math_weekly_plans where user_id = auth.uid() and id = p_id;
  end if;
  if not exists (
    select 1 from jsonb_array_elements(p.plan_data) d,
      jsonb_array_elements((d->'problems') || coalesce(d->'optionalProblems','[]')) q
    where d->>'date' = p_date::text and coalesce(q->>'assignmentId', p_date::text || '::' || (q->>'key')) = p_assignment
  ) then raise exception '数学计划题单已更新'; end if;
  progress := coalesce(p.progress_data, '{}');
  -- A delayed submission can also complete the same carried assignment in today's batch.
  for day_row in select d from jsonb_array_elements(p.plan_data) d
    where d->>'date' = p_date::text or (p.random_mode is not null and d->>'date' > p_date::text
      and exists (select 1 from jsonb_array_elements(d->'problems') q where q->>'assignmentId' = p_assignment))
  loop
    day_key := day_row->>'date';
    keys := coalesce(progress #> array[day_key,'doneKeys'], '[]');
    if not keys ? p_assignment then keys := keys || to_jsonb(p_assignment); end if;
    finished := not exists (select 1 from jsonb_array_elements(day_row->'problems') q
      where not (keys ? coalesce(q->>'assignmentId',day_key || '::' || (q->>'key')))
      and not (q->>'assignmentId' is null and keys ? (q->>'key')));
    progress := jsonb_set(progress, array[day_key], coalesce(progress->day_key,'{}') ||
      jsonb_build_object('doneKeys',keys));
    if finished and progress #>> array[day_key,'completedAt'] is null then
      progress := jsonb_set(progress,array[day_key,'completedAt'],to_jsonb(now()));
    end if;
    if finished and day_key = (p.plan_data -> -1 ->> 'date')
      and p.batch_index + 1 = jsonb_array_length(p.random_batches) then
      p.random_status := 'completed';
    end if;
  end loop;
  update public.math_weekly_plans set progress_data = progress, random_status = p.random_status,
    updated_at = now() where id = p.id;
end;
$$;

revoke all on function public.prepare_math_random_day(text), public.set_math_random_active(uuid, boolean, text),
  public.complete_math_plan_assignment(uuid, date, text, text) from public, anon;
grant execute on function public.prepare_math_random_day(text), public.set_math_random_active(uuid, boolean, text),
  public.complete_math_plan_assignment(uuid, date, text, text) to authenticated;

create or replace function public.settle_offline_math_practice(
  p_operation uuid, p_problem text, p_lesson text, p_section text, p_answer text,
  p_correct boolean, p_plan text, p_day date, p_assignment text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  payload bytea := sha256(convert_to(jsonb_build_array(
    'math', p_problem, p_lesson, p_section, p_answer, p_correct, p_plan, p_day, p_assignment
  )::text, 'UTF8'));
  plan_data jsonb;
  plan_id uuid;
  day_rows jsonb;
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

  perform public.submit_math_practice_attempt(
    owner_id, p_problem, p_lesson, p_section, case when p_correct then 'correct' else 'wrong' end,
    '[]'::jsonb, to_jsonb(p_answer), null, null
  );
  if p_correct then
    perform public.complete_math_plan_assignment(plan_id, p_day, p_assignment);
  end if;
end;
$$;

notify pgrst, 'reload schema';
