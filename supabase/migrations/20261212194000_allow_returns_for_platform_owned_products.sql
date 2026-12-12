create or replace function public.request_order_item_return(p_order_item_id uuid,p_reason text,p_details text default '')
returns uuid language plpgsql security definer set search_path=public,pg_temp
as $fn$
declare v_item public.order_items%rowtype; v_order public.orders%rowtype; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_reason not in ('damaged','wrong_item','not_as_described','missing_parts','changed_mind','other') then raise exception 'Invalid return reason'; end if;
 if length(coalesce(p_details,''))>1500 then raise exception 'Details are too long'; end if;
 select * into v_item from public.order_items where id=p_order_item_id for update;
 if not found then raise exception 'Order item not found'; end if;
 select * into v_order from public.orders where id=v_item.order_id for update;
 if v_order.user_id is distinct from auth.uid() then raise exception 'Not authorized'; end if;
 if v_order.status<>'delivered' or (v_item.seller_store_id is not null and v_item.seller_status<>'delivered') or v_order.payment_status<>'paid' then
   raise exception 'Only delivered and paid order items can be returned';
 end if;
 insert into public.order_item_return_requests(order_item_id,order_id,customer_id,seller_store_id,reason,details)
 values(v_item.id,v_order.id,auth.uid(),v_item.seller_store_id,p_reason,left(trim(coalesce(p_details,'')),1500))
 returning id into v_id;
 return v_id;
exception when unique_violation then raise exception 'A return request already exists for this order item';
end;
$fn$;
