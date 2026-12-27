-- A single-question replay or selected range must not replace the current
-- workbook, picture-writing or custom queue. Use the same revision and rewards.
create or replace function public.save_chinese_continuous_review(
  p_revision integer, p_picture boolean, p_queue jsonb, p_id text, p_mark text, p_skip boolean
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  next_revision integer;
  pending jsonb;
  -- Legacy callers still send a bare array or NULL. The shelf wraps its own queue.
  section text;
  moving boolean := false;
  picture_main boolean := p_picture;
  remaining jsonb := p_queue;
  prior jsonb;
  base_id text := regexp_replace(p_id, '^ex-', '');
  starting boolean := p_id is null;
begin
  if owner_id is null or p_picture is null or p_skip is null
    or (starting and (p_queue is null or p_mark is not null))
    or (not starting and (base_id = '' or p_mark is null or p_mark not in ('done','weak','wrong')
      or (base_id ~ '^(picture-story$|four-pictures-)') <> p_picture)) then
    raise exception 'invalid review request';
  end if;
  if jsonb_typeof(p_queue) = 'object' then
    section := p_queue ->> 'section';
    moving := p_queue -> 'move' is not distinct from 'true'::jsonb;
    remaining := nullif(p_queue -> 'items', 'null'::jsonb);
    if section is null or section not in ('sounds','writing','words','vocabulary','sentence','dictionary',
      'recite','text','reading','expression','picture') or (section = 'picture') <> p_picture
      or (starting and remaining is null) or (moving and not starting) then
      raise exception 'invalid workbook';
    end if;
    if p_queue -> 'drill' = 'true'::jsonb then
      section := section || ':drill';
      picture_main := false;
    end if;
  end if;
  if remaining is not null and (
    jsonb_typeof(remaining) <> 'array' or octet_length(remaining::text) > 1048576 or exists (
      select from jsonb_array_elements(remaining) e(id)
      where jsonb_typeof(e.id) <> 'string' or (e.id #>> '{}') = ''
        or ((e.id #>> '{}') ~ '^(ex-)?(picture-story$|four-pictures-)') <> p_picture
    )) then
    raise exception 'invalid review queue';
  end if;
  if p_revision = 0 and starting then
    insert into public.chinese_final_review (user_id, book) values (owner_id, 'g2a')
      on conflict (user_id, book) do nothing;
  end if;
  select case when picture_main then picture_queue when section is null then queue
           else workbooks -> section -> 'queue' end, workbooks -> section
    into pending, prior
  from public.chinese_final_review
  where user_id = owner_id and book = 'g2a' and revision = p_revision for update;
  if not found then return null; end if;
  if moving and (pending is null or not (pending @> remaining) or not (remaining @> pending)
      or jsonb_array_length(remaining) <> jsonb_array_length(pending)) then return null; end if;
  if not starting then
    if pending is null then return null; end if;
    if remaining is null then
      if pending ->> 0 is distinct from p_id then return null; end if;
      remaining := pending - 0;
    elsif not (pending ? p_id) or not (pending @> remaining) or remaining ? p_id then
      -- Dropped IDs can be retired questions or newly completed handwriting equivalents.
      return null;
    end if;
  end if;
  update public.chinese_final_review
  set practiced = case when starting then practiced else practiced || jsonb_build_object(base_id, true) end,
      results = case
        when starting then results
        when p_mark <> 'done' then (results - ('ex-' || base_id)) || jsonb_build_object(base_id, p_mark)
        when results ->> base_id in ('weak','wrong') or results ->> ('ex-' || base_id) in ('weak','wrong')
          then results - base_id - ('ex-' || base_id)
        else results end,
      workbooks = case when section is null or picture_main then workbooks else
        jsonb_set(workbooks, array[section], jsonb_build_object(
          'queue', remaining,
          'completed', case when starting and not moving then 0
            else (prior ->> 'completed')::integer + (not starting)::integer end,
          'run', case when starting and not moving then revision + 1 else (prior ->> 'run')::integer end,
          'skip', case when starting and not moving then p_skip else (prior ->> 'skip')::boolean end
        )) end,
      queue = case when picture_main or section is not null then queue else remaining end,
      picture_queue = case when picture_main then remaining else picture_queue end,
      completed_count = case when picture_main or section is not null then completed_count when starting then 0 else completed_count + 1 end,
      picture_completed_count = case when not picture_main or moving then picture_completed_count when starting then 0 else picture_completed_count + 1 end,
      queue_run = case when section is null and not picture_main and starting then revision + 1 else queue_run end,
      picture_run = case when picture_main and starting and not moving then revision + 1 else picture_run end,
      queue_skip = case when section is null and not picture_main and starting then p_skip else queue_skip end,
      revision = revision + 1, updated_at = now()
  where user_id = owner_id and book = 'g2a' and revision = p_revision
  returning revision into next_revision;
  return next_revision;
end;
$$;
revoke all on function public.save_chinese_continuous_review(integer,boolean,jsonb,text,text,boolean) from public, anon;
grant execute on function public.save_chinese_continuous_review(integer,boolean,jsonb,text,text,boolean) to authenticated;
