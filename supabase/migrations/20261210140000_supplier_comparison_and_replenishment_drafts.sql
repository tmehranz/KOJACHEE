-- Supplier offer comparison, historical receipt performance and controlled replenishment drafts.
create or replace function private.get_supplier_product_comparison(p_product_id uuid)
returns table(
  supplier_id uuid,
  supplier_name text,
  verification_status text,
  supplier_sku text,
  offered_cost_toman bigint,
  supplier_lead_time_days integer,
  is_primary boolean,
  purchase_order_count integer,
  quantity_ordered bigint,
  quantity_received bigint,
  receipt_fill_rate numeric,
  average_first_receipt_days numeric,
  last_purchase_at timestamptz,
  last_purchase_cost_toman bigint,
  suggested_reorder_quantity integer,
  product_priority text
)
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if auth.uid() is null or not private.can_manage_inventory() then
    raise exception 'Inventory permission required';
  end if;
  if not exists(select 1 from public.products p where p.id=p_product_id and p.is_demo=false and p.status<>'archived') then
    raise exception 'Product not found or unavailable';
  end if;

  return query
  with receipt_stats as (
    select po.supplier_id, poi.product_id,
      count(distinct po.id)::integer as po_count,
      coalesce(sum(poi.quantity_ordered),0)::bigint as ordered_qty,
      coalesce(sum(poi.quantity_received),0)::bigint as received_qty,
      avg(extract(epoch from (r.first_received_at-po.created_at))/86400.0)
        filter(where r.first_received_at is not null and r.first_received_at>=po.created_at) as avg_receipt_days,
      max(r.first_received_at) as last_received_at
    from public.purchase_orders po
    join public.purchase_order_items poi on poi.purchase_order_id=po.id
    left join lateral (
      select min(im.created_at) as first_received_at
      from public.inventory_movements im
      where im.reference_type='purchase_order'
        and im.reference_id=po.id
        and im.product_id=poi.product_id
        and im.movement_type='purchase_receipt'
    ) r on true
    where poi.product_id=p_product_id and po.status<>'cancelled'
    group by po.supplier_id,poi.product_id
  ),
  latest_purchase as (
    select distinct on (po.supplier_id,poi.product_id)
      po.supplier_id,poi.product_id,po.created_at,poi.unit_cost_toman
    from public.purchase_orders po
    join public.purchase_order_items poi on poi.purchase_order_id=po.id
    where poi.product_id=p_product_id and po.status<>'cancelled'
    order by po.supplier_id,poi.product_id,po.created_at desc
  ),
  replenishment as (
    select r.suggested_reorder_quantity,r.priority
    from private.get_product_replenishment_report(90) r
    where r.product_id=p_product_id
  )
  select sp.supplier_id,s.name,s.verification_status,sp.supplier_sku,sp.cost_toman,sp.lead_time_days,sp.is_primary,
    coalesce(rs.po_count,0),coalesce(rs.ordered_qty,0),coalesce(rs.received_qty,0),
    case when coalesce(rs.ordered_qty,0)>0 then round(rs.received_qty::numeric/rs.ordered_qty*100,1) else null end,
    round(rs.avg_receipt_days::numeric,1),lp.created_at,lp.unit_cost_toman,
    coalesce(replenishment.suggested_reorder_quantity,0),coalesce(replenishment.priority,'NO_DEMAND')
  from public.supplier_products sp
  join public.suppliers s on s.id=sp.supplier_id
  left join receipt_stats rs on rs.supplier_id=sp.supplier_id and rs.product_id=sp.product_id
  left join latest_purchase lp on lp.supplier_id=sp.supplier_id and lp.product_id=sp.product_id
  left join replenishment on true
  where sp.product_id=p_product_id
  order by (s.verification_status='verified') desc,
    (sp.cost_toman is null) asc,sp.cost_toman asc nulls last,
    rs.avg_receipt_days asc nulls last,s.name;
end;
$$;

create or replace function public.get_supplier_product_comparison(p_product_id uuid)
returns table(
  supplier_id uuid,supplier_name text,verification_status text,supplier_sku text,
  offered_cost_toman bigint,supplier_lead_time_days integer,is_primary boolean,
  purchase_order_count integer,quantity_ordered bigint,quantity_received bigint,
  receipt_fill_rate numeric,average_first_receipt_days numeric,last_purchase_at timestamptz,
  last_purchase_cost_toman bigint,suggested_reorder_quantity integer,product_priority text
)
language sql
set search_path=public,pg_temp
as $$ select * from private.get_supplier_product_comparison(p_product_id); $$;

create or replace function private.save_supplier_product_offer(
  p_product_id uuid,p_supplier_id uuid,p_supplier_sku text,p_cost_toman bigint,
  p_lead_time_days integer,p_is_primary boolean default false
)
returns void
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
begin
  if auth.uid() is null or not private.can_manage_inventory() then raise exception 'Inventory permission required'; end if;
  if p_cost_toman is not null and (p_cost_toman<0 or p_cost_toman>1000000000000) then raise exception 'Invalid supplier price'; end if;
  if p_lead_time_days is not null and (p_lead_time_days<0 or p_lead_time_days>180) then raise exception 'Invalid supplier lead time'; end if;
  if p_supplier_sku is not null and length(btrim(p_supplier_sku))>120 then raise exception 'Supplier SKU is too long'; end if;
  if not exists(select 1 from public.products where id=p_product_id and is_demo=false and status<>'archived') then raise exception 'Product not found'; end if;
  if not exists(select 1 from public.suppliers where id=p_supplier_id) then raise exception 'Supplier not found'; end if;
  if p_is_primary then
    update public.supplier_products set is_primary=false where product_id=p_product_id and supplier_id<>p_supplier_id and is_primary;
  end if;
  insert into public.supplier_products(supplier_id,product_id,supplier_sku,cost_toman,lead_time_days,is_primary)
  values(p_supplier_id,p_product_id,nullif(btrim(coalesce(p_supplier_sku,'')),''),p_cost_toman,p_lead_time_days,coalesce(p_is_primary,false))
  on conflict(supplier_id,product_id) do update set
    supplier_sku=excluded.supplier_sku,cost_toman=excluded.cost_toman,
    lead_time_days=excluded.lead_time_days,is_primary=excluded.is_primary;
end;
$$;

create or replace function public.save_supplier_product_offer(
  p_product_id uuid,p_supplier_id uuid,p_supplier_sku text,p_cost_toman bigint,
  p_lead_time_days integer,p_is_primary boolean default false
)
returns void
language sql
set search_path=public,pg_temp
as $$ select private.save_supplier_product_offer(p_product_id,p_supplier_id,p_supplier_sku,p_cost_toman,p_lead_time_days,p_is_primary); $$;

create or replace function private.create_replenishment_purchase_draft(
  p_product_id uuid,p_supplier_id uuid,p_quantity integer,p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_cost bigint;
  v_lead integer;
  v_expected date;
  v_order_id uuid;
  v_product_name text;
begin
  if auth.uid() is null or not private.can_manage_inventory() then raise exception 'Inventory permission required'; end if;
  if p_quantity is null or p_quantity<1 or p_quantity>10000 then raise exception 'Invalid replenishment quantity'; end if;
  select p.name into v_product_name
  from public.products p where p.id=p_product_id and p.is_demo=false and p.status<>'archived';
  if not found then raise exception 'Product not found or unavailable'; end if;
  select sp.cost_toman,sp.lead_time_days into v_cost,v_lead
  from public.supplier_products sp
  where sp.product_id=p_product_id and sp.supplier_id=p_supplier_id;
  if not found then raise exception 'Supplier offer is not registered for this product'; end if;
  if v_cost is null then raise exception 'Supplier price is missing; save a verified quote before drafting a purchase'; end if;
  if exists(
    select 1 from public.purchase_orders po
    join public.purchase_order_items poi on poi.purchase_order_id=po.id
    where po.supplier_id=p_supplier_id and poi.product_id=p_product_id
      and po.status in ('draft','sent','partially_received')
      and poi.quantity_ordered>poi.quantity_received
  ) then raise exception 'An open purchase order already contains this product for the selected supplier'; end if;
  v_expected:=case when v_lead is null then null else current_date+v_lead end;
  v_order_id:=private.create_purchase_order(
    p_supplier_id,v_expected,
    left(coalesce(p_notes,'')||case when coalesce(p_notes,'')='' then '' else E'\n' end||
      'پیش‌نویس ایجادشده از برنامه هوشمند تأمین کالا: '||v_product_name,2000),
    jsonb_build_array(jsonb_build_object('product_id',p_product_id,'quantity',p_quantity,'unit_cost_toman',v_cost))
  );
  return v_order_id;
end;
$$;

create or replace function public.create_replenishment_purchase_draft(
  p_product_id uuid,p_supplier_id uuid,p_quantity integer,p_notes text default null
)
returns uuid
language sql
set search_path=public,pg_temp
as $$ select private.create_replenishment_purchase_draft(p_product_id,p_supplier_id,p_quantity,p_notes); $$;

revoke all on function public.get_supplier_product_comparison(uuid) from public,anon;
revoke all on function public.save_supplier_product_offer(uuid,uuid,text,bigint,integer,boolean) from public,anon;
revoke all on function public.create_replenishment_purchase_draft(uuid,uuid,integer,text) from public,anon;
grant execute on function public.get_supplier_product_comparison(uuid) to authenticated,service_role;
grant execute on function public.save_supplier_product_offer(uuid,uuid,text,bigint,integer,boolean) to authenticated,service_role;
grant execute on function public.create_replenishment_purchase_draft(uuid,uuid,integer,text) to authenticated,service_role;
