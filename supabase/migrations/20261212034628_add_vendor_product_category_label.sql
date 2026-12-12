alter table public.products add column category_label text;
alter table public.products add constraint products_category_label_length
  check (category_label is null or char_length(btrim(category_label)) between 2 and 80);