-- Permanent cosmetics share the existing coin ledger. A worn order is no longer
-- refundable, but its inventory count stays at one, even when shared by pets.
alter table spirit_private.shop_products
 add column slot text check(slot in ('head','neck','back','effect')),
 add column exclusive_pet text;
insert into spirit_private.shop_products(sku,title,price,slot,exclusive_pet) values
 ('ribbon','蝴蝶结',10,'head',null),('cap','小黄帽',15,'head',null),
 ('wizard','魔法帽',30,'head',null),('crown','小皇冠',50,'head',null),
 ('scarf','红围巾',20,'neck',null),('bow','蓝领结',15,'neck',null),('star_chain','星星项链',30,'neck',null),
 ('satchel','小书包',30,'back',null),('wings','小翅膀',50,'back',null),
 ('hearts','爱心环绕',20,'effect',null),('sparkle','星光闪烁',30,'effect',null),('trail','彩虹足迹',50,'effect',null),
 ('halo','智慧光环',30,'effect','baize'),('cape','火焰披风',30,'back','suanni');

alter table spirit_private.profiles
 add column outfit jsonb not null default '{}' check(jsonb_typeof(outfit)='object'),
 add column guardian boolean not null default false check(not guardian or xp=700);
create unique index one_tree_guardian on spirit_private.profiles(user_id) where guardian;

create table spirit_private.memories (
 user_id uuid not null references auth.users on delete cascade,
 id uuid not null default gen_random_uuid(),
 event_key text not null, kind text not null, title text not null,
 note text not null default '', favorite boolean not null default false,
 cast_list jsonb not null, extra jsonb not null default '{}',
 created_at timestamptz not null default clock_timestamp(),
 primary key(user_id,id), unique(user_id,event_key)
);
create index memories_time on spirit_private.memories(user_id,created_at desc,id desc);
create table spirit_private.teaching (
 user_id uuid not null, pet text not null, id uuid not null default gen_random_uuid(),
 subject text not null check(subject in ('calc','math','english','chinese')),
 mode text not null check(mode in ('guide','correct','explain')),
 deck jsonb not null check(jsonb_array_length(deck) between 1 and 3),
 position int not null default 0, work jsonb not null default '[]',
 created_at timestamptz not null default clock_timestamp(), finished_at timestamptz,
 primary key(user_id,id),foreign key(user_id,pet) references spirit_private.profiles on delete cascade
);
alter table spirit_private.memories enable row level security;
alter table spirit_private.teaching enable row level security;
revoke all on spirit_private.memories,spirit_private.teaching from public,anon,authenticated;

create function spirit_private.remember(o uuid, animal text, event_id text, category text,
 caption text, memo text default '', details jsonb default '{}', level_no int default null,
 moment timestamptz default clock_timestamp()) returns void language sql set search_path='' as $$
 insert into spirit_private.memories(user_id,event_key,kind,title,note,cast_list,extra,created_at)
 select o,event_id,category,caption,memo,jsonb_agg(jsonb_build_object(
  'id',pet,'nick',nick,'stage',coalesce(level_no,stage,xp/100+1),'level',coalesce(level_no,xp/100+1),
  'outfit',outfit,'version','2.1.0') order by adopted_at,pet),details,moment
 from spirit_private.profiles where user_id=o and (animal is null or pet=animal)
 having count(*)>0 on conflict(user_id,event_key) do nothing
$$;

-- Replay only recorded events. Do not synthesize dates, XP or purchases.
create function spirit_private.level_cards(o uuid, animal text, x int, y int, t timestamptz) returns void
language plpgsql set search_path='' as $$
declare n int;
begin
 for n in (x/100+2)..(y/100+1) loop
   perform spirit_private.remember(o,animal,'level:'||animal||':'||n,'growth',
    case when n=8 then '满级啦！Lv.8' else '长大啦！Lv.'||n end,'','{}',n,t);
 end loop;
end $$;
select spirit_private.remember(user_id,pet,'adopt:'||pet,'growth','我们第一次见面','','{}',1,adopted_at)
 from spirit_private.profiles;
select spirit_private.level_cards(user_id,pet,xp_before,xp_after,created_at)
 from public.reward_transactions where kind='feed';
select spirit_private.level_cards(user_id,pet,before_xp,after_xp,created_at) from spirit_private.growth_events;

create function spirit_private.milestones() returns trigger language plpgsql set search_path='' as $$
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
       perform spirit_private.remember(new.user_id,new.pet,'dress:'||new.pet,'badge','第一次换装');
     end if;
   end if;
 elsif tg_table_name='growth_events' then
   if new.reason in ('challenge','master','tomato') then
     perform spirit_private.remember(new.user_id,new.pet,'first:'||new.reason,'badge',
       case new.reason when 'challenge' then '完成首次每日挑战' when 'master' then '收获第一颗知识宝石' else '第一份专注番茄' end);
   end if;
 elsif tg_table_name='item_events' then
   if new.sku='feast' and new.delta<0 and cardinality(new.pets)>0 then
     perform spirit_private.remember(new.user_id,null,'feast:'||new.operation_id,'photo','伙伴聚餐');
   end if;
 end if;
 return new;
end $$;
create trigger profile_album after insert or update on spirit_private.profiles
 for each row execute function spirit_private.milestones();
create trigger growth_album after insert on spirit_private.growth_events
 for each row execute function spirit_private.milestones();
create trigger feast_album after insert on spirit_private.item_events
 for each row execute function spirit_private.milestones();

create function spirit_private.can_buy(o uuid, item text) returns boolean language sql stable set search_path='' as $$
 select case item
 when 'halo' then exists(select from spirit_private.profiles where user_id=o and pet='baize' and cardinality(bells)=4)
 when 'cape' then exists(select from spirit_private.profiles where user_id=o and pet='suanni' and xp>=300)
 else true end
$$;


create or replace function spirit_private.shop_rules(o uuid) returns jsonb language sql stable set search_path='' as $$
 select '{"clothes":true}'::jsonb || coalesce((select rules from spirit_private.shop_settings where user_id=o),
 '{"exchange":true,"shopping":true,"apple":true,"star":true,"moon":true,"sun":true,"cloud":true,"weekLimit":50,"threshold":20,"goal":null}'::jsonb)
$$;
create or replace function spirit_private.shop_week_spent(o uuid,d date) returns bigint language sql stable set search_path='' as $$
 select coalesce(sum(paid),0) from spirit_private.shop_orders where user_id=o and kind='buy'
 and refunded_at is null and day between d-extract(isodow from d)::int+1 and d
$$;
create or replace function public.rosie_shop_state(p_owner uuid,p_before bigint default null,p_filter text default null,p_lookup uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 with stamp as (select (now() at time zone 'Asia/Shanghai')::date as today)
 select jsonb_build_object('day',today,'revision',coalesce(a.revision,0),'balance',coalesce(a.balance,0),
   'earned',coalesce(a.earned,0),'spent',coalesce(a.spent,0),'rules',spirit_private.shop_rules(p_owner),
   'weekly',spirit_private.shop_week_spent(p_owner,today),'rateVersion',1,
   'claimed',exists(select 1 from spirit_private.shop_orders where user_id=p_owner and kind='claim' and day=today),
   'products',(select jsonb_agg(to_jsonb(p) order by p.price) from spirit_private.shop_products p where p.slot is null),
   'clothes',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('unlocked',spirit_private.can_buy(p_owner,p.sku))
     order by p.price,p.sku) from spirit_private.shop_products p where p.slot is not null),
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
 policy_data:=spirit_private.shop_rules(p_owner);
 if k in ('settings','grant','refund') then
   if p_parent is not true then raise exception 'require_parent'; end if;
   if nullif(btrim(p_action->>'reason'),'') is null or length(p_action->>'reason')>120 then raise exception 'reason_required'; end if;
 end if;
 if k='exchange' then
   if (p_action->>'rateVersion')::int is distinct from 1 then raise exception 'stale_quote'; end if;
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
   change_coins:=s+2*m+10*u+2*c;
   insert into public.reward_transactions(user_id,operation_id,kind,star,moon,sun,cloud)
      values(p_owner,p_operation,'exchange',s,m,u,c);
 elsif k='settings' then
   policy_data:=p_action->'rules';
   foreach rule_name in array array['exchange','shopping','clothes','apple','star','moon','sun','cloud'] loop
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
     if item='feast' then
       select array_agg(pet order by pet) into recipients from spirit_private.profiles where user_id=p_owner;
     else
       select array_agg(pet) into recipients from spirit_private.profiles where user_id=p_owner and pet=animal;
     end if;
     if coalesce(cardinality(recipients),0)=0 then raise exception 'not_adopted'; end if;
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
revoke all on function spirit_private.shop_rules(uuid),spirit_private.shop_week_spent(uuid,date),
 public.rosie_shop_state(uuid,bigint,text,uuid),public.change_rosie_shop(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.rosie_shop_state(uuid,bigint,text,uuid),public.change_rosie_shop(uuid,uuid,jsonb,boolean) to service_role;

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
  'guardian',(select pet from spirit_private.profiles where user_id=p_owner and guardian),
  'taught',(select count(*) from spirit_private.teaching where user_id=p_owner and finished_at is not null),
  'companion',(select pet from spirit_private.profiles where user_id=p_owner and companion),
  'unlocked',(select array_agg(distinct id order by id) from (
     select unnest(spirit_private.unlocked(p_owner)) as id
     union all select 'jiuweihu' where balance>0
     union all select pet from spirit_private.profiles where user_id=p_owner) known),
  'pets',coalesce((select jsonb_object_agg(pet,jsonb_build_object(
    'outfit',outfit,'nick',nick,'xp',xp,'stage',stage,'adoptedAt',adopted_at,'bells',bells))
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
  elsif verb='guardian' then
    if (p_action->>'active')::boolean then
      if profile.xp<700 then raise exception 'locked_guardian'; end if;
      update spirit_private.profiles set guardian=false where user_id=p_owner and guardian;
      update spirit_private.profiles set guardian=true where user_id=p_owner and pet=animal;
    else
      update spirit_private.profiles set guardian=false where user_id=p_owner and pet=animal;
    end if;
  elsif verb='dress' then
    if jsonb_typeof(p_action->'outfit') is distinct from 'object' or exists(
      select from jsonb_each_text(p_action->'outfit') e where not exists(
       select from spirit_private.inventory i join spirit_private.shop_products p using(sku)
       where i.user_id=p_owner and i.sku=e.value and p.slot=e.key and i.qty>0
         and (p.exclusive_pet is null or p.exclusive_pet=animal))
    ) then raise exception 'invalid_outfit'; end if;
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


-- Called by authenticated web handlers using a server-derived owner.
create function public.spirit_memories(p_owner uuid,p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 r spirit_private.memories;
begin
 if p_request ? 'favorite' then
   update spirit_private.memories set favorite=(p_request->>'favorite')::boolean
     where user_id=p_owner and id=(p_request->>'id')::uuid returning * into strict r;
   return jsonb_build_object('favorite',r.favorite);
 end if;
 if p_request ? 'before' then
   select * into strict r from spirit_private.memories where user_id=p_owner and id=(p_request->>'before')::uuid;
 end if;
 return coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc,m.id desc) from (
   select id,created_at,kind,title,note,cast_list,extra,favorite from spirit_private.memories
   where user_id=p_owner and (r.id is null or (created_at,id)<(r.created_at,r.id))
    and (not (p_request ? 'pet') or cast_list @> jsonb_build_array(jsonb_build_object('id',p_request->>'pet')))
    and (not (p_request ? 'kind') or kind=p_request->>'kind')
    and (not (p_request ? 'stars') or favorite)
    and (not (p_request ? 'date') or (created_at at time zone 'Asia/Shanghai')::date=(p_request->>'date')::date)
   order by created_at desc,id desc limit 24
 ) m),'[]'::jsonb);
end $$;

-- Teaching never calls observe, grow or settle_answers. Exclude pending tests
-- and unresolved mistakes before showing prompts, including guided hints.
create function public.spirit_teach(p_owner uuid,p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 sid uuid:=(p_request->>'id')::uuid;
 r spirit_private.teaching;
 question jsonb;
 submitted text:=btrim(p_request->>'answer');
 ok boolean;
 lesson jsonb;
 total int;
begin
 perform spirit_private.lock_account(p_owner,sid);
 if p_request ? 'deck' then
   select jsonb_agg(q order by n) into lesson from jsonb_array_elements(p_request->'deck') with ordinality as t(q,n)
    where q->>'subject'=p_request->>'subject' and not exists(
      select from spirit_private.mistake_progress m where m.user_id=p_owner and m.subject=q->>'subject'
       and m.target=q->>'key' and m.mastered is null)
    and not exists(select from spirit_private.daily_challenges d where d.user_id=p_owner and not d.finished
       and (d.mode<>'challenge' or d.day=(now() at time zone 'Asia/Shanghai')::date)
       and d.deck @> jsonb_build_array(jsonb_build_object('key',q->>'key','subject',q->>'subject')));
   if lesson is null then raise exception 'empty_deck'; end if;
   delete from spirit_private.teaching where user_id=p_owner and finished_at is null and created_at<now()-interval '1 day';
   insert into spirit_private.teaching(user_id,id,pet,subject,mode,deck)
     values(p_owner,sid,p_request->>'pet',p_request->>'subject',p_request->>'mode',lesson)
     on conflict(user_id,id) do nothing;
 end if;
 select * into strict r from spirit_private.teaching where user_id=p_owner and id=sid for update;
 total:=jsonb_array_length(r.deck);
 if p_request ? 'answer' and r.finished_at is null and (p_request->>'slot')::int=r.position then
   question:=r.deck->r.position;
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

   if ok then
     update spirit_private.teaching set position=r.position+1,
       work=r.work||jsonb_build_array(jsonb_build_object('prompt',question->>'prompt','label',question->>'label',
         'answer',question->>'answer','note',p_request->>'note','lines',p_request->'lines')),
       finished_at=case when r.position+1=total then clock_timestamp() end
       where user_id=p_owner and id=sid returning * into r;
     if r.finished_at is not null then
       perform spirit_private.remember(p_owner,r.pet,'lesson:'||sid,'teach',
         '今天我当小老师','',jsonb_build_object('subject',r.subject,'mode',r.mode,'work',r.work));
       select count(*) into total from spirit_private.teaching where user_id=p_owner and finished_at is not null;
       if total in (1,5,10,30,100) then
         perform spirit_private.remember(p_owner,r.pet,'teacher:'||total,'badge','小老师 · 完成 '||total||' 次教学');
       end if;
     end if;
   end if;
 end if;
 return jsonb_build_object('id',r.id,'position',r.position,'total',jsonb_array_length(r.deck),
   'finished',r.finished_at is not null,'ok',ok,'question',((r.deck->r.position)-'answer'-'key'));
end $$;
revoke all on function public.spirit_teach(uuid,jsonb),public.spirit_memories(uuid,jsonb),
 spirit_private.remember(uuid,text,text,text,text,text,jsonb,int,timestamptz),
 spirit_private.level_cards(uuid,text,int,int,timestamptz),spirit_private.milestones(),
 spirit_private.can_buy(uuid,text) from public,anon,authenticated;
grant execute on function public.spirit_teach(uuid,jsonb),public.spirit_memories(uuid,jsonb) to service_role;
