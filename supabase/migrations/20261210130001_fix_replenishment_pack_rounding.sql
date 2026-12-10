create table if not exists public.product_replenishment_settings (
  product_id uuid primary key references public.products(id) on delete cascade,
  preferred_supplier_id uuid references public.suppliers(id) on delete set null,
  lead_time_days integer,
  safety_stock_days integer not null default 3,
  target_cover_days integer not null default 30,
  minimum_order_quantity integer not null default 1,
  order_multiple integer not null default 1,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint product_replenishment_lead_time_check check (lead_time_days is null or lead_time_days between 0 and 180),
  constraint product_replenishment_safety_check check (safety_stock_days between 0 and 180),
  constraint product_replenishment_cover_check check (target_cover_days between 1 and 365),
  constraint product_replenishment_moq_check check (minimum_order_quantity between 1 and 100000),
  constraint product_replenishment_multiple_check check (order_multiple between 1 and 100000)
);

alter table public.product_replenishment_settings enable row level security;
revoke all on public.product_replenishment_settings from public, anon, authenticated;

create or replace function private.save_product_replenishment_settings(
  p_product_id uuid,
  p_preferred_supplier_id uuid,
  p_lead_time_days integer,
  p_safety_stock_days integer,
  p_target_cover_days integer,
  p_minimum_order_quantity integer,
  p_order_multiple integer
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or not public.can_manage_inventory() then
    raise exception 'Inventory permission required';
  end if;
  if p_lead_time_days is not null and p_lead_time_days not between 0 and 180 then
    raise exception 'Lead time must be between 0 and 180 days';
  end if;
  if p_safety_stock_days not between 0 and 180
     or p_target_cover_days not between 1 and 365
     or p_minimum_order_quantity not between 1 and 100000
     or p_order_multiple not between 1 and 100000 then
    raise exception 'Invalid replenishment settings';
  end if;
  perform 1 from public.products
   where id = p_product_id and is_demo = false and status <> 'archived';
  if not found then raise exception 'Product is unavailable'; end if;
  if p_preferred_supplier_id is not null then
    perform 1 from public.suppliers where id = p_preferred_supplier_id;
    if not found then raise exception 'Preferred supplier not found'; end if;
  end if;

  insert into public.product_replenishment_settings(
    product_id, preferred_supplier_id, lead_time_days, safety_stock_days,
    target_cover_days, minimum_order_quantity, order_multiple, updated_by, updated_at
  ) values (
    p_product_id, p_preferred_supplier_id, p_lead_time_days, p_safety_stock_days,
    p_target_cover_days, p_minimum_order_quantity, p_order_multiple, auth.uid(), now()
  )
  on conflict (product_id) do update set
    preferred_supplier_id = excluded.preferred_supplier_id,
    lead_time_days = excluded.lead_time_days,
    safety_stock_days = excluded.safety_stock_days,
    target_cover_days = excluded.target_cover_days,
    minimum_order_quantity = excluded.minimum_order_quantity,
    order_multiple = excluded.order_multiple,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at;
end;
$function$;

create or replace function public.save_product_replenishment_settings(
  p_product_id uuid,
  p_preferred_supplier_id uuid,
  p_lead_time_days integer,
  p_safety_stock_days integer,
  p_target_cover_days integer,
  p_minimum_order_quantity integer,
  p_order_multiple integer
) returns void
language sql
security invoker
set search_path = public, pg_temp
as $function$
  select private.save_product_replenishment_settings(
    p_product_id, p_preferred_supplier_id, p_lead_time_days, p_safety_stock_days,
    p_target_cover_days, p_minimum_order_quantity, p_order_multiple
  );
$function$;

create or replace function private.get_product_replenishment_report(p_days integer default 90)
returns table (
  product_id uuid,
  sku text,
  product_name text,
  category_name text,
  stock_quantity integer,
  reorder_threshold integer,
  sold_quantity integer,
  previous_sold_quantity integer,
  average_daily_demand numeric,
  demand_trend_percent numeric,
  open_purchase_quantity integer,
  stock_cover_days numeric,
  lead_time_days integer,
  safety_stock_days integer,
  target_cover_days integer,
  minimum_order_quantity integer,
  order_multiple integer,
  reorder_point integer,
  suggested_reorder_quantity integer,
  preferred_supplier_id uuid,
  preferred_supplier_name text,
  last_purchase_unit_cost_toman bigint,
  priority text,
  data_quality text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_days integer := greatest(30, least(coalesce(p_days, 90), 180));
begin
  if auth.uid() is null or not public.can_manage_inventory() then
    raise exception 'Inventory permission required';
  end if;

  return query
  with sales as (
    select oi.product_id,
      sum(oi.quantity) filter (where o.created_at >= now() - make_interval(days => v_days))::integer as sold_now,
      sum(oi.quantity) filter (
        where o.created_at >= now() - make_interval(days => v_days * 2)
          and o.created_at < now() - make_interval(days => v_days)
      )::integer as sold_previous
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.product_id is not null
      and o.status = 'delivered'
      and o.created_at >= now() - make_interval(days => v_days * 2)
    group by oi.product_id
  ),
  open_po as (
    select poi.product_id,
      sum(greatest(poi.quantity_ordered - poi.quantity_received, 0))::integer as qty
    from public.purchase_order_items poi
    join public.purchase_orders po on po.id = poi.purchase_order_id
    where po.status in ('sent', 'partially_received')
    group by poi.product_id
  ),
  last_cost as (
    select distinct on (poi.product_id) poi.product_id, poi.unit_cost_toman
    from public.purchase_order_items poi
    join public.purchase_orders po on po.id = poi.purchase_order_id
    where poi.quantity_received > 0
    order by poi.product_id, po.updated_at desc, po.created_at desc, poi.id desc
  ),
  base as (
    select p.id, p.sku, p.name, c.name as category_name, p.stock_quantity,
      p.low_stock_threshold,
      coalesce(s.sold_now, 0)::integer as sold_now,
      coalesce(s.sold_previous, 0)::integer as sold_previous,
      greatest(1, least(v_days, ceil(extract(epoch from (now() - p.created_at)) / 86400.0)::integer)) as observed_days,
      coalesce(op.qty, 0)::integer as open_qty,
      coalesce(rs.lead_time_days, null)::integer as lead_time_days,
      coalesce(rs.safety_stock_days, 3)::integer as safety_days,
      coalesce(rs.target_cover_days, 30)::integer as target_cover_days,
      coalesce(rs.minimum_order_quantity, 1)::integer as moq,
      coalesce(rs.order_multiple, 1)::integer as order_multiple,
      rs.preferred_supplier_id,
      sup.name as supplier_name,
      lc.unit_cost_toman
    from public.products p
    left join public.categories c on c.id = p.category_id
    left join sales s on s.product_id = p.id
    left join open_po op on op.product_id = p.id
    left join public.product_replenishment_settings rs on rs.product_id = p.id
    left join public.suppliers sup on sup.id = rs.preferred_supplier_id
    left join last_cost lc on lc.product_id = p.id
    where p.is_demo = false and p.status <> 'archived'
  ),
  metrics as (
    select b.*,
      (b.sold_now::numeric / b.observed_days) as velocity,
      case when b.sold_previous > 0
        then ((b.sold_now::numeric / b.observed_days) - (b.sold_previous::numeric / v_days))
             / (b.sold_previous::numeric / v_days) * 100
        else null end as trend,
      case when b.sold_now > 0
        then b.stock_quantity::numeric / nullif(b.sold_now::numeric / b.observed_days, 0)
        else null end as stock_cover_days_calc,
      case when b.sold_now > 0
        then ceil((b.sold_now::numeric / b.observed_days) * (coalesce(b.lead_time_days, 0) + b.safety_days))::integer
        else b.low_stock_threshold end as rop,
      case when b.sold_now > 0
        then greatest(0, ceil((b.sold_now::numeric / b.observed_days) * (b.target_cover_days + b.safety_days) - b.stock_quantity - b.open_qty)::integer)
        else greatest(0, b.low_stock_threshold - b.stock_quantity - b.open_qty) end as raw_qty
    from base b
  ),
  rounded as (
    select m.*,
      case when m.raw_qty <= 0 then 0
        else ceil(greatest(m.raw_qty, m.moq)::numeric / m.order_multiple)::integer * m.order_multiple
      end as final_qty
    from metrics m
  )
  select r.id, r.sku, r.name, r.category_name, r.stock_quantity, r.low_stock_threshold,
    r.sold_now, r.sold_previous, round(r.velocity, 4), round(r.trend, 2),
    r.open_qty, round(r.stock_cover_days_calc, 1), r.lead_time_days, r.safety_days, r.target_cover_days,
    r.moq, r.order_multiple, r.rop, r.final_qty, r.preferred_supplier_id, r.supplier_name,
    r.unit_cost_toman,
    case
      when r.stock_quantity <= 0 and r.velocity > 0 then 'OUT_OF_STOCK'
      when r.velocity > 0 and r.lead_time_days is null then 'LEAD_TIME_MISSING'
      when r.velocity > 0 and r.stock_quantity + r.open_qty <= r.rop then 'REORDER_NOW'
      when r.stock_quantity <= r.low_stock_threshold then 'LOW_STOCK'
      when r.trend >= 25 then 'DEMAND_GROWING'
      when r.trend <= -25 then 'DEMAND_DECLINING'
      when r.sold_now = 0 then 'NO_DEMAND'
      else 'HEALTHY'
    end,
    case
      when r.sold_now = 0 then 'NO_RECENT_DELIVERED_SALES'
      when r.sold_previous = 0 then 'NO_COMPARABLE_PREVIOUS_PERIOD'
      when r.lead_time_days is null then 'LEAD_TIME_NOT_CONFIGURED'
      else 'OK'
    end
  from rounded r
  order by
    case
      when r.stock_quantity <= 0 and r.velocity > 0 then 1
      when r.velocity > 0 and r.lead_time_days is null then 2
      when r.velocity > 0 and r.stock_quantity + r.open_qty <= r.rop then 3
      when r.stock_quantity <= r.low_stock_threshold then 4
      when r.trend >= 25 then 5
      when r.sold_now = 0 then 6
      else 7
    end,
    r.stock_quantity asc, r.name asc;
end;
$function$;

create or replace function public.get_product_replenishment_report(p_days integer default 90)
returns table (
  product_id uuid, sku text, product_name text, category_name text,
  stock_quantity integer, reorder_threshold integer, sold_quantity integer,
  previous_sold_quantity integer, average_daily_demand numeric,
  demand_trend_percent numeric, open_purchase_quantity integer,
  stock_cover_days numeric, lead_time_days integer, safety_stock_days integer,
  target_cover_days integer, minimum_order_quantity integer, order_multiple integer,
  reorder_point integer, suggested_reorder_quantity integer,
  preferred_supplier_id uuid, preferred_supplier_name text,
  last_purchase_unit_cost_toman bigint, priority text, data_quality text
)
language sql
security invoker
set search_path = public, pg_temp
as $function$ select * from private.get_product_replenishment_report(p_days); $function$;

revoke all on function private.save_product_replenishment_settings(uuid,uuid,integer,integer,integer,integer,integer) from public, anon;
revoke all on function private.get_product_replenishment_report(integer) from public, anon;
revoke all on function public.save_product_replenishment_settings(uuid,uuid,integer,integer,integer,integer,integer) from public, anon;
revoke all on function public.get_product_replenishment_report(integer) from public, anon;
grant execute on function private.save_product_replenishment_settings(uuid,uuid,integer,integer,integer,integer,integer) to authenticated, service_role;
grant execute on function private.get_product_replenishment_report(integer) to authenticated, service_role;
grant execute on function public.save_product_replenishment_settings(uuid,uuid,integer,integer,integer,integer,integer) to authenticated, service_role;
grant execute on function public.get_product_replenishment_report(integer) to authenticated, service_role;
