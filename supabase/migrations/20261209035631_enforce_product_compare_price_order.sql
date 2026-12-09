alter table public.products
  add constraint products_compare_at_price_not_below_sale
  check (
    compare_at_price_toman is null
    or compare_at_price_toman >= price_toman
  );
