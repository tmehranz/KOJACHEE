create or replace function private.set_order_shipping(p_order_id uuid,p_shipping_toman bigint)
returns bigint language plpgsql security definer set search_path=public,pg_temp
as $function$
declare v_subtotal bigint; v_discount bigint; v_status text; v_total bigint;
begin
 if auth.uid() is null or not private.can_manage_orders() then raise exception 'Order management permission required' using errcode='42501'; end if;
 if p_shipping_toman is null or p_shipping_toman<0 or p_shipping_toman>1000000000000 then raise exception 'Shipping amount is outside the permitted range'; end if;
 select subtotal_toman,coalesce(discount_toman,0),status into v_subtotal,v_discount,v_status
 from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if v_status not in ('pending','confirmed','processing') then raise exception 'Shipping can only be changed before dispatch'; end if;
 v_total:=greatest(0,v_subtotal+p_shipping_toman-v_discount);
 update public.orders set shipping_toman=p_shipping_toman,total_toman=v_total,updated_at=now() where id=p_order_id;
 return v_total;
end;
$function$;
