-- Homework persists while holding the tree account lock. Queue its immutable reward
-- instead of taking the pet lock in the opposite order to spirit_focus.
create table spirit_private.homework_growth (
 user_id uuid not null references auth.users on delete cascade,
 step_id text not null,
 tomatoes integer not null check(tomatoes>0),
 received_at timestamptz not null default clock_timestamp(),
 credited_at timestamptz,
 primary key(user_id,step_id)
);
alter table spirit_private.homework_growth enable row level security;
revoke all on spirit_private.homework_growth from public,anon,authenticated;
create index homework_growth_pending on spirit_private.homework_growth(user_id,received_at) where credited_at is null;

create function spirit_private.queue_homework_growth() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.body->>'tomatoes' is not null then return new; end if;
 if new.held or nullif(new.body->>'start','') is null or nullif(new.body->>'end','') is null
    or (new.body->>'end') <= (new.body->>'start')
    or coalesce(new.body->>'tomatoes','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(new.body->'audit','[]'::jsonb) <> '[]'::jsonb then return new; end if;
 insert into spirit_private.homework_growth(user_id,step_id,tomatoes)
 values(new.user_id,new.step_id,(new.body->>'tomatoes')::int)
 on conflict(user_id,step_id) do nothing;
 return new;
end $$;
revoke all on function spirit_private.queue_homework_growth() from public,anon,authenticated;
create trigger spirit_timed_homework after insert or update of body on public.time_tree_steps
 for each row when(new.body->>'tomatoes' is not null)
 execute function spirit_private.queue_homework_growth();

create or replace function spirit_private.learn(o uuid,animal text,why text,k text,sub text,amount numeric)
returns numeric language plpgsql set search_path='' as $$
declare
 p spirit_private.profiles;
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 lv int;
 debt int;
 streak int;
 total numeric;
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
 total:=least(1660,p.points+amount);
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
   lost=debt,recovery=streak,rounds=rounds+first_credit::int,
   stage=case when frame/100-debt=old_frame/100 then stage end,
   bells=case when animal='baize' and amount>0 and bell is not null and not (bell=any(p.bells))
     then array_append(p.bells,bell) else p.bells end
 where user_id=o and pet=animal;
 insert into spirit_private.growth_events(user_id,pet,reason,event_key,subject,tomatoes,before_xp,after_xp,actual_gain,round_key)
 values(o,animal,case when debt<p.lost then 'restore' else why end,k,sub,case when why='tomato' then (amount/5)::int else 0 end,
   old_frame,case when debt=0 then frame else (lv-1-debt)*100 end,total-p.points,batch);
 return total-p.points;
end $$;

create or replace function spirit_private.sync(o uuid) returns void language plpgsql set search_path='' as $$
declare
 item spirit_private.practice_queue;
 sid uuid;
 homework spirit_private.homework_growth;
begin
 perform spirit_private.lock_account(o,o);
 for homework in select * from spirit_private.homework_growth where user_id=o and credited_at is null
   order by received_at,step_id for update loop
   perform spirit_private.learn(o,'jiuweihu','tomato','homework:'||homework.step_id,null,homework.tomatoes*5);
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
end $$;

