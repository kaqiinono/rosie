-- Read each batch against the same learner's current levels. Plan state is
-- independent: no cross-plan writes to queues, rewards or Boss graduation.
grant execute on function vocabulary_private.english_plan_level_key(uuid,uuid,uuid) to authenticated;

create function public.read_adaptive_plan_progress(p_plan_ids uuid[])
returns table(plan_id uuid, word_key text, progress jsonb, shared_level jsonb,
              frozen boolean, activation_pending boolean)
language sql stable security invoker set search_path = '' as $$
  with base as materialized (
    select g.plan_id, g.word_key, to_jsonb(g) as progress, p.scope->'stages' as stages,
      p.mode = 'boss' and case when jsonb_typeof(p.stats->'bossKeys') = 'array'
        then p.stats->'bossKeys' ? g.word_key
        else g.status = 'LEARNING_PENDING' and g.box_index = 5 and g.target_box is null end as frozen,
      g.status = 'LEARNING' and g.introduced_on is not null and not exists (
        select 1 from public.adaptive_practice_word_logs l
        where l.plan_id = g.plan_id and l.user_id = g.user_id and l.word_key = g.word_key
          and l.record_kind = 'exact'
      ) as activation_pending
    from public.adaptive_plan_word_progress g
    join public.adaptive_word_plans p on p.id = g.plan_id and p.user_id = g.user_id
    where g.user_id = (select auth.uid()) and g.plan_id = any(p_plan_ids)
  ), positions as materialized (
    select w.id, w.stage, w.unit || '::' || w.lesson || '::' || w.word as wk,
      vocabulary_private.english_plan_level_key(w.id,w.practice_sense_id,w.spelling_group_id) as lk
    from public.vocabulary_positions w
    where exists (select 1 from base b where b.word_key = w.unit || '::' || w.lesson || '::' || w.word)
      or exists (select 1 from public.english_plan_levels e
        where e.user_id = (select auth.uid()) and e.level_key = 'entry:' || w.id::text)
  ), links as (
    select b.plan_id, b.word_key, min(w.lk) as lk
    from base b join positions w on w.wk = b.word_key
      and (b.stages is null or b.stages = '[]'::jsonb or b.stages ? w.stage)
    group by b.plan_id, b.word_key having count(distinct w.lk) = 1
  ), saved as (
    select distinct on (coalesce(w.lk,e.level_key)) coalesce(w.lk,e.level_key) as lk,
      jsonb_build_object('level',e.level,'mastered',e.mastered,'at',extract(epoch from e.answered_at)*1000,
        'A',e.a_count,'B',e.b_count,'E',e.e_count,'F',e.f_count) as state
    from public.english_plan_levels e left join positions w on e.level_key = 'entry:' || w.id::text
    where e.user_id = (select auth.uid())
    order by coalesce(w.lk,e.level_key),e.answered_at desc,(e.level_key = w.lk) desc nulls first,e.level_key
  )
  select b.plan_id,b.word_key,b.progress,s.state,b.frozen,b.activation_pending
  from base b left join links k using (plan_id,word_key) left join saved s on s.lk = k.lk
$$;
revoke all on function public.read_adaptive_plan_progress(uuid[]) from public, anon;
grant execute on function public.read_adaptive_plan_progress(uuid[]) to authenticated;

-- Only the first insert for a session/word can settle a pair. Session retries
-- use ON CONFLICT UPDATE. Repairs, legacy slots and Boss do not carry pairs.
create function vocabulary_private.capture_adaptive_plan_pairs()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  answers jsonb;
begin
  if new.record_kind <> 'exact' or jsonb_typeof(new.outcomes) is distinct from 'array' then return new; end if;
  select jsonb_agg(jsonb_build_object(
    'pair',a->'pair','id', (a#>>'{pair,id}') || ':' || (a#>>'{pair,position}'),
    'key',new.word_key,'wordEntryId',a->>'wordEntryId','task',a->>'quizType',
    'spellingLevel',a->'spellingLevel','at',a->>'answeredAt',
    'correct',a->>'correct' = 'true' and a->>'usedRetry' = 'false',
    'usedHint',a->>'usedHint' = 'true',
    'independent',a->>'usedHelp' = 'false' and a->>'usedRetry' = 'false'
  )) into answers
  from jsonb_array_elements(new.outcomes) a
  join public.adaptive_practice_sessions s on s.id = new.session_id
    and s.plan_id = new.plan_id and s.user_id = new.user_id and s.mode = 'normal'
  join public.adaptive_word_plans p on p.id = s.plan_id and p.user_id = s.user_id
  join public.word_entries w on w.id = case when pg_input_is_valid(a->>'wordEntryId','uuid') then (a->>'wordEntryId')::uuid end and w.archived_at is null
    and w.unit || '::' || w.lesson || '::' || w.word = new.word_key
    and (p.scope->'stages' is null or p.scope->'stages' = '[]'::jsonb or p.scope->'stages' ? w.stage)
  where a->>'phase' in ('step1_review','step3_final') and a#>>'{pair,id}' is not null
    and a#>>'{pair,single}' is null and a#>>'{pair,mastered}' is null
    and jsonb_typeof(a->'correct') = 'boolean';
  if answers is not null then
    perform vocabulary_private.apply_english_plan_rounds(new.user_id, answers, '[]'::jsonb);
  end if;
  return new;
end
$$;
revoke all on function vocabulary_private.capture_adaptive_plan_pairs() from public, anon, authenticated;
create trigger adaptive_shared_english_levels after insert on public.adaptive_practice_word_logs
  for each row when (new.outcomes @? '$[*].pair.id')
  execute function vocabulary_private.capture_adaptive_plan_pairs();

-- Import only the latest first main-line spelling per verified identity.
-- Never infer a pass from a legacy box, a correction, a Boss or an SRS stage.
with catalog as materialized (
  select w.id, w.stage, w.unit || '::' || w.lesson || '::' || w.word as wk,
    vocabulary_private.english_plan_level_key(w.id,w.practice_sense_id,w.spelling_group_id) as lk
  from public.vocabulary_positions w
), existing as (
  select e.user_id, coalesce(w.lk,e.level_key) as lk
  from public.english_plan_levels e left join catalog w on e.level_key = 'entry:' || w.id::text
), matched as (
  select l.id, min(w.lk) as lk
  from public.adaptive_practice_word_logs l
  join public.adaptive_word_plans p on p.id = l.plan_id and p.user_id = l.user_id
  join catalog w on w.wk = l.word_key and p.scope->'stages' ? w.stage
  where l.record_kind = 'exact'
  group by l.id having count(distinct w.lk) = 1
), latest as (
  select distinct on (l.user_id,m.lk) l.user_id,m.lk,l.id,s.finished_at,a.answer
  from matched m join public.adaptive_practice_word_logs l on m.id = l.id
  join public.adaptive_practice_sessions s on s.id = l.session_id and s.user_id = l.user_id
    and s.plan_id = l.plan_id and s.mode = 'normal' and s.record_kind = 'exact'
  cross join lateral jsonb_array_elements(l.outcomes) with ordinality as a(answer,idx)
  where a.answer->>'phase' in ('step1_review','step3_final') and a.answer->>'quizType' = 'C'
    and (a.answer->>'phase' = 'step1_review' or l.outcomes#>>'{0,phase}' = 'step3_final')
    and not exists (select 1 from existing e where e.user_id = l.user_id and e.lk = m.lk)
  order by l.user_id,m.lk,s.finished_at desc,l.id desc,a.idx
)
insert into public.english_plan_levels(user_id,level_key,level,mastered,answered_at,last_round_id)
select user_id,lk,case
  when answer->>'correct' = 'true' and answer->>'usedRetry' = 'false' then
    case when answer->>'usedHelp' = 'false' and coalesce(answer->>'spellingLevel','6') = '6' then 3
      when answer->>'plannedSpelling' = 'true' and answer->>'spellingLevel' in ('4','5') then 2
      else 1 end
  else 1 end,false,finished_at,'adaptive-legacy:' || id::text
from latest on conflict (user_id,level_key) do nothing;
