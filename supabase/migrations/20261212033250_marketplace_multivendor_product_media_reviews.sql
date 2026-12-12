-- KOJACHEE marketplace foundation: seller stores, product media/specifications/reviews.
create table public.seller_stores (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  store_name text not null check (char_length(btrim(store_name)) between 2 and 100),
  brand_name text not null check (char_length(btrim(brand_name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$'),
  description text not null default '' check (char_length(description) <= 1200),
  logo_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  rejection_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index seller_stores_status_idx on public.seller_stores(status, created_at desc);
create trigger seller_stores_set_updated_at before update on public.seller_stores for each row execute function public.set_updated_at();

alter table public.products add column seller_store_id uuid references public.seller_stores(id) on delete restrict;
alter table public.products add column review_status text not null default 'approved' check (review_status in ('pending','approved','rejected'));
create index products_seller_store_idx on public.products(seller_store_id, updated_at desc);
create index products_public_marketplace_idx on public.products(status, review_status, seller_store_id) where is_demo = false;

create table public.product_specifications (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  value text not null check (char_length(btrim(value)) between 1 and 300),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique(product_id, label)
);
create index product_specifications_product_idx on public.product_specifications(product_id, sort_order);

create table public.product_media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  media_type text not null check (media_type in ('image','video')),
  media_url text not null check (media_url ~ '^https?://'),
  storage_path text,
  alt_text text not null default '' check (char_length(alt_text) <= 300),
  is_primary boolean not null default false,
  sort_order integer not null default 0,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index product_media_product_idx on public.product_media(product_id, sort_order);
create unique index product_media_one_primary_idx on public.product_media(product_id) where is_primary;

create table public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  title text not null default '' check (char_length(title) <= 120),
  body text not null check (char_length(btrim(body)) between 5 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(product_id, user_id)
);
create index product_reviews_public_idx on public.product_reviews(product_id, status, created_at desc);
create trigger product_reviews_set_updated_at before update on public.product_reviews for each row execute function public.set_updated_at();

create or replace function private.is_store_owner(p_store_id uuid)
returns boolean language sql stable security definer set search_path = public, private, pg_temp
as $$
  select exists (select 1 from public.seller_stores s
    where s.id = p_store_id and s.owner_user_id = (select auth.uid()) and s.status = 'approved');
$$;

create or replace function private.can_manage_product(p_product_id uuid)
returns boolean language sql stable security definer set search_path = public, private, pg_temp
as $$
  select private.can_edit_content() or exists (
    select 1 from public.products p where p.id = p_product_id
      and p.seller_store_id is not null and private.is_store_owner(p.seller_store_id)
  );
$$;

create or replace function private.enforce_seller_product_review()
returns trigger language plpgsql security definer set search_path = public, private, pg_temp
as $$
begin
  if auth.uid() is not null and not private.can_edit_content() then
    if new.seller_store_id is null or not private.is_store_owner(new.seller_store_id) then
      raise exception 'فقط فروشنده تأییدشده می‌تواند محصول فروشگاه خودش را مدیریت کند.';
    end if;
    if tg_op = 'UPDATE' and old.seller_store_id is distinct from new.seller_store_id then
      raise exception 'انتقال محصول بین فروشگاه‌ها مجاز نیست.';
    end if;
    new.status := 'draft';
    new.review_status := 'pending';
    new.published_at := null;
  end if;
  return new;
end;
$$;
create trigger products_seller_review_guard before insert or update on public.products for each row execute function private.enforce_seller_product_review();

create or replace function private.protect_seller_store_status()
returns trigger language plpgsql security definer set search_path = public, private, pg_temp
as $$
begin
  if old.owner_user_id = (select auth.uid()) and not private.is_admin() then
    if new.status is distinct from old.status or new.owner_user_id is distinct from old.owner_user_id
       or new.rejection_note is distinct from old.rejection_note then
      raise exception 'وضعیت و مالکیت فروشگاه فقط توسط مدیر کجاچی قابل تغییر است.';
    end if;
  end if;
  return new;
end;
$$;
create trigger seller_stores_protect_status before update on public.seller_stores for each row execute function private.protect_seller_store_status();

alter table public.seller_stores enable row level security;
alter table public.product_specifications enable row level security;
alter table public.product_media enable row level security;
alter table public.product_reviews enable row level security;

create policy "seller stores public approved read" on public.seller_stores for select to anon, authenticated
using (status = 'approved' or owner_user_id = (select auth.uid()) or private.is_admin());
create policy "seller stores owner request" on public.seller_stores for insert to authenticated
with check (owner_user_id = (select auth.uid()) and status = 'pending');
create policy "seller stores owner profile update" on public.seller_stores for update to authenticated
using (owner_user_id = (select auth.uid()) or private.is_admin())
with check (owner_user_id = (select auth.uid()) or private.is_admin());
create policy "seller stores admin delete" on public.seller_stores for delete to authenticated using (private.is_admin());

create policy "products seller own read" on public.products for select to authenticated
using (seller_store_id is not null and private.is_store_owner(seller_store_id));
create policy "products seller own insert" on public.products for insert to authenticated
with check (seller_store_id is not null and private.is_store_owner(seller_store_id) and is_demo = false);
create policy "products seller own update" on public.products for update to authenticated
using (seller_store_id is not null and private.is_store_owner(seller_store_id))
with check (seller_store_id is not null and private.is_store_owner(seller_store_id));
create policy "products seller own delete" on public.products for delete to authenticated
using (seller_store_id is not null and private.is_store_owner(seller_store_id));

drop policy if exists "products public published read" on public.products;
create policy "products public published read" on public.products for select to anon, authenticated using (
  (status = 'published' and is_demo = false and (seller_store_id is null or review_status = 'approved'))
  or private.can_edit_content() or private.can_manage_inventory() or private.can_manage_orders() or private.can_manage_finance()
);

create policy "product specs public read" on public.product_specifications for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and p.status = 'published'
    and p.is_demo = false and (p.seller_store_id is null or p.review_status = 'approved'))
  or private.can_manage_product(product_id)
);
create policy "product specs owner insert" on public.product_specifications for insert to authenticated with check (private.can_manage_product(product_id));
create policy "product specs owner update" on public.product_specifications for update to authenticated using (private.can_manage_product(product_id)) with check (private.can_manage_product(product_id));
create policy "product specs owner delete" on public.product_specifications for delete to authenticated using (private.can_manage_product(product_id));

create policy "product media public read" on public.product_media for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and p.status = 'published'
    and p.is_demo = false and (p.seller_store_id is null or p.review_status = 'approved'))
  or private.can_manage_product(product_id)
);
create policy "product media owner insert" on public.product_media for insert to authenticated with check (private.can_manage_product(product_id) and uploaded_by = (select auth.uid()));
create policy "product media owner update" on public.product_media for update to authenticated using (private.can_manage_product(product_id)) with check (private.can_manage_product(product_id));
create policy "product media owner delete" on public.product_media for delete to authenticated using (private.can_manage_product(product_id));

create policy "product reviews public approved read" on public.product_reviews for select to anon, authenticated
using (status = 'approved' or user_id = (select auth.uid()) or private.can_edit_content());
create policy "product reviews authenticated insert" on public.product_reviews for insert to authenticated with check (
  user_id = (select auth.uid()) and status = 'pending'
  and exists (select 1 from public.products p where p.id = product_id and p.status = 'published'
    and p.is_demo = false and (p.seller_store_id is null or p.review_status = 'approved')
    and (p.seller_store_id is null or not exists (select 1 from public.seller_stores s where s.id=p.seller_store_id and s.owner_user_id=(select auth.uid()))))
);
create policy "product reviews owner update pending" on public.product_reviews for update to authenticated
using (user_id = (select auth.uid()) and status = 'pending')
with check (user_id = (select auth.uid()) and status = 'pending');
create policy "product reviews admin update" on public.product_reviews for update to authenticated
using (private.can_edit_content()) with check (private.can_edit_content());
create policy "product reviews admin delete" on public.product_reviews for delete to authenticated using (private.can_edit_content());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kojachee-product-media','kojachee-product-media',true,52428800,
  array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "kojachee product media public read" on storage.objects for select to anon, authenticated
using (bucket_id = 'kojachee-product-media');
create policy "kojachee product media owner upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'kojachee-product-media' and (
    private.can_edit_content()
    or (array_length(storage.foldername(name),1) >= 2
      and private.is_store_owner((storage.foldername(name))[1]::uuid)
      and exists (select 1 from public.products p where p.id=(storage.foldername(name))[2]::uuid
        and p.seller_store_id=(storage.foldername(name))[1]::uuid))
  )
);
create policy "kojachee product media owner update" on storage.objects for update to authenticated
using (bucket_id = 'kojachee-product-media' and (private.can_edit_content()
  or (array_length(storage.foldername(name),1) >= 2
    and private.is_store_owner((storage.foldername(name))[1]::uuid)
    and exists (select 1 from public.products p where p.id=(storage.foldername(name))[2]::uuid and p.seller_store_id=(storage.foldername(name))[1]::uuid))))
with check (bucket_id = 'kojachee-product-media' and (private.can_edit_content()
  or (array_length(storage.foldername(name),1) >= 2
    and private.is_store_owner((storage.foldername(name))[1]::uuid)
    and exists (select 1 from public.products p where p.id=(storage.foldername(name))[2]::uuid and p.seller_store_id=(storage.foldername(name))[1]::uuid))));
create policy "kojachee product media owner delete" on storage.objects for delete to authenticated
using (bucket_id = 'kojachee-product-media' and (private.can_edit_content()
  or (array_length(storage.foldername(name),1) >= 2
    and private.is_store_owner((storage.foldername(name))[1]::uuid)
    and exists (select 1 from public.products p where p.id=(storage.foldername(name))[2]::uuid and p.seller_store_id=(storage.foldername(name))[1]::uuid))));

grant select on public.seller_stores, public.product_specifications, public.product_media, public.product_reviews to anon, authenticated;
grant insert, update, delete on public.seller_stores to authenticated;
grant insert, update, delete on public.product_specifications, public.product_media, public.product_reviews to authenticated;
