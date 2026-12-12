-- Support the exact sort/filter patterns used by the admin workspaces.
-- These indexes keep bounded "latest records" queries efficient as the marketplace grows.
create index if not exists orders_created_at_desc_idx
  on public.orders (created_at desc, id desc);

create index if not exists products_updated_at_desc_idx
  on public.products (updated_at desc, id desc);

create index if not exists destinations_updated_at_desc_idx
  on public.destinations (updated_at desc, id desc);

create index if not exists inventory_movements_created_at_desc_idx
  on public.inventory_movements (created_at desc, id desc);

create index if not exists content_pages_updated_at_desc_idx
  on public.content_pages (updated_at desc, id desc);

create index if not exists customers_created_at_desc_idx
  on public.customers (created_at desc, id desc);

create index if not exists suppliers_name_idx
  on public.suppliers (name);

create index if not exists product_reviews_status_created_at_idx
  on public.product_reviews (status, created_at desc, id desc);

create index if not exists product_questions_status_created_at_idx
  on public.product_questions (status, created_at desc, id desc);

create index if not exists seller_stores_created_at_desc_idx
  on public.seller_stores (created_at desc, id desc);

create index if not exists order_item_returns_created_at_desc_idx
  on public.order_item_return_requests (created_at desc, id desc);

create index if not exists discount_coupons_created_at_desc_idx
  on public.discount_coupons (created_at desc, id desc);

create index if not exists seller_settlement_batches_created_at_desc_idx
  on public.seller_settlement_batches (created_at desc, id desc);
