create function private.record_order_payment(p_order_id uuid,p_account_id uuid)
returns uuid language plpgsql security definer set search_path to public,pg_temp
as $function$
declare v_user_id uuid:=auth.uid();v_order public.orders%rowtype;v_transaction_id uuid;
begin
 if v_user_id is null or not private.can_manage_finance() then raise exception 'Finance permission required'; end if;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if v_order.status<>'delivered' then raise exception 'Only delivered orders can be marked as paid'; end if;
 if v_order.payment_status='paid' then raise exception 'Order is already marked as paid'; end if;
 if v_order.payment_status='refunded' or v_order.status in ('cancelled','refunded') then raise exception 'Cancelled or refunded orders cannot be collected'; end if;
 perform 1 from public.financial_accounts where id=p_account_id and is_active=true for update;
 if not found then raise exception 'Active financial account not found'; end if;
 insert into public.financial_transactions(account_id,direction,amount_toman,category,reference_type,reference_id,description,created_by)
 values(p_account_id,'in',v_order.total_toman,'وصول فروش سفارش','order',v_order.id,'وصول سفارش شماره '||v_order.order_number,v_user_id)
 returning id into v_transaction_id;
 update public.orders set payment_status='paid',updated_at=now() where id=v_order.id;
 return v_transaction_id;
end;
$function$;
revoke all on function private.record_order_payment(uuid,uuid) from public,anon;
grant execute on function private.record_order_payment(uuid,uuid) to authenticated,service_role;
create function public.record_order_payment(p_order_id uuid,p_account_id uuid)
returns uuid language sql security invoker set search_path to public,pg_temp
as $function$ select private.record_order_payment(p_order_id,p_account_id); $function$;
revoke all on function public.record_order_payment(uuid,uuid) from public,anon;
grant execute on function public.record_order_payment(uuid,uuid) to authenticated,service_role;
