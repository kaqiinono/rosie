-- Only a verified server grade may issue a sun. Mixed pages use their original variant IDs.
create table spirit_private.workbook_suns (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  question text not null,
  primary key (user_id,day,question)
);
alter table spirit_private.workbook_suns enable row level security;
revoke all on spirit_private.workbook_suns from public,anon,authenticated;

create function public.save_graded_math_page(p_owner uuid,p_page text,p_revision integer,
  p_attempt jsonb,p_summary jsonb,p_keys text[]) returns integer
language plpgsql security definer set search_path='' as $$
declare
  rev integer;
  paid integer;
  today date := (now() at time zone 'Asia/Shanghai')::date;
begin
  if p_owner is null or p_page !~ '^g2a-math-(review-|text-)' or cardinality(p_keys)>100 then
    raise exception 'Invalid workbook';
  end if;
  if p_revision=0 then
    insert into public.workbook_progress(user_id,page_key,attempt,summary)
      values(p_owner,p_page,p_attempt,p_summary) on conflict do nothing returning revision into rev;
  else
    update public.workbook_progress set revision=revision+1,attempt=p_attempt,summary=p_summary,updated_at=now()
      where user_id=p_owner and page_key=p_page and revision=p_revision returning revision into rev;
  end if;
  if rev is null then return 0; end if;
  with added as (
    insert into spirit_private.workbook_suns(user_id,day,question)
    select p_owner,today,k from unnest(p_keys) k order by k on conflict do nothing returning 1
  ) select count(*) into paid from added;
  if paid>0 then
    insert into public.star_sessions(user_id,date,source,coins_earned,ref_id,entry_kind)
    values(p_owner,to_char(today,'YYYY-MM-DD'),'math',paid,md5('workbook:'||p_page||':'||rev)::uuid,'practice');
  end if;
  return rev;
end $$;
revoke all on function public.save_graded_math_page(uuid,text,integer,jsonb,jsonb,text[]) from public,anon,authenticated;
grant execute on function public.save_graded_math_page(uuid,text,integer,jsonb,jsonb,text[]) to service_role;

-- Resolve the original operation, including the whole-pass key used by poem dictation.
create function public.read_practice_gain(p_subject text,p_operation text,p_started_at timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  o uuid:=auth.uid();
  op uuid;
  result jsonb;
begin
  if o is null or p_subject not in ('math','chinese') or length(p_operation)>1500 then return null; end if;
  if p_started_at is not null then
    op:=md5(o::text||':chinese:'||p_operation||':'||extract(epoch from p_started_at)::text)::uuid;
  elsif p_operation like 'math:%' then
    op:=md5(o::text||':math:'||p_operation)::uuid;
  elsif p_operation like 'special:%' then
    select md5('recite:'||string_agg(distinct a.id::text,',' order by a.id::text))::uuid into op
      from public.chinese_special_attempts s join public.chinese_special_attempts a
      on a.user_id=s.user_id and a.book=s.book and a.cells is not null
        and a.question->>'recitationGroup'=s.question->>'recitationGroup'
        and case when s.question->>'scopePass' is null then a.in_round
          else a.question->>'scopePass'=s.question->>'scopePass' end
      where s.user_id=o and s.id=substr(p_operation,9)::uuid
        and s.question->>'kind' in ('poem','accumulation');
    op:=coalesce(op,md5(p_operation)::uuid);
  else
    op:=md5(p_operation)::uuid;
  end if;
  select jsonb_build_object('id',g.event_key,'gain',g.actual_gain,'amount',s.coins_earned)
    into result from spirit_private.growth_events g join public.star_sessions s
      on s.user_id=g.user_id and s.source=p_subject and s.ref_id=op
    where g.user_id=o and g.event_key='practice:'||p_subject||':'||op and s.coins_earned>0;
  return result;
end $$;
revoke all on function public.read_practice_gain(text,text,timestamptz) from public,anon;
grant execute on function public.read_practice_gain(text,text,timestamptz) to authenticated;

-- Per-question v3 receipts use a deterministic sub-scope. Settle missed keys and plan
-- progress together at the end and include earlier credits in the displayed total.
create function public.finish_chinese_live_practice(p_owner uuid,p_plan uuid,p_book text,p_scope text,
  p_started_at timestamptz,p_finished_at timestamptz,p_keys text[],p_ordered text[],p_runs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  remaining text[];
  prior integer;
  receipt jsonb;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner or cardinality(p_keys)>10000 then
    raise exception 'Invalid practice';
  end if;
  select coalesce(sum(s.coins_earned),0),coalesce(array_agg(k) filter(where s.ref_id is null),'{}')
    into prior,remaining from (select distinct unnest(p_keys) k) keys
    left join public.star_sessions s on s.user_id=p_owner and s.source='chinese'
      and s.ref_id=md5(p_owner::text||':chinese:live:'||p_scope||':'||k||':'||extract(epoch from p_started_at)::text)::uuid;
  receipt:=public.settle_chinese_practice_v3(p_owner,p_plan,p_book,p_scope,p_started_at,p_finished_at,remaining,p_ordered,p_runs);
  return receipt||jsonb_build_object('amount',prior+(receipt->>'amount')::int);
end $$;
revoke all on function public.finish_chinese_live_practice(uuid,uuid,text,text,timestamptz,timestamptz,text[],text[],jsonb) from public,anon;
grant execute on function public.finish_chinese_live_practice(uuid,uuid,text,text,timestamptz,timestamptz,text[],text[],jsonb) to authenticated;
