create table public.english_daily_plans (
  like public.weekly_plans including defaults including indexes,
  foreign key (user_id) references auth.users(id),
  constraint english_daily_plans_assignment_check check ((
    jsonb_typeof(plan_data -> 'days') = 'array'
    and plan_data -> 'days' -> 0 ->> 'date' = week_start::text
    and plan_data -> 'days' -> 1 is null
  ) is true)
);

alter table public.english_daily_plans enable row level security;
revoke all on public.english_daily_plans from public, anon, authenticated;
grant select, insert, update, delete on public.english_daily_plans to authenticated, service_role;
create policy english_daily_plans_owner on public.english_daily_plans
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create view public.english_word_plans with (security_invoker = true) as
select id, user_id, week_start, unit, lesson, week_start_day, new_words_per_day,
  plan_data, progress_data, updated_at, 'multi'::text as plan_kind
from public.weekly_plans
union all
select id, user_id, week_start, unit, lesson, week_start_day, new_words_per_day,
  plan_data, progress_data, updated_at, 'daily'::text as plan_kind
from public.english_daily_plans;

revoke all on public.english_word_plans from public, anon, authenticated;
grant select on public.english_word_plans to authenticated, service_role;

create or replace function public.settle_offline_english_weekly(
  p_operation uuid, p_plan uuid, p_day date, p_score integer, p_attempts jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  payload bytea := sha256(convert_to(jsonb_build_array('english', p_plan, p_day, p_score, p_attempts)::text, 'UTF8'));
  plan_data jsonb;
  progress jsonb;
  plan_days jsonb;
  attempt jsonb;
  daily_plan boolean;
begin
  if owner_id is null or p_operation is null or p_plan is null or p_day is null
    or p_day > (now() at time zone 'Asia/Shanghai')::date
    or p_score is null or p_score not between 0 and 100 or jsonb_typeof(p_attempts) is distinct from 'array'
    or jsonb_array_length(p_attempts) > 500 then
    raise exception 'invalid offline english practice' using errcode = '22023';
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
  select p.plan_data, coalesce(p.progress_data, '{}'::jsonb) into plan_data, progress
    from public.weekly_plans p where p.user_id = owner_id and p.id = p_plan for update;
  daily_plan := not found;
  if daily_plan then
    select p.plan_data, coalesce(p.progress_data, '{}'::jsonb) into plan_data, progress
      from public.english_daily_plans p where p.user_id = owner_id and p.id = p_plan for update;
  end if;
  plan_days := case when jsonb_typeof(plan_data) = 'array' then plan_data else plan_data->'days' end;
  if not exists (select 1 from jsonb_array_elements(plan_days) as d where d->>'date' = p_day::text) then
    raise exception 'offline english assignment changed' using errcode = 'PT409';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_attempts) as evidence
    where not exists (
      select 1
      from public.word_entries w
      cross join lateral jsonb_array_elements(plan_days) as d
      where w.id = (evidence->>'wordEntryId')::uuid and d->>'date' <= p_day::text
        and (d->'newWordKeys') ? (w.unit || '::' || w.lesson || '::' || w.word)
    )
  ) then raise exception 'offline english vocabulary assignment changed' using errcode = 'PT409'; end if;
  if p_attempts <> '[]'::jsonb then
    perform pg_advisory_xact_lock(hashtextextended('rosie.vocabulary.progress:' || owner_id, 0));
    for attempt in select value from jsonb_array_elements(p_attempts) loop
      perform vocabulary_private.record_evidence(owner_id, 'quiz:' || ((attempt->>'id')::uuid)::text,
        (attempt->>'wordEntryId')::uuid, attempt->>'skill', (attempt->>'targetId')::uuid,
        (attempt->>'correct')::boolean, coalesce((attempt->>'independent')::boolean, false), p_day);
    end loop;
  end if;
  if progress #>> array[p_day::text, 'quizDone'] is distinct from 'true' then
    progress := jsonb_set(progress, array[p_day::text],
      coalesce(progress -> (p_day::text), '{}'::jsonb) ||
      jsonb_build_object('quizDone', true, 'lastScore', p_score, 'completedAt', p_day::text));
    if daily_plan then
      update public.english_daily_plans set progress_data = progress, updated_at = now()
        where user_id = owner_id and id = p_plan;
    else
      update public.weekly_plans set progress_data = progress, updated_at = now()
        where user_id = owner_id and id = p_plan;
    end if;
  end if;
end;
$$;

notify pgrst, 'reload schema';
