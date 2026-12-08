-- Keep completed board units discoverable on their saved plan date.
create or replace function public.read_time_tree_history(p_user uuid,p_days text[])
returns jsonb language sql stable security invoker set search_path='' as $$
with groups as (
  select occurrence from public.time_tree_steps where user_id=p_user and display_day=any(p_days)
  union select occurrence from public.time_tree_steps where user_id=p_user and finished_day=any(p_days)
  union select s.occurrence from unnest(p_days) day join public.time_tree_steps s
    on s.user_id=p_user and s.started_day<=day and s.finished_day>day
  union select occurrence from public.time_tree_steps where user_id=p_user and not held
    and (body ? 'periodic' or split_part(occurrence,'/',2) in ('biweekly','three_weekly')) and body->>'deadline'=any(p_days)
  union select s.occurrence from public.time_tree_steps s where s.user_id=p_user and not s.held
    and s.body ? 'boardSchedule' and exists (
      select 1 from jsonb_each(s.body->'boardSchedule') as placement where placement.value->>'date'=any(p_days)
    )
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
