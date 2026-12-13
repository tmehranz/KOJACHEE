-- Consolidate equivalent permissive policies without widening access.
drop policy if exists "product questions admin update" on public.product_questions;
drop policy if exists "product questions owner update pending" on public.product_questions;
create policy "product questions admin or owner update" on public.product_questions
for update to authenticated
using (private.can_edit_content() or (user_id = (select auth.uid()) and status = 'pending'))
with check (private.can_edit_content() or (user_id = (select auth.uid()) and status = 'pending'));

drop policy if exists "product reviews admin update" on public.product_reviews;
drop policy if exists "product reviews owner update pending" on public.product_reviews;
create policy "product reviews admin or owner update" on public.product_reviews
for update to authenticated
using (private.can_edit_content() or (user_id = (select auth.uid()) and status = 'pending'))
with check (private.can_edit_content() or (user_id = (select auth.uid()) and status = 'pending'));

drop policy if exists "products editor delete" on public.products;
drop policy if exists "products seller own delete" on public.products;
create policy "products editor or seller delete" on public.products
for delete to authenticated
using (private.can_edit_content() or (seller_store_id is not null and private.is_store_owner(seller_store_id)));

drop policy if exists "products editor insert" on public.products;
drop policy if exists "products seller own insert" on public.products;
create policy "products editor or seller insert" on public.products
for insert to authenticated
with check (private.can_edit_content() or (seller_store_id is not null and private.is_store_owner(seller_store_id) and is_demo = false));

drop policy if exists "products public published read" on public.products;
drop policy if exists "products seller own read" on public.products;
create policy "products public or owner read" on public.products
for select to anon, authenticated
using (
  (status = 'published' and is_demo = false and (seller_store_id is null or review_status = 'approved'))
  or private.can_edit_content()
  or private.can_manage_inventory()
  or private.can_manage_orders()
  or private.can_manage_finance()
  or (seller_store_id is not null and private.is_store_owner(seller_store_id))
);

drop policy if exists "products editor update" on public.products;
drop policy if exists "products seller own update" on public.products;
create policy "products editor or seller update" on public.products
for update to authenticated
using (private.can_edit_content() or (seller_store_id is not null and private.is_store_owner(seller_store_id)))
with check (private.can_edit_content() or (seller_store_id is not null and private.is_store_owner(seller_store_id)));

drop policy if exists "seller stores admin update" on public.seller_stores;
drop policy if exists "seller stores owner profile update" on public.seller_stores;
create policy "seller stores admin or owner update" on public.seller_stores
for update to authenticated
using (private.is_admin() or owner_user_id = (select auth.uid()))
with check (private.is_admin() or owner_user_id = (select auth.uid()));
