-- Keep both pending lists and existing results. New successes only set a practiced flag.
alter table public.chinese_final_review
  drop constraint chinese_final_review_queue_check,
  drop constraint chinese_final_review_picture_queue_check,
  add constraint chinese_final_review_queue_check
    check (jsonb_typeof(queue) = 'array' and octet_length(queue::text) <= 1048576),
  add constraint chinese_final_review_picture_queue_check
    check (jsonb_typeof(picture_queue) = 'array' and octet_length(picture_queue::text) <= 1048576),
  add column practiced jsonb not null default '{}'
    check (jsonb_typeof(practiced) = 'object' and octet_length(practiced::text) <= 1048576),
  add column completed_count integer not null default 0 check (completed_count >= 0),
  add column picture_completed_count integer not null default 0 check (picture_completed_count >= 0),
  add column queue_run integer not null default 0,
  add column picture_run integer not null default 0,
  add column queue_skip boolean not null default true;

-- A new session sends its ordered IDs once. A normal submit only advances the current head.
create function public.save_chinese_continuous_review(
  p_revision integer, p_picture boolean, p_queue jsonb, p_id text, p_mark text, p_skip boolean
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  next_revision integer;
  pending jsonb;
  remaining jsonb := p_queue;
  base_id text := regexp_replace(p_id, '^ex-', '');
  starting boolean := p_id is null;
begin
  if owner_id is null or p_picture is null or p_skip is null
    or (starting and (p_queue is null or p_mark is not null))
    or (not starting and (base_id = '' or p_mark is null or p_mark not in ('done','weak','wrong')
      or (base_id ~ '^(picture-story$|four-pictures-)') <> p_picture)) then
    raise exception 'invalid review request';
  end if;
  if p_queue is not null and (
    jsonb_typeof(p_queue) <> 'array' or octet_length(p_queue::text) > 1048576 or exists (
      select from jsonb_array_elements(p_queue) e(id)
      where jsonb_typeof(e.id) <> 'string' or (e.id #>> '{}') = ''
        or ((e.id #>> '{}') ~ '^(ex-)?(picture-story$|four-pictures-)') <> p_picture
    )) then
    raise exception 'invalid review queue';
  end if;
  if p_revision = 0 and starting then
    insert into public.chinese_final_review (user_id, book) values (owner_id, 'g2a')
      on conflict (user_id, book) do nothing;
  end if;
  select case when p_picture then picture_queue else queue end into pending
  from public.chinese_final_review
  where user_id = owner_id and book = 'g2a' and revision = p_revision for update;
  if not found then return null; end if;
  if not starting then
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
      queue = case when p_picture then queue else remaining end,
      picture_queue = case when p_picture then remaining else picture_queue end,
      completed_count = case when p_picture then completed_count when starting then 0 else completed_count + 1 end,
      picture_completed_count = case when not p_picture then picture_completed_count when starting then 0 else picture_completed_count + 1 end,
      queue_run = case when not p_picture and starting then revision + 1 else queue_run end,
      picture_run = case when p_picture and starting then revision + 1 else picture_run end,
      queue_skip = case when not p_picture and starting then p_skip else queue_skip end,
      revision = revision + 1, updated_at = now()
  where user_id = owner_id and book = 'g2a' and revision = p_revision
  returning revision into next_revision;
  return next_revision;
end;
$$;
revoke all on function public.save_chinese_continuous_review(integer,boolean,jsonb,text,text,boolean) from public, anon;
grant execute on function public.save_chinese_continuous_review(integer,boolean,jsonb,text,text,boolean) to authenticated;
