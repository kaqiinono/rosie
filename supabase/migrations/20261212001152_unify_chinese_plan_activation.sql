alter table public.chinese_special_plans add column is_active boolean not null default false;
grant update (is_active) on table public.chinese_special_plans to authenticated;

alter policy "Archive own Chinese special plans" on public.chinese_special_plans
  with check ((select auth.uid()) = user_id);

-- Both plan tables claim the same account key. The primary key also protects
-- concurrent writes and clients that still write roadmap status directly.
create table private.chinese_active_plan_claims (
  user_id uuid primary key references auth.users (id) on delete cascade,
  kind text not null,
  plan_id uuid not null
);
alter table private.chinese_active_plan_claims enable row level security;
revoke all on table private.chinese_active_plan_claims from public, anon, authenticated;

create function private.sync_chinese_active_plan_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan_kind text := tg_argv[0];
  was_active boolean := false;
  is_active boolean := false;
begin
  if tg_op <> 'INSERT' then
    if plan_kind = 'roadmap' then
      was_active := old.archived_at is null and old.status = 'active';
    else
      was_active := old.archived_at is null and old.is_active;
    end if;
  end if;
  if tg_op <> 'DELETE' then
    if plan_kind = 'roadmap' then
      is_active := new.archived_at is null and new.status = 'active';
    else
      is_active := new.archived_at is null and new.is_active;
    end if;
  end if;

  if was_active and is_active then
    if old.user_id = new.user_id and old.id = new.id then
      return null;
    end if;
  end if;
  if was_active then
    delete from private.chinese_active_plan_claims as claim
    where claim.user_id = old.user_id and claim.kind = plan_kind and claim.plan_id = old.id;
  end if;
  if is_active then
    insert into private.chinese_active_plan_claims (user_id, kind, plan_id)
    values (new.user_id, plan_kind, new.id);
  end if;
  return null;
end;
$$;
revoke all on function private.sync_chinese_active_plan_claim() from public, anon, authenticated;

create trigger sync_chinese_roadmap_plan_claim
  after insert or update or delete on public.chinese_roadmap_plans
  for each row execute function private.sync_chinese_active_plan_claim('roadmap');

create trigger sync_chinese_special_plan_claim
  after insert or update or delete on public.chinese_special_plans
  for each row execute function private.sync_chinese_active_plan_claim('special');

insert into private.chinese_active_plan_claims (user_id, kind, plan_id)
select user_id, 'roadmap', id from public.chinese_roadmap_plans
where status = 'active' and archived_at is null;

create function public.set_chinese_plan_active(p_kind text, p_plan_id uuid, p_active boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or p_kind is null or p_kind not in ('roadmap', 'special')
    or p_plan_id is null or p_active is null then
    raise exception 'Invalid Chinese plan activation';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('chinese-plan:' || owner_id::text, 0));

  if p_active then
    update public.chinese_roadmap_plans
    set status = 'paused', updated_at = now()
    where user_id = owner_id and archived_at is null and status = 'active'
      and (p_kind <> 'roadmap' or id <> p_plan_id);

    update public.chinese_special_plans
    set is_active = false
    where user_id = owner_id and archived_at is null and is_active
      and (p_kind <> 'special' or id <> p_plan_id);
  end if;

  if p_kind = 'roadmap' then
    update public.chinese_roadmap_plans
    set status = case when p_active then 'active' else 'paused' end, updated_at = now()
    where user_id = owner_id and id = p_plan_id and archived_at is null
      and status in ('active', 'paused');
  else
    update public.chinese_special_plans
    set is_active = p_active
    where user_id = owner_id and id = p_plan_id and archived_at is null;
  end if;

  -- A missing, archived or foreign target must also roll back any prior pause.
  if not found then
    raise exception 'Chinese plan is unavailable';
  end if;
end;
$$;
revoke all on function public.set_chinese_plan_active(text, uuid, boolean) from public, anon;
grant execute on function public.set_chinese_plan_active(text, uuid, boolean) to authenticated;

create function public.create_chinese_roadmap_plan(
  p_id uuid, p_title text, p_book_slug text, p_start_lesson_key text,
  p_lessons_per_batch integer, p_quiz_types text[], p_activate_now boolean
)
returns public.chinese_roadmap_plans
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  saved public.chinese_roadmap_plans;
begin
  if owner_id is null then
    raise exception 'Sign in to create a Chinese plan';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('chinese-plan:' || owner_id::text, 0));

  insert into public.chinese_roadmap_plans (
    id, user_id, title, book_slug, start_lesson_key, current_lesson_key,
    lessons_per_batch, quiz_types, status
  ) values (
    p_id, owner_id, p_title, p_book_slug, p_start_lesson_key, p_start_lesson_key,
    p_lessons_per_batch, p_quiz_types, 'paused'
  ) returning * into saved;

  if p_activate_now or (
    not exists (
      select 1 from public.chinese_roadmap_plans
      where user_id = owner_id and archived_at is null and status = 'active'
    ) and not exists (
      select 1 from public.chinese_special_plans
      where user_id = owner_id and archived_at is null and is_active
    )
  ) then
    perform public.set_chinese_plan_active('roadmap', p_id, true);
    select * into strict saved from public.chinese_roadmap_plans where id = p_id and user_id = owner_id;
  end if;
  return saved;
end;
$$;
revoke all on function public.create_chinese_roadmap_plan(uuid, text, text, text, integer, text[], boolean)
  from public, anon;
grant execute on function public.create_chinese_roadmap_plan(uuid, text, text, text, integer, text[], boolean)
  to authenticated;

-- A saved plan's Practice button resumes an unfinished question in the same
-- scope before taking the next unused question. The ordinary start is unchanged.
create function public.resume_chinese_special_plan_practice(
  p_user uuid, p_id uuid, p_book text, p_candidates jsonb, p_restart boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  attempt public.chinese_special_attempts;
  scope jsonb := p_candidates -> 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('chinese-special:' || p_user::text, 0));

  select * into attempt from public.chinese_special_attempts
  where user_id = p_user and id = p_id;
  if found then return to_jsonb(attempt); end if;

  select a.* into attempt
  from jsonb_array_elements(p_candidates) with ordinality as candidate(question, position)
  join public.chinese_special_attempts as a on a.question_key = (candidate.question ->> 'key')
  where a.user_id = p_user and a.book = p_book and a.in_round and a.cells is null
    and coalesce(a.question -> 'scopeUnits', jsonb_build_array(a.question -> 'unit')) = (scope -> 'scopeUnits')
    and (a.question -> 'scopeLessonKeys') is not distinct from (scope -> 'scopeLessonKeys')
    and coalesce(a.question -> 'scopeKinds', jsonb_build_array(a.question -> 'kind')) = (scope -> 'scopeKinds')
    and coalesce(a.question ->> 'scopeOrder', 'lesson') = (scope ->> 'scopeOrder')
  order by candidate.position
  limit 1;
  if found then return to_jsonb(attempt); end if;

  return public.start_chinese_special_practice(p_user, p_id, p_book, p_candidates, p_restart);
end;
$$;
revoke all on function public.resume_chinese_special_plan_practice(uuid, uuid, text, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.resume_chinese_special_plan_practice(uuid, uuid, text, jsonb, boolean)
  to service_role;
