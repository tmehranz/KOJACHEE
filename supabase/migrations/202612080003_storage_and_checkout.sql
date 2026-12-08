-- KOJACHEE phase 2: public media storage and transactional COD checkout.
-- This migration must be applied after 001 and 002 on a Supabase staging project first.

-- Public, read-only media delivery; only content editors/admins may mutate objects.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kojachee-media',
  'kojachee-media',
  true,
  8388608,
  array['image/jpeg','image/png','image/webp','image/avif','image/svg+xml']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "kojachee media public read" on storage.objects;
create policy "kojachee media public read"
  on storage.objects for select
  using (bucket_id = 'kojachee-media');

drop policy if exists "kojachee media editor insert" on storage.objects;
create policy "kojachee media editor insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'kojachee-media' and public.can_edit_content());

drop policy if exists "kojachee media editor update" on storage.objects;
create policy "kojachee media editor update"
  on storage.objects for update to authenticated
  using (bucket_id = 'kojachee-media' and public.can_edit_content())
  with check (bucket_id = 'kojachee-media' and public.can_edit_content());

drop policy if exists "kojachee media editor delete" on storage.objects;
create policy "kojachee media editor delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'kojachee-media' and public.can_edit_content());

-- COD only: server-side product/price/stock verification; no browser-supplied prices.
create or replace function public.create_cod_order(
  p_items jsonb,
  p_shipping_address jsonb,
  p_customer_note text default null
)
returns table(order_id uuid, order_number bigint, total_toman bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $checkout$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity integer;
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal bigint := 0;
  v_count integer := 0;
  v_distinct_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Cart must be a JSON array';
  end if;
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Cart must contain between 1 and 50 items';
  end if;
  if jsonb_typeof(p_shipping_address) is distinct from 'object' then
    raise exception 'Shipping address must be a JSON object';
  end if;
  if length(coalesce(p_shipping_address->>'recipient_name','')) not between 2 and 100
     or length(coalesce(p_shipping_address->>'phone','')) not between 8 and 20
     or length(coalesce(p_shipping_address->>'address','')) not between 10 and 1000 then
    raise exception 'A valid recipient name, phone and shipping address are required';
  end if;
  select count(*), count(distinct value->>'product_id')
    into v_count, v_distinct_count
    from jsonb_array_elements(p_items);
  if v_count <> v_distinct_count then
    raise exception 'Duplicate product lines are not allowed';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(v_item->>'quantity','') !~ '^[0-9]{1,3}$' then
      raise exception 'Invalid cart item';
    end if;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity < 1 or v_quantity > 20 then
      raise exception 'Each product quantity must be between 1 and 20';
    end if;

    select * into v_product
      from public.products p
     where p.id = (v_item->>'product_id')::uuid
       and p.status = 'published'
       and p.is_demo = false
     for update;
    if not found then
      raise exception 'Product is unavailable';
    end if;
    if v_product.stock_quantity < v_quantity then
      raise exception 'Insufficient stock for product %', v_product.name;
    end if;
    v_subtotal := v_subtotal + (v_product.price_toman * v_quantity);
  end loop;

  insert into public.orders(user_id,status,payment_status,payment_method,subtotal_toman,shipping_toman,total_toman,shipping_address,customer_note)
  values(v_user_id,'pending','unpaid','cash_on_delivery',v_subtotal,0,v_subtotal,p_shipping_address,left(coalesce(p_customer_note,''),1000))
  returning id, orders.order_number into v_order_id, v_order_number;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product from public.products
     where id = (v_item->>'product_id')::uuid for update;
    insert into public.order_items(order_id,product_id,product_name_snapshot,sku_snapshot,quantity,unit_price_toman,line_total_toman)
    values(v_order_id,v_product.id,v_product.name,v_product.sku,v_quantity,v_product.price_toman,v_product.price_toman*v_quantity);
    insert into public.inventory_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,note,created_by)
    values(v_product.id,'sale',-v_quantity,'order',v_order_id,'رزرو موجودی سفارش پرداخت در محل',v_user_id);
  end loop;

  return query select v_order_id,v_order_number,v_subtotal;
end;
$checkout$;

revoke all on function public.create_cod_order(jsonb,jsonb,text) from public, anon;
grant execute on function public.create_cod_order(jsonb,jsonb,text) to authenticated;

-- Customer cancellation is allowed only while pending; inventory is returned through a new ledger entry.
create or replace function public.cancel_pending_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $cancel$
declare
  v_order public.orders%rowtype;
  v_item record;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.user_id <> auth.uid() and not public.can_manage_orders() then
    raise exception 'Not authorized to cancel this order';
  end if;
  if v_order.status <> 'pending' then
    raise exception 'Only pending orders can be cancelled';
  end if;
  perform set_config('kojachee.cancel_rpc', 'on', true);
  update public.orders set status = 'cancelled', updated_at = now() where id = p_order_id;
  for v_item in
    select product_id, quantity from public.order_items
     where order_id = p_order_id and product_id is not null
  loop
    insert into public.inventory_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,note,created_by)
    values(v_item.product_id,'return',v_item.quantity,'order',p_order_id,'بازگشت موجودی سفارش لغوشده',auth.uid());
  end loop;
  return true;
end;
$cancel$;

revoke all on function public.cancel_pending_order(uuid) from public, anon;
grant execute on function public.cancel_pending_order(uuid) to authenticated;


-- Enforce the order lifecycle even if a staff client bypasses the intended UI.
create or replace function public.guard_order_status_transition()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $order_guard$
begin
  if new.status is distinct from old.status then
    if old.status = 'pending' and new.status = 'confirmed' then
      null;
    elsif old.status = 'confirmed' and new.status = 'processing' then
      null;
    elsif old.status = 'processing' and new.status = 'shipped' then
      null;
    elsif old.status = 'shipped' and new.status = 'delivered' then
      null;
    elsif old.status = 'pending' and new.status = 'cancelled'
      and current_setting('kojachee.cancel_rpc', true) = 'on' then
      null;
    else
      raise exception 'Invalid order status transition: % -> %', old.status, new.status;
    end if;
  end if;
  return new;
end;
$order_guard$;

drop trigger if exists guard_order_status_transition on public.orders;
create trigger guard_order_status_transition
  before update of status on public.orders
  for each row execute function public.guard_order_status_transition();
