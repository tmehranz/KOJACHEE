-- Product-specific shipping: one base charge per product line plus an optional
-- incremental charge for each additional unit of the same product.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS shipping_fee_toman bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shipping_additional_unit_toman bigint NOT NULL DEFAULT 0;

ALTER TABLE public.products
  ADD CONSTRAINT products_shipping_fee_toman_check
    CHECK (shipping_fee_toman BETWEEN 0 AND 1000000000),
  ADD CONSTRAINT products_shipping_additional_unit_toman_check
    CHECK (shipping_additional_unit_toman BETWEEN 0 AND 1000000000);

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS shipping_toman bigint NOT NULL DEFAULT 0;

ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_shipping_toman_check
    CHECK (shipping_toman BETWEEN 0 AND 1000000000000);

CREATE OR REPLACE FUNCTION private.create_cod_order(
  p_items jsonb,
  p_shipping_address jsonb,
  p_customer_note text DEFAULT NULL::text
)
RETURNS TABLE(order_id uuid, order_number bigint, total_toman bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity integer;
  v_order_id uuid;
  v_order_number bigint;
  v_customer_id uuid;
  v_email text;
  v_subtotal bigint := 0;
  v_shipping bigint := 0;
  v_line_shipping bigint := 0;
  v_total bigint := 0;
  v_count integer := 0;
  v_distinct_count integer := 0;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Cart must be a JSON array'; end if;
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then raise exception 'Cart must contain between 1 and 50 items'; end if;
  if jsonb_typeof(p_shipping_address) is distinct from 'object' then raise exception 'Shipping address must be a JSON object'; end if;
  if length(coalesce(p_shipping_address->>'recipient_name','')) not between 2 and 100
     or length(coalesce(p_shipping_address->>'phone','')) not between 8 and 20
     or length(coalesce(p_shipping_address->>'address','')) not between 10 and 1000 then
    raise exception 'A valid recipient name, phone and shipping address are required';
  end if;

  select count(*),count(distinct value->>'product_id')
    into v_count,v_distinct_count
    from jsonb_array_elements(p_items);
  if v_count<>v_distinct_count then raise exception 'Duplicate product lines are not allowed'; end if;

  -- Lock every product, verify stock, and calculate shipping from server-side
  -- product rates. Client-submitted prices or shipping amounts are never trusted.
  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item)<>'object'
       or coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(v_item->>'quantity','') !~ '^[0-9]{1,3}$' then
      raise exception 'Invalid cart item';
    end if;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity<1 or v_quantity>20 then raise exception 'Each product quantity must be between 1 and 20'; end if;
    select * into v_product from public.products p
      where p.id=(v_item->>'product_id')::uuid and p.status='published' and p.is_demo=false
      for update;
    if not found then raise exception 'Product is unavailable'; end if;
    if v_product.stock_quantity<v_quantity then raise exception 'Insufficient stock for product %',v_product.name; end if;
    v_subtotal := v_subtotal+(v_product.price_toman*v_quantity);
    v_line_shipping := v_product.shipping_fee_toman
      + ((v_quantity-1)::bigint * v_product.shipping_additional_unit_toman);
    v_shipping := v_shipping + v_line_shipping;
    if v_shipping > 1000000000000 then raise exception 'Shipping total exceeds the permitted range'; end if;
  end loop;

  select email into v_email from auth.users where id=v_user_id;
  insert into public.customers(profile_id,full_name,phone,email)
  values(v_user_id,trim(p_shipping_address->>'recipient_name'),trim(p_shipping_address->>'phone'),v_email)
  on conflict (profile_id) where profile_id is not null
  do update set
    full_name=excluded.full_name,
    phone=excluded.phone,
    email=coalesce(excluded.email,public.customers.email),
    updated_at=now()
  returning id into v_customer_id;

  v_total := v_subtotal+v_shipping;
  insert into public.orders(customer_id,user_id,status,payment_status,payment_method,subtotal_toman,shipping_toman,total_toman,shipping_address,customer_note)
  values(v_customer_id,v_user_id,'pending','unpaid','cash_on_delivery',v_subtotal,v_shipping,v_total,p_shipping_address,left(coalesce(p_customer_note,''),1000))
  returning id,orders.order_number into v_order_id,v_order_number;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid for update;
    v_line_shipping := v_product.shipping_fee_toman
      + ((v_quantity-1)::bigint * v_product.shipping_additional_unit_toman);
    insert into public.order_items(order_id,product_id,product_name_snapshot,sku_snapshot,quantity,unit_price_toman,line_total_toman,shipping_toman)
    values(v_order_id,v_product.id,v_product.name,v_product.sku,v_quantity,v_product.price_toman,v_product.price_toman*v_quantity,v_line_shipping);
    insert into public.inventory_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,note,created_by)
    values(v_product.id,'sale',-v_quantity,'order',v_order_id,'رزرو موجودی سفارش پرداخت در محل',v_user_id);
  end loop;
  return query select v_order_id,v_order_number,v_total;
end;
$function$;
