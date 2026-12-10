create or replace function public.start_chinese_special_practice(
  p_user uuid, p_id uuid, p_book text, p_candidates jsonb, p_restart boolean
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_attempt public.chinese_special_attempts%rowtype;
  v_question jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('chinese-special:' || p_user::text, 0));
  select * into v_attempt from public.chinese_special_attempts where user_id = p_user and id = p_id;
  if found then return to_jsonb(v_attempt); end if;

  select c.q into v_question
  from jsonb_array_elements(p_candidates) with ordinality as c(q, pos)
  where not exists (
    select 1 from public.chinese_special_attempts a
    where a.user_id = p_user and a.book = p_book and a.in_round and a.question_key = c.q ->> 'key'
  ) order by c.pos limit 1;

  if v_question is null then
    if not p_restart or jsonb_array_length(p_candidates) = 0 then return null; end if;
    update public.chinese_special_attempts a set in_round = false
    where a.user_id = p_user and a.book = p_book and a.in_round
      and a.question_key in (select q ->> 'key' from jsonb_array_elements(p_candidates) q);
    v_question := p_candidates -> 0;
  end if;

  insert into public.chinese_special_attempts (user_id, id, book, question)
    values (p_user, p_id, p_book, v_question) returning * into v_attempt;
  return to_jsonb(v_attempt);
end;
$$;

create function public.chinese_special_completed_count(p_user uuid, p_book text, p_keys text[])
returns integer language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from public.chinese_special_attempts
  where user_id = p_user and book = p_book and in_round and cells is not null
    and question_key = any(p_keys);
$$;
revoke all on function public.chinese_special_completed_count(uuid, text, text[]) from public, anon, authenticated;
grant execute on function public.chinese_special_completed_count(uuid, text, text[]) to service_role;
