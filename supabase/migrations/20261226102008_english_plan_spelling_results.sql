-- Read the last independently scored spelling, never the aggregate mastery stage.
create index practice_receipts_latest_spelling
  on vocabulary_private.practice_receipts (user_id, target_id, answered_at desc, correct)
  where skill = 'spelling' and independent and answered_at is not null;

create function vocabulary_private.read_plan_spelling_results(p_owner uuid, p_targets uuid[])
returns table(target_id uuid, answered_at timestamptz, correct boolean)
language sql stable security definer set search_path = '' as $$
  select distinct on (r.target_id) r.target_id, r.answered_at, r.correct
  from vocabulary_private.practice_receipts r
  where p_owner = (select auth.uid()) and r.user_id = p_owner
    and cardinality(p_targets) between 1 and 100 and r.target_id = any(p_targets)
    and r.skill = 'spelling' and r.independent and r.answered_at is not null
  -- An ambiguous tie must not bypass letter completion.
  order by r.target_id, r.answered_at desc, r.correct asc
$$;

create function public.read_plan_spelling_results(p_owner uuid, p_targets uuid[])
returns table(target_id uuid, answered_at timestamptz, correct boolean)
language sql stable security invoker set search_path = '' as $$
  select * from vocabulary_private.read_plan_spelling_results(p_owner, p_targets)
$$;

revoke all on function vocabulary_private.read_plan_spelling_results(uuid,uuid[]),
  public.read_plan_spelling_results(uuid,uuid[]) from public, anon, authenticated, service_role;
grant execute on function vocabulary_private.read_plan_spelling_results(uuid,uuid[]),
  public.read_plan_spelling_results(uuid,uuid[]) to authenticated;
notify pgrst, 'reload schema';
