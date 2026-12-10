create or replace function public.get_purchase_order_timeline(p_purchase_order_id uuid)
returns table(id uuid,event_type text,from_status text,to_status text,note text,actor_id uuid,created_at timestamptz)
language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 if auth.uid() is null or not private.can_manage_inventory() then raise exception 'Inventory permission required'; end if;
 if not exists(select 1 from public.purchase_orders po where po.id=p_purchase_order_id) then raise exception 'Purchase order not found'; end if;
 return query select e.id,e.event_type,e.from_status,e.to_status,e.note,e.actor_id,e.created_at
 from public.purchase_order_events e where e.purchase_order_id=p_purchase_order_id order by e.created_at,e.id;
end $$;

revoke all on function public.mark_purchase_order_sent(uuid) from public,anon;
revoke all on function public.get_supplier_product_price_history(uuid) from public,anon;
revoke all on function public.get_purchase_order_timeline(uuid) from public,anon;
grant execute on function public.mark_purchase_order_sent(uuid) to authenticated,service_role;
grant execute on function public.get_supplier_product_price_history(uuid) to authenticated,service_role;
grant execute on function public.get_purchase_order_timeline(uuid) to authenticated,service_role;
