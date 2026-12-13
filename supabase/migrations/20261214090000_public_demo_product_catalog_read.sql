-- Public demo products are display-only catalog records.
-- Keep checkout protections unchanged: private.create_cod_order still requires is_demo = false.

drop policy if exists "products public or owner read" on public.products;
create policy "products public or owner read" on public.products
for select to anon, authenticated
using (
  (
    status = 'published'
    and (
      is_demo = true
      or (seller_store_id is null or review_status = 'approved')
    )
  )
  or private.can_edit_content()
  or private.can_manage_inventory()
  or private.can_manage_orders()
  or private.can_manage_finance()
  or (seller_store_id is not null and private.is_store_owner(seller_store_id))
);

drop policy if exists "product media public read" on public.product_media;
create policy "product media public read" on public.product_media
for select to anon, authenticated
using (
  exists (
    select 1
    from public.products p
    where p.id = product_media.product_id
      and p.status = 'published'
      and (
        p.is_demo = true
        or (p.seller_store_id is null or p.review_status = 'approved')
      )
  )
  or private.can_manage_product(product_id)
);

drop policy if exists "product specs public read" on public.product_specifications;
create policy "product specs public read" on public.product_specifications
for select to anon, authenticated
using (
  exists (
    select 1
    from public.products p
    where p.id = product_specifications.product_id
      and p.status = 'published'
      and (
        p.is_demo = true
        or (p.seller_store_id is null or p.review_status = 'approved')
      )
  )
  or private.can_manage_product(product_id)
);
