-- Report zero-based positions in the caller's deduplicated bank. A garden poem
-- can belong to a different kind in the current scope than in its saved snapshot.
create function public.chinese_special_completed_indexes(p_user uuid, p_book text, p_keys text[])
returns integer[] language sql stable security invoker set search_path = '' as $$
  select coalesce(array_agg((k.pos - 1)::integer order by k.pos), '{}'::integer[])
  from unnest(p_keys) with ordinality as k(key, pos)
  join public.chinese_special_attempts a on a.user_id = p_user and a.book = p_book
    and a.in_round and a.question_key = k.key and a.cells is not null;
$$;

revoke all on function public.chinese_special_completed_indexes(uuid, text, text[]) from public, anon, authenticated;
grant execute on function public.chinese_special_completed_indexes(uuid, text, text[]) to service_role;

-- Preserve the existing RPC and total for older app versions. Count the same
-- snapshot for the answer and its next reservation, under the same owner lock.
create or replace function public.submit_chinese_special_preview(
  p_user uuid, p_id uuid, p_cells jsonb, p_next_id uuid, p_keys text[], p_candidate jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_current public.chinese_special_attempts%rowtype;
  v_next public.chinese_special_attempts%rowtype;
  v_key text;
  v_retry boolean := false;
  v_completed integer[];
begin
  if p_next_id = p_id then raise exception 'invalid continuation'; end if;
  perform pg_advisory_xact_lock(hashtextextended('chinese-special:' || p_user::text, 0));
  select * into strict v_current from public.chinese_special_attempts
    where user_id = p_user and id = p_id for update;
  if v_current.cells is null then
    update public.chinese_special_attempts set cells = p_cells, revision = 1
      where user_id = p_user and id = p_id;
  end if;

  select * into v_next from public.chinese_special_attempts where user_id = p_user and id = p_next_id;
  if not found then
    v_key := public.peek_chinese_special_key(p_user, v_current.book, p_keys);
    if v_key is not null then
      if v_key = p_candidate ->> 'key' then
        insert into public.chinese_special_attempts(user_id, id, book, question)
          values (p_user, p_next_id, v_current.book, p_candidate) returning * into v_next;
      else
        -- Another device changed the round. Keep the save and use ordinary ordered selection.
        v_retry := true;
      end if;
    end if;
  end if;

  v_completed := public.chinese_special_completed_indexes(p_user, v_current.book, p_keys);
  return jsonb_build_object('prior_cells', v_current.cells, 'next_row',
    case when v_next.id is not null then to_jsonb(v_next) end, 'retry', v_retry,
    'completed', cardinality(v_completed), 'completed_indexes', v_completed);
end;
$$;

revoke all on function public.submit_chinese_special_preview(uuid,uuid,jsonb,uuid,text[],jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_chinese_special_preview(uuid,uuid,jsonb,uuid,text[],jsonb)
  to service_role;
