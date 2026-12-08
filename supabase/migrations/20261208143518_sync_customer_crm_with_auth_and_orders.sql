create unique index if not exists customers_profile_id_uidx
  on public.customers(profile_id) where profile_id is not null;

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer
set search_path to public, pg_temp
as $function$
declare v_role text; v_name text;
begin
  v_name := coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),nullif(split_part(coalesce(new.email,''),'@',1),''),'مشتری جدید');
  insert into public.profiles(id,display_name,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'display_name',''),'customer')
  on conflict (id) do nothing;
  select role into v_role from public.profiles where id=new.id;
  if v_role='customer' then
    insert into public.customers(profile_id,full_name,phone,email)
    values(new.id,v_name,nullif(new.raw_user_meta_data->>'phone',''),new.email)
    on conflict (profile_id) where profile_id is not null
    do update set full_name=excluded.full_name,phone=coalesce(excluded.phone,public.customers.phone),email=coalesce(excluded.email,public.customers.email),updated_at=now();
  end if;
  return new;
end;
$function$;

create or replace function private.create_cod_order(
  p_items jsonb,p_shipping_address jsonb,p_customer_note text default null
)
returns table(order_id uuid,order_number bigint,total_toman bigint)
language plpgsql security definer set search_path to public,pg_temp
as $function$
declare
  v_user_id uuid:=auth.uid(); v_item jsonb; v_product public.products%rowtype;
  v_quantity integer; v_order_id uuid; v_order_number bigint; v_customer_id uuid; v_email text;
  v_subtotal bigint:=0; v_shipping bigint:=0; v_total bigint:=0; v_shipping_text text;
  v_count integer:=0; v_distinct_count integer:=0;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>50 then raise exception 'Cart must contain between 1 and 50 items'; end if;
  if jsonb_typeof(p_shipping_address) is distinct from 'object' then raise exception 'Shipping address must be a JSON object'; end if;
  if length(coalesce(p_shipping_address->>'recipient_name','')) not between 2 and 100 or length(coalesce(p_shipping_address->>'phone','')) not between 8 and 20 or length(coalesce(p_shipping_address->>'address','')) not between 10 and 1000 then raise exception 'A valid recipient name, phone and shipping address are required'; end if;
  select settings->>'shippingFeeToman' into v_shipping_text from public.site_settings where id='global';
  if v_shipping_text is null or v_shipping_text !~ '^[0-9]{1,12}$' then raise exception 'Shipping fee is not configured'; end if;
  v_shipping:=v_shipping_text::bigint;
  if v_shipping>1000000000 then raise exception 'Configured shipping fee is outside the permitted range'; end if;
  select count(*),count(distinct value->>'product_id') into v_count,v_distinct_count from jsonb_array_elements(p_items);
  if v_count<>v_distinct_count then raise exception 'Duplicate product lines are not allowed'; end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item)<>'object' or coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(v_item->>'quantity','') !~ '^[0-9]{1,3}$' then raise exception 'Invalid cart item'; end if;
    v_quantity:=(v_item->>'quantity')::integer;
    if v_quantity<1 or v_quantity>20 then raise exception 'Each product quantity must be between 1 and 20'; end if;
    select * into v_product from public.products p where p.id=(v_item->>'product_id')::uuid and p.status='published' and p.is_demo=false for update;
    if not found then raise exception 'Product is unavailable'; end if;
    if v_product.stock_quantity<v_quantity then raise exception 'Insufficient stock for product %',v_product.name; end if;
    v_subtotal:=v_subtotal+(v_product.price_toman*v_quantity);
  end loop;
  select email into v_email from auth.users where id=v_user_id;
  insert into public.customers(profile_id,full_name,phone,email)
  values(v_user_id,trim(p_shipping_address->>'recipient_name'),trim(p_shipping_address->>'phone'),v_email)
  on conflict (profile_id) where profile_id is not null
  do update set full_name=excluded.full_name,phone=excluded.phone,email=coalesce(excluded.email,public.customers.email),updated_at=now()
  returning id into v_customer_id;
  v_total:=v_subtotal+v_shipping;
  insert into public.orders(customer_id,user_id,status,payment_status,payment_method,subtotal_toman,shipping_toman,total_toman,shipping_address,customer_note)
  values(v_customer_id,v_user_id,'pending','unpaid','cash_on_delivery',v_subtotal,v_shipping,v_total,p_shipping_address,left(coalesce(p_customer_note,''),1000))
  returning id,orders.order_number into v_order_id,v_order_number;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity:=(v_item->>'quantity')::integer;
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid for update;
    insert into public.order_items(order_id,product_id,product_name_snapshot,sku_snapshot,quantity,unit_price_toman,line_total_toman)
    values(v_order_id,v_product.id,v_product.name,v_product.sku,v_quantity,v_product.price_toman,v_product.price_toman*v_quantity);
    insert into public.inventory_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,note,created_by)
    values(v_product.id,'sale',-v_quantity,'order',v_order_id,'رزرو موجودی سفارش پرداخت در محل',v_user_id);
  end loop;
  return query select v_order_id,v_order_number,v_total;
end;
$function$;
