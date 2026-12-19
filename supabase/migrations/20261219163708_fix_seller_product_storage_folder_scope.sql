-- Qualify the outer storage object path inside the products EXISTS subquery.
-- Without qualification, "name" resolves to products.name and seller uploads
-- are compared against the product title instead of the storage folder path.

drop policy if exists "kojachee product media owner upload" on storage.objects;
create policy "kojachee product media owner upload" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'kojachee-product-media'
  and (
    private.can_edit_content()
    or (
      array_length(storage.foldername(name),1) >= 2
      and private.is_store_owner((storage.foldername(name))[1]::uuid)
      and exists (
        select 1 from public.products p
        where p.id = (storage.foldername(storage.objects.name))[2]::uuid
          and p.seller_store_id = (storage.foldername(storage.objects.name))[1]::uuid
      )
    )
  )
);

drop policy if exists "kojachee product media owner update" on storage.objects;
create policy "kojachee product media owner update" on storage.objects
for update to authenticated
using (
  bucket_id = 'kojachee-product-media'
  and (
    private.can_edit_content()
    or (
      array_length(storage.foldername(name),1) >= 2
      and private.is_store_owner((storage.foldername(name))[1]::uuid)
      and exists (
        select 1 from public.products p
        where p.id = (storage.foldername(storage.objects.name))[2]::uuid
          and p.seller_store_id = (storage.foldername(storage.objects.name))[1]::uuid
      )
    )
  )
)
with check (
  bucket_id = 'kojachee-product-media'
  and (
    private.can_edit_content()
    or (
      array_length(storage.foldername(name),1) >= 2
      and private.is_store_owner((storage.foldername(name))[1]::uuid)
      and exists (
        select 1 from public.products p
        where p.id = (storage.foldername(storage.objects.name))[2]::uuid
          and p.seller_store_id = (storage.foldername(storage.objects.name))[1]::uuid
      )
    )
  )
);

drop policy if exists "kojachee product media owner delete" on storage.objects;
create policy "kojachee product media owner delete" on storage.objects
for delete to authenticated
using (
  bucket_id = 'kojachee-product-media'
  and (
    private.can_edit_content()
    or (
      array_length(storage.foldername(name),1) >= 2
      and private.is_store_owner((storage.foldername(name))[1]::uuid)
      and exists (
        select 1 from public.products p
        where p.id = (storage.foldername(storage.objects.name))[2]::uuid
          and p.seller_store_id = (storage.foldername(storage.objects.name))[1]::uuid
      )
    )
  )
);
