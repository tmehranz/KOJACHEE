-- Capture weighted-average purchase cost at the exact moment inventory is sold.
-- This preserves historical COGS when later purchases change the current average.
alter table public.order_items
  add column if not exists unit_cost_snapshot_toman bigint,
  add column if not exists cogs_recorded_at timestamptz;

alter table public.order_items
  add constraint order_items_unit_cost_snapshot_nonnegative
  check (unit_cost_snapshot_toman is null or unit_cost_snapshot_toman >= 0);

create or replace function private.capture_sale_cost_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_unit_cost bigint;
  v_updated integer;
begin
  if new.movement_type <> 'sale'
     or new.reference_type <> 'order'
     or new.reference_id is null
     or new.quantity_delta >= 0 then
    return new;
  end if;

  select round(
    sum(receipt.quantity_delta::numeric * poi.unit_cost_toman::numeric)
    / nullif(sum(receipt.quantity_delta), 0)
  )::bigint
  into v_unit_cost
  from public.inventory_movements receipt
  join public.purchase_order_items poi
    on poi.purchase_order_id = receipt.reference_id
   and poi.product_id = receipt.product_id
  where receipt.product_id = new.product_id
    and receipt.movement_type = 'purchase_receipt'
    and receipt.reference_type = 'purchase_order'
    and receipt.quantity_delta > 0
    and receipt.created_at <= new.created_at;

  update public.order_items
     set unit_cost_snapshot_toman = v_unit_cost,
         cogs_recorded_at = new.created_at
   where order_id = new.reference_id
     and product_id = new.product_id;

  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'Sale inventory movement has no matching order item';
  end if;
  return new;
end;
$function$;

drop trigger if exists capture_sale_cost_snapshot on public.inventory_movements;
create trigger capture_sale_cost_snapshot
before insert on public.inventory_movements
for each row execute function private.capture_sale_cost_snapshot();

create or replace function private.get_sales_profit_report()
returns table(
  order_id uuid,
  order_number bigint,
  order_date timestamptz,
  customer_name text,
  order_status text,
  payment_status text,
  item_count bigint,
  gross_revenue_toman bigint,
  cost_of_goods_toman bigint,
  gross_profit_toman bigint,
  cost_coverage_percent numeric,
  uncosted_line_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or not private.can_manage_finance() then
    raise exception 'Finance permission required';
  end if;
  return query
  select
    o.id,
    o.order_number,
    o.created_at,
    c.full_name,
    o.status,
    o.payment_status,
    count(oi.id)::bigint,
    coalesce(sum(oi.line_total_toman), 0)::bigint,
    case when count(*) filter (where oi.unit_cost_snapshot_toman is null) = 0
      then coalesce(sum(oi.quantity::bigint * oi.unit_cost_snapshot_toman), 0)::bigint
      else null end,
    case when count(*) filter (where oi.unit_cost_snapshot_toman is null) = 0
      then (coalesce(sum(oi.line_total_toman), 0)
        - coalesce(sum(oi.quantity::bigint * oi.unit_cost_snapshot_toman), 0))::bigint
      else null end,
    case when count(oi.id) = 0 then 100::numeric
      else round(
        (count(oi.id) - count(*) filter (where oi.unit_cost_snapshot_toman is null))::numeric
        * 100 / count(oi.id), 1
      ) end,
    count(*) filter (where oi.unit_cost_snapshot_toman is null)::bigint
  from public.orders o
  left join public.customers c on c.id = o.customer_id
  join public.order_items oi on oi.order_id = o.id
  where o.status = 'delivered'
  group by o.id, o.order_number, o.created_at, c.full_name, o.status, o.payment_status
  order by o.created_at desc
  limit 500;
end;
$function$;

create or replace function public.get_sales_profit_report()
returns table(
  order_id uuid,
  order_number bigint,
  order_date timestamptz,
  customer_name text,
  order_status text,
  payment_status text,
  item_count bigint,
  gross_revenue_toman bigint,
  cost_of_goods_toman bigint,
  gross_profit_toman bigint,
  cost_coverage_percent numeric,
  uncosted_line_count bigint
)
language sql
stable
set search_path = public, pg_temp
as $function$
  select * from private.get_sales_profit_report();
$function$;

revoke all on function private.get_sales_profit_report() from public, anon;
revoke all on function public.get_sales_profit_report() from public, anon;
grant execute on function public.get_sales_profit_report() to authenticated, service_role;
