create or replace function private.get_inventory_cost_report()
returns table(
  product_id uuid, sku text, product_name text, stock_quantity integer,
  purchased_quantity bigint, weighted_average_cost_toman bigint,
  last_purchase_cost_toman bigint, last_purchase_at timestamptz,
  estimated_stock_value_toman bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or not private.can_manage_finance() then raise exception 'Finance permission required'; end if;
  return query
  select p.id,p.sku,p.name,p.stock_quantity,
    coalesce(costs.purchased_quantity,0)::bigint,
    costs.weighted_average_cost_toman,latest.unit_cost_toman,latest.received_at,
    case when costs.weighted_average_cost_toman is null then null
      else (p.stock_quantity::bigint*costs.weighted_average_cost_toman)::bigint end
  from public.products p
  left join lateral (
    select sum(im.quantity_delta)::bigint as purchased_quantity,
      round(sum(im.quantity_delta::numeric*poi.unit_cost_toman::numeric)
        / nullif(sum(im.quantity_delta),0))::bigint as weighted_average_cost_toman
    from public.inventory_movements im
    join public.purchase_order_items poi on poi.purchase_order_id=im.reference_id and poi.product_id=im.product_id
    where im.product_id=p.id and im.movement_type='purchase_receipt'
      and im.reference_type='purchase_order' and im.quantity_delta>0
  ) costs on true
  left join lateral (
    select poi.unit_cost_toman,im.created_at as received_at
    from public.inventory_movements im
    join public.purchase_order_items poi on poi.purchase_order_id=im.reference_id and poi.product_id=im.product_id
    where im.product_id=p.id and im.movement_type='purchase_receipt'
      and im.reference_type='purchase_order' and im.quantity_delta>0
    order by im.created_at desc limit 1
  ) latest on true
  where p.is_demo=false and p.status<>'archived'
  order by p.name;
end;
$function$;

create or replace function public.get_inventory_cost_report()
returns table(
  product_id uuid, sku text, product_name text, stock_quantity integer,
  purchased_quantity bigint, weighted_average_cost_toman bigint,
  last_purchase_cost_toman bigint, last_purchase_at timestamptz,
  estimated_stock_value_toman bigint
)
language sql
stable
set search_path = public, pg_temp
as $function$
  select * from private.get_inventory_cost_report();
$function$;

revoke all on function private.get_inventory_cost_report() from public, anon;
grant execute on function private.get_inventory_cost_report() to authenticated, service_role;
revoke all on function public.get_inventory_cost_report() from public, anon;
grant execute on function public.get_inventory_cost_report() to authenticated, service_role;
