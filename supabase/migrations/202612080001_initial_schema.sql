-- KOJACHEE initial PostgreSQL schema (Supabase-compatible)
-- Apply only after reviewing environment-specific auth and RLS requirements.
create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  phone text unique,
  role text not null default 'customer' check (role in ('customer','editor','warehouse','finance','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('editor','warehouse','finance','admin'));
$$;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  sku text unique,
  name text not null,
  slug text not null unique,
  description text,
  price_toman bigint not null check (price_toman >= 0),
  compare_at_price_toman bigint check (compare_at_price_toman is null or compare_at_price_toman >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.destinations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  province text not null,
  region text,
  summary text,
  description text,
  latitude numeric(9,6),
  longitude numeric(9,6),
  best_seasons text[] not null default '{}',
  cover_image_url text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  start_date date,
  end_date date,
  notes text,
  status text not null default 'planning' check (status in ('planning','upcoming','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create table if not exists public.trip_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  destination_id uuid references public.destinations(id) on delete set null,
  stop_order integer not null default 0,
  visit_date date,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  destination_id uuid not null references public.destinations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,destination_id)
);
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  full_name text not null,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  customer_id uuid references public.customers(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','confirmed','processing','shipped','delivered','cancelled','refunded')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending','paid','failed','refunded')),
  payment_method text,
  subtotal_toman bigint not null default 0 check (subtotal_toman >= 0),
  shipping_toman bigint not null default 0 check (shipping_toman >= 0),
  total_toman bigint not null default 0 check (total_toman >= 0),
  shipping_address jsonb,
  customer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  sku_snapshot text,
  quantity integer not null check (quantity > 0),
  unit_price_toman bigint not null check (unit_price_toman >= 0),
  line_total_toman bigint not null check (line_total_toman >= 0)
);
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  movement_type text not null check (movement_type in ('opening','purchase_receipt','sale','return','adjustment','damage')),
  quantity_delta integer not null check (quantity_delta <> 0),
  reference_type text,
  reference_id uuid,
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  website text,
  address text,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','contacted','verified','rejected')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.supplier_products (
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  supplier_sku text,
  cost_toman bigint check (cost_toman is null or cost_toman >= 0),
  lead_time_days integer,
  is_primary boolean not null default false,
  primary key(supplier_id,product_id)
);
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft','sent','partially_received','received','cancelled')),
  total_toman bigint not null default 0 check (total_toman >= 0),
  expected_at date,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity_ordered integer not null check (quantity_ordered > 0),
  quantity_received integer not null default 0 check (quantity_received >= 0 and quantity_received <= quantity_ordered),
  unit_cost_toman bigint not null check (unit_cost_toman >= 0)
);
create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  account_type text not null check (account_type in ('cash','bank','wallet','other')),
  currency text not null default 'IRR',
  opening_balance bigint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.financial_accounts(id) on delete restrict,
  direction text not null check (direction in ('in','out')),
  amount_toman bigint not null check (amount_toman > 0),
  category text not null,
  reference_type text,
  reference_id uuid,
  description text,
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  amount_toman bigint not null check (amount_toman > 0),
  expense_date date not null default current_date,
  receipt_url text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists trips_user_id_idx on public.trips(user_id);
create index if not exists trip_stops_trip_id_idx on public.trip_stops(trip_id);
create index if not exists orders_user_id_idx on public.orders(user_id);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists inventory_product_created_idx on public.inventory_movements(product_id,created_at desc);
create index if not exists financial_transactions_account_date_idx on public.financial_transactions(account_id,occurred_at desc);

-- Enable RLS on every application table. No anonymous write policies are defined.
do $$
declare t text;
begin
  foreach t in array array['profiles','categories','products','destinations','trips','trip_stops','favorites','customers','orders','order_items','inventory_movements','suppliers','supplier_products','purchase_orders','purchase_order_items','financial_accounts','financial_transactions','expenses','audit_logs']
  loop execute format('alter table public.%I enable row level security',t); end loop;
end $$;

create policy "profile self or staff read" on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy "profile self update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "public read active categories" on public.categories for select using (is_active or public.is_staff());
create policy "public read published products" on public.products for select using (status = 'published' or public.is_staff());
create policy "public read published destinations" on public.destinations for select using (status = 'published' or public.is_staff());
create policy "trip owner or staff access" on public.trips for all using (user_id = auth.uid() or public.is_staff()) with check (user_id = auth.uid() or public.is_staff());
create policy "trip stop owner or staff access" on public.trip_stops for all using (exists(select 1 from public.trips t where t.id=trip_id and (t.user_id=auth.uid() or public.is_staff()))) with check (exists(select 1 from public.trips t where t.id=trip_id and (t.user_id=auth.uid() or public.is_staff())));
create policy "favorite owner or staff access" on public.favorites for all using (user_id=auth.uid() or public.is_staff()) with check (user_id=auth.uid() or public.is_staff());
create policy "customer self or staff read" on public.customers for select using (profile_id=auth.uid() or public.is_staff());
create policy "customer staff manage" on public.customers for all using (public.is_staff()) with check (public.is_staff());
create policy "order owner or staff read" on public.orders for select using (user_id=auth.uid() or public.is_staff());
create policy "order owner create" on public.orders for insert with check (user_id=auth.uid());
create policy "order staff update" on public.orders for update using (public.is_staff()) with check (public.is_staff());
create policy "order items owner or staff read" on public.order_items for select using (exists(select 1 from public.orders o where o.id=order_id and (o.user_id=auth.uid() or public.is_staff())));
create policy "order items staff manage" on public.order_items for all using (public.is_staff()) with check (public.is_staff());

-- All back-office data is staff-only. Role-specific authorization should be tightened
-- per operational responsibility before production launch.
create policy "staff only inventory movements" on public.inventory_movements for all using (public.is_staff()) with check (public.is_staff());
create policy "staff only suppliers" on public.suppliers for all using (public.is_staff()) with check (public.is_staff());
create policy "staff only supplier products" on public.supplier_products for all using (public.is_staff()) with check (public.is_staff());
create policy "staff only purchase orders" on public.purchase_orders for all using (public.is_staff()) with check (public.is_staff());
create policy "staff only purchase order items" on public.purchase_order_items for all using (public.is_staff()) with check (public.is_staff());
create policy "staff only financial accounts" on public.financial_accounts for all using (public.is_staff()) with check (public.is_staff());
create policy "staff only financial transactions" on public.financial_transactions for all using (public.is_staff()) with check (public.is_staff());
create policy "staff only expenses" on public.expenses for all using (public.is_staff()) with check (public.is_staff());
create policy "staff only audit logs" on public.audit_logs for select using (public.is_staff());
create policy "staff append audit logs" on public.audit_logs for insert with check (public.is_staff());

-- Updated-at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles','categories','products','destinations','trips','customers','orders','suppliers','purchase_orders']
  loop
    execute format('drop trigger if exists set_updated_at on public.%I',t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',t);
  end loop;
end $$;

-- IMPORTANT: This migration is a reviewed starting schema, not a deployed database.
-- Never expose the service-role key in the browser. Restrict staff role assignment to
-- trusted server-side administration. Implement transactional checkout and stock posting
-- with server-side RPC/functions before accepting real payments or orders.


-- Security hardening: users cannot self-assign staff roles.
create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

create or replace function public.guard_profile_role_change()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only an administrator may change account roles';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_profile_role_change on public.profiles;
create trigger guard_profile_role_change before update on public.profiles
for each row execute function public.guard_profile_role_change();

-- Create a least-privilege customer profile on signup.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  insert into public.profiles(id,display_name,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'display_name',''), 'customer')
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Direct client order creation is intentionally disabled until a server-side,
-- transactional checkout RPC validates prices, reserves stock and writes payment state.
drop policy if exists "order owner create" on public.orders;


-- Staff may curate public catalog content; role changes remain admin-only.
create policy "staff manage categories" on public.categories for all using (public.is_staff()) with check (public.is_staff());
create policy "staff manage products" on public.products for all using (public.is_staff()) with check (public.is_staff());
create policy "staff manage destinations" on public.destinations for all using (public.is_staff()) with check (public.is_staff());
