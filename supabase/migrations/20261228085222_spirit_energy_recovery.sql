-- Keep fractional credit for energy even after the lifetime EXP ceiling.
alter table spirit_private.profiles
  add column daily_energy_exp numeric(14,4) not null default 0 check (daily_energy_exp >= 0);

-- Old idle counted missed practice days. Begin counting full days at zero from now.
-- Include today's first practice once without replaying any growth events.
update spirit_private.profiles
set idle=0, daily_energy_exp=daily_gain,
    energy=least(100,energy+case when practiced=(now() at time zone 'Asia/Shanghai')::date then 10 else 0 end);

create or replace function spirit_private.care(o uuid)
returns void language plpgsql set search_path='' as $function$
declare
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 frozen boolean:=(spirit_private.shop_rules(o)->>'holiday')::boolean;
 p spirit_private.profiles;
 days int;
 empty_days int;
 debt int;
begin
 perform spirit_private.lock_account(o,o);
 for p in select * from spirit_private.profiles where user_id=o and care_day<today for update loop
   days:=case when frozen then 0 else today-p.care_day end;
   empty_days:=p.idle;
   if days>0 and (p.pet<>'pixiu' or exists(select from spirit_private.mistake_progress
       where user_id=o and mastered is null)) then
     -- The day energy reaches zero starts the grace period.
     empty_days:=empty_days+greatest(0,days-ceil(p.energy/15.0)::int);
   end if;
   debt:=least(p.xp/100,p.lost+empty_days/3);
   update spirit_private.profiles set
     care_day=today, daily_base=0, daily_gain=0, daily_energy_exp=0,
     energy=greatest(0,p.energy-days*15), satiety=greatest(0,p.satiety-days*20),
     lost=debt, idle=empty_days%3,
     recovery=case when p.practiced=today-1 then p.recovery else 0 end,
     stage=case when debt=p.lost then stage end
   where user_id=o and pet=p.pet;
 end loop;
end $function$;

-- Retain the existing practice/challenge grouping, sharing and receipt keys.
do $migration$
declare
 growth text:=pg_get_functiondef('spirit_private.learn(uuid,text,text,text,text,numeric)'::regprocedure);
 presence_fn text:=pg_get_functiondef('spirit_private.practice_presence()'::regprocedure);
 state_fn text:=pg_get_functiondef('public.spirit_pet_state(uuid)'::regprocedure);
 part text;
begin
 part:=$old$energy=least(100,p.energy+case when animal in ('qinglong','baize') then
     least(30,round((p.daily_gain+credit-prior_credit)*2)::int)-least(30,round(p.daily_gain*2)::int)
     else round(credit*2)::int-round(prior_credit*2)::int end)$old$;
 if strpos(growth,part)=0 then raise exception 'unexpected spirit energy formula'; end if;
 execute replace(growth,part,$new$daily_energy_exp=p.daily_energy_exp+credit-prior_credit,
   energy=least(100,p.energy+case when p.practiced is distinct from today then 10 else 0 end
     +round((p.daily_energy_exp+credit-prior_credit)*2)::int-round(p.daily_energy_exp*2)::int)$new$);

 -- Math and English saved attempts without rewards can take this path before learn().
 part:='set idle=0,practiced=today,';
 if strpos(presence_fn,part)=0 or strpos(presence_fn,'and practiced is distinct from today')=0 then
   raise exception 'unexpected spirit practice presence';
 end if;
 execute replace(presence_fn,part,part||'energy=least(100,energy+10),');

 part:=$old$'energy',energy,'dailyGain',daily_gain$old$;
 if strpos(state_fn,part)=0 then raise exception 'unexpected spirit profile'; end if;
 execute replace(state_fn,part,part||$new$,'zeroEnergyDays',idle$new$);
end $migration$;
