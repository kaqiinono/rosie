-- Existing numeric levels and issued questions stay in place.
alter table public.english_plan_levels
  drop constraint english_plan_levels_level_check,
  add constraint english_plan_levels_level_check check (level between 0 and 5);

update public.english_plan_levels set mastered = true where level = 5 and not mastered;
alter table public.english_plan_levels
  drop constraint english_plan_levels_check,
  add constraint english_plan_levels_check check (mastered = (level = 5));

create or replace function vocabulary_private.apply_english_plan_rounds(p_owner uuid, p_answers jsonb, p_previous jsonb)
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
        and a#>>'{pair,level}' in ('0','1','2','3','4','5')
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
    if (current_level = 5 or (current_level = 4 and r.second_answer is not null))
        and (r.final_answer->>'task' is distinct from 'C'
        or r.final_answer->>'spellingLevel' is distinct from '6') then continue; end if;
    hinted := coalesce(r.first_answer->>'usedHint' = 'true', false)
      or coalesce(r.final_answer->>'usedHint' = 'true', false);

    -- Mirror nextStage in planQuestionPairs.ts. C4/C5 scaffolding is not an explicit hint.
    if r.first_answer->>'correct' = 'false' and r.final_answer->>'correct' = 'false'
        and (r.second_answer is not null or not hinted) then
      next_level := greatest(0, current_level - 1);
    elsif not hinted and r.first_answer->>'correct' = 'true' and r.final_answer->>'correct' = 'true'
        and (current_level < 4 or (current_level = 4 and r.second_answer is null)
          or r.final_answer->>'independent' = 'true') then
      next_level := least(5, current_level + 1);
    end if;
    is_mastered := next_level = 5;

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
