-- Service-only activity ledger. Four-element transactions keep their original meaning.
alter table spirit_private.profiles drop constraint profiles_pet_check,
 add constraint profiles_pet_check check(pet in ('baize','suanni','qinglong','xuanwu','unicorn','jiuweihu','pixiu'));

create table spirit_private.growth_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 pet text not null, reason text not null, event_key text not null, subject text,
 tomatoes int not null default 0, before_xp int not null, after_xp int not null,
 created_at timestamptz not null default clock_timestamp(), unique(user_id,event_key)
);
create index growth_owner_time on spirit_private.growth_events(user_id,created_at desc);
create table spirit_private.focus_receipts (
 user_id uuid not null references auth.users on delete cascade, id uuid not null,
 duration_ms int not null check(duration_ms between 60000 and 5700000),
 elapsed_ms bigint not null default 0, running_at timestamptz, finished_at timestamptz,
 cancelled boolean not null default false, primary key(user_id,id)
);
create unique index one_running_focus on spirit_private.focus_receipts(user_id)
 where not cancelled and finished_at is null;
create table spirit_private.mistake_progress (
 user_id uuid not null references auth.users on delete cascade,
 subject text not null, target text not null, first_wrong timestamptz not null,
 corrected timestamptz, mastered timestamptz, question jsonb, primary key(user_id,subject,target)
);
create table spirit_private.practice_queue (
 seq bigint generated always as identity primary key,
 user_id uuid not null references auth.users on delete cascade, subject text not null, target text not null,
 ok boolean not null, independent boolean not null, happened timestamptz not null
);
create index queue_owner on spirit_private.practice_queue(user_id,happened,seq);
create table spirit_private.daily_challenges (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
 day date not null, mode text not null check(mode in ('challenge','review','practice')),
 subject text not null, deck jsonb not null, version int not null default 1,
 locked boolean not null default false, helped boolean not null default false,
 position int not null default 0, score int not null default 0, gain int not null default 0,
 finished boolean not null default false, created_at timestamptz not null default clock_timestamp()
);
create unique index daily_reward on spirit_private.daily_challenges(user_id,day) where locked and mode='challenge';
create index activity_resume on spirit_private.daily_challenges(user_id,day desc,created_at desc);
create table spirit_private.challenge_answers (
 session_id uuid not null references spirit_private.daily_challenges on delete cascade,
 slot int not null, ok boolean not null, helped boolean not null, answered_at timestamptz not null,
 settled boolean not null default false, primary key(session_id,slot)
);
alter table spirit_private.daily_challenges enable row level security;
alter table spirit_private.challenge_answers enable row level security;
alter table spirit_private.growth_events enable row level security;
alter table spirit_private.practice_queue enable row level security;
alter table spirit_private.mistake_progress enable row level security;
alter table spirit_private.focus_receipts enable row level security;

-- Callers hold the same owner lock as change_spirit_pet. The first earned Pixiu
-- event creates its profile so the first point cannot be lost before adoption.
create function spirit_private.grow(o uuid,animal text,why text,k text,sub text,points int,cost int default 0)
returns int language plpgsql set search_path='' as $$
declare
 x int;
 y int;
begin
 if exists(select 1 from spirit_private.growth_events where user_id=o and event_key=k) then return 0; end if;
 if animal='pixiu' then
   insert into spirit_private.profiles(user_id,pet,companion)
   values(o,animal,not exists(select 1 from spirit_private.profiles where user_id=o and companion))
   on conflict(user_id,pet) do nothing;
 end if;
 select xp into strict x from spirit_private.profiles where user_id=o and pet=animal for update;
 if points<1 or (cost>0 and x+points>700) then raise exception 'invalid_experience'; end if;
 y:=least(700,x+points);
 update spirit_private.profiles set xp=y,stage=case when x/100=y/100 then stage end
 where user_id=o and pet=animal;
 insert into spirit_private.growth_events(user_id,pet,reason,event_key,subject,tomatoes,before_xp,after_xp)
 values(o,animal,why,k,sub,cost,x,y);
 return y-x;
end $$;

create function spirit_private.tomatoes(o uuid) returns int language sql stable set search_path='' as $$
 select coalesce((select (state#>>'{tomatoWallet,earned}')::int-(state#>>'{tomatoWallet,spent}')::int
 from public.time_tree_accounts where user_id=o),
 (select sum((body->>'tomatoes')::int)::int from public.time_tree_steps where user_id=o and not held and body->>'end' is not null),0)
$$;

-- Share the garden row lock and advance revision. Stale tree deltas cannot
-- overwrite an earning or a debit. The immutable object also feeds the diary.
create function spirit_private.move_tomatoes(o uuid,op uuid,amount int) returns void
language plpgsql set search_path='' as $$
declare
 tree jsonb;
 w jsonb;
 now_at timestamptz:=clock_timestamp();
begin
 select state into strict tree from public.time_tree_accounts where user_id=o for update;
 if spirit_private.tomatoes(o)+amount<0 then raise exception 'insufficient_elements'; end if;
 w:=coalesce(tree->'tomatoWallet',jsonb_build_object('earned',spirit_private.tomatoes(o),'spent',0));
 w:=jsonb_build_object('earned',(w->>'earned')::int+greatest(amount,0),
                       'spent',(w->>'spent')::int+greatest(-amount,0));
 update public.time_tree_accounts set state=jsonb_set(tree,'{tomatoWallet}',w),revision=revision+1 where user_id=o;
 insert into public.time_tree_objects(user_id,collection,object_id,body)
 values(o,'tomatoSpends','spirit:'||op,jsonb_build_object('id','spirit:'||op,'t',now_at,
    'amount',abs(amount),'kind',case when amount>0 then 'focus' else 'fox' end));
end $$;

create function public.spirit_focus(p_owner uuid,p_round uuid,p_action text,p_duration int,p_initial jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r spirit_private.focus_receipts;
 t timestamptz:=clock_timestamp();
 elapsed bigint;
begin
 perform spirit_private.lock_account(p_owner,p_round);
 select * into r from spirit_private.focus_receipts where user_id=p_owner and id=p_round for update;
 if not found then
   if p_action<>'start' then raise exception 'missing_round'; end if;
   update spirit_private.focus_receipts set cancelled=true where user_id=p_owner and finished_at is null and not cancelled;
   insert into spirit_private.focus_receipts(user_id,id,duration_ms,running_at) values(p_owner,p_round,p_duration,t);
 elsif r.finished_at is not null then
   return jsonb_build_object('earned',true);
 elsif r.cancelled then
   return jsonb_build_object('cancelled',true);
 else
   elapsed:=r.elapsed_ms+coalesce(greatest(0,floor(extract(epoch from t-r.running_at)*1000)::bigint),0);
   if p_action='cancel' then
     update spirit_private.focus_receipts set cancelled=true where user_id=p_owner and id=p_round;
   elsif p_action='pause' and r.running_at is not null then
     update spirit_private.focus_receipts set elapsed_ms=elapsed,running_at=null where user_id=p_owner and id=p_round;
   elsif p_action='resume' and r.running_at is null then
     update spirit_private.focus_receipts set running_at=t where user_id=p_owner and id=p_round;
   elsif p_action='extend' then
     update spirit_private.focus_receipts set duration_ms=greatest(duration_ms,p_duration) where user_id=p_owner and id=p_round;
   elsif p_action='finish' then
     if r.running_at is null then raise exception 'paused_round'; end if;
     if elapsed<r.duration_ms then return jsonb_build_object('wait',r.duration_ms-elapsed); end if;
     insert into public.time_tree_accounts(user_id,state) values(p_owner,p_initial) on conflict do nothing;
     perform spirit_private.move_tomatoes(p_owner,p_round,1);
     update spirit_private.focus_receipts set finished_at=t,running_at=null where user_id=p_owner and id=p_round;
     return jsonb_build_object('earned',true);
   end if;
 end if;
 return jsonb_build_object('earned',false);
end $$;

create function spirit_private.observe(o uuid,sub text,k text,ok boolean,solo boolean,t timestamptz,
  q jsonb default null,paid boolean default false) returns int language plpgsql set search_path='' as $$
declare
 row_data spirit_private.mistake_progress;
 why text;
begin
 if not ok then
   insert into spirit_private.mistake_progress(user_id,subject,target,first_wrong,question)
   values(o,sub,k,t,q) on conflict(user_id,subject,target) do update set
   question=coalesce(excluded.question,spirit_private.mistake_progress.question),
   first_wrong=least(excluded.first_wrong,spirit_private.mistake_progress.first_wrong);
   return 0;
 end if;
 select * into row_data from spirit_private.mistake_progress where user_id=o and subject=sub and target=k;
 if not found or row_data.mastered is not null or t<=row_data.first_wrong then return 0; end if;
 if row_data.corrected is null then
   why:='correct';
   update spirit_private.mistake_progress set corrected=t,question=coalesce(q,question)
     where user_id=o and subject=sub and target=k;
 elsif solo and (t at time zone 'Asia/Shanghai')::date>(row_data.corrected at time zone 'Asia/Shanghai')::date then
   why:='master';
   update spirit_private.mistake_progress set mastered=t,question=coalesce(q,question)
     where user_id=o and subject=sub and target=k;
 else return 0;
 end if;
 if paid then return 0; end if;
 return spirit_private.grow(o,'pixiu',why,why||':'||sub||':'||k,sub,case when why='correct' then 1 else 5 end);
end $$;

-- Only seed unresolved historical evidence. Never generate retrospective XP.
insert into spirit_private.mistake_progress(user_id,subject,target,first_wrong)
select user_id,'calc',signature,last_wrong_at from public.calc_problem_state
 where needs_remediation and last_wrong_at is not null
union all select w.user_id,'math',w.problem_id,w.added_at from public.math_wrong w
 where not w.resolved and w.added_at is not null and exists(select from public.math_practice_attempts a
 where a.user_id=w.user_id and a.problem_id=w.problem_id and a.status='completed' and not a.correct and a.record_origin='native'
 and a.answer_snapshot is not null and (a.answer_snapshot->>'reason') is distinct from 'dont_know')
union all select m.user_id,'chinese',m.char_key||'::pinyin',w.added_at
 from public.chinese_char_mastery m join public.chinese_wrong_items w
 on w.user_id=m.user_id and w.item_key in (m.char_key,m.char_key||'::recognize')
 where m.track='recognize' and m.incorrect>0 and not w.resolved and w.wrong_kind='pinyin' and w.added_at is not null
union all select r.user_id,'english',r.skill||':'||r.target_id,min(coalesce(r.answered_at,w.added_at))
 from vocabulary_private.practice_receipts r join public.word_entries e on e.id=r.word_entry_id
 join public.english_wrong w on w.user_id=r.user_id and w.word_key=e.unit||'::'||e.lesson||'::'||e.word
 where not w.resolved and not r.correct and w.added_at is not null and r.skill in ('meaning','spelling')
 group by r.user_id,r.skill,r.target_id
on conflict do nothing;

-- Append only evidence, never perform a wallet transaction inside subject saves.
create function spirit_private.collect() returns trigger language plpgsql security definer set search_path='' as $$
declare
 a jsonb;
 t timestamptz;
 n int;
begin
 if tg_table_name='calc_sessions' then
   if jsonb_typeof(new.question_log)<>'array' or new.finished_at is null then return new; end if;
   t:=least(new.finished_at,clock_timestamp());
   for a in select value from jsonb_array_elements(new.question_log) loop
     if nullif(a->>'signature','') is null or a->>'ok' is null or a->>'firstAnswer' is null then continue; end if;
     insert into spirit_private.practice_queue(user_id,subject,target,ok,independent,happened)
       values(new.user_id,'calc',a->>'signature',a->>'ok'='true',coalesce(a->>'evidenceKind'='independent',false),t);
     if a->>'ok'='false' and a->>'finallyOk'='true' and a->>'finalAnswer' is not null then
       insert into spirit_private.practice_queue(user_id,subject,target,ok,independent,happened)
       values(new.user_id,'calc',a->>'signature',true,false,t+interval '1 microsecond');
     end if;
   end loop;
 elsif tg_table_name='practice_receipts' then
   if new.answered_at is not null and new.skill in ('meaning','spelling') then
     insert into spirit_private.practice_queue(user_id,subject,target,ok,independent,happened)
     values(new.user_id,'english',new.skill||':'||new.target_id,new.correct,new.independent,least(new.answered_at,clock_timestamp()));
   end if;
 elsif tg_table_name='math_practice_attempts' then
   if new.status='completed' and new.record_origin='native' and new.answered_at is not null
      and new.answer_snapshot is not null and new.answer_snapshot not in ('null','{}','[]','""')
      and (new.answer_snapshot->>'reason') is distinct from 'dont_know'
      and (tg_op='INSERT' or old.status is distinct from 'completed') then
     insert into spirit_private.practice_queue(user_id,subject,target,ok,independent,happened)
     values(new.user_id,'math',new.problem_id,new.correct,false,least(new.answered_at,clock_timestamp()));
   end if;
 elsif tg_table_name='chinese_char_mastery' then
   if new.track<>'recognize' then return new; end if;
   n:=case when tg_op='INSERT' then 0 else old.correct+old.incorrect end;
   n:=new.correct+new.incorrect-n;
   if n>0 and n<=jsonb_array_length(new.review_history) then
     for a in select value from jsonb_array_elements(new.review_history) with ordinality as h(value,i)
       where i>jsonb_array_length(new.review_history)-n order by i loop
       if a->>'date'=to_char(now() at time zone 'Asia/Shanghai','YYYY-MM-DD') and a->>'correct' in ('true','false') then
         insert into spirit_private.practice_queue(user_id,subject,target,ok,independent,happened)
         values(new.user_id,'chinese',new.char_key||'::pinyin',a->>'correct'='true',false,clock_timestamp());
       end if;
     end loop;
   end if;
 end if;
 return new;
end $$;
create trigger spirit_calc after insert on public.calc_sessions for each row execute function spirit_private.collect();
create trigger spirit_english after insert on vocabulary_private.practice_receipts for each row execute function spirit_private.collect();
create trigger spirit_math after insert or update of status on public.math_practice_attempts for each row execute function spirit_private.collect();
create trigger spirit_chinese after insert or update of review_history on public.chinese_char_mastery for each row execute function spirit_private.collect();

create function spirit_private.settle_answers(sid uuid,paid boolean) returns int language plpgsql set search_path='' as $$
declare
 r spirit_private.daily_challenges;
 a spirit_private.challenge_answers;
 q jsonb;
 gain int:=0;
begin
 select * into strict r from spirit_private.daily_challenges where id=sid;
 for a in select * from spirit_private.challenge_answers where session_id=sid and not settled order by slot loop
   q:=r.deck->a.slot;
   gain:=gain+spirit_private.observe(r.user_id,q->>'subject',q->>'key',a.ok,not a.helped,a.answered_at,q,paid);
   update spirit_private.challenge_answers set settled=true where session_id=sid and slot=a.slot;
 end loop;
 return gain;
end $$;

create function spirit_private.sync(o uuid) returns void language plpgsql set search_path='' as $$
declare
 item spirit_private.practice_queue;
 sid uuid;
begin
 perform spirit_private.lock_account(o,o);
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
end $$;

-- Only the authenticated Web service sees answer keys in this response.
create function public.spirit_activity(p_owner uuid,p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 verb text:=p_request->>'verb';
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 r spirit_private.daily_challenges;
 sid uuid:=(p_request->>'id')::uuid;
 sub text:=p_request->>'subject';
 deck jsonb:=p_request->'deck';
 mode_name text:=p_request->>'mode';
 slot_no int:=(p_request->>'slot')::int;
 question jsonb;
 submitted text:=btrim(p_request->>'answer');
 ok boolean;
 earned int:=0;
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
      select distinct on (r.skill,r.target_id) r.skill||':'||r.target_id as key,w.word,
       coalesce(nullif(s.written->>'definitionZh',''),nullif(w.chinese_def,''),w.explanation) as meaning
       from vocabulary_private.practice_receipts r join public.word_entries w on w.id=r.word_entry_id
       left join public.vocabulary_senses s on s.id=r.target_id and r.skill='meaning'
       where r.user_id=p_owner and w.archived_at is null and r.skill in ('meaning','spelling')
       order by r.skill,r.target_id,r.answered_at desc
     ) e),'[]'),
    'chinese',coalesce((select jsonb_agg(jsonb_build_object('key',m.char_key||'::pinyin','char',c.char,'pinyin',c.pinyin,'phrases',c.phrases))
      from public.chinese_char_mastery m join public.chinese_char_entries c using(char_key)
      where m.user_id=p_owner and m.track='recognize' and m.correct+m.incorrect>0
       and coalesce(cardinality(c.pinyin_alt),0)=0),'[]'),
    'math',coalesce((select jsonb_agg(distinct problem_id) from public.math_practice_attempts
      where user_id=p_owner and status='completed' and record_origin='native'),'[]'),
    'calc',coalesce((select jsonb_agg(jsonb_build_object('key',signature,'block',block_id,'mixed',mixed_op_id,'level',level))
      from public.calc_problem_state where user_id=p_owner and appearance_count>0),'[]'),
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
     if mode_name not in ('review','practice','challenge') or jsonb_typeof(deck) is distinct from 'array'
       or jsonb_array_length(deck) not between 1 and 10 or
       (mode_name='challenge' and jsonb_array_length(deck)<>case sub when 'calc' then 10 when 'math' then 2 else 5 end)
       then raise exception 'invalid_deck'; end if;
     insert into spirit_private.daily_challenges(user_id,day,mode,subject,deck)
       values(p_owner,today,mode_name,sub,deck) returning id into sid;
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
     update spirit_private.daily_challenges set helped=true where id=sid returning * into r;
   else
     if nullif(submitted,'') is null or length(submitted)>160 then raise exception 'invalid_answer'; end if;
     if question->>'kind'='number' then
       if submitted !~ '^-?[0-9]+([.][0-9]+)?$' then raise exception 'invalid_answer'; end if;
       ok:=submitted::numeric=(question->>'answer')::numeric;
     else
       ok:=lower(submitted)=lower(question->>'answer');
     end if;
     insert into spirit_private.challenge_answers(session_id,slot,ok,helped,answered_at)
      values(sid,r.position,ok,r.helped,clock_timestamp());
     r.position:=r.position+1;
     r.score:=r.score+case when ok and not r.helped then 1 else 0 end;
     r.finished:=r.position=count_q;
     if r.mode<>'challenge' then
       earned:=spirit_private.settle_answers(sid,false);
     elsif r.finished then
       perform spirit_private.settle_answers(sid,true);
       earned:=spirit_private.grow(p_owner,'pixiu','challenge','day:'||today,r.subject,
        case when r.score=count_q then 20 when r.score*5>=count_q*4 then 15 else 10 end);
     end if;
     update spirit_private.daily_challenges d set position=r.position, score=r.score,
       gain=d.gain+earned, locked=true,helped=false,finished=r.finished where id=sid returning * into r;
   end if;
 end if;
 return (to_jsonb(r)-'user_id')||jsonb_build_object('results',coalesce((select jsonb_agg(
    jsonb_build_object('ok',a.ok,'helped',a.helped) order by slot)
    from spirit_private.challenge_answers a where session_id=sid),'[]'));
end $$;

create or replace function public.spirit_pet_state(p_owner uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 balance int;
begin
 perform spirit_private.sync(p_owner);
 balance:=spirit_private.tomatoes(p_owner);
 return jsonb_build_object(
  'day',today,'tomatoes',balance,
  'companion',(select pet from spirit_private.profiles where user_id=p_owner and companion),
  'unlocked',(select array_agg(distinct id order by id) from (
     select unnest(spirit_private.unlocked(p_owner)) as id
     union all select 'jiuweihu' where balance>0
     union all select pet from spirit_private.profiles where user_id=p_owner) known),
  'pets',coalesce((select jsonb_object_agg(pet,jsonb_build_object(
    'nick',nick,'xp',xp,'stage',stage,'adoptedAt',adopted_at,'bells',bells))
    from spirit_private.profiles where user_id=p_owner),'{}'),
  'daily',(select jsonb_build_object('id',id,'subject',subject,'position',position,'total',jsonb_array_length(deck),
    'score',score,'finished',finished,'gain',gain) from spirit_private.daily_challenges
    where user_id=p_owner and day=today and mode='challenge' and locked),
  'unfinished',(select id from spirit_private.daily_challenges where user_id=p_owner and not finished
    and mode<>'challenge' and locked order by created_at desc limit 1),
  'mistakes',coalesce((select jsonb_agg(jsonb_build_object('subject',subject,'key',target,
   'wrong',first_wrong,'corrected',corrected,'mastered',mastered,'title',question->>'prompt',
   'due',mastered is null and corrected is not null and (corrected at time zone 'Asia/Shanghai')::date<today)
   order by first_wrong desc) from spirit_private.mistake_progress where user_id=p_owner),'[]'),
  'history',coalesce((select jsonb_agg(jsonb_build_object('id',id,'pet',pet,'at',created_at,'reason',reason,
     'subject',subject,'tomatoes',tomatoes,'gain',xp_after-xp_before,'before',xp_before,'after',xp_after,
     'star',star,'moon',moon,'sun',sun,'cloud',cloud) order by created_at desc,id) from (
     select id,pet,created_at,'feed' as reason,null::text as subject,0 as tomatoes,xp_before,xp_after,star,moon,sun,cloud
     from public.reward_transactions where user_id=p_owner and kind='feed'
     union all select id,pet,created_at,reason,subject,tomatoes,before_xp,after_xp,0,0,0,0
     from spirit_private.growth_events where user_id=p_owner and after_xp>before_xp
     order by created_at desc,id limit 50
  ) entries),'[]')
 );
end $$;

create or replace function public.change_spirit_pet(p_owner uuid,p_operation uuid,p_action jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  animal text := p_action->>'pet';
  verb text := p_action->>'kind';
  prior jsonb;
  profile spirit_private.profiles;
  display_name text;
  shape integer;
  a jsonb := p_action->'amounts';
  s integer;
  m integer;
  u integer;
  c integer;
  gain integer;
begin
  perform spirit_private.lock_account(p_owner,p_operation);
  perform spirit_private.sync(p_owner);
  select action into prior from spirit_private.actions where user_id=p_owner and operation_id=p_operation;
  if found then
    if prior is distinct from p_action then raise sqlstate 'PT409' using message='operation_conflict'; end if;
    return public.spirit_pet_state(p_owner);
  end if;
  if animal is null or animal not in ('baize','suanni','qinglong','xuanwu','unicorn','jiuweihu','pixiu') then
    raise exception 'invalid_pet';
  end if;
  select * into profile from spirit_private.profiles where user_id=p_owner and pet=animal for update;
  if verb='adopt' then
    if not found then
      if (case when animal='jiuweihu' then spirit_private.tomatoes(p_owner)<1
         when animal='pixiu' then true else not (animal=any(spirit_private.unlocked(p_owner))) end) then raise exception 'locked_pet'; end if;
      insert into spirit_private.profiles(user_id,pet,companion)
        values(p_owner,animal,not exists(select 1 from spirit_private.profiles where user_id=p_owner and companion));
    end if;
  elsif not found then
    raise exception 'not_adopted';
  elsif verb='companion' then
    update spirit_private.profiles set companion=false where user_id=p_owner and companion;
    update spirit_private.profiles set companion=true where user_id=p_owner and pet=animal;
  elsif verb='rename' then
    display_name := nullif(btrim(p_action->>'nick'),'');
    if jsonb_typeof(p_action->'nick') is distinct from 'string'
        or length(display_name)>12 or display_name ~ '[[:cntrl:]]' then raise exception 'invalid_name'; end if;
    update spirit_private.profiles set nick=display_name where user_id=p_owner and pet=animal;
  elsif verb='shape' then
    shape := (p_action->>'stage')::int;
    if shape is not null and shape not between 1 and 1+profile.xp/100 then raise exception 'locked_shape'; end if;
    update spirit_private.profiles set stage=shape where user_id=p_owner and pet=animal;
  elsif verb='tomato' and animal='jiuweihu' then
    c:=(p_action->>'count')::int;
    if c is null or c not between 1 and 140 then raise exception 'invalid_food'; end if;
    if (p_action->>'expectedXp')::int is distinct from profile.xp then raise exception 'stale_pet'; end if;
    perform spirit_private.grow(p_owner,animal,'tomato','tomato:'||p_operation,null,c*5,c);
    perform spirit_private.move_tomatoes(p_owner,p_operation,-c);
  elsif verb='feed' then
    if (p_action->>'expectedXp')::integer is distinct from profile.xp then
      raise sqlstate 'PT409' using message='stale_pet';
    end if;
    s := (a->>'star')::int;
    m := (a->>'moon')::int;
    u := (a->>'sun')::int;
    c := (a->>'cloud')::int;
    if s is null or m is null or u is null or c is null or least(s,m,u,c)<0
      or greatest(s,m,u,c)>3500 or s%5<>0
      or (s>0 and animal not in ('baize','suanni')) or (m>0 and animal not in ('baize','unicorn'))
      or (u>0 and animal not in ('baize','xuanwu')) or (c>0 and animal not in ('baize','qinglong')) then
      raise exception 'invalid_food';
    end if;
    gain := s/5+m+u*5+c;
    if gain<=0 or profile.xp+gain>700 then raise exception 'invalid_experience'; end if;
    perform spirit_private.require_funds(p_owner,s,m,u,c);
    update spirit_private.profiles set
      xp=profile.xp+gain,
      stage=case when profile.xp/100=(profile.xp+gain)/100 then profile.stage end,
      bells=case when animal='baize' then array(
        select distinct bell from unnest(profile.bells || array[
          case when s>0 then 'star' end,case when m>0 then 'moon' end,
          case when u>0 then 'sun' end,case when c>0 then 'cloud' end
        ]) as rings(bell) where bell is not null order by bell
      ) else profile.bells end
      where user_id=p_owner and pet=animal;
    insert into public.reward_transactions(user_id,operation_id,kind,star,moon,sun,cloud,pet,xp_before,xp_after)
      values(p_owner,p_operation,'feed',s,m,u,c,animal,profile.xp,profile.xp+gain);
  else
    raise exception 'invalid_pet_action';
  end if;
  insert into spirit_private.actions(user_id,operation_id,action) values(p_owner,p_operation,p_action);
  return public.spirit_pet_state(p_owner);
end
$$;

revoke all on all functions in schema spirit_private from public,anon,authenticated;
revoke all on all tables in schema spirit_private from public,anon,authenticated;
revoke all on function public.spirit_focus(uuid,uuid,text,int,jsonb),public.spirit_activity(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.spirit_focus(uuid,uuid,text,int,jsonb),public.spirit_activity(uuid,jsonb) to service_role;
