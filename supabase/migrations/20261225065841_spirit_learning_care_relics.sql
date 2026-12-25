-- Keep the 0..700 index for existing album frames and profile constraints.
-- points holds real EXP including fractional stars and the white beast's quarter share.
alter table spirit_private.profiles
 add column points numeric(12,2) not null default 0,
 add column satiety int not null default 100 check(satiety between 0 and 100),
 add column care_day date not null default (now() at time zone 'Asia/Shanghai')::date,
 add column idle int not null default 0,
 add column lost int not null default 0 check(lost between 0 and xp/100),
 add column recovery int not null default 0,
 add column practiced date,
 add column rounds int not null default 0;
alter table spirit_private.growth_events add column actual_gain numeric(12,2), add column round_key text;
create index growth_round on spirit_private.growth_events(user_id,pet,round_key) where round_key is not null;

create function spirit_private.floor_exp(lv int) returns int language sql immutable set search_path='' as $$
 select (array[0,10,60,160,360,660,1060,1660])[lv]
$$;
update spirit_private.profiles set points=spirit_private.floor_exp(xp/100+1)
 + coalesce((spirit_private.floor_exp(xp/100+2)-spirit_private.floor_exp(xp/100+1))*(xp%100)/100.0,0);

create or replace function spirit_private.shop_rules(o uuid) returns jsonb language sql stable set search_path='' as $$
 select '{"clothes":true,"exchange":true,"shopping":true,"apple":true,"star":true,"moon":true,"sun":true,"cloud":true,
 "weekLimit":3000,"threshold":1000,"goal":null,"holiday":false}'::jsonb
 || coalesce((select rules from spirit_private.shop_settings where user_id=o),'{}'::jsonb)
$$;

-- Settle elapsed Shanghai dates once, prior to a settings change, meal, read or award.
create function spirit_private.care(o uuid) returns void language plpgsql set search_path='' as $$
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
     care_day=today, satiety=greatest(0,p.satiety-case when frozen then 0 else days*20 end),
     lost=debt, idle=gap%7, recovery=case when gap>1 then 0 else p.recovery end,
     stage=case when debt=p.lost then stage end
   where user_id=o and pet=p.pet;
 end loop;
end $$;

create function spirit_private.learn(o uuid,animal text,why text,k text,sub text,amount numeric)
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
 values(o,animal,case when debt<p.lost then 'restore' else why end,k,sub,case when why='tomato' then 1 else 0 end,
   old_frame,case when debt=0 then frame else (lv-1-debt)*100 end,total-p.points,batch);
 return total-p.points;
end $$;

create or replace function spirit_private.grow(o uuid,animal text,why text,k text,sub text,points int,cost int default 0)
returns int language plpgsql set search_path='' as $$
begin
 if animal<>'pixiu' or cost<>0 or points<1 then raise exception 'invalid_experience'; end if;
 return spirit_private.learn(o,animal,why,k,sub,points)::int;
end $$;

create function spirit_private.practice_growth() returns trigger language plpgsql security definer set search_path='' as $$
declare
 animal text;
 amount numeric;
 k text;
begin
 if tg_table_name='focus_receipts' then
   perform spirit_private.learn(new.user_id,'jiuweihu','tomato','focus:'||new.id,null,5);
   return new;
 end if;
 animal:=case new.source when 'chinese' then 'qinglong' when 'calc' then 'suanni'
   when 'english' then 'unicorn' when 'math' then 'xuanwu' end;
 amount:=new.coins_earned*case new.source when 'calc' then 0.2 when 'math' then 5.0 else 1.0 end;
 k:='practice:'||new.source||':'||new.ref_id;
 perform spirit_private.learn(new.user_id,animal,'practice',k,new.source,amount);
 perform spirit_private.learn(new.user_id,'baize','practice','share:'||k,new.source,amount/4);
 return new;
end $$;
create trigger spirit_practice_growth after insert on public.star_sessions for each row
 when (new.entry_kind='practice' and new.ref_id is not null and new.coins_earned>=0)
 execute function spirit_private.practice_growth();
create trigger spirit_focus_growth after update of finished_at on spirit_private.focus_receipts for each row
 when (old.finished_at is null and new.finished_at is not null)
 execute function spirit_private.practice_growth();

revoke all on function spirit_private.practice_growth(),spirit_private.floor_exp(int),spirit_private.care(uuid),
 spirit_private.learn(uuid,text,text,text,text,numeric) from public,anon,authenticated;

-- Legacy food lots keep their paid prices and inventory. No clothing has been sold.
do $$ begin
 if exists(select from spirit_private.inventory i join spirit_private.shop_products p using(sku)
   where i.qty>0 and p.slot is not null) then raise exception 'reconcile_clothing_refunds_first'; end if;
end $$;
update spirit_private.shop_products set active=false,version=version+1 where slot is not null;
alter table spirit_private.shop_products add column nutrition int;
update spirit_private.shop_products p set title=f.title,price=f.price,nutrition=f.nutrition,version=p.version+1
from (values ('apple','普通苹果',0,10),('berry','仙桃',10,20),('cake','百花蜜',30,60),
 ('rainbow','灵果',20,40),('feast','灵宠盛宴',60,20)) as f(sku,title,price,nutrition) where f.sku=p.sku;
insert into spirit_private.shop_products(sku,title,price,nutrition) values
 ('lotus','天山雪莲',50,100),('banquet','蟠桃盛宴',150,50);

-- Reuse the four saved slots so historic portraits remain renderable.
insert into spirit_private.shop_products(sku,title,price,slot,exclusive_pet)
select pet||'_'||suffix, names[pos], price, slot, pet from (values
 ('unicorn',array['星月魔法棒','梦幻水晶球','彩虹星环','星河魔法阵','星辰祝福']),
 ('qinglong',array['如意龙珠','神笔','山河画卷','祥云法阵','妙笔生花']),
 ('xuanwu',array['玄冰灵珠','乾坤罗盘','星辰轨道','八卦玄阵','玄武守护']),
 ('suanni',array['赤焰灵珠','烈日金轮','流火星雨','赤焰法阵','烈焰咆哮']),
 ('jiuweihu',array['月光铃','时光沙漏','落樱飞舞','月华仙境','时光凝结']),
 ('baize',array['灵玉','智慧天书','万象星图','天机法阵','万物通明']),
 ('pixiu',array['如意金珠','聚宝葫芦','七星宝石','金光宝阵','点石成金'])
) as pets(pet,names) cross join (values (1,'gem',500,'head'),(2,'treasure',800,'head'),
 (3,'aura',1500,'back'),(4,'circle',2000,'neck'),(5,'skill',3000,'effect')) as items(pos,suffix,price,slot);

create or replace function spirit_private.can_buy(o uuid,item text) returns boolean language sql stable set search_path='' as $$
 select exists(select from spirit_private.shop_products s join spirit_private.profiles p
 on p.user_id=o and p.pet=s.exclusive_pet where s.sku=item and s.active
 and (s.slot<>'effect' or (p.xp/100-p.lost>=4 and p.rounds>=30)))
$$;


create or replace function public.earn_practice_elements(p_operation text,p_source text,p_amount int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  ref uuid;
  expected integer;
  prior integer;
begin
  if owner_id is null or p_operation is null or length(p_operation) not between 1 and 256
     or p_source is null or p_source not in ('english','math') or p_amount is null or p_amount<1 then
    raise exception 'invalid_practice';
  end if;
  ref := md5(owner_id::text||':'||p_source||':'||p_operation)::uuid;
  if p_source='english' then
    if p_operation !~ '^(weekly|adaptive|immersive|review):.+:[0-9]+$' or p_amount>2 then
      raise exception 'invalid_english_award';
    end if;
  else
    if p_operation ~ '^math:attempt:[a-f0-9-]{36}$' then
      select 1 into expected from public.math_practice_attempts
        where id=split_part(p_operation,':',3)::uuid and user_id=owner_id and paper_id is null
          and status='completed' and correct and record_origin='native';
    elsif p_operation ~ '^math:paper:[a-f0-9-]{36}$' then
      select n + case when n=total then round(n*0.2)::integer else 0 end into expected
      from (
        select count(*) filter(where (p.answers->(item->>'problemId')->>'correct')='true')::int as n,
               count(*)::int as total
          from public.math_quiz_papers p cross join lateral jsonb_array_elements(p.problems) as problem(item)
          where p.user_id=owner_id and p.id=split_part(p_operation,':',3)::uuid and p.completed_at is not null
      ) saved;
    end if;
    if expected is distinct from p_amount then raise exception 'invalid_math_award'; end if;
  end if;
  if p_source='english' then
    perform set_config('rosie.english_round',split_part(p_operation,':',1)||':'||split_part(p_operation,':',2),true);
  end if;
  insert into public.star_sessions(user_id,date,source,coins_earned,ref_id,entry_kind)
    values(owner_id,to_char(now() at time zone 'Asia/Shanghai','YYYY-MM-DD'),p_source,p_amount,ref,'practice')
    on conflict(user_id,source,ref_id) where ref_id is not null do nothing;
  if found then return true; end if;
  select coins_earned into prior from public.star_sessions where user_id=owner_id and source=p_source
    and ref_id=ref and entry_kind='practice';
  if prior is distinct from p_amount then raise sqlstate 'PT409' using message='operation_conflict'; end if;
  return false;
end
$$;

create or replace function public.rosie_shop_state(p_owner uuid,p_before bigint default null,p_filter text default null,p_lookup uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 with stamp as (select (now() at time zone 'Asia/Shanghai')::date as today)
 select jsonb_build_object('day',today,'revision',coalesce(a.revision,0),'balance',coalesce(a.balance,0),
   'earned',coalesce(a.earned,0),'spent',coalesce(a.spent,0),'rules',spirit_private.shop_rules(p_owner),
   'weekly',spirit_private.shop_week_spent(p_owner,today),'rateVersion',2,
   'claimed',exists(select 1 from spirit_private.shop_orders where user_id=p_owner and kind='claim' and day=today),
   'products',(select jsonb_agg(to_jsonb(p) order by p.price) from spirit_private.shop_products p where p.slot is null),
   'clothes',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('unlocked',spirit_private.can_buy(p_owner,p.sku))
     order by p.price,p.sku) from spirit_private.shop_products p where p.slot is not null and p.active),
   'owned',coalesce((select jsonb_agg(i.sku) from spirit_private.inventory i join spirit_private.shop_products p using(sku)
     where i.user_id=p_owner and i.qty>0 and p.slot is not null),'[]'),
   'stock',coalesce((select jsonb_object_agg(sku,qty) from spirit_private.inventory join spirit_private.shop_products using(sku) where user_id=p_owner and slot is null),'{}'),
   'lookup',(select receipt from spirit_private.coin_transactions where user_id=p_owner and operation_id=p_lookup),
   'history',coalesce((select jsonb_agg(h.entry order by h.revision desc) from (
     select t.revision,t.receipt || jsonb_build_object('refundable',
       coalesce(l.kind='buy' and l.refunded_at is null and l.quantity=l.remaining,false)) as entry
     from spirit_private.coin_transactions t left join spirit_private.shop_orders l
       on l.user_id=t.user_id and l.id=t.operation_id
     where t.user_id=p_owner and (p_before is null or t.revision<p_before)
       and (p_filter is null or t.receipt->>'kind'=p_filter)
     order by t.revision desc limit 25
   ) h),'[]'))
 from stamp left join spirit_private.coin_accounts a on a.user_id=p_owner
$$;

create or replace function public.change_rosie_shop(p_owner uuid,p_operation uuid,p_action jsonb,p_parent boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 k text:=p_action->>'kind';
 item text:=p_action->>'sku';
 n int:=(p_action->>'quantity')::int;
 animal text:=p_action->>'pet';
 recipients text[]:='{}';
 amounts jsonb:=p_action->'amounts';
 s int:=(amounts->>'star')::int;
 m int:=(amounts->>'moon')::int;
 u int:=(amounts->>'sun')::int;
 c int:=(amounts->>'cloud')::int;
 policy_data jsonb;
 wallet_data jsonb;
 original jsonb;
 rule_name text;
 d date;
 a spirit_private.coin_accounts;
 prior spirit_private.coin_transactions;
 product spirit_private.shop_products;
 lot spirit_private.shop_orders;
 lot_key uuid;
 title_text text;
 change_coins bigint:=0;
 change_qty int:=0;
 left_qty int;
 proof jsonb;
begin
 perform spirit_private.lock_account(p_owner,p_operation);
 select * into prior from spirit_private.coin_transactions where user_id=p_owner and operation_id=p_operation;
 if found then
   if prior.action is distinct from p_action then raise exception 'operation_conflict'; end if;
   return prior.receipt;
 end if;
 d:=(clock_timestamp() at time zone 'Asia/Shanghai')::date;
 insert into spirit_private.coin_accounts(user_id) values(p_owner) on conflict do nothing;
 select * into strict a from spirit_private.coin_accounts where user_id=p_owner for update;
 if a.revision is distinct from (p_action->>'revision')::bigint or d::text is distinct from p_action->>'day'
   then raise exception 'stale_quote'; end if;
 perform spirit_private.care(p_owner);
 policy_data:=spirit_private.shop_rules(p_owner);
 if k in ('settings','grant','refund') then
   if p_parent is not true then raise exception 'require_parent'; end if;
   if nullif(btrim(p_action->>'reason'),'') is null or length(p_action->>'reason')>120 then raise exception 'reason_required'; end if;
 end if;
 if k='exchange' then
   if (p_action->>'rateVersion')::int is distinct from 2 or s%5<>0 then raise exception 'stale_quote'; end if;
   if s is null or m is null or u is null or c is null or least(s,m,u,c)<0
       or greatest(s,m,u,c) not between 1 and 1000000 then raise exception 'invalid_amount'; end if;
   if not (policy_data->>'exchange')::boolean or (s>0 and not (policy_data->>'star')::boolean)
    or (m>0 and not (policy_data->>'moon')::boolean) or (u>0 and not (policy_data->>'sun')::boolean)
    or (c>0 and not (policy_data->>'cloud')::boolean) then raise exception 'exchange_closed'; end if;
   perform spirit_private.require_funds(p_owner,s,m,u,c);
   wallet_data:=spirit_private.wallet(p_owner);
   original:=jsonb_build_object(
     'star',greatest(0,coalesce((wallet_data#>>'{earned,calc}')::bigint,0)-(wallet_data#>>'{spent,yellow}')::bigint),
     'moon',greatest(0,coalesce((wallet_data#>>'{earned,english}')::bigint,0)-(wallet_data#>>'{spent,red}')::bigint),
     'sun',greatest(0,coalesce((wallet_data#>>'{earned,math}')::bigint,0)-(wallet_data#>>'{spent,blue}')::bigint),
     'cloud',greatest(0,coalesce((wallet_data#>>'{earned,chinese}')::bigint,0)-(wallet_data#>>'{spent,cloud}')::bigint));
   if original is distinct from p_action->'expected' then raise exception 'stale_quote'; end if;
   change_coins:=s/5+m+5*u+c;
   insert into public.reward_transactions(user_id,operation_id,kind,star,moon,sun,cloud)
      values(p_owner,p_operation,'exchange',s,m,u,c);
 elsif k='settings' then
   policy_data:=jsonb_build_object('holiday',policy_data->'holiday') || (p_action->'rules');
   foreach rule_name in array array['exchange','shopping','clothes','apple','star','moon','sun','cloud','holiday'] loop
     if jsonb_typeof(policy_data->rule_name) is distinct from 'boolean' then raise exception 'invalid_rules'; end if;
   end loop;
   foreach rule_name in array array['weekLimit','threshold','goal'] loop
     if not (policy_data ? rule_name) or (policy_data->rule_name <> 'null'::jsonb and
       (jsonb_typeof(policy_data->rule_name)<>'number' or (policy_data->>rule_name)::int not between 1 and 1000000))
       then raise exception 'invalid_rules'; end if;
   end loop;
   insert into spirit_private.shop_settings(user_id,rules) values(p_owner,policy_data)
    on conflict(user_id) do update set rules=excluded.rules;
 elsif k='refund' then
   select * into lot from spirit_private.shop_orders where user_id=p_owner and id=(p_action->>'orderId')::uuid for update;
   if not found or lot.kind<>'buy' or lot.refunded_at is not null or lot.remaining<>lot.quantity then
     raise exception 'not_refundable'; end if;
   lot_key:=lot.id;
   item:=lot.sku;
   title_text:=lot.title;
   change_coins:=lot.paid;
   change_qty:=-lot.quantity;
   update spirit_private.shop_orders set remaining=0,refunded_at=clock_timestamp() where user_id=p_owner and id=lot_key;
 elsif k in ('buy','claim','grant','eat') then
   select * into product from spirit_private.shop_products where sku=item for share;
   if not found then raise exception 'invalid_food'; end if;
   if product.slot is not null then
     if k<>'buy' or n is distinct from 1 then raise exception 'invalid_cosmetic'; end if;
     if not (policy_data->>'clothes')::boolean then raise exception 'shop_closed'; end if;
     if not spirit_private.can_buy(p_owner,item) then raise exception 'locked_cosmetic'; end if;
     if exists(select from spirit_private.inventory where user_id=p_owner and sku=item and qty>0) then
       raise exception 'already_owned'; end if;
   end if;
   title_text:=product.title;
   if k='eat' then
     if item in ('feast','banquet') then
       select array_agg(pet order by pet) into recipients from spirit_private.profiles where user_id=p_owner;
     else
       select array_agg(pet) into recipients from spirit_private.profiles where user_id=p_owner and pet=animal;
     end if;
     if coalesce(cardinality(recipients),0)=0 then raise exception 'not_adopted'; end if;
     update spirit_private.profiles set satiety=least(100,satiety+product.nutrition)
       where user_id=p_owner and pet=any(recipients) and satiety<100;
     if not found then raise exception 'already_full'; end if;
     select id into lot_key from spirit_private.shop_orders where user_id=p_owner and sku=item and remaining>0
       order by created_at,id limit 1 for update;
     if lot_key is null then raise exception 'no_stock'; end if;
     update spirit_private.shop_orders set remaining=remaining-1 where user_id=p_owner and id=lot_key;
     change_qty:=-1;
   else
     if k='claim' then
       if item<>'apple' or not product.active or not (policy_data->>'apple')::boolean then raise exception 'claim_closed'; end if;
       if exists(select from spirit_private.shop_orders where user_id=p_owner and kind='claim' and day=d)
         then raise exception 'claimed'; end if;
       n:=1;
     elsif k='buy' then
       if not product.active or not (policy_data->>'shopping')::boolean or product.price<=0 then raise exception 'shop_closed'; end if;
       if (p_action->>'version')::int is distinct from product.version or (p_action->>'price')::int is distinct from product.price
          then raise exception 'stale_quote'; end if;
     end if;
     if n is null or n not between 1 and 99 then raise exception 'invalid_amount'; end if;
     if k='buy' then
       change_coins:=-product.price*n;
       if a.balance+change_coins<0 then raise exception 'no_coins'; end if;
       if spirit_private.shop_week_spent(p_owner,d)-change_coins>(policy_data->>'weekLimit')::bigint then raise exception 'week_limit'; end if;
       if -change_coins>=(policy_data->>'threshold')::bigint and p_parent is not true then raise exception 'require_parent'; end if;
     end if;
     lot_key:=p_operation;
     change_qty:=n;
     insert into spirit_private.shop_orders(user_id,id,sku,title,kind,paid,quantity,remaining,day)
       values(p_owner,lot_key,item,title_text,k,-change_coins,n,n,d);
   end if;
 else raise exception 'invalid_action';
 end if;
 if change_qty<>0 then
   insert into spirit_private.inventory(user_id,sku,qty) values(p_owner,item,0) on conflict do nothing;
   update spirit_private.inventory set qty=qty+change_qty where user_id=p_owner and sku=item and qty+change_qty>=0
    returning qty into left_qty;
   if not found then raise exception 'no_stock'; end if;
   insert into spirit_private.item_events(user_id,operation_id,lot_id,sku,delta,pets)
     values(p_owner,p_operation,lot_key,item,change_qty,recipients);
 end if;
 update spirit_private.coin_accounts set balance=balance+change_coins, revision=revision+1,
   earned=earned+case when k='exchange' then change_coins else 0 end,
   spent=spent-case when k in ('buy','refund') then change_coins else 0 end where user_id=p_owner;
 proof:=jsonb_build_object('id',p_operation,'kind',k,'at',clock_timestamp(),'revision',a.revision+1,
   'before',a.balance,'after',a.balance+change_coins,'delta',change_coins,'sku',item,'title',title_text,
   'quantity',change_qty,'stock',left_qty,'original',original,'pets',recipients,'amounts',amounts,'orderId',lot_key,
   'reason',p_action->>'reason','rules',p_action->'rules','approved',p_parent);
 insert into spirit_private.coin_transactions(user_id,operation_id,revision,action,receipt)
   values(p_owner,p_operation,a.revision+1,p_action,proof);
 return proof;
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
begin
  perform spirit_private.lock_account(p_owner,p_operation);
  perform spirit_private.care(p_owner);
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
  elsif verb='guardian' then
    if (p_action->>'active')::boolean then
      if profile.xp<700 or profile.lost>0 then raise exception 'locked_guardian'; end if;
      update spirit_private.profiles set guardian=false where user_id=p_owner and guardian;
      update spirit_private.profiles set guardian=true where user_id=p_owner and pet=animal;
    else
      update spirit_private.profiles set guardian=false where user_id=p_owner and pet=animal;
    end if;
  elsif verb='dress' then
    if jsonb_typeof(p_action->'outfit') is distinct from 'object' or exists(
      select from jsonb_each_text(p_action->'outfit') e where not exists(
       select from spirit_private.inventory i join spirit_private.shop_products p using(sku)
       where i.user_id=p_owner and i.sku=e.value and p.slot=e.key and i.qty>0 and p.active
         and (p.exclusive_pet is null or p.exclusive_pet=animal))
    ) then raise exception 'invalid_outfit'; end if;
    if (p_action->'outfit') ? 'back' and (p_action->'outfit') ? 'neck' then raise exception 'invalid_outfit'; end if;
    update spirit_private.shop_orders set remaining=0 where user_id=p_owner and remaining>0
      and sku in (select value from jsonb_each_text(p_action->'outfit'));
    update spirit_private.profiles set outfit=p_action->'outfit' where user_id=p_owner and pet=animal;
  elsif verb='photo' then
    perform spirit_private.remember(p_owner,case when (p_action->>'group')::boolean then null else animal end,
      'photo:'||p_operation,'photo',coalesce(nullif(btrim(p_action->>'title'),''),'伙伴留影'),
      coalesce(p_action->>'note',''),jsonb_build_object('pose',p_action->>'pose'));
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
    if shape is not null and shape not between 1 and 1+profile.xp/100-profile.lost then raise exception 'locked_shape'; end if;
    update spirit_private.profiles set stage=shape where user_id=p_owner and pet=animal;
  else
    raise exception 'invalid_pet_action';
  end if;
  insert into spirit_private.actions(user_id,operation_id,action) values(p_owner,p_operation,p_action);
  return public.spirit_pet_state(p_owner);
end
$$;

create or replace function public.spirit_pet_state(p_owner uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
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
    'energy',(array[100,100,85,65,45,25,10])[1+idle],'stage',case when stage is not null then least(stage,1+xp/100-lost) end,'adoptedAt',adopted_at,'bells',bells))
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
end $$;

create or replace function spirit_private.record_evolution() returns trigger language plpgsql set search_path='' as $$
declare
 x int;
 y int;
 why text;
 details jsonb;
begin
 if tg_table_name='reward_transactions' then
   x:=new.xp_before; y:=new.xp_after; why:='feed';
   details:=jsonb_build_object('star',new.star,'moon',new.moon,'sun',new.sun,'cloud',new.cloud);
 else
   x:=new.before_xp; y:=new.after_xp; why:=new.reason;
   details:=jsonb_build_object('gain',new.actual_gain,'tomato',new.tomatoes,'subject',new.subject);
 end if;
 if y/100<=x/100 then return new; end if;
 details:=details||jsonb_build_object('id',new.id,'pet',new.pet,'before',x,'after',y,'reason',why);
 update spirit_private.memories set extra=extra||jsonb_build_object('evolution',details)
 where why<>'restore' and user_id=new.user_id and event_key in (
   select 'level:'||new.pet||':'||n from generate_series(x/100+2,y/100+1) n
 );
 insert into spirit_private.celebration_receipts(user_id,event_key,pet,payload,shown_at)
 values(new.user_id,'level:'||new.id,new.pet,details,
   case when not (spirit_private.preferences(new.user_id)->>'evolution')::boolean then now() end)
 on conflict do nothing;
 return new;
end $$;

create or replace function spirit_private.milestones() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='profiles' then
   if tg_op='INSERT' then
     perform spirit_private.remember(new.user_id,new.pet,'adopt:'||new.pet,'growth','我们第一次见面','','{}',1,new.adopted_at);
   else
     if new.xp>old.xp then
       perform spirit_private.level_cards(new.user_id,new.pet,old.xp,new.xp,clock_timestamp());
     end if;
     if cardinality(new.bells)=4 and cardinality(old.bells)<4 then
       perform spirit_private.remember(new.user_id,new.pet,'bells','badge','集齐四枚星铃');
     end if;
     if new.guardian and not old.guardian then
       perform spirit_private.remember(new.user_id,new.pet,'guardian:'||new.pet,'badge','第一次守护生命树');
     end if;
     if old.outfit<>new.outfit and new.outfit<>'{}'::jsonb then
       perform spirit_private.remember(new.user_id,new.pet,'dress:'||new.pet,'badge','第一次装备灵宝');
     end if;
   end if;
 elsif tg_table_name='growth_events' then
   if new.reason in ('challenge','master','tomato') then
     perform spirit_private.remember(new.user_id,new.pet,'first:'||new.reason,'badge',
       case new.reason when 'challenge' then '完成首次每日挑战' when 'master' then '收获第一颗知识宝石' else '第一份专注番茄' end);
   end if;
 elsif tg_table_name='item_events' then
   if new.sku in ('feast','banquet') and new.delta<0 and cardinality(new.pets)>0 then
     perform spirit_private.remember(new.user_id,null,'feast:'||new.operation_id,'photo','伙伴聚餐');
   end if;
 end if;
 return new;
end $$;

-- A saved attempt without a star receipt can renew energy, never mint EXP.
-- Calc and Chinese save the receipt before the reward in the same transaction.
create function spirit_private.practice_presence() returns trigger language plpgsql security definer set search_path='' as $$
declare
 sub text;
 animal text;
 ref uuid;
 today date:=(now() at time zone 'Asia/Shanghai')::date;
begin
 case tg_table_name
 when 'calc_sessions' then sub:='calc'; animal:='suanni'; ref:=new.id;
 when 'chinese_practice_receipts' then sub:='chinese'; animal:='qinglong'; ref:=new.operation_id;
 when 'math_practice_attempts' then sub:='math'; animal:='xuanwu';
   if tg_op='UPDATE' and old.status='completed' then return new; end if;
 when 'practice_receipts' then sub:='english'; animal:='unicorn';
 end case;
 if ref is not null then
   if not exists(select from public.star_sessions where user_id=new.user_id and source=sub and ref_id=ref) then
     perform spirit_private.learn(new.user_id,animal,'practice','zero:'||sub||':'||ref,sub,0);
     perform spirit_private.learn(new.user_id,'baize','practice','share:zero:'||sub||':'||ref,sub,0);
   end if;
 else
   perform spirit_private.care(new.user_id);
   foreach animal in array array[animal,'baize'::text] loop
     insert into spirit_private.profiles(user_id,pet,companion)
     values(new.user_id,animal,not exists(select from spirit_private.profiles where user_id=new.user_id and companion))
     on conflict(user_id,pet) do nothing;
     update spirit_private.profiles set idle=0,practiced=today,
       lost=case when recovery=1 then greatest(0,lost-1) else lost end,
       recovery=case when lost>0 and recovery=0 then 1 else 0 end
     where user_id=new.user_id and pet=animal and practiced is distinct from today;
   end loop;
 end if;
 return new;
end $$;
revoke all on function spirit_private.practice_presence() from public,anon,authenticated;
create constraint trigger spirit_calc_presence after insert on public.calc_sessions
 deferrable initially deferred for each row when(new.finished_at is not null and new.count>0)
 execute function spirit_private.practice_presence();
create constraint trigger spirit_chinese_presence after insert on public.chinese_practice_receipts
 deferrable initially deferred for each row when(new.reward_source='chinese')
 execute function spirit_private.practice_presence();
create trigger spirit_math_presence after insert or update of status on public.math_practice_attempts
 for each row when(new.status='completed' and new.record_origin='native' and new.answered_at is not null
 and new.correct=false and new.answer_snapshot is not null and (new.answer_snapshot->>'reason') is distinct from 'dont_know')
 execute function spirit_private.practice_presence();
create trigger spirit_english_presence after insert on vocabulary_private.practice_receipts
 for each row when(new.correct=false and new.answered_at is not null and new.skill in ('meaning','spelling'))
 execute function spirit_private.practice_presence();
