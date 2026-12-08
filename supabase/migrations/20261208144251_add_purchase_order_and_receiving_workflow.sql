create function private.create_purchase_order(p_supplier_id uuid,p_expected_at date,p_notes text,p_items jsonb)
returns uuid language plpgsql security definer set search_path to public,pg_temp
as $function$
declare v_user_id uuid:=auth.uid();v_item jsonb;v_product public.products%rowtype;v_order_id uuid;v_count integer;v_distinct_count integer;v_quantity integer;v_unit_cost bigint;v_total bigint:=0;
begin
 if v_user_id is null or not private.can_manage_inventory() then raise exception 'Inventory permission required'; end if;
 perform 1 from public.suppliers where id=p_supplier_id;if not found then raise exception 'Supplier not found';end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>50 then raise exception 'Purchase order must contain between 1 and 50 lines';end if;
 select count(*),count(distinct value->>'product_id') into v_count,v_distinct_count from jsonb_array_elements(p_items);
 if v_count<>v_distinct_count then raise exception 'Duplicate products are not allowed in a purchase order';end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(v_item)<>'object' or coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(v_item->>'quantity','') !~ '^[0-9]{1,5}$' or coalesce(v_item->>'unit_cost_toman','') !~ '^[0-9]{1,12}$' then raise exception 'Invalid purchase order line';end if;
  v_quantity:=(v_item->>'quantity')::integer;v_unit_cost:=(v_item->>'unit_cost_toman')::bigint;
  if v_quantity<1 or v_quantity>10000 then raise exception 'Purchase quantity is outside the permitted range';end if;
  select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_demo=false and status<>'archived';
  if not found then raise exception 'Purchase product is unavailable';end if;
  v_total:=v_total+(v_quantity::bigint*v_unit_cost);
 end loop;
 if v_total>1000000000000000 then raise exception 'Purchase order total is outside the permitted range';end if;
 insert into public.purchase_orders(supplier_id,status,total_toman,expected_at,notes,created_by) values(p_supplier_id,'draft',v_total,p_expected_at,left(coalesce(p_notes,''),2000),v_user_id) returning id into v_order_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
  insert into public.purchase_order_items(purchase_order_id,product_id,quantity_ordered,quantity_received,unit_cost_toman) values(v_order_id,(v_item->>'product_id')::uuid,(v_item->>'quantity')::integer,0,(v_item->>'unit_cost_toman')::bigint);
 end loop;
 return v_order_id;
end;$function$;
create function private.receive_purchase_order(p_purchase_order_id uuid,p_items jsonb)
returns boolean language plpgsql security definer set search_path to public,pg_temp
as $function$
declare v_user_id uuid:=auth.uid();v_order public.purchase_orders%rowtype;v_item jsonb;v_line public.purchase_order_items%rowtype;v_quantity integer;v_count integer;v_distinct_count integer;v_remaining integer;v_all_received boolean;
begin
 if v_user_id is null or not private.can_manage_inventory() then raise exception 'Inventory permission required';end if;
 select * into v_order from public.purchase_orders where id=p_purchase_order_id for update;if not found then raise exception 'Purchase order not found';end if;
 if v_order.status in ('cancelled','received') then raise exception 'Purchase order cannot receive more items';end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>50 then raise exception 'Receipt must contain between 1 and 50 lines';end if;
 select count(*),count(distinct value->>'purchase_order_item_id') into v_count,v_distinct_count from jsonb_array_elements(p_items);
 if v_count<>v_distinct_count then raise exception 'Duplicate receipt lines are not allowed';end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if coalesce(v_item->>'purchase_order_item_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(v_item->>'quantity','') !~ '^[0-9]{1,5}$' then raise exception 'Invalid receipt line';end if;
  v_quantity:=(v_item->>'quantity')::integer;if v_quantity<1 or v_quantity>10000 then raise exception 'Receipt quantity is outside the permitted range';end if;
  select * into v_line from public.purchase_order_items where id=(v_item->>'purchase_order_item_id')::uuid and purchase_order_id=p_purchase_order_id for update;if not found then raise exception 'Purchase order item not found';end if;
  v_remaining:=v_line.quantity_ordered-v_line.quantity_received;if v_quantity>v_remaining then raise exception 'Receipt quantity exceeds remaining ordered quantity';end if;
  update public.purchase_order_items set quantity_received=quantity_received+v_quantity where id=v_line.id;
  insert into public.inventory_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,note,created_by) values(v_line.product_id,'purchase_receipt',v_quantity,'purchase_order',p_purchase_order_id,'رسید خرید ثبت‌شده',v_user_id);
 end loop;
 select not exists(select 1 from public.purchase_order_items where purchase_order_id=p_purchase_order_id and quantity_received<quantity_ordered) into v_all_received;
 update public.purchase_orders set status=case when v_all_received then 'received' else 'partially_received' end,updated_at=now() where id=p_purchase_order_id;
 return v_all_received;
end;$function$;
revoke all on function private.create_purchase_order(uuid,date,text,jsonb) from public,anon;
revoke all on function private.receive_purchase_order(uuid,jsonb) from public,anon;
grant execute on function private.create_purchase_order(uuid,date,text,jsonb) to authenticated,service_role;
grant execute on function private.receive_purchase_order(uuid,jsonb) to authenticated,service_role;
create function public.create_purchase_order(p_supplier_id uuid,p_expected_at date,p_notes text,p_items jsonb) returns uuid language sql security invoker set search_path to public,pg_temp as $function$ select private.create_purchase_order(p_supplier_id,p_expected_at,p_notes,p_items); $function$;
create function public.receive_purchase_order(p_purchase_order_id uuid,p_items jsonb) returns boolean language sql security invoker set search_path to public,pg_temp as $function$ select private.receive_purchase_order(p_purchase_order_id,p_items); $function$;
revoke all on function public.create_purchase_order(uuid,date,text,jsonb) from public,anon;
revoke all on function public.receive_purchase_order(uuid,jsonb) from public,anon;
grant execute on function public.create_purchase_order(uuid,date,text,jsonb) to authenticated,service_role;
grant execute on function public.receive_purchase_order(uuid,jsonb) to authenticated,service_role;
