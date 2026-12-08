create function public.commit_time_tree_gem_exchange(
  p_user uuid, p_base bigint, p_operation uuid, p_command jsonb, p_delta jsonb, p_homework text
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  is_retry boolean;
  receipt jsonb;
  exchange_day text;
begin
  if (p_command->>'kind') is distinct from 'exchangeGems' then
    raise exception 'invalid_gem_exchange';
  end if;

  perform 1 from public.time_tree_accounts where user_id = p_user for update;
  if not found then raise exception 'tree_changed'; end if;

  select exists (
    select 1 from public.time_tree_receipts where user_id = p_user and operation_id = p_operation
  ) into is_retry;

  receipt := public.commit_time_tree_rows(p_user, p_base, p_operation, p_command, p_delta, p_homework);
  if not is_retry then
    select state->>'today' into strict exchange_day from public.time_tree_accounts where user_id = p_user;
    insert into public.star_sessions (user_id, date, source, coins_earned, ref_id)
    select p_user, exchange_day, source, (p_command->'payout'->>source)::integer, p_operation
    from (values ('calc'), ('math'), ('english')) as rewards(source);
  end if;

  return receipt;
end;
$$;

revoke all on function public.commit_time_tree_gem_exchange(uuid,bigint,uuid,jsonb,jsonb,text)
  from public, anon, authenticated;
grant execute on function public.commit_time_tree_gem_exchange(uuid,bigint,uuid,jsonb,jsonb,text)
  to service_role;
