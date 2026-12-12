-- A completed practice and its reward share one transaction, including zero-star sessions.
create table public.chinese_practice_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, operation_id)
);
alter table public.chinese_practice_receipts enable row level security;
revoke all on public.chinese_practice_receipts from public, anon, authenticated;
grant select, insert on public.chinese_practice_receipts to authenticated;
create policy read_own on public.chinese_practice_receipts for select to authenticated
  using (user_id = (select auth.uid()));
create policy insert_own on public.chinese_practice_receipts for insert to authenticated
  with check (user_id = (select auth.uid()));

create function public.settle_chinese_practice(
  p_owner uuid, p_plan uuid, p_book text, p_scope text,
  p_started_at timestamptz, p_finished_at timestamptz, p_stars integer,
  p_ordered text[], p_runs jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
  v_keys text[];
  v_next text;
  v_run jsonb;
  v_key text;
  v_count integer;
  v_duration integer;
  v_index integer := 0;
begin
  if p_owner is null or auth.uid() is distinct from p_owner then
    raise sqlstate '42501' using message = 'Owner mismatch';
  end if;
  if p_started_at is null or p_finished_at is null or p_stars is null or p_stars < 0
     or nullif(p_scope, '') is null or jsonb_typeof(p_runs) is distinct from 'array' then
    raise sqlstate '22023' using message = 'Invalid practice';
  end if;
  v_id := md5(p_owner::text || ':chinese:' || p_scope || ':' || extract(epoch from p_started_at)::text)::uuid;
  insert into public.chinese_practice_receipts(user_id, operation_id)
    values (p_owner, v_id) on conflict do nothing;
  if not found then return; end if;

  if p_plan is not null then
    select coalesce(completed_lesson_keys, '{}') into v_keys
      from public.chinese_roadmap_plans
      where user_id = p_owner and id = p_plan and book_slug = p_book
        and archived_at is null and status in ('active','paused','completed')
      for update;
    if not found or coalesce(cardinality(p_ordered), 0) = 0 or jsonb_array_length(p_runs) = 0 then
      raise sqlstate 'PT409' using message = 'Plan unavailable';
    end if;
    v_count := jsonb_array_length(p_runs);
    v_duration := greatest(0, round(extract(epoch from p_finished_at - p_started_at)))::integer;
    for v_run in select value from jsonb_array_elements(p_runs) loop
      v_key := v_run->>'lessonKey';
      if v_key is null or (v_key = any(p_ordered)) is not true then
        raise sqlstate '22023' using message = 'Unknown lesson';
      end if;
      insert into public.chinese_roadmap_plan_lesson_runs(
        id, plan_id, user_id, lesson_key, started_at, finished_at, completed,
        total, correct, accuracy, by_type, quiz_types, duration_seconds, source, finished_phases, lesson_title
      ) values (
        gen_random_uuid(), p_plan, p_owner, v_key, p_started_at, p_finished_at, (v_run->>'completed')::boolean,
        (v_run->>'total')::integer, (v_run->>'correct')::integer, (v_run->>'accuracy')::numeric,
        v_run->'byType', array(select jsonb_array_elements_text(v_run->'quizTypes')),
        v_duration / v_count + case when v_index < v_duration % v_count then 1 else 0 end,
        'plan', array(select jsonb_array_elements_text(v_run->'finishedPhases')), v_run->>'lessonTitle'
      );
      if (v_run->>'completed')::boolean and not (v_key = any(v_keys)) then
        v_keys := array_append(v_keys, v_key);
      end if;
      v_index := v_index + 1;
    end loop;
    select k into v_next from unnest(p_ordered) with ordinality as t(k, pos)
      where not (k = any(v_keys)) order by pos limit 1;
    update public.chinese_roadmap_plans
      set completed_lesson_keys = v_keys,
          current_lesson_key = coalesce(v_next, p_ordered[cardinality(p_ordered)]),
          status = case when v_next is null then 'completed' else status end,
          updated_at = now()
      where user_id = p_owner and id = p_plan and status in ('active','paused');
  end if;
  if p_stars > 0 then
    insert into public.star_sessions(user_id, date, source, coins_earned, ref_id)
      values (p_owner, to_char(p_finished_at at time zone 'Asia/Shanghai','YYYY-MM-DD'), 'english', p_stars, v_id);
  end if;
end
$$;
revoke all on function public.settle_chinese_practice(uuid, uuid, text, text, timestamptz, timestamptz, integer, text[], jsonb) from public, anon;
grant execute on function public.settle_chinese_practice(uuid, uuid, text, text, timestamptz, timestamptz, integer, text[], jsonb) to authenticated;
