-- Apply to future practice receipts only. Keep the existing frame and wallet ledgers.
-- A half-point can give Baize 0.125 EXP. Keep that precision across settlements.
alter table spirit_private.profiles
  drop constraint profiles_daily_gain_check,
  drop constraint profiles_daily_base_check,
  alter column points type numeric(14,4),
  alter column daily_gain type numeric(14,4),
  add constraint profiles_daily_gain_check check (daily_gain between 0 and
    case when pet in ('qinglong','baize') then 1800 else 15 end),
  add constraint profiles_daily_base_check check (daily_base between 0 and
    case when pet='qinglong' then 3600 else 20 end);
alter table spirit_private.growth_events alter column actual_gain type numeric(14,4);

CREATE OR REPLACE FUNCTION spirit_private.practice_base(subject text, units numeric)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$
 select case subject
   when 'calc' then units / 15
   when 'math' then units * 10 / 5
   when 'english' then units * 10 / 20
   when 'chinese' then units
   when 'focus' then units * 10 / 3
 end
$function$;

CREATE OR REPLACE FUNCTION spirit_private.learn(o uuid, animal text, why text, k text, sub text, amount numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 p spirit_private.profiles;
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 lv int;
 debt int;
 streak int;
 total numeric;
 daily numeric(12,8);
 prior_credit numeric;
 credit numeric;
 input numeric:=case when why='tomato' then spirit_private.practice_base('focus',amount) else amount end;
 old_frame int;
 frame int;
 bell text;
 batch text:=case when why='practice' and sub='english' then nullif(current_setting('rosie.english_round',true),'') end;
 first_credit boolean:=true;
 already_up boolean:=false;
begin
 perform spirit_private.care(o);
 if exists(select from spirit_private.growth_events where user_id=o and event_key=k) then return 0; end if;
 insert into spirit_private.profiles(user_id,pet,companion)
 values(o,animal,not exists(select from spirit_private.profiles where user_id=o and companion))
 on conflict(user_id,pet) do nothing;
 select * into strict p from spirit_private.profiles where user_id=o and pet=animal for update;
 if batch is not null then
   select count(*)=0,coalesce(bool_or(after_xp/100>before_xp/100),false) into first_credit,already_up
    from spirit_private.growth_events where user_id=o and pet=animal and round_key=batch;
 end if;
 lv:=1+p.xp/100;
 debt:=p.lost;
 old_frame:=case when debt=0 then p.xp else (lv-1-debt)*100 end;
 if input is null or input<0 then raise exception 'invalid_experience'; end if;
 if animal='qinglong' then
   daily:=least(3600,p.daily_base+input);
   prior_credit:=least(p.daily_base,20+p.daily_base/2);
   credit:=least(daily,20+daily/2);
 elsif animal='baize' and sub='chinese' then
   -- Cloud shares never consume the other subjects' daily allowance.
   daily:=p.daily_base;
   prior_credit:=0;
   credit:=input;
 else
   daily:=least(20,p.daily_base+input);
   prior_credit:=spirit_private.daily_exp(p.daily_base);
   credit:=spirit_private.daily_exp(daily);
 end if;
 total:=least(1800,p.points+credit-prior_credit);
 streak:=p.recovery;
 if debt>0 then
   if p.practiced is distinct from today then streak:=streak+1; end if;
   if streak>=2 then debt:=debt-1; streak:=0; end if;
 elsif not already_up and lv<8 and total>=spirit_private.floor_exp(lv+1) then
   lv:=lv+1;
 end if;
 frame:=(lv-1)*100 + case when lv=8 then 0 else least(99,floor(
   100*(total-spirit_private.floor_exp(lv))/(spirit_private.floor_exp(lv+1)-spirit_private.floor_exp(lv)))::int) end;
 bell:=case sub when 'calc' then 'star' when 'math' then 'sun' when 'english' then 'moon' when 'chinese' then 'cloud' end;
 update spirit_private.profiles set xp=frame,points=total,practiced=today,idle=0,
   daily_base=daily,daily_gain=p.daily_gain+(total-p.points),
   energy=least(100,p.energy+case when animal in ('qinglong','baize') then
     least(30,round((p.daily_gain+credit-prior_credit)*2)::int)-least(30,round(p.daily_gain*2)::int)
     else round(credit*2)::int-round(prior_credit*2)::int end),
   lost=debt,recovery=streak,rounds=rounds+first_credit::int,
   stage=case when frame/100-debt=old_frame/100 then stage end,
   bells=case when animal='baize' and amount>0 and bell is not null and not (bell=any(p.bells))
     then array_append(p.bells,bell) else p.bells end
 where user_id=o and pet=animal;
 insert into spirit_private.growth_events(user_id,pet,reason,event_key,subject,tomatoes,before_xp,after_xp,actual_gain,round_key)
 values(o,animal,case when debt<p.lost then 'restore' else why end,k,sub,case when why='tomato' then amount::int else 0 end,
   old_frame,case when debt=0 then frame else (lv-1-debt)*100 end,total-p.points,batch);
 -- Only Chinese shares the actual gain after the lifetime ceiling.
 if why='practice' and animal<>'baize' and k like 'practice:%' then
   perform spirit_private.learn(o,'baize','practice','share:'||k,sub,
     (case when animal='qinglong' then total-p.points else credit-prior_credit end)/4);
 end if;
 return total-p.points;
end $function$;

create table spirit_private.chinese_credits (
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 question_key text not null check (length(question_key) between 1 and 512),
 operation_id uuid not null,
 clouds smallint not null check (clouds in (1,2,3,5,10)),
 primary key(user_id,day,question_key),
 unique(user_id,operation_id,question_key)
);
alter table spirit_private.chinese_credits enable row level security;
revoke all on spirit_private.chinese_credits from public,anon,authenticated;

-- All entries in one submission share a wallet row and one evolution opportunity.
create function spirit_private.chinese_credit(o uuid, op uuid, items jsonb, post boolean default true)
returns integer language plpgsql set search_path='' as $$
declare
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 paid integer;
begin
 if items is null or items='{}'::jsonb then return 0; end if;
 perform spirit_private.lock_account(o,op);
 if exists(select from public.star_sessions where user_id=o and source='chinese' and ref_id=op) then
   return 0;
 end if;
 with added as (
   insert into spirit_private.chinese_credits(user_id,day,question_key,operation_id,clouds)
   select o,today,key,op,value::smallint from jsonb_each_text(items)
   on conflict do nothing returning clouds
 ) select coalesce(sum(clouds),0) into paid from added;
 if post and paid>0 then
   insert into public.star_sessions(user_id,date,source,coins_earned,ref_id,entry_kind)
   values(o,to_char(today,'YYYY-MM-DD'),'chinese',paid,op,'practice');
 end if;
 return paid;
end $$;
revoke all on function spirit_private.chinese_credit(uuid,uuid,jsonb,boolean) from public,anon,authenticated;

-- Reuse plan validation, operation identity, retry receipts and history from v2.
create function public.settle_chinese_practice_v3(
 p_owner uuid,p_plan uuid,p_book text,p_scope text,p_started_at timestamptz,p_finished_at timestamptz,
 p_keys text[],p_ordered text[],p_runs jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op uuid:=md5(p_owner::text||':chinese:'||p_scope||':'||extract(epoch from p_started_at)::text)::uuid;
 items jsonb;
 paid int:=0;
begin
 if auth.uid() is null or auth.uid() is distinct from p_owner then raise exception 'Owner mismatch'; end if;
 if p_book is null or p_book not in ('g1b','g2a','g2b') or p_keys is null or cardinality(p_keys)>10000
   or exists(select from unnest(p_keys) k where k is null or length(k)>480
     or k !~ '^(choice:.+|(write|recognize):.|word:.{1,16})$') then raise exception 'Invalid questions'; end if;
 perform spirit_private.lock_account(p_owner,op);
 if not exists(select from public.chinese_practice_receipts where user_id=p_owner and operation_id=op) then
   select jsonb_object_agg(p_book||':'||k,case when k ~ '^(word|write):' then 2 else 1 end)
   into items from unnest(p_keys) k;
   paid:=spirit_private.chinese_credit(p_owner,op,items,false);
 end if;
 return public.settle_chinese_practice_v2(p_owner,p_plan,p_book,p_scope,p_started_at,p_finished_at,paid,p_ordered,p_runs);
end $$;
revoke all on function public.settle_chinese_practice_v3(uuid,uuid,text,text,timestamptz,timestamptz,text[],text[],jsonb) from public,anon;
grant execute on function public.settle_chinese_practice_v3(uuid,uuid,text,text,timestamptz,timestamptz,text[],text[],jsonb) to authenticated;

-- Special handwriting, later OCR, and parent corrections use the same stored attempt.
create function spirit_private.chinese_special_credit() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 kind text:=new.question->>'kind';
 grp text:=new.question->>'recitationGroup';
 pass text:=new.question->>'scopePass';
 op uuid:=md5('special:'||new.id)::uuid;
 q text:=new.question_key;
 total int;
 hits int;
 blocked boolean;
 n int;
 pay int;
begin
 if new.cells is null or new.pending then return new; end if;
 if kind in ('poem','accumulation') then
   if grp is null then return new; end if;
   perform spirit_private.lock_account(new.user_id,op);
   -- Collect a whole pass even if the final model result comes back out of order.
   with lines as (
     select a.id,a.cells from public.chinese_special_attempts a
     where a.user_id=new.user_id and a.book=new.book and a.question->>'recitationGroup'=grp
       and a.cells is not null and (case when pass is null then a.in_round
         else a.question->>'scopePass'=pass end)
   )
   select count(distinct l.id),md5('recite:'||string_agg(distinct l.id::text,',' order by l.id::text))::uuid,
     count(*) filter(where c->>'outcome' in ('correct','incorrect')),
     count(*) filter(where c->>'outcome'='correct'),
     bool_or(c->>'outcome' in ('pending','unanswered','assisted') or c->>'guided'='true')
   into n,op,total,hits,blocked from lines l cross join lateral jsonb_array_elements(l.cells) c;
   if n is distinct from (new.question->>'recitationSize')::int or blocked or total=0 then return new; end if;
   q:=grp;
   if grp like '%:poem:%' then
     if round(100.0*hits/total)<60 then return new; end if;
     pay:=5;
   else
     if hits<>total then return new; end if;
     pay:=3;
   end if;
 else
   if not new.cells @> '[{"outcome":"correct"}]'::jsonb or exists(
     select from jsonb_array_elements(new.cells) c
     where c->>'outcome' not in ('correct','skipped','practice') or c->>'guided'='true'
       or (c->>'outcome'='correct' and coalesce(c->'writingAids','[]'::jsonb)<>'[]'::jsonb)
   ) then return new; end if;
   if kind in ('character','pinyin') then q:=new.book||':write:'||(new.question->>'answer'); end if;
   pay:=case when kind in ('radical','stroke-order') then 1 else 2 end;
 end if;
 perform spirit_private.chinese_credit(new.user_id,op,jsonb_build_object(q,pay));
 return new;
end $$;
revoke all on function spirit_private.chinese_special_credit() from public,anon,authenticated;
create trigger chinese_special_credit after insert or update of cells on public.chinese_special_attempts
 for each row when (new.cells is not null) execute function spirit_private.chinese_special_credit();

create function spirit_private.chinese_parent_credit() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 q text:=case new.source when 'workbook' then 'workbook:'||new.question_key
   when 'picture' then 'g2a:picture:'||new.question_key
   else 'g2a:review:'||regexp_replace(new.question_key,'^ex-','') end;
begin
 perform spirit_private.chinese_credit(new.user_id,md5('parent:'||new.id)::uuid,
   jsonb_build_object(q,case when new.source='picture' then 10 else 3 end));
 return new;
end $$;
revoke all on function spirit_private.chinese_parent_credit() from public,anon,authenticated;
create trigger chinese_review_credit after update of outcome on public.chinese_parent_reviews
 for each row when (old.outcome='pending' and new.outcome in ('excellent','pass'))
 execute function spirit_private.chinese_parent_credit();

-- The existing revision check must consume the question before it can earn a reward.
create function public.save_chinese_scored_review(
 p_revision integer,p_picture boolean,p_queue jsonb,p_id text,p_mark text,p_skip boolean,p_kind text,p_target text
) returns integer language plpgsql security definer set search_path='' as $$
declare
 o uuid:=auth.uid();
 rev integer;
 base text:=regexp_replace(p_id,'^ex-','');
 q text:='g2a:review:'||base;
 pay int;
begin
 if o is null then raise exception 'Missing owner'; end if;
 rev:=public.save_chinese_continuous_review(p_revision,p_picture,p_queue,p_id,p_mark,p_skip);
 if rev is null or p_picture or p_id is null or p_mark is distinct from 'done' or p_kind is null then return rev; end if;
 pay:=case p_kind when 'choice' then 1 when 'spelling' then 2 when 'ink' then 2
   when 'sentence' then 3 when 'recite' then 3 when 'poem' then 5 end;
 if pay is null or length(base)>440 or (p_kind='poem' and base not like 'poem-%') then return rev; end if;
 if p_kind='poem' and base like 'poem-%' then q:='g2a:poem:'||substr(base,6);
 elsif p_kind='recite' and length(p_target)<=440 and p_target like 'accumulation:%' then q:='g2a:'||p_target;
 elsif p_kind in ('ink','choice') and p_target ~ '^(write|word|stroke-order|radical):.{1,16}$'
   then q:='g2a:'||p_target;
 end if;
 perform spirit_private.chinese_credit(o,md5('review:'||rev)::uuid,jsonb_build_object(q,pay));
 return rev;
end $$;
revoke all on function public.save_chinese_scored_review(integer,boolean,jsonb,text,text,boolean,text,text) from public,anon;
grant execute on function public.save_chinese_scored_review(integer,boolean,jsonb,text,text,boolean,text,text) to authenticated;

-- Persist only the classified correct positions. Unchanged rows on a later autosave
-- (including reopening yesterday's page) are never treated as fresh answers.
create function spirit_private.chinese_workbook_credit() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 row_item record;
 items jsonb:='{}';
 q text;
 typ text;
 prior jsonb:=case when tg_op='UPDATE' then old.attempt else '{}'::jsonb end;
begin
 if jsonb_typeof(new.attempt->'cloudAnswers') is distinct from 'object' then return new; end if;
 for row_item in select key,value from jsonb_each_text(new.attempt->'cloudAnswers') loop
   if row_item.key !~ '^[0-9]{1,3}$' or new.attempt#>>array['checked',row_item.key] is distinct from 'true'
     or new.attempt#>>array['reviews',row_item.key,'manualId'] is not null
     or new.attempt#>>array['reviews',row_item.key,'self']='true'
     or prior#>>array['cloudAnswers',row_item.key] is not null
     or (not (prior ? 'cloudAnswers') and prior#>>array['checked',row_item.key]='true')
     then continue; end if;
   typ:=row_item.value;
   q:='workbook:'||new.page_key||':'||row_item.key;
   if typ ~ '^word:.{1,16}$' then q:=split_part(new.page_key,'-',1)||':'||typ;
   elsif typ is null or typ not in ('choice','write','sentence') then continue; end if;
   items:=items||jsonb_build_object(q,case typ when 'choice' then 1 when 'sentence' then 3 else 2 end);
 end loop;
 perform spirit_private.chinese_credit(new.user_id,md5('workbook:'||new.page_key||':'||new.revision)::uuid,items);
 return new;
end $$;
revoke all on function spirit_private.chinese_workbook_credit() from public,anon,authenticated;
create trigger chinese_workbook_credit after insert or update of attempt on public.workbook_progress
 for each row when (new.page_key ~ '^g[1-6][ab]-cn-' and new.attempt ? 'cloudAnswers')
 execute function spirit_private.chinese_workbook_credit();
