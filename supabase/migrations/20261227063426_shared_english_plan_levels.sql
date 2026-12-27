-- One current adaptive stage per learner and verified meaning + spelling.
-- Incomplete catalog links must never join unrelated senses by spelling alone.
create table public.english_plan_levels (
  user_id uuid not null references auth.users(id) on delete cascade,
  level_key text not null,
  level smallint not null check (level between 1 and 5),
  mastered boolean not null check (not mastered or level = 5),
  answered_at timestamptz not null,
  last_round_id text,
  a_count integer not null default 0,
  b_count integer not null default 0,
  e_count integer not null default 0,
  f_count integer not null default 0,
  primary key (user_id, level_key)
);
alter table public.english_plan_levels enable row level security;
revoke all on public.english_plan_levels from public, anon, authenticated, service_role;
grant select on public.english_plan_levels to authenticated, service_role;
create policy english_plan_levels_read on public.english_plan_levels for select
  to authenticated using (user_id = (select auth.uid()));

create function vocabulary_private.english_plan_level_key(p_entry uuid, p_sense uuid, p_spelling uuid)
returns text language sql immutable set search_path = '' as $$
  select coalesce('sense:' || p_sense::text || ':' || p_spelling::text, 'entry:' || p_entry::text)
$$;

-- Read only settled day arrays. The two positions can arrive in different saves.
-- Older offline rounds, repeated receipts and unfinished pairs cannot move the level.
create function vocabulary_private.apply_english_plan_rounds(p_owner uuid, p_answers jsonb, p_previous jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  r record;
  current_level integer;
  next_level integer;
  is_mastered boolean;
  hinted boolean;
begin
  if jsonb_typeof(p_answers) is distinct from 'array' or p_answers = p_previous then return; end if;
  for r in
    with prior as (
      select old_answer->>'id' as id
      from jsonb_array_elements(case when jsonb_typeof(p_previous) = 'array' then p_previous else '[]'::jsonb end) old_answer
    ), pairs as (
      select a#>>'{pair,id}' as round_id,
        array_agg(a order by a#>>'{pair,position}') as slots
      from jsonb_array_elements(p_answers) a
      left join prior on prior.id = a->>'id'
      where nullif(a#>>'{pair,id}', '') is not null and a->>'id' is not null
        and a#>>'{pair,level}' in ('1','2','3','4','5')
        and a#>>'{pair,position}' in ('1','2')
        and a->>'task' in ('A','B','C','D','E','F')
        and jsonb_typeof(a->'correct') = 'boolean'
        and jsonb_typeof(a->'independent') = 'boolean'
        and pg_input_is_valid(a->>'at', 'timestamptz')
      group by a#>>'{pair,id}'
      having bool_or(prior.id is null) and count(*) between 1 and 2
    ), rounds as (
      select round_id, slots[1] as first_answer, slots[2] as second_answer,
        coalesce(slots[2], slots[1]) as final_answer
      from pairs
    )
    select rounds.*, (final_answer->>'at')::timestamptz as finished_at,
      vocabulary_private.english_plan_level_key(w.id, w.practice_sense_id, w.spelling_group_id) as identity_key
    from rounds join public.vocabulary_positions w
      on w.id = case when pg_input_is_valid(first_answer->>'wordEntryId','uuid')
        then (first_answer->>'wordEntryId')::uuid end
    where first_answer#>>'{pair,position}' = '1' and (
      (second_answer is null and (
        first_answer#>>'{pair,single}' = 'preview' or
        (first_answer#>>'{pair,single}' = 'consolidate' and first_answer#>>'{pair,mastered}' = 'true')
      )) or (
        second_answer#>>'{pair,position}' = '2' and first_answer->>'id' <> second_answer->>'id'
        and first_answer#>>'{pair,single}' is null and second_answer#>>'{pair,single}' is null
        and first_answer#>>'{pair,level}' = second_answer#>>'{pair,level}'
        and first_answer->>'key' = second_answer->>'key'
        and first_answer->>'wordEntryId' = second_answer->>'wordEntryId'
      )
    )
    order by identity_key, finished_at, round_id
  loop
    current_level := (r.first_answer#>>'{pair,level}')::integer;
    next_level := current_level;
    is_mastered := coalesce(r.first_answer#>>'{pair,mastered}' = 'true', false);
    if is_mastered and (current_level <> 5 or r.second_answer is not null) then continue; end if;
    if current_level = 5 and (r.final_answer->>'task' is distinct from 'C'
        or r.final_answer->>'spellingLevel' is distinct from '6') then continue; end if;
    hinted := coalesce(r.first_answer->>'usedHint' = 'true', false)
      or coalesce(r.final_answer->>'usedHint' = 'true', false);

    -- Mirror nextStage in planQuestionPairs.ts. C4/C5 scaffolding is not an explicit hint.
    if r.first_answer->>'correct' = 'false' and r.final_answer->>'correct' = 'false'
        and (r.second_answer is not null or not hinted) then
      if not (is_mastered and r.first_answer#>>'{pair,single}' = 'consolidate') then
        next_level := greatest(1, current_level - 1);
      end if;
      is_mastered := false;
    elsif not hinted and r.first_answer->>'correct' = 'true' and r.final_answer->>'correct' = 'true'
        and (current_level < 5 or r.final_answer->>'independent' = 'true') then
      next_level := least(5, current_level + 1);
      is_mastered := current_level = 5;
    end if;

    -- Weekly plan JSON stores passage E as D and letter gaps D as E.
    insert into public.english_plan_levels as saved
      (user_id, level_key, level, mastered, answered_at, last_round_id, a_count, b_count, e_count, f_count)
    values (p_owner, r.identity_key, next_level, is_mastered, r.finished_at, r.round_id,
      (r.first_answer->>'task' = 'A')::integer, (r.first_answer->>'task' = 'B')::integer,
      (r.first_answer->>'task' = 'D')::integer, (r.first_answer->>'task' = 'F')::integer)
    on conflict (user_id, level_key) do update set
      level = excluded.level, mastered = excluded.mastered, answered_at = excluded.answered_at,
      last_round_id = excluded.last_round_id, a_count = saved.a_count + excluded.a_count,
      b_count = saved.b_count + excluded.b_count, e_count = saved.e_count + excluded.e_count,
      f_count = saved.f_count + excluded.f_count
    where (excluded.answered_at, excluded.last_round_id) > (saved.answered_at, coalesce(saved.last_round_id, ''))
      and excluded.last_round_id is distinct from saved.last_round_id;
    -- A late upload still contributes to format rotation. Its answer IDs
    -- are already filtered against the previous day array on a sync retry.
    if not found and r.first_answer->>'task' in ('A','B','D','F') then
      update public.english_plan_levels set
        a_count = a_count + (r.first_answer->>'task' = 'A')::integer,
        b_count = b_count + (r.first_answer->>'task' = 'B')::integer,
        e_count = e_count + (r.first_answer->>'task' = 'D')::integer,
        f_count = f_count + (r.first_answer->>'task' = 'F')::integer
      where user_id = p_owner and level_key = r.identity_key and last_round_id is distinct from r.round_id;
    end if;
  end loop;
end
$$;

create function vocabulary_private.sync_english_plan_levels()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  previous jsonb;
  d record;
begin
  if new.plan_data#>>'{practice,mode}' is distinct from 'adaptive'
     or jsonb_typeof(new.progress_data) is distinct from 'object' then return new; end if;
  if auth.uid() is not null and auth.uid() <> new.user_id then
    raise exception 'Invalid weekly plan owner' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then previous := old.progress_data; end if;
  for d in select key, value->'wordAttempts' as answers from jsonb_each(new.progress_data)
    where key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and value ? 'wordAttempts'
      and value->'wordAttempts' is distinct from previous->key->'wordAttempts'
  loop
    perform vocabulary_private.apply_english_plan_rounds(new.user_id, d.answers, previous->d.key->'wordAttempts');
  end loop;
  return new;
end
$$;
revoke all on function vocabulary_private.english_plan_level_key(uuid,uuid,uuid),
  vocabulary_private.apply_english_plan_rounds(uuid,jsonb,jsonb),
  vocabulary_private.sync_english_plan_levels() from public, anon, authenticated, service_role;
create trigger english_plan_levels_on_settlement
  after insert or update of progress_data on public.weekly_plans
  for each row execute function vocabulary_private.sync_english_plan_levels();

-- Seed once. A successful latest independent C6 places a legacy word at Lv3,
-- never at mastery. In a tie, prefer a miss. Preserve each plan's original history.
with legacy as (
  select p.user_id, vocabulary_private.english_plan_level_key(w.id, w.practice_sense_id, w.spelling_group_id) as level_key,
    (a->>'at')::timestamptz as answered_at, a->>'correct' = 'true' as correct,
    (a->>'task' = 'C' and a->>'spellingLevel' = '6' and a->>'independent' = 'true'
      and a->>'usedHint' is distinct from 'true') is true as independent_c6
  from public.weekly_plans p
  cross join lateral jsonb_each(case when jsonb_typeof(p.progress_data) = 'object' then p.progress_data else '{}'::jsonb end) d
  cross join lateral jsonb_array_elements(case when jsonb_typeof(d.value->'wordAttempts') = 'array'
    then d.value->'wordAttempts' else '[]'::jsonb end) a
  join public.vocabulary_positions w on w.id = case when pg_input_is_valid(a->>'wordEntryId','uuid')
    then (a->>'wordEntryId')::uuid end
  where p.plan_data#>>'{practice,mode}' = 'adaptive' and a->'pair' is null
    and d.key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and pg_input_is_valid(a->>'at','timestamptz')
)
insert into public.english_plan_levels(user_id, level_key, level, mastered, answered_at)
select distinct on (user_id, level_key) user_id, level_key,
  case when independent_c6 and correct then 3 else 1 end, false, answered_at
from legacy order by user_id, level_key, independent_c6 desc, answered_at desc, correct asc;

-- Replay any complete versioned rounds already saved before the trigger was installed.
do $$
declare d record;
begin
  for d in
    select p.user_id, day.value->'wordAttempts' as answers
    from public.weekly_plans p
    cross join lateral jsonb_each(case when jsonb_typeof(p.progress_data) = 'object' then p.progress_data else '{}'::jsonb end) day
    where p.plan_data#>>'{practice,mode}' = 'adaptive' and day.key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and jsonb_path_exists(day.value, '$.wordAttempts[*].pair.id')
    order by day.key
  loop
    perform vocabulary_private.apply_english_plan_rounds(d.user_id, d.answers, null);
  end loop;
end
$$;

notify pgrst, 'reload schema';
