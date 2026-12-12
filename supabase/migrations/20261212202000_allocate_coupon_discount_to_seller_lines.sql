alter table public.order_items add column if not exists discount_allocated_toman bigint not null default 0 check (discount_allocated_toman>=0);

create or replace function public.create_cod_order_with_coupon(p_items jsonb,p_shipping_address jsonb,p_customer_note text default null,p_coupon_code text default null)
returns table(order_id uuid,order_number bigint,total_toman bigint,discount_toman bigint)
language plpgsql security definer set search_path=public,pg_temp
as $fn$
declare v_coupon public.discount_coupons%rowtype; v_created record; v_subtotal bigint; v_discount bigint; v_uses integer;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if nullif(trim(coalesce(p_coupon_code,'')),'') is null then
   return query select created.order_id,created.order_number,created.total_toman,0::bigint from public.create_cod_order(p_items,p_shipping_address,p_customer_note) created;
   return;
 end if;
 select * into v_coupon from public.discount_coupons where code=upper(trim(p_coupon_code)) and is_active=true for update;
 if not found then raise exception 'کد تخفیف معتبر یا فعال نیست'; end if;
 if now()<v_coupon.starts_at or (v_coupon.expires_at is not null and now()>v_coupon.expires_at) then raise exception 'زمان استفاده از این کد تخفیف معتبر نیست'; end if;
 select count(*) into v_uses from public.discount_coupon_usages where coupon_id=v_coupon.id;
 if v_coupon.usage_limit is not null and v_uses>=v_coupon.usage_limit then raise exception 'ظرفیت استفاده از این کد تخفیف تکمیل شده است'; end if;
 select count(*) into v_uses from public.discount_coupon_usages where coupon_id=v_coupon.id and customer_id=auth.uid();
 if v_uses>=v_coupon.per_customer_limit then raise exception 'سهمیه استفاده شما از این کد تخفیف تکمیل شده است'; end if;
 for v_created in select * from public.create_cod_order(p_items,p_shipping_address,p_customer_note)
 loop
   select subtotal_toman into v_subtotal from public.orders where id=v_created.order_id;
   if v_subtotal<v_coupon.min_subtotal_toman then raise exception 'مبلغ سبد خرید به حداقل لازم برای این کد تخفیف نرسیده است'; end if;
   if v_coupon.discount_type='percent' then
     v_discount:=round(v_subtotal::numeric*v_coupon.discount_value/10000)::bigint;
     if v_coupon.max_discount_toman is not null then v_discount:=least(v_discount,v_coupon.max_discount_toman); end if;
   else v_discount:=least(v_subtotal,v_coupon.discount_value::bigint); end if;
   v_discount:=least(v_subtotal,greatest(0,v_discount));
   if v_discount<=0 then raise exception 'مبلغ تخفیف معتبر نیست'; end if;
   with base as (
     select oi.id,row_number() over(order by oi.id) rn,count(*) over() cnt,
       floor(v_discount::numeric*oi.line_total_toman/v_subtotal)::bigint base_discount,
       sum(floor(v_discount::numeric*oi.line_total_toman/v_subtotal)::bigint) over(order by oi.id rows between unbounded preceding and 1 preceding) prior_discount
     from public.order_items oi where oi.order_id=v_created.order_id
   )
   update public.order_items oi set discount_allocated_toman=case when base.rn=base.cnt then v_discount-coalesce(base.prior_discount,0) else base.base_discount end
   from base where oi.id=base.id;
   insert into public.discount_coupon_usages(coupon_id,customer_id,order_id,discount_toman) values(v_coupon.id,auth.uid(),v_created.order_id,v_discount);
   update public.orders set discount_toman=v_discount,coupon_code=v_coupon.code,total_toman=greatest(0,subtotal_toman+shipping_toman-v_discount),updated_at=now() where id=v_created.order_id;
   return query select v_created.order_id,v_created.order_number,(select o.total_toman from public.orders o where o.id=v_created.order_id),v_discount;
 end loop;
end;
$fn$;
revoke all on function public.create_cod_order_with_coupon(jsonb,jsonb,text,text) from public,anon;
grant execute on function public.create_cod_order_with_coupon(jsonb,jsonb,text,text) to authenticated;

create or replace function public.admin_create_seller_settlement(p_seller_store_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp
as $fn$
declare v_batch_id uuid; v_bps integer; v_gross bigint; v_commission bigint; v_net bigint;
begin
 if auth.uid() is null or not public.can_manage_orders() then raise exception 'Not authorized'; end if;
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
   greatest(0,eligible.line_total_toman-coalesce(eligible.discount_allocated_toman,0))-round(greatest(0,eligible.line_total_toman-coalesce(eligible.discount_allocated_toman,0))::numeric*v_bps/10000)::bigint
 from public.order_items eligible join public.orders o on o.id=eligible.order_id
 where eligible.seller_store_id=p_seller_store_id and eligible.seller_status='delivered' and o.status='delivered' and o.payment_status='paid'
 and not exists(select 1 from public.seller_settlement_items si where si.order_item_id=eligible.id);
 update public.seller_settlement_batches b set gross_toman=t.gross,commission_toman=t.commission,net_toman=t.net
 from (select sum(gross_toman) gross,sum(commission_toman) commission,sum(net_toman) net from public.seller_settlement_items where batch_id=v_batch_id) t where b.id=v_batch_id;
 return v_batch_id;
end;
$fn$;
revoke all on function public.admin_create_seller_settlement(uuid) from public,anon;
grant execute on function public.admin_create_seller_settlement(uuid) to authenticated;
