-- Product profitability intelligence: period-based product metrics and ABC classification.
-- ABC is based on cumulative positive gross profit contribution, not revenue alone.
create index if not exists orders_delivered_created_at_idx
  on public.orders (created_at desc)
  where status = 'delivered';

create index if not exists order_items_product_order_idx
  on public.order_items (product_id, order_id);

create or replace function private.get_product_profitability_report(p_days integer default 90)
returns table(
  product_id uuid,
  sku text,
  product_name text,
  category_name text,
  current_price_toman bigint,
  stock_quantity integer,
  sold_quantity bigint,
  order_count bigint,
  sales_revenue_toman bigint,
  cost_of_goods_toman bigint,
  gross_profit_toman bigint,
  gross_margin_percent numeric,
  cost_coverage_percent numeric,
  uncosted_line_count bigint,
  sales_to_current_stock_ratio numeric,
  abc_class text,
  profit_contribution_percent numeric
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
  with sales_by_product as (
    select
      oi.product_id,
      sum(oi.quantity)::bigint as sold_quantity,
      count(distinct o.id)::bigint as order_count,
      coalesce(sum(oi.line_total_toman), 0)::bigint as sales_revenue_toman,
      case
        when count(*) filter (where oi.unit_cost_snapshot_toman is null) = 0
        then coalesce(sum(oi.quantity::bigint * oi.unit_cost_snapshot_toman), 0)::bigint
        else null
      end as cost_of_goods_toman,
      count(*) filter (where oi.unit_cost_snapshot_toman is null)::bigint as uncosted_line_count,
      count(*)::bigint as line_count
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.product_id is not null
      and o.status = 'delivered'
      and o.created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 90), 365)))
    group by oi.product_id
  ),
  product_metrics as (
    select
      p.id as product_id,
      p.sku,
      p.name as product_name,
      c.name as category_name,
      p.price_toman as current_price_toman,
      p.stock_quantity,
      coalesce(s.sold_quantity, 0)::bigint as sold_quantity,
      coalesce(s.order_count, 0)::bigint as order_count,
      coalesce(s.sales_revenue_toman, 0)::bigint as sales_revenue_toman,
      s.cost_of_goods_toman,
      case when s.sold_quantity is not null and s.uncosted_line_count = 0
        then (s.sales_revenue_toman - s.cost_of_goods_toman)::bigint
        else null end as gross_profit_toman,
      case when s.sold_quantity is not null and s.uncosted_line_count = 0 and s.sales_revenue_toman > 0
        then round(((s.sales_revenue_toman - s.cost_of_goods_toman)::numeric * 100) / s.sales_revenue_toman, 1)
        else null end as gross_margin_percent,
      case when coalesce(s.line_count, 0) = 0 then 100::numeric
        else round(((s.line_count - s.uncosted_line_count)::numeric * 100) / s.line_count, 1)
      end as cost_coverage_percent,
      coalesce(s.uncosted_line_count, 0)::bigint as uncosted_line_count,
      case when p.stock_quantity > 0
        then round(coalesce(s.sold_quantity, 0)::numeric / p.stock_quantity, 2)
        else null end as sales_to_current_stock_ratio
    from public.products p
    left join public.categories c on c.id = p.category_id
    left join sales_by_product s on s.product_id = p.id
    where p.is_demo = false
      and p.status <> 'archived'
  ),
  ranked as (
    select
      pm.*,
      sum(greatest(pm.gross_profit_toman, 0)) filter (where pm.gross_profit_toman is not null)
        over () as positive_profit_total,
      sum(greatest(pm.gross_profit_toman, 0)) filter (where pm.gross_profit_toman is not null)
        over (
          order by greatest(pm.gross_profit_toman, 0) desc nulls last, pm.product_name, pm.product_id
          rows between unbounded preceding and current row
        ) as cumulative_positive_profit
    from product_metrics pm
  ),
  classified as (
    select
      r.*,
      case
        when r.sold_quantity = 0 then 'NO_SALES'
        when r.uncosted_line_count > 0 then 'UNCOSTED'
        when r.gross_profit_toman < 0 then 'LOSS'
        when r.gross_profit_toman = 0 then 'C'
        when coalesce(r.positive_profit_total, 0) <= 0 then 'C'
        when (r.cumulative_positive_profit - greatest(r.gross_profit_toman, 0)) / r.positive_profit_total < 0.80 then 'A'
        when (r.cumulative_positive_profit - greatest(r.gross_profit_toman, 0)) / r.positive_profit_total < 0.95 then 'B'
        else 'C'
      end as abc_class,
      case when coalesce(r.positive_profit_total, 0) > 0 and r.gross_profit_toman > 0
        then round(r.gross_profit_toman::numeric * 100 / r.positive_profit_total, 1)
        else 0::numeric end as profit_contribution_percent
    from ranked r
  )
  select
    x.product_id,
    x.sku,
    x.product_name,
    x.category_name,
    x.current_price_toman,
    x.stock_quantity,
    x.sold_quantity,
    x.order_count,
    x.sales_revenue_toman,
    x.cost_of_goods_toman,
    x.gross_profit_toman,
    x.gross_margin_percent,
    x.cost_coverage_percent,
    x.uncosted_line_count,
    x.sales_to_current_stock_ratio,
    x.abc_class,
    x.profit_contribution_percent
  from classified x
  order by
    case x.abc_class when 'A' then 1 when 'B' then 2 when 'C' then 3 when 'LOSS' then 4 when 'UNCOSTED' then 5 else 6 end,
    x.gross_profit_toman desc nulls last,
    x.sales_revenue_toman desc,
    x.product_name;
end;
$function$;

create or replace function public.get_product_profitability_report(p_days integer default 90)
returns table(
  product_id uuid,
  sku text,
  product_name text,
  category_name text,
  current_price_toman bigint,
  stock_quantity integer,
  sold_quantity bigint,
  order_count bigint,
  sales_revenue_toman bigint,
  cost_of_goods_toman bigint,
  gross_profit_toman bigint,
  gross_margin_percent numeric,
  cost_coverage_percent numeric,
  uncosted_line_count bigint,
  sales_to_current_stock_ratio numeric,
  abc_class text,
  profit_contribution_percent numeric
)
language sql
stable
set search_path = public, pg_temp
as $function$
  select * from private.get_product_profitability_report(p_days);
$function$;

revoke all on function private.get_product_profitability_report(integer) from public, anon;
revoke all on function public.get_product_profitability_report(integer) from public, anon;
grant execute on function public.get_product_profitability_report(integer) to authenticated, service_role;
