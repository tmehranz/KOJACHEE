-- Seller operations: per-seller order routing, fulfillment workflow, event history and dashboard.
alter table public.order_items
  add column if not exists seller_store_id uuid references public.seller_stores(id) on delete set null,
  add column if not exists seller_status text not null default 'pending'
    check (seller_status in ('pending','accepted','preparing','shipped','delivered','rejected')),
  add column if not exists seller_tracking_number text,
  add column if not exists seller_note text,
  add column if not exists seller_updated_at timestamptz;

update public.order_items oi
set seller_store_id = p.seller_store_id
from public.products p
where oi.product_id = p.id and oi.seller_store_id is null and p.seller_store_id is not null;

create index if not exists order_items_seller_status_idx
  on public.order_items(seller_store_id, seller_status, order_id);

create table if not exists public.seller_order_events (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  seller_store_id uuid not null references public.seller_stores(id) on delete cascade,
  event_type text not null check (event_type in ('accepted','preparing','shipped','delivered','rejected','tracking_updated','note_added')),
  from_status text,
  to_status text,
  tracking_number text,
  note text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists seller_order_events_item_idx
  on public.seller_order_events(order_item_id, created_at desc);
alter table public.seller_order_events enable row level security;
create policy "seller order events owner read" on public.seller_order_events
  for select to authenticated
  using (private.is_store_owner(seller_store_id) or private.is_admin());

create or replace function private.attach_seller_store_to_order_item()
returns trigger language plpgsql security definer
set search_path = public, private, pg_temp
as $$
begin
  if new.product_id is not null then
    select p.seller_store_id into new.seller_store_id
    from public.products p where p.id = new.product_id;
  end if;
  if new.seller_status is null then new.seller_status := 'pending'; end if;
  return new;
end;
$$;
drop trigger if exists order_items_attach_seller_store on public.order_items;
create trigger order_items_attach_seller_store
before insert on public.order_items
for each row execute function private.attach_seller_store_to_order_item();

create or replace function public.get_seller_orders()
returns table (
  order_item_id uuid,
  order_id uuid,
  order_number bigint,
  order_created_at timestamptz,
  order_status text,
  payment_status text,
  payment_method text,
  recipient_name text,
  recipient_phone text,
  shipping_address text,
  shipping_city text,
  shipping_province text,
  customer_note text,
  product_id uuid,
  product_name text,
  sku text,
  quantity integer,
  unit_price_toman bigint,
  line_total_toman bigint,
  shipping_toman bigint,
  seller_status text,
  tracking_number text,
  seller_note text,
  seller_updated_at timestamptz
)
language plpgsql stable security definer
set search_path = public, private, pg_temp
as $$
declare v_store_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select s.id into v_store_id from public.seller_stores s
  where s.owner_user_id = auth.uid() and s.status = 'approved';
  if v_store_id is null then raise exception 'Approved seller store required'; end if;
  return query
    select oi.id, o.id, o.order_number, o.created_at, o.status, o.payment_status, o.payment_method,
      coalesce(o.shipping_address->>'recipient_name',''),
      coalesce(o.shipping_address->>'phone',''),
      coalesce(o.shipping_address->>'address',''),
      coalesce(o.shipping_address->>'city',''),
      coalesce(o.shipping_address->>'province',''),
      o.customer_note,
      oi.product_id, oi.product_name_snapshot, oi.sku_snapshot, oi.quantity,
      oi.unit_price_toman, oi.line_total_toman, oi.shipping_toman,
      oi.seller_status, oi.seller_tracking_number, oi.seller_note, oi.seller_updated_at
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.seller_store_id = v_store_id
    order by o.created_at desc, oi.id;
end;
$$;

create or replace function public.get_seller_dashboard_summary()
returns jsonb
language plpgsql stable security definer
set search_path = public, private, pg_temp
as $$
declare v_store_id uuid; v_result jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select s.id into v_store_id from public.seller_stores s
  where s.owner_user_id = auth.uid() and s.status = 'approved';
  if v_store_id is null then raise exception 'Approved seller store required'; end if;
  select jsonb_build_object(
    'products_total', count(distinct p.id),
    'products_published', count(distinct p.id) filter (where p.status='published' and p.review_status='approved'),
    'products_pending', count(distinct p.id) filter (where p.review_status='pending'),
    'products_low_stock', count(distinct p.id) filter (where p.stock_quantity <= p.low_stock_threshold and p.status <> 'archived'),
    'orders_total_30d', (select count(distinct oi.order_id) from public.order_items oi join public.orders o on o.id=oi.order_id where oi.seller_store_id=v_store_id and o.created_at >= now()-interval '30 days' and oi.seller_status <> 'rejected'),
    'orders_open', (select count(*) from public.order_items oi where oi.seller_store_id=v_store_id and oi.seller_status in ('pending','accepted','preparing','shipped')),
    'units_sold_30d', coalesce((select sum(oi.quantity) from public.order_items oi join public.orders o on o.id=oi.order_id where oi.seller_store_id=v_store_id and o.created_at >= now()-interval '30 days' and oi.seller_status in ('accepted','preparing','shipped','delivered')),0),
    'gross_sales_30d_toman', coalesce((select sum(oi.line_total_toman) from public.order_items oi join public.orders o on o.id=oi.order_id where oi.seller_store_id=v_store_id and o.created_at >= now()-interval '30 days' and oi.seller_status in ('accepted','preparing','shipped','delivered')),0)
  ) into v_result
  from public.products p where p.seller_store_id=v_store_id;
  return coalesce(v_result,'{}'::jsonb);
end;
$$;

create or replace function public.update_seller_order_item(
  p_order_item_id uuid,
  p_status text,
  p_tracking_number text default null,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = public, private, pg_temp
as $$
declare
  v_item public.order_items%rowtype;
  v_order_status text;
  v_event text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select oi.* into v_item from public.order_items oi
  where oi.id=p_order_item_id for update;
  if not found then raise exception 'Order item not found'; end if;
  if v_item.seller_store_id is null or not private.is_store_owner(v_item.seller_store_id) then
    raise exception 'Not authorized for this seller order';
  end if;
  if p_status not in ('accepted','preparing','shipped','delivered','rejected') then
    raise exception 'Invalid seller order status';
  end if;
  if (v_item.seller_status='pending' and p_status not in ('accepted','rejected'))
    or (v_item.seller_status='accepted' and p_status<>'preparing')
    or (v_item.seller_status='preparing' and p_status<>'shipped')
    or (v_item.seller_status='shipped' and p_status<>'delivered')
    or v_item.seller_status in ('delivered','rejected') then
    raise exception 'Invalid seller order status transition';
  end if;
  if p_status='shipped' and length(trim(coalesce(p_tracking_number,'')))<4 then
    raise exception 'Tracking number is required before shipping';
  end if;
  if p_tracking_number is not null and length(p_tracking_number)>100 then
    raise exception 'Tracking number is too long';
  end if;
  if p_note is not null and length(p_note)>1000 then raise exception 'Seller note is too long'; end if;

  update public.order_items
  set seller_status=p_status,
      seller_tracking_number=coalesce(nullif(trim(p_tracking_number),''),seller_tracking_number),
      seller_note=coalesce(nullif(trim(p_note),''),seller_note),
      seller_updated_at=now()
  where id=p_order_item_id;

  v_event := case when p_status='accepted' then 'accepted' when p_status='preparing' then 'preparing'
    when p_status='shipped' then 'shipped' when p_status='delivered' then 'delivered' else 'rejected' end;
  insert into public.seller_order_events(order_item_id,seller_store_id,event_type,from_status,to_status,tracking_number,note,actor_id)
  values(p_order_item_id,v_item.seller_store_id,v_event,v_item.seller_status,p_status,
    coalesce(nullif(trim(p_tracking_number),''),v_item.seller_tracking_number),nullif(trim(coalesce(p_note,'')),''),auth.uid());

  select case
    when bool_and(oi.seller_status='delivered') then 'delivered'
    when bool_or(oi.seller_status in ('shipped','delivered')) then 'shipped'
    when bool_or(oi.seller_status in ('accepted','preparing')) then 'processing'
    when bool_and(oi.seller_status='rejected') then 'cancelled'
    else 'pending' end
  into v_order_status
  from public.order_items oi where oi.order_id=v_item.order_id;

  update public.orders set status=v_order_status,updated_at=now()
  where id=v_item.order_id and status not in ('cancelled','refunded');
  return true;
end;
$$;

revoke all on function public.get_seller_orders() from public, anon;
revoke all on function public.get_seller_dashboard_summary() from public, anon;
revoke all on function public.update_seller_order_item(uuid,text,text,text) from public, anon;
grant execute on function public.get_seller_orders() to authenticated;
grant execute on function public.get_seller_dashboard_summary() to authenticated;
grant execute on function public.update_seller_order_item(uuid,text,text,text) to authenticated;
