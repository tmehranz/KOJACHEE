-- Keep multi-seller order aggregate status aligned with the guarded order lifecycle.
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
  v_order_current_status text;
  v_event text;
  v_has_owner_items boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select oi.* into v_item from public.order_items oi
  where oi.id=p_order_item_id for update;
  if not found then raise exception 'Order item not found'; end if;
  if v_item.seller_store_id is null or not private.is_store_owner(v_item.seller_store_id) then
    raise exception 'Not authorized for this seller order';
  end if;
  select o.status into v_order_current_status from public.orders o where o.id=v_item.order_id for update;
  if v_order_current_status is null then raise exception 'Order not found'; end if;
  if v_order_current_status in ('cancelled','refunded') then raise exception 'Cancelled orders cannot be fulfilled'; end if;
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

  -- Owner-managed product lines are intentionally excluded: the warehouse/admin
  -- workflow remains responsible for the parent order when a cart is mixed.
  select exists(select 1 from public.order_items oi
    where oi.order_id=v_item.order_id and oi.seller_store_id is null)
  into v_has_owner_items;

  if not v_has_owner_items then
    select case
      when bool_and(oi.seller_status='delivered') then 'delivered'
      when bool_and(oi.seller_status in ('shipped','delivered')) then 'shipped'
      when bool_and(oi.seller_status in ('preparing','shipped','delivered')) then 'processing'
      when bool_and(oi.seller_status in ('accepted','preparing','shipped','delivered')) then 'confirmed'
      else null end
    into v_order_status
    from public.order_items oi where oi.order_id=v_item.order_id;

    -- Advance only one valid step at a time; never move an order backwards.
    update public.orders set status=v_order_status,updated_at=now()
    where id=v_item.order_id and (
      (status='pending' and v_order_status='confirmed')
      or (status='confirmed' and v_order_status='processing')
      or (status='processing' and v_order_status='shipped')
      or (status='shipped' and v_order_status='delivered')
    );
  end if;
  return true;
end;
$$;

revoke all on function public.update_seller_order_item(uuid,text,text,text) from public, anon;
grant execute on function public.update_seller_order_item(uuid,text,text,text) to authenticated;
