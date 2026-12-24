-- Four-element debits participate in the same account lock as vouchers and growth.
alter table public.reward_transactions drop constraint reward_transactions_kind_check,
 add constraint reward_transactions_kind_check check(kind in ('spend','voucher','feed','exchange'));
create or replace function spirit_private.wallet(owner_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'earned', coalesce((select jsonb_object_agg(source, total) from (
      select source, sum(coins_earned) total from public.star_sessions
        where user_id=owner_id group by source
    ) e), '{}'::jsonb),
    'spent', (select jsonb_build_object(
      'yellow',coalesce(sum(s),0), 'red',coalesce(sum(m),0),
      'blue',coalesce(sum(u),0), 'cloud',coalesce(sum(c),0)
    ) from (
      select price_yellow s, price_red m, price_blue u, price_cloud c
        from public.calc_vouchers where user_id=owner_id and free is not true
      union all
      select star,moon,sun,cloud from public.reward_transactions
        where user_id=owner_id and kind in ('spend','feed','exchange')
    ) costs)
  )
$$;

create table spirit_private.coin_accounts (
 user_id uuid primary key references auth.users on delete cascade,
 balance bigint not null default 0 check(balance>=0),
 earned bigint not null default 0, spent bigint not null default 0 check(spent>=0),
 revision bigint not null default 0, check(balance=earned-spent)
);
create table spirit_private.shop_products (
 sku text primary key, title text not null, price int not null check(price>=0),
 active boolean not null default true, version int not null default 1
);
insert into spirit_private.shop_products(sku,title,price) values
 ('apple','普通苹果',0),('berry','甜甜草莓',2),('cake','奶油蛋糕',5),
 ('rainbow','彩虹水果',10),('feast','七宠大餐',20);

create table spirit_private.shop_settings (
 user_id uuid primary key references auth.users on delete cascade,
 rules jsonb not null
);
-- Each acquisition is a lot. Feeding consumes the oldest lot first. Only untouched
-- paid lots can be reversed. Free and parent-issued lots never count as purchases.
create table spirit_private.shop_orders (
 user_id uuid not null references auth.users on delete cascade, id uuid not null,
 sku text not null references spirit_private.shop_products, title text not null,
 kind text not null check(kind in ('buy','claim','grant')), paid int not null check(paid>=0),
 quantity int not null check(quantity>0), remaining int not null check(remaining between 0 and quantity),
 day date not null, created_at timestamptz not null default clock_timestamp(), refunded_at timestamptz,
 primary key(user_id,id)
);
create unique index daily_apple on spirit_private.shop_orders(user_id,day) where kind='claim';
create index shop_week on spirit_private.shop_orders(user_id,day) where kind='buy';
create index food_fifo on spirit_private.shop_orders(user_id,sku,created_at) where remaining>0;
create table spirit_private.inventory (
 user_id uuid not null references auth.users on delete cascade,
 sku text not null references spirit_private.shop_products, qty int not null check(qty>=0),
 primary key(user_id,sku)
);
create table spirit_private.item_events (
 user_id uuid not null references auth.users on delete cascade, operation_id uuid not null,
 lot_id uuid not null, sku text not null, delta int not null check(delta<>0),
 pets text[] not null, created_at timestamptz not null default clock_timestamp(),
 primary key(user_id,operation_id),
 foreign key(user_id,lot_id) references spirit_private.shop_orders(user_id,id) on delete cascade
);
create table spirit_private.coin_transactions (
 user_id uuid not null references auth.users on delete cascade, operation_id uuid not null,
 revision bigint not null, action jsonb not null, receipt jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(user_id,operation_id), unique(user_id,revision)
);
alter table spirit_private.coin_accounts enable row level security;
alter table spirit_private.shop_products enable row level security;
alter table spirit_private.shop_settings enable row level security;
alter table spirit_private.shop_orders enable row level security;
alter table spirit_private.inventory enable row level security;
alter table spirit_private.item_events enable row level security;
alter table spirit_private.coin_transactions enable row level security;
revoke all on spirit_private.coin_accounts, spirit_private.shop_products, spirit_private.shop_settings,
 spirit_private.shop_orders, spirit_private.inventory, spirit_private.item_events,
 spirit_private.coin_transactions from public,anon,authenticated;

create function spirit_private.shop_rules(o uuid) returns jsonb language sql stable set search_path='' as $$
 select coalesce((select rules from spirit_private.shop_settings where user_id=o),
 '{"exchange":true,"shopping":true,"apple":true,"star":true,"moon":true,"sun":true,"cloud":true,"weekLimit":50,"threshold":20,"goal":null}'::jsonb)
$$;
create function spirit_private.shop_week_spent(o uuid,d date) returns bigint language sql stable set search_path='' as $$
 select coalesce(sum(paid),0) from spirit_private.shop_orders where user_id=o and kind='buy'
 and refunded_at is null and day between d-extract(isodow from d)::int+1 and d
$$;
create function public.rosie_shop_state(p_owner uuid,p_before bigint default null,p_filter text default null,p_lookup uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 with stamp as (select (now() at time zone 'Asia/Shanghai')::date as today)
 select jsonb_build_object('day',today,'revision',coalesce(a.revision,0),'balance',coalesce(a.balance,0),
   'earned',coalesce(a.earned,0),'spent',coalesce(a.spent,0),'rules',spirit_private.shop_rules(p_owner),
   'weekly',spirit_private.shop_week_spent(p_owner,today),'rateVersion',1,
   'claimed',exists(select 1 from spirit_private.shop_orders where user_id=p_owner and kind='claim' and day=today),
   'products',(select jsonb_agg(to_jsonb(p) order by p.price) from spirit_private.shop_products p),
   'stock',coalesce((select jsonb_object_agg(sku,qty) from spirit_private.inventory where user_id=p_owner),'{}'),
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

create function public.change_rosie_shop(p_owner uuid,p_operation uuid,p_action jsonb,p_parent boolean)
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
   foreach rule_name in array array['exchange','shopping','apple','star','moon','sun','cloud'] loop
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
