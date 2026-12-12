create index if not exists product_media_uploaded_by_idx
  on public.product_media(uploaded_by)
  where uploaded_by is not null;

create index if not exists product_reviews_user_id_idx
  on public.product_reviews(user_id);

create index if not exists seller_order_events_actor_id_idx
  on public.seller_order_events(actor_id)
  where actor_id is not null;

create index if not exists seller_order_events_store_created_idx
  on public.seller_order_events(seller_store_id, created_at desc);
