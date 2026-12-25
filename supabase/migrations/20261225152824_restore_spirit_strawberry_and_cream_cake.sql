-- Keep berry = peach and cake = nectar. A historical order's frozen title
-- is the only evidence that the remaining units belong to an earlier item.
lock table spirit_private.coin_accounts, spirit_private.shop_orders,
  spirit_private.inventory, spirit_private.shop_products in share row exclusive mode;

insert into spirit_private.shop_products (sku,title,price,nutrition)
values ('strawberry','甜甜草莓',5,15), ('cream_cake','奶油蛋糕',15,25);

do $restore$
declare
  batch record;
  moved int;
begin
  for batch in
    select o.user_id, o.sku as old_sku, o.title, m.new_sku, sum(o.remaining)::int as qty
    from spirit_private.shop_orders o
    join (values ('berry','甜甜草莓','strawberry'), ('cake','奶油蛋糕','cream_cake'))
      as m(old_sku,title,new_sku) on o.sku=m.old_sku and o.title=m.title
    where o.remaining>0 and o.refunded_at is null
    group by o.user_id,o.sku,o.title,m.new_sku
  loop
    update spirit_private.inventory set qty=qty-batch.qty
      where user_id=batch.user_id and sku=batch.old_sku and qty>=batch.qty;
    if not found then raise exception 'food_stock_mismatch'; end if;

    insert into spirit_private.inventory(user_id,sku,qty)
      values(batch.user_id,batch.new_sku,batch.qty);
    update spirit_private.shop_orders set sku=batch.new_sku
      where user_id=batch.user_id and sku=batch.old_sku and title=batch.title
        and remaining>0 and refunded_at is null;
    select sum(remaining) into moved from spirit_private.shop_orders
      where user_id=batch.user_id and sku=batch.new_sku;
    if moved is distinct from batch.qty or exists (
      select from spirit_private.inventory i
      where i.user_id=batch.user_id and i.sku=batch.old_sku and i.qty<>(
        select coalesce(sum(o.remaining),0) from spirit_private.shop_orders o
        where o.user_id=i.user_id and o.sku=i.sku
      )
    ) then raise exception 'food_lot_mismatch'; end if;
    -- Invalidate quotes from before the split. Historical receipts stay immutable.
    update spirit_private.coin_accounts set revision=revision+1 where user_id=batch.user_id;
    if not found then raise exception 'missing_food_account'; end if;
  end loop;
end;
$restore$;

-- Older bundles index a closed map of seven illustrations. Give those callers
-- only compatible products, including while the new client is rolling out.
alter function public.rosie_shop_state(uuid,bigint,text,uuid) rename to rosie_shop_state_v3;
create function public.rosie_shop_state(p_owner uuid,p_before bigint default null,
  p_filter text default null,p_lookup uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  with state as materialized (
    select public.rosie_shop_state_v3(p_owner,p_before,p_filter,p_lookup) as payload
  )
  select payload || jsonb_build_object(
    'products',(select jsonb_agg(p order by ord)
      from jsonb_array_elements(payload->'products') with ordinality as items(p,ord)
      where p->>'sku' not in ('strawberry','cream_cake')),
    'stock',(payload->'stock') - 'strawberry' - 'cream_cake'
  ) from state
$$;
revoke all on function public.rosie_shop_state(uuid,bigint,text,uuid),
  public.rosie_shop_state_v3(uuid,bigint,text,uuid) from public, anon, authenticated;
grant execute on function public.rosie_shop_state(uuid,bigint,text,uuid),
  public.rosie_shop_state_v3(uuid,bigint,text,uuid) to service_role;
notify pgrst, 'reload schema';
