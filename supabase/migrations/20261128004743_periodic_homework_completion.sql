set local lock_timeout = '3s';

alter table public.task_homework
  add column completion_mode text,
  add constraint task_homework_completion_mode_check check (
    completion_mode is null or (
      completion_mode in ('count', 'checklist') and subject <> 'life'
      and cycle in ('weekly', 'biweekly', 'three_weekly')
    )
  ),
  drop constraint task_homework_times_per_week_check,
  add constraint task_homework_times_per_week_check check (
    times_per_week >= 1 and (completion_mode is not null or times_per_week <= 7)
  ),
  drop constraint task_homework_schedule_check,
  add constraint task_homework_schedule_check check (
    case cycle
      when 'daily' then
        times_per_week is null and times_per_cycle is null
        and start_weekday is null and end_weekday is null
        and start_date is null and end_date is null
      when 'weekly' then
        times_per_week is not null and times_per_cycle is null
        and start_weekday is not null and end_weekday is not null
        and (completion_mode is not null or times_per_week <= ((end_weekday - start_weekday + 7) % 7) + 1)
        and start_date is null and end_date is null
      when 'custom' then
        times_per_week is not null and times_per_cycle is null
        and start_weekday is null and end_weekday is null
        and start_date is not null and end_date is not null and end_date >= start_date
      else
        cycle in ('biweekly', 'three_weekly', 'monthly')
        and times_per_week is null and times_per_cycle is not null
        and start_weekday is null and end_weekday is null and end_date is null
        and ((cycle = 'monthly') = (start_date is null))
    end
  );

create or replace function public.read_time_tree_rows(p_user uuid,p_full boolean,p_from text,p_through text,p_ids text[] default '{}',
  p_cycles_from text default null)
returns jsonb language sql stable security invoker set search_path='' as $$
with groups as (
  select occurrence from public.time_tree_steps where user_id=p_user and p_full
  union select occurrence from public.time_tree_steps where user_id=p_user and phase in ('pending','running','awaiting_pop','flower')
  union select occurrence from public.time_tree_steps where user_id=p_user and held and display_day>=p_from
  union select occurrence from public.time_tree_steps where user_id=p_user and
    split_part(occurrence,'/',3) between p_cycles_from and p_through
  union select occurrence from public.time_tree_steps where user_id=p_user and display_day between p_from and p_through
  union select occurrence from public.time_tree_steps where user_id=p_user and finished_day between p_from and p_through
  union select occurrence from public.time_tree_steps where user_id=p_user and started_day<=p_through and finished_day>p_through
  union select occurrence from public.time_tree_steps where user_id=p_user and step_id=any(p_ids)
  -- Include completed peers even after their individual display dates leave the scene window.
  union select occurrence from public.time_tree_steps where user_id=p_user and not held
    and (body ? 'periodic' or split_part(occurrence,'/',2) in ('biweekly','three_weekly'))
    and split_part(occurrence,'/',3) <= p_through and body->>'deadline' >= p_from
), records as (
  select s.* from groups join public.time_tree_steps s using(occurrence) where s.user_id=p_user
), items as (
  select collection,jsonb_agg(body order by case when collection='apples' then position else -position end) as entries
  from (
    select collection,body,position from public.time_tree_objects where user_id=p_user and collection in ('apples','diary')
    union all select collection,body,position from public.time_tree_objects where user_id=p_user
      and collection='tomatoSpends' and p_full
    union all select collection,body,position from public.time_tree_objects where user_id=p_user
      and collection='tomatoSpends' and not p_full and event_day between p_from and p_through
  ) objects
  group by collection
)
select jsonb_build_object('revision',a.revision,'appliedHomework',a.applied_homework,'tree',a.state ||
  coalesce((select jsonb_object_agg(collection,entries) from (
    select collection,jsonb_object_agg(binding_key,body) entries from public.time_tree_cursors
    where user_id=p_user group by collection) cursors),'{}') ||
  jsonb_build_object('steps',coalesce((select jsonb_agg(body order by position) from records where not held),'[]'),
    'weekendExcludedSteps',coalesce((select jsonb_agg(body order by position) from records where held),'[]'),
    'apples',coalesce((select entries from items where collection='apples'),'[]'),
    'diary',coalesce((select entries from items where collection='diary'),'[]'),
    'tomatoSpends',coalesce((select entries from items where collection='tomatoSpends'),'[]')))
from public.time_tree_accounts a where a.user_id=p_user
$$;

create or replace function public.read_time_tree_history(p_user uuid,p_days text[])
returns jsonb language sql stable security invoker set search_path='' as $$
with groups as (
  select occurrence from public.time_tree_steps where user_id=p_user and display_day=any(p_days)
  union select occurrence from public.time_tree_steps where user_id=p_user and finished_day=any(p_days)
  union select s.occurrence from unnest(p_days) day join public.time_tree_steps s
    on s.user_id=p_user and s.started_day<=day and s.finished_day>day
  union select occurrence from public.time_tree_steps where user_id=p_user and not held
    and (body ? 'periodic' or split_part(occurrence,'/',2) in ('biweekly','three_weekly')) and body->>'deadline'=any(p_days)
), cycles as (
  select distinct split_part(occurrence,'/',1) as template, split_part(occurrence,'/',2) as cycle,
    split_part(occurrence,'/',3) as cycle_start from groups
  where split_part(occurrence,'/',2) in ('biweekly','three_weekly')
), related as (
  select occurrence from groups
  union select s.occurrence from cycles join public.time_tree_steps s on s.user_id=p_user and not s.held
    and split_part(s.occurrence,'/',1)=cycles.template and split_part(s.occurrence,'/',2)=cycles.cycle
    and split_part(s.occurrence,'/',3)=cycles.cycle_start
)
select jsonb_build_object('revision',a.revision,'steps',coalesce((select jsonb_agg(s.body order by s.position)
  from related join public.time_tree_steps s using(occurrence) where s.user_id=p_user and not s.held),'[]'),
  'spends',coalesce((select jsonb_agg(body order by position desc) from public.time_tree_objects
    where user_id=p_user and collection='tomatoSpends' and event_day=any(p_days)),'[]'))
from public.time_tree_accounts a where a.user_id=p_user
$$;

create or replace function private.tree_day_effect(p_step public.time_tree_steps,p_sign integer)
returns void language plpgsql security invoker set search_path='' as $$
declare
  step jsonb := p_step.body;
  planned text := step->>'planned';
  weekly boolean := step ? 'periodic' or split_part(p_step.occurrence,'/',2)='weekly' and split_part(p_step.occurrence,'/',4)='week';
  required_count integer := case when not weekly and step->>'priority' in ('P0','P1') then p_sign else 0 end;
  minutes bigint := case when weekly then 0 else (step->>'minutes')::bigint*p_sign end;
begin
  if p_step.held or (p_sign < 0 and not exists(select 1 from public.time_tree_accounts where user_id=p_step.user_id)) then return; end if;
  if p_step.finished_day is not null then
    insert into public.time_tree_days as d(user_id,day,completed) values(p_step.user_id,p_step.finished_day,p_sign)
    on conflict(user_id,day) do update set completed=d.completed+excluded.completed;
  end if;
  if planned is not null and not coalesce((step->>'skipped')::boolean,false) then
    insert into public.time_tree_days as d(user_id,day,required,required_open,planned_minutes,done_minutes)
    values(p_step.user_id,planned,required_count,case when p_step.finished_day is null then required_count else 0 end,
      minutes,case when p_step.finished_day is null then 0 else minutes end)
    on conflict(user_id,day) do update set required=d.required+excluded.required,required_open=d.required_open+excluded.required_open,
      planned_minutes=d.planned_minutes+excluded.planned_minutes,done_minutes=d.done_minutes+excluded.done_minutes;
  end if;
end $$;

create or replace function private.tree_update_days() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' and (old.held,old.body ? 'periodic',old.finished_day,old.occurrence,old.body->>'planned',
      old.body->>'skipped',old.body->>'priority',old.body->>'minutes') is not distinct from
      (new.held,new.body ? 'periodic',new.finished_day,new.occurrence,new.body->>'planned',
      new.body->>'skipped',new.body->>'priority',new.body->>'minutes') then return null; end if;
  if tg_op<>'INSERT' then perform private.tree_day_effect(old,-1); end if;
  if tg_op<>'DELETE' then perform private.tree_day_effect(new,1); end if;
  return null;
end $$;

create or replace function public.pop_time_tree_step(p_user uuid,p_id text,p_operation uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  account public.time_tree_accounts;
  step public.time_tree_steps;
  prior public.time_tree_receipts;
  summary public.time_tree_days;
  command jsonb := jsonb_build_object('kind','pop','id',p_id);
  today text := to_char(now() at time zone 'Asia/Shanghai','YYYY-MM-DD');
  body jsonb;
  patch jsonb := '{}';
  notes jsonb := '[]';
  expired_notes jsonb;
  water integer;
  must_done integer;
  excluded_open integer := 0;
  delta jsonb;
begin
  select * into account from public.time_tree_accounts where user_id=p_user for update;
  if not found then return null; end if;
  select * into prior from public.time_tree_receipts where user_id=p_user and operation_id=p_operation;
  if found then
    if prior.command_hash<>sha256(convert_to(command::text,'UTF8')) then raise exception 'operation_mismatch'; end if;
    return jsonb_build_object('baseRevision',prior.revision-1,'revision',prior.revision,'delta',prior.delta);
  end if;
  if account.state->>'today' is distinct from today or account.state->'tomatoWallet' is null then return null; end if;
  select * into step from public.time_tree_steps where user_id=p_user and step_id=p_id and not held;
  if not found or coalesce((step.body->>'skipped')::boolean,false) then return null; end if;
  body := step.body;
  if (body->>'popped')::boolean and body->>'end' is not null then
    return jsonb_build_object('revision',account.revision,'baseRevision',account.revision,'unchanged',true);
  end if;
  if body->>'end' is null then
    if body->>'subject'<>'life' or body->>'scheduled' is distinct from today or
      body->>'planned' is distinct from today then return null; end if;
    select * into summary from public.time_tree_days where user_id=p_user and day=today;
    -- Match isExhaustedPendingStep. A frozen practice (including explicit null)
    -- takes precedence over the binding cursor.
    if account.state->>'goalAwardedOn' is distinct from today and summary.required_open>0 then
      select count(*) into excluded_open
      from public.time_tree_steps s
      left join public.time_tree_cursors c on c.user_id=s.user_id and c.collection='practiceProgress'
        and not (s.body ? 'practice') and c.binding_key=s.body->>'practiceBindingKey'
      where s.user_id=p_user and s.display_day=today and s.body->>'planned'=today
        and s.phase='pending' and s.body->>'subject'<>'life' and s.body->>'priority' in ('P0','P1')
        and not (s.body ? 'periodic')
        and not (split_part(s.occurrence,'/',2)='weekly' and split_part(s.occurrence,'/',4)='week')
        and (case when s.body ? 'practice' then s.body#>>'{practice,exhausted}' else c.body->>'exhausted' end)::boolean
        and jsonb_array_length(s.body->'audit')=0 and s.body#>>'{practice,questions}' is null
        and s.body#>>'{flowers,availableFrom}' is null and coalesce((s.body#>>'{flowers,collected}')::int,0)=0
        and coalesce((s.body#>>'{flowers,elapsedMs}')::bigint,0)=0
        and coalesce(jsonb_array_length(s.body#>'{flowers,answered}'),0)=0
        and not exists(select 1 from jsonb_array_elements_text(s.body->'stages') stage where stage::int>0);
    end if;
    water := case when coalesce(summary.completed,0)=2 then 2 else 1 end;
    body := body || jsonb_build_object('start',null,'end',today,'stages',jsonb_build_array(0),'sun',1,'water',water);
    notes := jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'t',now(),'icon','🌸','text','做完了「'||(body->>'name')||'」'));
    patch := jsonb_build_object('sun',(account.state->>'sun')::int+1,'water',(account.state->>'water')::int+water);
    if account.state->>'lastDoneDay' is distinct from today then
      patch := patch || jsonb_build_object('lastDoneDay',today,'streak',case when account.state->>'lastDoneDay'=(today::date-1)::text
        then coalesce((account.state->>'streak')::int,0)+1 else 1 end);
    end if;
    must_done := case when body->>'planned'=today and body->>'priority' in ('P0','P1')
      and not (split_part(step.occurrence,'/',2)='weekly' and split_part(step.occurrence,'/',4)='week') then 1 else 0 end;
    if account.state->>'goalAwardedOn' is distinct from today and summary.required>excluded_open
      and summary.required_open-excluded_open=must_done then
      patch := patch || jsonb_build_object('goalAwardedOn',today,'water',(patch->>'water')::int+2);
      notes := jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'t',now(),'icon','🎯','text','今天要做的都完成啦，奖励水滴 +2')) || notes;
    end if;
  end if;
  body := body || '{"popped":true,"slot":null}'::jsonb;
  expired_notes := '[]';
  if jsonb_array_length(notes)>0 then
    select coalesce(jsonb_agg(object_id),'[]') into expired_notes from (
      select object_id from public.time_tree_objects where user_id=p_user and collection='diary'
      order by position desc offset (80-jsonb_array_length(notes))
    ) old_notes;
  end if;
  select coalesce(jsonb_object_agg(key,value),'{}') || jsonb_build_object('id',step.step_id) into body
    from jsonb_each(body) where value is distinct from step.body->key;
  delta := jsonb_build_object('state',patch,'unset','[]'::jsonb,'stepFields',jsonb_build_array(body),'steps','[]'::jsonb,'held','[]'::jsonb,'removed','[]'::jsonb,
    'diary',jsonb_build_object('put',notes,'remove',expired_notes),'apples','{"put":[],"remove":[]}'::jsonb,'tomatoSpends','{"put":[],"remove":[]}'::jsonb);
  return public.commit_time_tree_rows(p_user,account.revision,p_operation,command,delta,null);
end $$;
