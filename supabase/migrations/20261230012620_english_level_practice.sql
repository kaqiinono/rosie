-- Ordinary level practice shares word levels only. A retry of an older round
-- must not increment rotation counters again, even after a newer round.
create table vocabulary_private.english_level_rounds (
  user_id uuid not null references auth.users(id) on delete cascade,
  round_id uuid not null,
  primary key (user_id, round_id)
);
alter table vocabulary_private.english_level_rounds enable row level security;
revoke all on vocabulary_private.english_level_rounds from public, anon, authenticated, service_role;

create function vocabulary_private.settle_english_level_practice(
  p_owner uuid, p_round uuid, p_manual_level integer, p_answers jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
  auto_answers jsonb[] := '{}';
  passed boolean;
  new_level integer;
begin
  if p_owner is null or p_owner is distinct from auth.uid() then
    raise exception 'Vocabulary session owner changed' using errcode = '42501';
  end if;
  if p_round is null or p_manual_level not between 0 and 5
     or jsonb_typeof(p_answers) is distinct from 'array'
     or jsonb_array_length(p_answers) not between 1 and 20000 then
    raise exception 'Invalid level practice' using errcode = '22023';
  end if;
  insert into vocabulary_private.english_level_rounds(user_id, round_id) values (p_owner, p_round)
  on conflict do nothing;
  if not found then return; end if;

  if exists (
    select 1 from jsonb_array_elements(p_answers) a
    where (pg_input_is_valid(a#>>'{pair,id}','uuid')
      and a#>>'{pair,level}' in ('0','1','2','3','4','5')
      and (p_manual_level is null or a#>>'{pair,level}' = p_manual_level::text)
      and a#>>'{pair,position}' in ('1','2')
      and a->>'id' = (a#>>'{pair,id}') || ':' || (a#>>'{pair,position}')
      and pg_input_is_valid(a->>'wordEntryId','uuid') and a->>'key' = a->>'wordEntryId'
      and a->>'task' in ('A','B','C','D','E','F')
      and jsonb_typeof(a->'correct') = 'boolean' and jsonb_typeof(a->'usedHint') = 'boolean'
      and jsonb_typeof(a->'independent') = 'boolean'
      and pg_input_is_valid(a->>'at','timestamptz')
      and isfinite((a->>'at')::timestamptz) and (a->>'at')::timestamptz <= now() + interval '5 minutes'
    ) is not true
  ) then
    raise exception 'Invalid level practice answer' using errcode = '22023';
  end if;

  -- Admit one complete required exercise per verified identity, no previews or repairs.
  for r in
    with pairs as (
      select a#>>'{pair,id}' as pair_id, array_agg(a order by a#>>'{pair,position}') as slots
      from jsonb_array_elements(p_answers) a group by 1
    ), linked as (
      select pair_id, slots[1] as a, slots[2] as b, cardinality(slots) as n,
        (slots[1]#>>'{pair,level}')::integer as issued,
        vocabulary_private.english_plan_level_key(w.id,w.practice_sense_id,w.spelling_group_id) as lk
      from pairs left join public.vocabulary_positions w on w.id = (slots[1]->>'wordEntryId')::uuid
    ), saved as (
      select distinct on (identity_key) identity_key, level
      from (
        select coalesce(vocabulary_private.english_plan_level_key(w.id,w.practice_sense_id,w.spelling_group_id),
          e.level_key) as identity_key, e.level_key, e.level, e.answered_at
        from public.english_plan_levels e left join public.vocabulary_positions w
          on e.level_key = 'entry:' || w.id::text
        where e.user_id = p_owner
      ) s order by identity_key, answered_at desc, (identity_key = level_key) desc, level_key
    )
    select linked.*, coalesce(saved.level,0) as base_level, count(*) over (partition by lk) as copies
    from linked left join saved on saved.identity_key = linked.lk order by lk
  loop
    if (r.lk is not null and r.copies = 1 and r.a#>>'{pair,position}' = '1' and (
      (r.issued = 5 and r.n = 1 and r.a#>>'{pair,single}' = 'consolidate'
        and r.a#>>'{pair,mastered}' = 'true' and r.a->>'task' = 'C' and r.a->>'spellingLevel' = '6')
      or (r.issued < 5 and r.n = 2 and r.b#>>'{pair,position}' = '2'
        and r.b->>'wordEntryId' = r.a->>'wordEntryId' and r.b#>>'{pair,level}' = r.issued::text
        and r.a#>>'{pair,single}' is null and r.b#>>'{pair,single}' is null
        and r.a#>>'{pair,mastered}' is null and r.b#>>'{pair,mastered}' is null
        and (r.issued < 2 or (r.b->>'task' = 'C' and r.b->>'spellingLevel' = '6')))
    )) is not true then
      raise exception 'Incomplete level practice' using errcode = '22023';
    end if;
    if p_manual_level is null then
      -- Another session may already have moved a word. Keep the remaining
      -- exercises without letting a stale prompt overwrite its newer level.
      if r.issued = r.base_level then
        auto_answers := array_append(auto_answers,r.a);
        if r.b is not null then auto_answers := array_append(auto_answers,r.b); end if;
      end if;
      continue;
    end if;

    -- Manual difficulty controls materials only. Read the learner's actual
    -- level, including an older entry saved before its catalog link existed.
    passed := r.a->>'correct' = 'true' and r.a->>'usedHint' = 'false'
      and (r.b is null or (r.b->>'correct' = 'true' and r.b->>'usedHint' = 'false'))
      and (r.issued < 4 or coalesce(r.b,r.a)->>'independent' = 'true');
    new_level := least(5, r.base_level + passed::integer);
    -- D and E use the same exchanged storage codes as weekly plans.
    insert into public.english_plan_levels as saved
      (user_id, level_key, level, mastered, answered_at, last_round_id, a_count, b_count, e_count, f_count)
    values (p_owner, r.lk, new_level, new_level = 5, (coalesce(r.b,r.a)->>'at')::timestamptz, r.pair_id,
      (r.a->>'task' = 'A')::integer, (r.a->>'task' = 'B')::integer,
      (r.a->>'task' = 'D')::integer, (r.a->>'task' = 'F')::integer)
    on conflict (user_id,level_key) do update set
      level = greatest(saved.level,excluded.level), mastered = saved.mastered or excluded.mastered,
      answered_at = excluded.answered_at, last_round_id = excluded.last_round_id,
      a_count = saved.a_count + excluded.a_count, b_count = saved.b_count + excluded.b_count,
      e_count = saved.e_count + excluded.e_count, f_count = saved.f_count + excluded.f_count
    where (excluded.answered_at, excluded.last_round_id) > (saved.answered_at,coalesce(saved.last_round_id,''))
      and excluded.last_round_id is distinct from saved.last_round_id;
  end loop;
  if p_manual_level is null then
    perform vocabulary_private.apply_english_plan_rounds(p_owner, to_jsonb(auto_answers), '[]'::jsonb);
  end if;
end
$$;

create function public.settle_english_level_practice(
  p_owner uuid, p_round uuid, p_manual_level integer, p_answers jsonb
) returns void language sql security invoker set search_path = '' as $$
  select vocabulary_private.settle_english_level_practice(p_owner,p_round,p_manual_level,p_answers)
$$;
revoke all on function vocabulary_private.settle_english_level_practice(uuid,uuid,integer,jsonb),
  public.settle_english_level_practice(uuid,uuid,integer,jsonb) from public, anon, authenticated, service_role;
grant execute on function vocabulary_private.settle_english_level_practice(uuid,uuid,integer,jsonb),
  public.settle_english_level_practice(uuid,uuid,integer,jsonb) to authenticated;
notify pgrst, 'reload schema';
