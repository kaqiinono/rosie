-- A wrong answer or hint blocks independent mastery until a later Shanghai day.
alter table spirit_private.mistake_progress add column last_exposed date;

create or replace function spirit_private.observe(o uuid,sub text,k text,ok boolean,solo boolean,t timestamptz,
  q jsonb default null,paid boolean default false) returns int language plpgsql set search_path='' as $$
declare
 row_data spirit_private.mistake_progress;
 why text;
 answer_day date:=(t at time zone 'Asia/Shanghai')::date;
begin
 if not ok then
   insert into spirit_private.mistake_progress(user_id,subject,target,first_wrong,question,last_exposed)
   values(o,sub,k,t,q,answer_day) on conflict(user_id,subject,target) do update set
   last_exposed=greatest(excluded.last_exposed,spirit_private.mistake_progress.last_exposed),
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
 elsif solo and answer_day>coalesce(row_data.last_exposed,'-infinity'::date)
     and answer_day>(row_data.corrected at time zone 'Asia/Shanghai')::date then
   why:='master';
   update spirit_private.mistake_progress set mastered=t,question=coalesce(q,question)
     where user_id=o and subject=sub and target=k;
 else return 0;
 end if;
 if paid then return 0; end if;
 return spirit_private.grow(o,'pixiu',why,why||':'||sub||':'||k,sub,case when why='correct' then 1 else 5 end);
end $$;

create or replace function spirit_private.collect() returns trigger language plpgsql security definer set search_path='' as $$
declare
 a jsonb;
 t timestamptz;
 n int;
begin
 if tg_table_name='calc_sessions' then
   if jsonb_typeof(new.question_log)<>'array' or new.finished_at is null then return new; end if;
   t:=least(new.finished_at,clock_timestamp());
   for a in select value from jsonb_array_elements(new.question_log) loop
     if nullif(a->>'signature','') is null or a->>'ok' is null or nullif(btrim(a->>'firstAnswer'),'') is null then continue; end if;
     insert into spirit_private.practice_queue(user_id,subject,target,ok,independent,happened)
       values(new.user_id,'calc',a->>'signature',a->>'ok'='true',coalesce(a->>'evidenceKind' in ('independent','recall'),false),t);
     if a->>'ok'='false' and a->>'finallyOk'='true' and a->>'finalAnswer' is not null then
       insert into spirit_private.practice_queue(user_id,subject,target,ok,independent,happened)
       values(new.user_id,'calc',a->>'signature',true,false,t+interval '1 microsecond');
     end if;
   end loop;
 elsif tg_table_name='practice_receipts' then
   if new.correct is not null and new.answered_at is not null and new.skill in ('meaning','spelling') then
     insert into spirit_private.practice_queue(user_id,subject,target,ok,independent,happened)
     values(new.user_id,'english',new.skill||':'||new.target_id,new.correct,coalesce(new.independent,false),least(new.answered_at,clock_timestamp()));
   end if;
 elsif tg_table_name='math_practice_attempts' then
   if new.correct is not null and new.status='completed' and new.record_origin='native' and new.answered_at is not null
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
exception when others then
 -- A malformed optional pet event must not undo a child's original subject submission.
 raise warning 'spirit collection skipped on % [%]',tg_table_name,sqlstate;
 return new;
end $$;
create or replace function public.spirit_activity(p_owner uuid,p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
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
   'wrong',first_wrong,'corrected',corrected,'mastered',mastered,'title',coalesce(question->>'prompt',case
    when subject='english' then (select w.word from vocabulary_private.practice_receipts ev
       join public.word_entries w on w.id=ev.word_entry_id
       where ev.user_id=p_owner and ev.skill||':'||ev.target_id=mistake_progress.target limit 1)
    when subject='chinese' then (select c.char from public.chinese_char_entries c where c.char_key||'::pinyin'=mistake_progress.target limit 1)
    end),
   'due',mastered is null and corrected is not null and coalesce(last_exposed<today,true) and (corrected at time zone 'Asia/Shanghai')::date<today)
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
