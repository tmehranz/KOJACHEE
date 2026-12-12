begin;

create table if not exists public.user_product_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index if not exists user_product_favorites_product_idx
  on public.user_product_favorites(product_id, created_at desc);

alter table public.user_product_favorites enable row level security;

drop policy if exists "product favorites owner access" on public.user_product_favorites;
create policy "product favorites owner access"
  on public.user_product_favorites
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_product_favorites to authenticated;
revoke all on public.user_product_favorites from anon, public;

commit;
