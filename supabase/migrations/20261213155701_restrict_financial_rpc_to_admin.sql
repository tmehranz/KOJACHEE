-- Financial marketplace operations are admin-only. Warehouse permissions remain
-- available for operational inventory/order functions, not platform finance controls.
create or replace function public.admin_set_marketplace_commission(p_commission_bps integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not private.is_admin() then raise exception 'Not authorized'; end if;
  if p_commission_bps is null or p_commission_bps < 0 or p_commission_bps > 5000 then
    raise exception 'Commission must be between 0 and 5000 basis points';
  end if;
  update public.marketplace_commission_settings
  set commission_bps = p_commission_bps, updated_at = now(), updated_by = auth.uid()
  where id = true;
  return p_commission_bps;
end;
$function$;

create or replace function public.admin_create_seller_settlement(p_seller_store_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare v_batch_id uuid; v_bps integer; v_gross bigint; v_commission bigint; v_net bigint;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Not authorized'; end if;
 perform 1 from public.seller_stores where id=p_seller_store_id and status='approved' for update;
 if not found then raise exception 'Approved seller store not found'; end if;
 select commission_bps into v_bps from public.marketplace_commission_settings where id=true;
 if v_bps is null then raise exception 'Commission settings are missing'; end if;
 select coalesce(sum(greatest(0,oi.line_total_toman-coalesce(oi.discount_allocated_toman,0))),0) into v_gross
 from public.order_items oi join public.orders o on o.id=oi.order_id
 where oi.seller_store_id=p_seller_store_id and oi.seller_status='delivered' and o.status='delivered' and o.payment_status='paid'
 and not exists(select 1 from public.seller_settlement_items si where si.order_item_id=oi.id);
 if v_gross<=0 then raise exception 'No eligible delivered and paid order items are available'; end if;
 v_commission:=round(v_gross::numeric*v_bps/10000)::bigint; v_net:=v_gross-v_commission;
 insert into public.seller_settlement_batches(seller_store_id,gross_toman,commission_toman,net_toman,commission_bps,created_by)
 values(p_seller_store_id,v_gross,v_commission,v_net,v_bps,auth.uid()) returning id into v_batch_id;
 insert into public.seller_settlement_items(batch_id,order_item_id,gross_toman,commission_toman,net_toman)
 select v_batch_id,eligible.id,greatest(0,eligible.line_total_toman-coalesce(eligible.discount_allocated_toman,0)),
   round(greatest(0,eligible.line_total_toman-coalesce(eligible.discount_allocated_toman,0))::numeric*v_bps/10000)::bigint,
   greatest(0,eligible.line_total_toman-coalesce(eligible.discount_allocated_toman,0))-
     round(greatest(0,eligible.line_total_toman-coalesce(eligible.discount_allocated_toman,0))::numeric*v_bps/10000)::bigint
 from public.order_items eligible join public.orders o on o.id=eligible.order_id
 where eligible.seller_store_id=p_seller_store_id and eligible.seller_status='delivered' and o.status='delivered' and o.payment_status='paid'
 and not exists(select 1 from public.seller_settlement_items si where si.order_item_id=eligible.id);
 update public.seller_settlement_batches b set gross_toman=t.gross,commission_toman=t.commission,net_toman=t.net
 from (select sum(gross_toman) gross,sum(commission_toman) commission,sum(net_toman) net from public.seller_settlement_items where batch_id=v_batch_id) t
 where b.id=v_batch_id;
 return v_batch_id;
end;
$function$;

create or replace function public.admin_mark_seller_settlement_paid(p_batch_id uuid, p_payment_reference text, p_payment_note text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not private.is_admin() then raise exception 'Not authorized'; end if;
  if length(trim(coalesce(p_payment_reference,''))) < 3 or length(p_payment_reference) > 160 then
    raise exception 'A valid payment reference is required';
  end if;
  update public.seller_settlement_batches
  set status='paid', payment_reference=trim(p_payment_reference),
      payment_note=left(trim(coalesce(p_payment_note,'')),1000),
      paid_at=now(), paid_by=auth.uid()
  where id=p_batch_id and status='pending';
  if not found then raise exception 'Pending settlement batch not found'; end if;
  return true;
end;
$function$;
