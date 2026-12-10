-- Actionable procurement alerts based only on recorded purchase, quote and receipt data.
create or replace function public.get_procurement_alerts()
returns table(
 alert_type text,
 severity text,
 entity_id uuid,
 product_id uuid,
 supplier_name text,
 product_name text,
 amount_toman bigint,
 change_percent numeric,
 expected_at date,
 days_overdue integer,
 message text,
 created_at timestamptz
)
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
begin
 if auth.uid() is null or not private.can_manage_inventory() then
  raise exception 'Inventory permission required';
 end if;
 return query
 with quote_ranked as (
  select h.*,row_number() over(partition by h.product_id,h.supplier_id order by h.recorded_at desc,h.id desc) rn
  from public.supplier_product_price_history h
  where h.cost_toman is not null
 ), quote_alerts as (
  select 'supplier_price_increase'::text alert_type,
   case when round((cur.cost_toman-prev.cost_toman)::numeric/nullif(prev.cost_toman,0)*100,1)>=25 then 'critical' else 'warning' end::text severity,
   cur.supplier_id entity_id,cur.product_id,
   s.name supplier_name,p.name product_name,cur.cost_toman amount_toman,
   round((cur.cost_toman-prev.cost_toman)::numeric/nullif(prev.cost_toman,0)*100,1) change_percent,
   null::date expected_at,null::integer days_overdue,
   'قیمت پیشنهادی تأمین‌کننده نسبت به ثبت قبلی افزایش یافته است.'::text message,
   cur.recorded_at created_at
  from quote_ranked cur
  join quote_ranked prev on prev.product_id=cur.product_id and prev.supplier_id=cur.supplier_id and prev.rn=2
  join public.suppliers s on s.id=cur.supplier_id
  join public.products p on p.id=cur.product_id
  where cur.rn=1 and prev.cost_toman>0 and cur.cost_toman>=prev.cost_toman*1.10
 ), overdue_orders as (
  select 'overdue_delivery'::text alert_type,'critical'::text severity,
   po.id entity_id,null::uuid product_id,s.name supplier_name,null::text product_name,
   po.total_toman amount_toman,null::numeric change_percent,po.expected_at,
   (current_date-po.expected_at)::integer days_overdue,
   'موعد تحویل سفارش خرید گذشته و سفارش هنوز کامل دریافت نشده است.'::text message,
   po.updated_at created_at
  from public.purchase_orders po
  join public.suppliers s on s.id=po.supplier_id
  where po.status in ('sent','partially_received')
   and po.expected_at is not null and po.expected_at<current_date
 ), purchase_price_alerts as (
  with latest_actual as (
   select poi.product_id,poi.unit_cost_toman,po.supplier_id,po.created_at,
    row_number() over(partition by poi.product_id order by po.created_at desc,poi.id desc) rn
   from public.purchase_order_items poi
   join public.purchase_orders po on po.id=poi.purchase_order_id
   where poi.quantity_received>0 and po.status in ('partially_received','received')
  ), latest_offer as (
   select h.*,row_number() over(partition by h.product_id,h.supplier_id order by h.recorded_at desc,h.id desc) rn
   from public.supplier_product_price_history h where h.cost_toman is not null
  )
  select 'purchase_price_above_last_cost'::text alert_type,
   case when round((o.cost_toman-a.unit_cost_toman)::numeric/nullif(a.unit_cost_toman,0)*100,1)>=25 then 'critical' else 'warning' end::text severity,
   o.supplier_id entity_id,o.product_id,s.name supplier_name,p.name product_name,
   o.cost_toman amount_toman,
   round((o.cost_toman-a.unit_cost_toman)::numeric/nullif(a.unit_cost_toman,0)*100,1) change_percent,
   null::date expected_at,null::integer days_overdue,
   'قیمت پیشنهادی فعلی از آخرین بهای خریدِ دریافت‌شده بیشتر است.'::text message,
   o.recorded_at created_at
  from latest_offer o
  join latest_actual a on a.product_id=o.product_id and a.rn=1
  join public.suppliers s on s.id=o.supplier_id
  join public.products p on p.id=o.product_id
  where o.rn=1 and a.unit_cost_toman>0 and o.cost_toman>=a.unit_cost_toman*1.10
 )
 select * from (
  select * from quote_alerts
  union all select * from overdue_orders
  union all select * from purchase_price_alerts
 ) alerts
 order by case alerts.severity when 'critical' then 0 else 1 end,alerts.created_at desc;
end $$;
revoke all on function public.get_procurement_alerts() from public,anon;
grant execute on function public.get_procurement_alerts() to authenticated,service_role;
