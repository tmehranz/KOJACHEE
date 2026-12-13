-- Targeted performance hardening based on live Supabase advisor findings.
create index if not exists discount_coupon_usages_customer_id_idx on public.discount_coupon_usages(customer_id);
create index if not exists discount_coupons_created_by_idx on public.discount_coupons(created_by);
create index if not exists marketplace_commission_settings_updated_by_idx on public.marketplace_commission_settings(updated_by);
create index if not exists order_item_return_requests_order_id_idx on public.order_item_return_requests(order_id);
create index if not exists order_item_return_requests_updated_by_idx on public.order_item_return_requests(updated_by);
create index if not exists order_status_history_changed_by_idx on public.order_status_history(changed_by);
create index if not exists product_questions_answered_by_idx on public.product_questions(answered_by);
create index if not exists seller_settlement_batches_created_by_idx on public.seller_settlement_batches(created_by);
create index if not exists seller_settlement_batches_paid_by_idx on public.seller_settlement_batches(paid_by);

drop policy if exists "discount usages owner or admin read" on public.discount_coupon_usages;
create policy "discount usages owner or admin read" on public.discount_coupon_usages
for select to authenticated
using (customer_id = (select auth.uid()) or (select public.can_manage_orders()));

drop policy if exists "settlement batches seller or admin read" on public.seller_settlement_batches;
create policy "settlement batches seller or admin read" on public.seller_settlement_batches
for select to authenticated
using ((select public.can_manage_orders()) or exists (
  select 1 from public.seller_stores s
  where s.id = seller_settlement_batches.seller_store_id
    and s.owner_user_id = (select auth.uid())
));

drop policy if exists "settlement items seller or admin read" on public.seller_settlement_items;
create policy "settlement items seller or admin read" on public.seller_settlement_items
for select to authenticated
using ((select public.can_manage_orders()) or exists (
  select 1 from public.seller_settlement_batches b
  join public.seller_stores s on s.id = b.seller_store_id
  where b.id = seller_settlement_items.batch_id
    and s.owner_user_id = (select auth.uid())
));

drop policy if exists "return requests customer seller admin read" on public.order_item_return_requests;
create policy "return requests customer seller admin read" on public.order_item_return_requests
for select to authenticated
using (
  customer_id = (select auth.uid())
  or (select public.can_manage_orders())
  or exists (
    select 1 from public.seller_stores s
    where s.id = order_item_return_requests.seller_store_id
      and s.owner_user_id = (select auth.uid())
  )
);
