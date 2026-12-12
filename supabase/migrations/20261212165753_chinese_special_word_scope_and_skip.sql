-- Keep the existing word keys and in-round unique index. Only 二上 has
-- independent extension words. Older plans opt in to skipping submitted work.
alter table public.chinese_special_plans
  add column skip_practiced boolean not null default true,
  drop constraint chinese_special_plans_kinds_check,
  add constraint chinese_special_plans_kinds_check check (
    cardinality(kinds) between 1 and (case when book_slug = 'g2a' then 6 else 5 end)
    and array_position(kinds, null) is null
    and kinds <@ array['pinyin', 'character', 'word', 'extension', 'accumulation', 'poem']
    and (book_slug = 'g2a' or not ('extension' = any(kinds)))
  );
grant insert (skip_practiced) on table public.chinese_special_plans to authenticated;

-- A pass through all questions has a separate denominator and completion set.
-- Its ID is the first reservation ID. Continuing an old pass cannot change
-- which pass a saved plan opens.
create index chinese_special_pass_keys on public.chinese_special_attempts
  (user_id, book, (question ->> 'scopePass'), question_key)
  where question ->> 'scopePass' is not null;

create function public.chinese_special_latest_pass(p_user uuid, p_book text, p_group text)
returns text language sql stable security invoker set search_path = '' as $$
  select a.id::text from public.chinese_special_attempts a
  where a.user_id = p_user and a.book = p_book
    and a.question ->> 'scopeGroup' = p_group and a.question ->> 'scopePass' = a.id::text
  order by a.created_at desc, a.id desc limit 1;
$$;

create function public.chinese_special_scope_indexes(p_user uuid, p_book text, p_keys text[], p_pass text)
returns integer[] language sql stable security invoker set search_path = '' as $$
  select case when p_pass is null then public.chinese_special_completed_indexes(p_user, p_book, p_keys)
    else coalesce((
      select array_agg((k.pos - 1)::integer order by k.pos)
      from unnest(p_keys) with ordinality as k(key, pos)
      where exists (select 1 from public.chinese_special_attempts a
        where a.user_id = p_user and a.book = p_book and a.question ->> 'scopePass' = p_pass
          and a.question_key = k.key and a.cells is not null)
    ), '{}'::integer[]) end;
$$;

-- p_candidates contains the whole bank on start, or just the preview on submit.
-- Choose again under the same owner lock as existing clients. Only a submission
-- counts as practiced. An unanswered reservation can be resumed, even when
-- there are no never-opened questions left.
create function public.advance_chinese_special_practice(
  p_user uuid, p_id uuid, p_book text, p_scope jsonb, p_keys text[], p_candidates jsonb,
  p_restart boolean, p_resume boolean, p_submit_id uuid, p_cells jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_prior public.chinese_special_attempts%rowtype;
  v_next public.chinese_special_attempts%rowtype;
  v_snapshot jsonb;
  pass_id text := p_scope ->> 'scopePass';
  done integer[];
  wanted text;
  retry boolean := false;
  credited boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('chinese-special:' || p_user::text, 0));
  if p_submit_id is not null then
    if p_id = p_submit_id or p_restart or p_cells is null then raise exception 'invalid submission'; end if;
    select * into strict v_prior from public.chinese_special_attempts
      where user_id = p_user and book = p_book and id = p_submit_id for update;
    if v_prior.cells is null then
      -- Another scope may have reserved this unsubmitted key in the meantime.
      -- Credit the first submission once, never displacing a completed attempt.
      if not v_prior.in_round then
        update public.chinese_special_attempts set in_round = false
          where user_id = p_user and book = p_book and question_key = v_prior.question_key
            and in_round and cells is null;
        select not exists (select 1 from public.chinese_special_attempts
          where user_id = p_user and book = p_book and question_key = v_prior.question_key
            and in_round) into v_prior.in_round;
      end if;
      update public.chinese_special_attempts set cells = p_cells, revision = 1, in_round = v_prior.in_round
        where user_id = p_user and id = p_submit_id;
    end if;
    if p_id is null then return jsonb_build_object('prior_cells', v_prior.cells); end if;
    pass_id := v_prior.question ->> 'scopePass';
  elsif p_id is null then
    raise exception 'missing reservation ID';
  end if;

  select * into v_next from public.chinese_special_attempts where user_id = p_user and id = p_id;
  if v_next.id is not null and v_next.book <> p_book then raise exception 'book mismatch'; end if;
  if p_scope ->> 'scopeSkipPracticed' = 'false' then
    if v_next.id is not null then
      pass_id := v_next.question ->> 'scopePass';
    elsif p_resume and not p_restart and pass_id is null then
      pass_id := public.chinese_special_latest_pass(p_user, p_book, p_scope ->> 'scopeGroup');
    end if;
    pass_id := coalesce(pass_id, p_id::text);
    p_scope := p_scope || jsonb_build_object('scopePass', pass_id);
  end if;
  done := public.chinese_special_scope_indexes(p_user, p_book, p_keys, pass_id);

  if v_next.id is null then
    if p_restart and pass_id is null and cardinality(done) = cardinality(p_keys) then
      update public.chinese_special_attempts set in_round = false
        where user_id = p_user and book = p_book and in_round and question_key = any(p_keys);
      done := '{}'::integer[];
    end if;
    if p_resume and not p_restart and pass_id is null then
      select a.question_key into wanted
      from public.chinese_special_attempts a
      where a.user_id = p_user and a.book = p_book and a.in_round and a.cells is null
        and a.question_key = any(p_keys)
        and coalesce(a.question ->> 'scopeSkipPracticed', 'true') = 'true'
        and a.question -> 'scopeLessonKeys' is not distinct from (p_scope -> 'scopeLessonKeys')
        and coalesce(a.question -> 'scopeUnits', jsonb_build_array(a.question -> 'unit')) = p_scope -> 'scopeUnits'
        and coalesce(a.question -> 'scopeKinds', jsonb_build_array(a.question -> 'kind')) = p_scope -> 'scopeKinds'
        and coalesce(a.question ->> 'scopeOrder', 'lesson') = p_scope ->> 'scopeOrder'
      order by array_position(p_keys, a.question_key) limit 1;
    end if;
    if wanted is null then
      select k.key into wanted from unnest(p_keys) with ordinality as k(key, pos)
        where not exists (select 1 from unnest(done) as d(pos) where d.pos = k.pos - 1)
        order by k.pos limit 1;
    end if;
    if wanted is not null then
      select q.value || p_scope into v_snapshot from jsonb_array_elements(p_candidates) q
        where q.value ->> 'key' = wanted limit 1;
      if v_snapshot is null then
        retry := true;
      else
        select * into v_next from public.chinese_special_attempts
          where user_id = p_user and book = p_book and question_key = wanted and cells is null
            and (in_round or (pass_id is not null and question ->> 'scopePass' = pass_id))
            and question = v_snapshot order by created_at desc limit 1;
        if v_next.id is null then
          -- Preserve the original scope, handwriting and review history.
          update public.chinese_special_attempts set in_round = false
            where user_id = p_user and book = p_book and question_key = wanted and in_round and cells is null;
          select exists (select 1 from public.chinese_special_attempts
            where user_id = p_user and book = p_book and question_key = wanted and in_round) into credited;
          insert into public.chinese_special_attempts(user_id, id, book, question, in_round)
            values (p_user, p_id, p_book, v_snapshot, not credited) returning * into v_next;
        end if;
      end if;
    end if;
  end if;
  return jsonb_build_object('prior_cells', v_prior.cells, 'completed_indexes', done, 'retry', retry,
    'next_row', case when v_next.id is not null then to_jsonb(v_next) end);
end;
$$;

revoke all on function public.chinese_special_latest_pass(uuid,text,text),
  public.chinese_special_scope_indexes(uuid,text,text[],text),
  public.advance_chinese_special_practice(uuid,uuid,text,jsonb,text[],jsonb,boolean,boolean,uuid,jsonb)
  from public, anon, authenticated;
grant execute on function public.chinese_special_latest_pass(uuid,text,text),
  public.chinese_special_scope_indexes(uuid,text,text[],text),
  public.advance_chinese_special_practice(uuid,uuid,text,jsonb,text[],jsonb,boolean,boolean,uuid,jsonb)
  to service_role;
