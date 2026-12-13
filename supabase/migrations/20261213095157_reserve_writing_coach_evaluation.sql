-- A worker can be killed before it records a duration. Keep the failed run
-- without inventing elapsed time when the next explicit request retires it.
alter table public.writing_coach_evaluations
  drop constraint writing_coach_result_state,
  add constraint writing_coach_result_state check ((
    (status = 'pending' and elapsed_ms is null and feedback is null and failure is null) or
    (status = 'ok' and elapsed_ms is not null and jsonb_typeof(feedback) = 'object' and failure is null) or
    (status = 'fallback' and feedback is null and failure is not null
      and (elapsed_ms is not null or failure = 'interrupted'))
  ) is true);

create unique index writing_coach_one_pending_version
  on public.writing_coach_evaluations (admin_id, sample_id, (snapshot ->> 'version'))
  where status = 'pending';

-- Hold the transaction lock only for admission, never across the provider call.
-- p_previous_id is the last run of this version visible when the user confirmed.
create function public.reserve_writing_coach_evaluation(
  p_admin_id uuid, p_id uuid, p_snapshot jsonb, p_model text, p_mode text, p_previous_id uuid
) returns table (outcome text, run_id uuid)
language plpgsql security invoker set search_path = ''
as $reserve$
declare
  v_sample text := p_snapshot ->> 'id';
  v_version text := p_snapshot ->> 'version';
  v_run public.writing_coach_evaluations%rowtype;
begin
  if p_admin_id is null or p_id is null or v_sample is null or v_version is null
     or p_mode is null or p_mode not in ('manual', 'remaining') then
    raise exception 'invalid_evaluation_request' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    'writing-coach:' || p_admin_id::text || ':' || v_sample || ':' || v_version, 0
  ));

  -- The route has a 45 s budget. Fence late completions with status = pending.
  update public.writing_coach_evaluations
  set status = 'fallback', failure = 'interrupted'
  where admin_id = p_admin_id and sample_id = v_sample and snapshot ->> 'version' = v_version
    and status = 'pending' and created_at <= clock_timestamp() - interval '90 seconds';

  select * into v_run from public.writing_coach_evaluations where admin_id = p_admin_id and id = p_id;
  if found then
    if v_run.sample_id <> v_sample or v_run.snapshot ->> 'version' <> v_version then
      return query select 'conflict'::text, null::uuid;
    else
      return query select 'replay'::text, p_id;
    end if;
    return;
  end if;

  select * into v_run from public.writing_coach_evaluations
  where admin_id = p_admin_id and sample_id = v_sample and snapshot ->> 'version' = v_version
  order by created_at desc, id desc limit 1;
  if found and (v_run.status = 'pending' or v_run.id is distinct from p_previous_id
      or (p_mode = 'remaining' and v_run.status = 'ok')) then
    return query select 'reuse'::text, v_run.id;
    return;
  end if;

  insert into public.writing_coach_evaluations (id, admin_id, sample_id, snapshot, model)
  values (p_id, p_admin_id, v_sample, p_snapshot, p_model)
  on conflict do nothing;
  if found then
    return query select 'reserved'::text, p_id;
  else
    -- A concurrent use of the ID in a different scope must not disclose its row.
    return query select 'conflict'::text, null::uuid;
  end if;
end;
$reserve$;

revoke all on function public.reserve_writing_coach_evaluation(uuid, uuid, jsonb, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.reserve_writing_coach_evaluation(uuid, uuid, jsonb, text, text, uuid)
  to service_role;
