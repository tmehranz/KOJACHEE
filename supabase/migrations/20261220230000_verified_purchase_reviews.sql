-- Verified-purchase evidence for product reviews.
-- The flag is computed by the database and cannot be asserted by a client.
alter table public.product_reviews
  add column if not exists order_item_id uuid,
  add column if not exists verified_purchase boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'product_reviews_order_item_id_fkey'
      and conrelid = 'public.product_reviews'::regclass
  ) then
    alter table public.product_reviews
      add constraint product_reviews_order_item_id_fkey
      foreign key (order_item_id) references public.order_items(id)
      on delete restrict;
  end if;
end
$$;

create unique index if not exists product_reviews_order_item_id_uidx
  on public.product_reviews(order_item_id)
  where order_item_id is not null;

create index if not exists product_reviews_verified_product_idx
  on public.product_reviews(product_id, created_at desc)
  where status = 'approved' and verified_purchase = true;

create or replace function public.set_product_review_purchase_verification()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_verified boolean := false;
begin
  new.verified_purchase := false;

  if new.order_item_id is null then
    return new;
  end if;

  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Only the review owner can attach purchase evidence';
  end if;

  select exists (
    select 1
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.id = new.order_item_id
      and oi.product_id = new.product_id
      and o.user_id = new.user_id
      and o.status = 'delivered'
      and o.payment_status = 'paid'
      and (oi.seller_store_id is null or oi.seller_status = 'delivered')
  ) into v_verified;

  if not v_verified then
    raise exception 'Verified purchase requires a matching delivered and paid order item';
  end if;

  new.verified_purchase := true;
  return new;
end;
$function$;

drop trigger if exists product_reviews_purchase_verification on public.product_reviews;
create trigger product_reviews_purchase_verification
before insert or update of product_id, user_id, order_item_id, verified_purchase
on public.product_reviews
for each row
execute function public.set_product_review_purchase_verification();

comment on column public.product_reviews.order_item_id is
  'Order item proving purchase; populated only when the matching order is paid and delivered.';
comment on column public.product_reviews.verified_purchase is
  'Database-computed verified-purchase flag. Never accept this value from a client.';
