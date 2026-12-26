-- Stage frames, activity receipts and wallet balances remain stable across this change.
-- Use one account-locked daily counter per pet. Round the cumulative award, never individual inputs.
alter table spirit_private.profiles
  alter column satiety set default 60,
  add column energy integer not null default 50 check (energy between 0 and 100),
  add column daily_base numeric(12,8) not null default 0 check (daily_base between 0 and 20),
  add column daily_gain numeric(5,2) not null default 0 check (daily_gain between 0 and 15);

create or replace function spirit_private.floor_exp(lv int) returns int language sql immutable set search_path='' as $$
 select (array[0,50,150,300,550,900,1300,1800])[lv]
$$;

create function spirit_private.daily_exp(base numeric) returns numeric
language sql immutable strict set search_path='' as $$
 select round(least(15,base,5+base/2),2)
$$;

create function spirit_private.practice_base(subject text,units numeric) returns numeric
language sql immutable strict set search_path='' as $$
 select units*10 / case subject when 'calc' then 68 when 'math' then 5
   when 'english' then 20 when 'chinese' then 20 when 'focus' then 3 end
$$;
revoke all on function spirit_private.daily_exp(numeric),spirit_private.practice_base(text,numeric)
 from public,anon,authenticated;

-- Preserve exact fractional progress within the unlocked stage, including a deferred advancement.
-- Seed today's budget from issued awards. Preserve fed pets' satiety and value today's activity
-- at the new rates for initial energy. Never replay receipts or issue another celebration.
with prior as (
 select p.user_id,p.pet,p.xp/100+1 lv,p.points,
   array[0,10,60,160,360,660,1060,1660] floors,
   exists(select from spirit_private.item_events i where i.user_id=p.user_id and i.delta<0 and p.pet=any(i.pets)) fed,
   coalesce(sum(e.actual_gain),0) issued,
   coalesce(sum(case when e.reason='tomato' then spirit_private.practice_base('focus',e.tomatoes)
     when e.pet='pixiu' then case when e.reason='challenge' then 10 else e.actual_gain end
     else spirit_private.practice_base(e.subject,e.actual_gain *
       case e.subject when 'calc' then 5 when 'math' then 0.2 else 1 end) end),0) effort
 from spirit_private.profiles p left join spirit_private.growth_events e
   on p.user_id=e.user_id and p.pet=e.pet and (e.created_at at time zone 'Asia/Shanghai')::date=p.care_day
 group by p.user_id,p.pet,p.xp,p.points
)
update spirit_private.profiles p set
 points=case when lv=8 then 1800 else least(1800,spirit_private.floor_exp(lv)
   + (s.points-floors[lv])*(spirit_private.floor_exp(lv+1)-spirit_private.floor_exp(lv))/(floors[lv+1]-floors[lv])) end,
 satiety=case when fed then p.satiety else greatest(0,p.satiety-40) end,
 daily_gain=least(15,issued),daily_base=least(20,greatest(issued,2*issued-10)),
 energy=50+round(2*spirit_private.daily_exp(effort))::int
from prior s where p.user_id=s.user_id and p.pet=s.pet;

update spirit_private.shop_products set nutrition=case sku
 when 'rainbow' then 30 when 'cake' then 40 when 'lotus' then 60 end,version=version+1
 where sku in ('rainbow','cake','lotus');

-- Review and challenge totals must also preserve half-point credits.
alter table spirit_private.daily_challenges alter column gain type numeric(12,2);

CREATE OR REPLACE FUNCTION spirit_private.care(o uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 frozen boolean:=(spirit_private.shop_rules(o)->>'holiday')::boolean;
 p spirit_private.profiles;
 days int;
 gap int;
 debt int;
begin
 perform spirit_private.lock_account(o,o);
 for p in select * from spirit_private.profiles where user_id=o and care_day<today for update loop
   days:=today-p.care_day;
   gap:=p.idle;
   if not frozen and (p.pet<>'pixiu' or exists(select from spirit_private.mistake_progress
       where user_id=o and mastered is null)) then gap:=gap+days; end if;
   debt:=least(p.xp/100,p.lost+gap/7);
   update spirit_private.profiles set
     care_day=today, daily_base=0, daily_gain=0,
     energy=greatest(0,p.energy-case when frozen then 0 else days*15 end),
     satiety=greatest(0,p.satiety-case when frozen then 0 else days*20 end),
     lost=debt, idle=gap%7, recovery=case when gap>1 then 0 else p.recovery end,
     stage=case when debt=p.lost then stage end
   where user_id=o and pet=p.pet;
 end loop;
end $function$;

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
 daily:=least(20,p.daily_base+input);
 prior_credit:=spirit_private.daily_exp(p.daily_base);
 credit:=spirit_private.daily_exp(daily);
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
   energy=least(100,p.energy+round(credit*2)::int-round(prior_credit*2)::int),
   lost=debt,recovery=streak,rounds=rounds+first_credit::int,
   stage=case when frame/100-debt=old_frame/100 then stage end,
   bells=case when animal='baize' and amount>0 and bell is not null and not (bell=any(p.bells))
     then array_append(p.bells,bell) else p.bells end
 where user_id=o and pet=animal;
 insert into spirit_private.growth_events(user_id,pet,reason,event_key,subject,tomatoes,before_xp,after_xp,actual_gain,round_key)
 values(o,animal,case when debt<p.lost then 'restore' else why end,k,sub,case when why='tomato' then amount::int else 0 end,
   old_frame,case when debt=0 then frame else (lv-1-debt)*100 end,total-p.points,batch);
 -- Share the subject's daily credit before the lifetime ceiling so a max-level
 -- subject can still help Baize. Zero-reward presence has its own paired event.
 if why='practice' and animal<>'baize' and k like 'practice:%' then
   perform spirit_private.learn(o,'baize','practice','share:'||k,sub,(credit-prior_credit)/4);
 end if;
 return total-p.points;
end $function$;

CREATE OR REPLACE FUNCTION spirit_private.practice_growth()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 animal text;
 amount numeric;
 k text;
begin
 if tg_table_name='focus_receipts' then
   perform spirit_private.learn(new.user_id,'jiuweihu','tomato','focus:'||new.id,null,1);
   return new;
 end if;
 animal:=case new.source when 'chinese' then 'qinglong' when 'calc' then 'suanni'
   when 'english' then 'unicorn' when 'math' then 'xuanwu' end;
 amount:=spirit_private.practice_base(new.source,new.coins_earned);
 k:='practice:'||new.source||':'||new.ref_id;
 perform spirit_private.learn(new.user_id,animal,'practice',k,new.source,amount);
 return new;
end $function$;

CREATE OR REPLACE FUNCTION spirit_private.sync(o uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 item spirit_private.practice_queue;
 sid uuid;
 homework spirit_private.homework_growth;
begin
 perform spirit_private.lock_account(o,o);
 for homework in select * from spirit_private.homework_growth where user_id=o and credited_at is null
   order by received_at,step_id for update loop
   perform spirit_private.learn(o,'jiuweihu','tomato','homework:'||homework.step_id,null,homework.tomatoes);
   update spirit_private.homework_growth set credited_at=clock_timestamp()
    where user_id=o and step_id=homework.step_id;
 end loop;
 for sid in update spirit_private.daily_challenges set mode='practice' where user_id=o and mode='challenge'
   and locked and not finished and day<(now() at time zone 'Asia/Shanghai')::date returning id loop
   perform spirit_private.settle_answers(sid,false);
 end loop;
 for item in select * from spirit_private.practice_queue where user_id=o and not exists (
    select 1 from spirit_private.daily_challenges d join spirit_private.challenge_answers a on a.session_id=d.id
    where d.user_id=o and d.mode='challenge' and not d.finished and not a.settled
      and d.deck->a.slot->>'subject'=practice_queue.subject and d.deck->a.slot->>'key'=practice_queue.target
  ) order by happened,seq loop
   perform spirit_private.observe(o,item.subject,item.target,item.ok,item.independent,item.happened);
   delete from spirit_private.practice_queue where seq=item.seq;
 end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.spirit_pet_state(p_owner uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 balance int;
begin
 perform spirit_private.care(p_owner);
 perform spirit_private.sync(p_owner);
 balance:=spirit_private.tomatoes(p_owner);
 return jsonb_build_object(
  'day',today,'holiday',(spirit_private.shop_rules(p_owner)->>'holiday')::boolean,'tomatoes',balance,'preferences',spirit_private.preferences(p_owner),
  'pending',coalesce((select jsonb_agg(payload order by created_at) from spirit_private.celebration_receipts
    where user_id=p_owner and shown_at is null),'[]'::jsonb),
  'celebrated',exists(select from spirit_private.celebration_receipts where user_id=p_owner and event_key='day:'||today),
  'guardian',(select pet from spirit_private.profiles where user_id=p_owner and guardian and lost=0),
  'taught',(select count(*) from spirit_private.teaching where user_id=p_owner and finished_at is not null),
  'companion',(select pet from spirit_private.profiles where user_id=p_owner and companion),
  'unlocked',(select array_agg(distinct id order by id) from (
     select unnest(spirit_private.unlocked(p_owner)) as id
     union all select 'jiuweihu' where balance>0
     union all select pet from spirit_private.profiles where user_id=p_owner) known),
  'pets',coalesce((select jsonb_object_agg(pet,jsonb_build_object(
    'outfit',outfit,'nick',nick,'xp',case when lost>0 then (xp/100-lost)*100 else xp end,
    'peak',xp/100+1,'points',points,'satiety',satiety,'rounds',rounds,'lost',lost,'recovery',recovery,
    'energy',energy,'dailyGain',daily_gain,'stage',case when stage is not null then least(stage,1+xp/100-lost) end,'adoptedAt',adopted_at,'bells',bells))
    from spirit_private.profiles where user_id=p_owner),'{}'),
  'daily',(select jsonb_build_object('id',id,'subject',subject,'position',position,'total',jsonb_array_length(deck),
    'score',score,'finished',finished,'gain',gain) from spirit_private.daily_challenges
    where user_id=p_owner and day=today and mode='challenge' and locked),
  'unfinished',(select id from spirit_private.daily_challenges where user_id=p_owner and not finished
    and mode<>'challenge' and locked order by created_at desc limit 1),
  'mistakes',coalesce((select jsonb_agg(jsonb_build_object('subject',subject,'key',target,
   'wrong',first_wrong,'corrected',corrected,'mastered',mastered,'title',coalesce(question->>'prompt',case
    when subject='english' then (select w.word from vocabulary_private.practice_receipts ev
       join public.word_entries w on w.id=ev.word_entry_id
       where ev.user_id=p_owner and ev.skill||':'||ev.target_id=mistake_progress.target limit 1)
    when subject='chinese' then (select c.char from public.chinese_char_entries c where c.char_key||'::pinyin'=mistake_progress.target limit 1)
    end),
   'due',mastered is null and corrected is not null and coalesce(last_exposed<today,true) and (corrected at time zone 'Asia/Shanghai')::date<today)
   order by first_wrong desc) from spirit_private.mistake_progress where user_id=p_owner),'[]'),
  'history',coalesce((select jsonb_agg(jsonb_build_object('id',id,'pet',pet,'at',created_at,'reason',reason,
     'subject',subject,'tomatoes',tomatoes,'gain',coalesce(actual_gain,xp_after-xp_before),'before',xp_before,'after',xp_after,
     'star',star,'moon',moon,'sun',sun,'cloud',cloud) order by created_at desc,id) from (
     select id,pet,created_at,'feed' as reason,null::text as subject,0 as tomatoes,xp_before,xp_after,star,moon,sun,cloud,null::numeric as actual_gain
     from public.reward_transactions where user_id=p_owner and kind='feed'
     union all select id,pet,created_at,reason,subject,tomatoes,before_xp,after_xp,0,0,0,0,actual_gain
     from spirit_private.growth_events where user_id=p_owner and (after_xp>before_xp or actual_gain>0)
     order by created_at desc,id limit 50
  ) entries),'[]')
 );
end $function$;

CREATE OR REPLACE FUNCTION public.spirit_activity(p_owner uuid, p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 verb text:=p_request->>'verb';
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 r spirit_private.daily_challenges;
 sid uuid:=(p_request->>'id')::uuid;
 sub text:=p_request->>'subject';
 draft_deck jsonb:=p_request->'deck';
 mode_name text:=p_request->>'mode';
 slot_no int:=(p_request->>'slot')::int;
 question jsonb;
 submitted text:=btrim(p_request->>'answer');
 ok boolean;
 before_points numeric;
 earned numeric:=0;
 count_q int;
begin
 perform spirit_private.sync(p_owner);
 if verb='pool' then
   return jsonb_build_object('day',today,
    'mistakes',coalesce((select jsonb_agg(to_jsonb(m)-'user_id' order by m.first_wrong desc)
       from spirit_private.mistake_progress m where m.user_id=p_owner),'[]'),
    'recent',coalesce((select jsonb_agg(q->>'key') from spirit_private.daily_challenges d,
      lateral jsonb_array_elements(d.deck) q where d.user_id=p_owner and d.day>today-4 and d.locked),'[]'),
    'english',coalesce((select jsonb_agg(to_jsonb(e)) from (
      select distinct on (ev.skill,ev.target_id) ev.skill||':'||ev.target_id as key,w.word,w.example,
       coalesce(nullif(s.written->>'definitionZh',''),nullif(w.chinese_def,''),w.explanation) as meaning
       from vocabulary_private.practice_receipts ev join public.word_entries w on w.id=ev.word_entry_id
       left join public.vocabulary_senses s on s.id=ev.target_id and ev.skill='meaning'
       where ev.user_id=p_owner and w.archived_at is null and ev.skill in ('meaning','spelling')
       order by ev.skill,ev.target_id,ev.answered_at desc
     ) e),'[]'),
    'chinese',coalesce((select jsonb_agg(jsonb_build_object('key',m.char_key||'::pinyin','char',c.char,'pinyin',c.pinyin,'phrases',c.phrases))
      from public.chinese_char_mastery m join public.chinese_char_entries c using(char_key)
      where m.user_id=p_owner and m.track='recognize' and m.correct+m.incorrect>0
       and coalesce(cardinality(c.pinyin_alt),0)=0),'[]'),
    'math',coalesce((select jsonb_agg(distinct problem_id) from public.math_practice_attempts
      where user_id=p_owner and status='completed' and record_origin='native'),'[]'),
    'calc',coalesce((select jsonb_agg(jsonb_build_object('key',signature,'block',block_id,'mixed',mixed_op_id,'level',level,'answer',last_answer_json))
      from public.calc_problem_state where user_id=p_owner and appearance_count>0),'[]'),
    'mixed',coalesce((select mixed_ops from public.calc_settings where user_id=p_owner and is_active limit 1),'[]'),
    'blocks',coalesce((select selected_blocks from public.calc_settings where user_id=p_owner and is_active limit 1),'[]'));
 end if;
 if verb='start' then
   if p_request->>'day' is distinct from today::text then raise exception 'day_locked'; end if;
   if mode_name='challenge' then
     select * into r from spirit_private.daily_challenges where user_id=p_owner and day=today and mode='challenge' and locked;
     if found and not r.finished then sid:=r.id;
     elsif found then mode_name:='practice'; end if;
   end if;
   if sid is null and mode_name='challenge' then
     select id into sid from spirit_private.daily_challenges where user_id=p_owner and day=today and mode='challenge' and subject=sub;
   end if;
   if sid is null then
     if mode_name not in ('review','practice','challenge') or jsonb_typeof(draft_deck) is distinct from 'array'
       or jsonb_array_length(draft_deck) not between 1 and 10 or
       (mode_name='challenge' and jsonb_array_length(draft_deck)<>case sub when 'calc' then 10 when 'math' then 2 else 5 end)
       then raise exception 'invalid_deck'; end if;
     insert into spirit_private.daily_challenges(user_id,day,mode,subject,deck)
       values(p_owner,today,mode_name,sub,draft_deck) returning id into sid;
   end if;
 end if;
 select * into strict r from spirit_private.daily_challenges where id=sid and user_id=p_owner for update;
 count_q:=jsonb_array_length(r.deck);
 if verb in ('hint','answer') and not r.finished and slot_no=r.position then
   if r.mode='challenge' and (r.day<>today or exists(select 1 from spirit_private.daily_challenges
     where user_id=p_owner and day=today and mode='challenge' and locked and id<>sid))
     then raise exception 'day_locked'; end if;
   question:=r.deck->r.position;
   if verb='hint' then
     update spirit_private.mistake_progress set last_exposed=greatest(last_exposed,today)
       where user_id=p_owner and subject=(r.deck->r.position->>'subject') and target=(r.deck->r.position->>'key') and mastered is null;
     update spirit_private.daily_challenges set helped=true where id=sid returning * into r;
   else
     if nullif(submitted,'') is null or length(submitted)>160 then raise exception 'invalid_answer'; end if;
     if question->>'subject'='calc' and question->>'answer' ~ '^-?[0-9]+/[0-9]+$' then
       submitted:=regexp_replace(submitted,'[[:space:]]+','','g');
       if submitted !~ '^-?[0-9]+/-?[0-9]+$' then raise exception 'invalid_answer'; end if;
       if split_part(submitted,'/',2)::numeric=0 then raise exception 'invalid_answer'; end if;
       ok:=split_part(submitted,'/',1)::numeric * split_part(question->>'answer','/',2)::numeric
          =split_part(submitted,'/',2)::numeric * split_part(question->>'answer','/',1)::numeric;
     elsif question->>'subject'='calc' and position('…' in (question->>'answer'))>0 then
       submitted:=regexp_replace(submitted,'[[:space:]]*(…|[.]{3}|[[:space:]]+)[[:space:]]*','…');
       if submitted !~ '^-?[0-9]+…-?[0-9]+$' then raise exception 'invalid_answer'; end if;
       ok:=split_part(submitted,'…',1)::numeric=split_part(question->>'answer','…',1)::numeric
         and split_part(submitted,'…',2)::numeric=split_part(question->>'answer','…',2)::numeric;
     elsif question->>'kind'='number' then
       if submitted !~ '^-?[0-9]+([.][0-9]+)?$' then raise exception 'invalid_answer'; end if;
       ok:=submitted::numeric=(question->>'answer')::numeric;
     else
       ok:=lower(submitted)=lower(question->>'answer');
     end if;
     if question->>'kind'='choice' and not ((question->'choices') ? submitted) then raise exception 'invalid_answer'; end if;
     if r.helped or not ok then
       update spirit_private.mistake_progress set last_exposed=greatest(last_exposed,today)
         where user_id=p_owner and subject=(r.deck->r.position->>'subject') and target=(r.deck->r.position->>'key') and mastered is null;
     end if;
     insert into spirit_private.challenge_answers(session_id,slot,ok,helped,answered_at)
      values(sid,r.position,ok,r.helped,clock_timestamp());
     r.position:=r.position+1;
     r.score:=r.score+case when ok and not r.helped then 1 else 0 end;
     r.finished:=r.position=count_q;
     if r.mode<>'challenge' then
       -- The legacy review functions return integers. Read the exact change under sync's account lock.
       select points into before_points from spirit_private.profiles where user_id=p_owner and pet='pixiu';
       perform spirit_private.settle_answers(sid,false);
       select coalesce((select points from spirit_private.profiles where user_id=p_owner and pet='pixiu'),0)
         -coalesce(before_points,0) into earned;
     elsif r.finished then
       perform spirit_private.settle_answers(sid,true);
       earned:=spirit_private.learn(p_owner,'pixiu','challenge','day:'||today,r.subject,10);
     end if;
     update spirit_private.daily_challenges d set position=r.position, score=r.score,
       gain=d.gain+earned, locked=true,helped=false,finished=r.finished where id=sid returning * into r;
   end if;
 end if;
 return (to_jsonb(r)-'user_id')||jsonb_build_object('results',coalesce((select jsonb_agg(
    jsonb_build_object('ok',a.ok,'helped',a.helped) order by slot)
    from spirit_private.challenge_answers a where session_id=sid),'[]'));
end $function$;

-- Reject a partial or inconsistent rollout before committing the new settlement rules.
do $$
begin
 if spirit_private.daily_exp(spirit_private.practice_base('calc',68)) is distinct from 10
   or spirit_private.daily_exp(11)<>10.5 or spirit_private.daily_exp(100)<>15
   or exists(select from spirit_private.profiles where points<spirit_private.floor_exp(1+xp/100)
     or points>1800 or daily_gain<>spirit_private.daily_exp(daily_base)) then
   raise exception 'inconsistent_spirit_growth';
 end if;
end $$;
