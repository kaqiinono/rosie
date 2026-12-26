-- Only authenticated Web routes acting for the current account can access these rows.
create table public.spirit_challenge_settings (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 rules jsonb not null check (jsonb_typeof(rules)='object')
);
create table public.spirit_challenge_favorites (
 user_id uuid references auth.users(id) on delete cascade,
 subject text check (subject in ('calc','math','english','chinese')),
 target text,
 primary key(user_id,subject,target)
);
alter table public.spirit_challenge_settings enable row level security;
alter table public.spirit_challenge_favorites enable row level security;
revoke all on public.spirit_challenge_settings, public.spirit_challenge_favorites from public,anon,authenticated;
grant select,insert,update on public.spirit_challenge_settings to service_role;
grant select,insert,delete on public.spirit_challenge_favorites to service_role;

-- Keep the subject's native records and the independent pet history separate.
create function public.spirit_challenge_evidence(p_owner uuid,p_subject text)
returns jsonb language sql stable security definer set search_path='' as $$
with answers as (
 select d.deck->a.slot as q,a.ok,a.helped,a.answered_at
 from spirit_private.daily_challenges d join spirit_private.challenge_answers a on a.session_id=d.id
 where d.user_id=p_owner and d.deck->a.slot->>'subject'=p_subject
), native as (
 select problem_id as k,wrong_count::bigint as wrong,correct_count>0 as solved
 from public.math_problem_practice_stats where p_subject='math' and user_id=p_owner
 union all
 select skill||':'||target_id,count(*) filter(where not correct),bool_or(correct and independent)
 from vocabulary_private.practice_receipts where p_subject='english' and user_id=p_owner
 and skill in ('meaning','spelling') group by skill,target_id
 union all
 select char_key||'::pinyin',incorrect,correct>0 from public.chinese_char_mastery
 where p_subject='chinese' and user_id=p_owner and track='recognize'
 union all
 select 'special:'||question_key,count(*) filter(where bad),bool_or(good)
 from public.chinese_special_attempts a cross join lateral (
   select bool_or(c->>'outcome'='incorrect') bad,
    bool_and(c->>'outcome' in ('correct','skipped','practice')) and bool_or(c->>'outcome'='correct') good
   from jsonb_array_elements(a.cells) c
 ) grading where p_subject='chinese' and user_id=p_owner and submitted_at is not null and not pending
 group by question_key
 union all
 select item->>'signature',count(*) filter(where item->>'ok'='false'),bool_or(item->>'ok'='true')
 from public.calc_sessions s cross join lateral jsonb_array_elements(
   case when jsonb_typeof(question_log)='array' then question_log else '[]'::jsonb end) item
 where p_subject='calc' and s.user_id=p_owner and s.finished_at is not null
 and item->>'signature' is not null and coalesce(item->>'evidenceKind','independent')<>'makeup'
 group by item->>'signature'
), history as (
 select * from native
 union all
 select q->>'key',count(*) filter(where not ok),bool_or(ok and not helped)
 from answers group by q->>'key'
), saved as (
 select target from public.spirit_challenge_favorites where user_id=p_owner and subject=p_subject
 union select problem_id from public.math_favorites where p_subject='math' and user_id=p_owner
)
select jsonb_build_object(
 'history',coalesce((select jsonb_agg(jsonb_build_array(k,wrong,solved)) from history),'[]'),
 'favorites',coalesce((select jsonb_agg(target) from saved),'[]'),
 'previous',coalesce((select jsonb_agg(q) from (
   select distinct on(q->>'key') q from answers where p_subject='calc'
   order by q->>'key',answered_at desc) t),'[]'),
 'pages',coalesce((select jsonb_object_agg(page_key,jsonb_build_object('checked',attempt->'checked',
    'wrong',summary->'wrong','pending',summary->'pending'))
   from public.workbook_progress where user_id=p_owner and p_subject in ('math','chinese')),'{}')
)
$$;
revoke all on function public.spirit_challenge_evidence(uuid,text) from public,anon,authenticated;
grant execute on function public.spirit_challenge_evidence(uuid,text) to service_role;

-- Leave answer grading and settlement intact. A changed scope retires only unstarted drafts.
do $migration$
declare
 body text:=pg_get_functiondef('public.spirit_activity(uuid,jsonb)'::regprocedure);
 old_check text:='case sub when ''calc'' then 10 when ''math'' then 2 else 5 end';
begin
 if strpos(body,old_check)=0 or strpos(body,'if verb=''start'' then')=0 or strpos(body,'count_q:=jsonb_array_length(r.deck);')=0 then
    raise exception 'Unexpected spirit_activity version';
 end if;
 body:=replace(body,old_check,'coalesce((select (rules->sub->>''count'')::int from public.spirit_challenge_settings where user_id=p_owner), '||old_check||')');
 body:=replace(body,'if verb=''start'' then',$part$if verb='start' then
   if mode_name='challenge' then
     if (draft_deck->0->>'scopeRevision') is distinct from
       (select revision::text from public.spirit_challenge_settings where user_id=p_owner for share)
       or exists(select from public.spirit_challenge_settings where user_id=p_owner and rules->sub->>'enabled'='false')
       then raise exception 'day_locked'; end if;
     update spirit_private.daily_challenges set mode='practice'
       where user_id=p_owner and day=today and mode='challenge' and subject=sub and not locked
       and (deck->0->>'scopeRevision') is distinct from (draft_deck->0->>'scopeRevision');
   end if;$part$);
 body:=replace(body,'count_q:=jsonb_array_length(r.deck);',$part$count_q:=jsonb_array_length(r.deck);
 if r.mode in ('challenge','practice') and not r.locked and verb in ('hint','answer')
   and (r.deck->0->>'scopeRevision') is distinct from
    (select revision::text from public.spirit_challenge_settings where user_id=p_owner for share)
   then raise exception 'day_locked'; end if;$part$);
 execute body;
end $migration$;
