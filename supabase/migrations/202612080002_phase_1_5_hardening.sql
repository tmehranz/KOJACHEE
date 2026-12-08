-- KOJACHEE phase 1-5 hardening: editorial CMS, least-privilege roles,
-- inventory ledger consistency, audit trail and finance reporting.
-- Apply in Supabase staging first. This file does not deploy itself.

begin;

-- 1) Domain enrichment: tourism and commerce catalog.
alter table public.destinations
  add column if not exists verification_status text not null default 'unverified'
    check (verification_status in ('unverified','in_review','verified','rejected')),
  add column if not exists official_source_url text,
  add column if not exists source_verified_at timestamptz,
  add column if not exists visit_duration_minutes integer check (visit_duration_minutes is null or visit_duration_minutes > 0),
  add column if not exists difficulty text check (difficulty is null or difficulty in ('easy','moderate','hard','technical')),
  add column if not exists access_notes text,
  add column if not exists safety_notes text,
  add column if not exists tags text[] not null default '{}';

alter table public.products
  add column if not exists brand text,
  add column if not exists barcode text,
  add column if not exists unit text not null default 'عدد',
  add column if not exists low_stock_threshold integer not null default 3 check (low_stock_threshold >= 0),
  add column if not exists gallery_urls text[] not null default '{}',
  add column if not exists published_at timestamptz;

alter table public.categories
  add column if not exists parent_category_id uuid references public.categories(id) on delete set null;

-- 2) Editorial CMS and media metadata. Binary files belong in Supabase Storage;
-- these tables hold metadata and public/signed object paths, not file bytes.
create table if not exists public.content_pages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  summary text,
  content jsonb not null default '[]'::jsonb,
  seo_title text,
  seo_description text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  public_url text,
  media_type text not null check (media_type in ('image','video','document','audio')),
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  alt_text text,
  caption text,
  is_demo boolean not null default false,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.destination_media (
  destination_id uuid not null references public.destinations(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete cascade,
  sort_order integer not null default 0,
  is_cover boolean not null default false,
  primary key(destination_id,media_id)
);

create index if not exists destinations_province_status_idx on public.destinations(province,status);
create index if not exists products_category_status_idx on public.products(category_id,status);
create index if not exists content_pages_status_idx on public.content_pages(status);
create index if not exists media_assets_created_idx on public.media_assets(created_at desc);
create index if not exists expenses_date_idx on public.expenses(expense_date desc);
create index if not exists financial_transactions_date_idx on public.financial_transactions(occurred_at desc);

alter table public.content_pages enable row level security;
alter table public.media_assets enable row level security;
alter table public.destination_media enable row level security;

-- 3) Explicit role predicates. SECURITY DEFINER avoids recursive RLS lookups.
create or replace function public.has_role(allowed_roles text[])
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = any(allowed_roles)
  );
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select public.has_role(array['admin']);
$$;
create or replace function public.can_edit_content()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select public.has_role(array['editor','admin']);
$$;
create or replace function public.can_manage_inventory()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select public.has_role(array['warehouse','admin']);
$$;
create or replace function public.can_manage_finance()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select public.has_role(array['finance','admin']);
$$;
create or replace function public.can_manage_orders()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select public.has_role(array['warehouse','admin']);
$$;

-- Admin may manage profiles; customers may update their own non-role profile
-- fields. Existing role-change trigger continues to block self-promotion.
drop policy if exists "profile self or staff read" on public.profiles;
drop policy if exists "profile self update" on public.profiles;
drop policy if exists "profile admin manage" on public.profiles;
create policy "profile self or admin read" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profile self update" on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid());
create policy "profile admin manage" on public.profiles
  for all using (public.is_admin())
  with check (public.is_admin());

-- Permit trusted database administrators to bootstrap the first admin.
-- API clients cannot change their own role: session_user is not a client-controlled JWT claim.
create or replace function public.guard_profile_role_change()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $guard$
begin
  if new.role is distinct from old.role
     and not public.is_admin()
     and session_user not in ('postgres','supabase_admin') then
    raise exception 'Only an administrator or trusted database operator may change account roles';
  end if;
  return new;
end;
$guard$;

-- Remove the original broad staff grants before assigning module-specific access.
drop policy if exists "trip owner or staff access" on public.trips;
drop policy if exists "trip stop owner or staff access" on public.trip_stops;
drop policy if exists "favorite owner or staff access" on public.favorites;
drop policy if exists "customer staff manage" on public.customers;
drop policy if exists "order staff update" on public.orders;
drop policy if exists "order items staff manage" on public.order_items;
drop policy if exists "staff only inventory movements" on public.inventory_movements;
drop policy if exists "staff only suppliers" on public.suppliers;
drop policy if exists "staff only supplier products" on public.supplier_products;
drop policy if exists "staff only purchase orders" on public.purchase_orders;
drop policy if exists "staff only purchase order items" on public.purchase_order_items;
drop policy if exists "staff only financial accounts" on public.financial_accounts;
drop policy if exists "staff only financial transactions" on public.financial_transactions;
drop policy if exists "staff only expenses" on public.expenses;
drop policy if exists "staff only audit logs" on public.audit_logs;
drop policy if exists "staff append audit logs" on public.audit_logs;
drop policy if exists "staff manage categories" on public.categories;
drop policy if exists "staff manage products" on public.products;
drop policy if exists "staff manage destinations" on public.destinations;

-- Content editing: editors and admins only.
create policy "content pages public published read" on public.content_pages
  for select using (status = 'published' or public.can_edit_content());
create policy "content pages editor manage" on public.content_pages
  for all using (public.can_edit_content()) with check (public.can_edit_content());
create policy "media public read" on public.media_assets
  for select using (public.can_edit_content() or exists (
    select 1 from public.destination_media dm
    join public.destinations d on d.id = dm.destination_id
    where dm.media_id = media_assets.id and d.status = 'published'
  ));
create policy "media editor manage" on public.media_assets
  for all using (public.can_edit_content()) with check (public.can_edit_content());
create policy "destination media public read" on public.destination_media
  for select using (exists(select 1 from public.destinations d
    where d.id = destination_id and d.status = 'published') or public.can_edit_content());
create policy "destination media editor manage" on public.destination_media
  for all using (public.can_edit_content()) with check (public.can_edit_content());

drop policy if exists "public read active categories" on public.categories;
drop policy if exists "public read published products" on public.products;
drop policy if exists "public read published destinations" on public.destinations;
create policy "categories public active read" on public.categories
  for select using (is_active or public.can_edit_content());
create policy "categories editor manage" on public.categories
  for all using (public.can_edit_content()) with check (public.can_edit_content());
create policy "products public published read" on public.products
  for select using (status = 'published' or public.can_edit_content()
    or public.can_manage_inventory() or public.can_manage_orders() or public.can_manage_finance());
create policy "products editor manage" on public.products
  for all using (public.can_edit_content()) with check (public.can_edit_content());
create policy "destinations public published read" on public.destinations
  for select using (status = 'published' or public.can_edit_content());
create policy "destinations editor manage" on public.destinations
  for all using (public.can_edit_content()) with check (public.can_edit_content());

-- Personal trip plans and favorites are private to the owner and administrators.
create policy "trip owner or admin access" on public.trips
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "trip stop owner or admin access" on public.trip_stops
  for all using (exists(select 1 from public.trips t where t.id = trip_id and (t.user_id = auth.uid() or public.is_admin())))
  with check (exists(select 1 from public.trips t where t.id = trip_id and (t.user_id = auth.uid() or public.is_admin())));
create policy "favorite owner or admin access" on public.favorites
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- CRM is admin-only to avoid exposing customer contact details to every staff role.
drop policy if exists "customer self or staff read" on public.customers;
create policy "customer self or admin read" on public.customers
  for select using (profile_id = auth.uid() or public.is_admin());
create policy "customer admin manage" on public.customers
  for all using (public.is_admin()) with check (public.is_admin());

-- Direct client order creation remains disabled until a trusted transactional checkout RPC exists.
drop policy if exists "order owner create" on public.orders;

-- Order operations: warehouse/admin may process; finance/admin may inspect.
drop policy if exists "order owner or staff read" on public.orders;
create policy "order owner or authorized staff read" on public.orders
  for select using (user_id = auth.uid() or public.can_manage_orders() or public.can_manage_finance());
create policy "order warehouse update" on public.orders
  for update using (public.can_manage_orders()) with check (public.can_manage_orders());
drop policy if exists "order items owner or staff read" on public.order_items;
create policy "order items owner or authorized staff read" on public.order_items
  for select using (exists(select 1 from public.orders o where o.id = order_id
    and (o.user_id = auth.uid() or public.can_manage_orders() or public.can_manage_finance())));
create policy "order items warehouse manage" on public.order_items
  for all using (public.can_manage_orders()) with check (public.can_manage_orders());

-- Inventory, supplier and procurement controls.
create policy "inventory warehouse manage" on public.inventory_movements
  for all using (public.can_manage_inventory()) with check (public.can_manage_inventory());
create policy "suppliers warehouse admin manage" on public.suppliers
  for all using (public.can_manage_inventory()) with check (public.can_manage_inventory());
create policy "supplier products warehouse admin manage" on public.supplier_products
  for all using (public.can_manage_inventory()) with check (public.can_manage_inventory());
create policy "purchase orders warehouse admin manage" on public.purchase_orders
  for all using (public.can_manage_inventory()) with check (public.can_manage_inventory());
create policy "purchase order items warehouse admin manage" on public.purchase_order_items
  for all using (public.can_manage_inventory()) with check (public.can_manage_inventory());

-- Finance is restricted to finance/admin. No direct customer-role access.
create policy "financial accounts finance admin" on public.financial_accounts
  for all using (public.can_manage_finance()) with check (public.can_manage_finance());
create policy "financial transactions finance admin" on public.financial_transactions
  for all using (public.can_manage_finance()) with check (public.can_manage_finance());
create policy "expenses finance admin" on public.expenses
  for all using (public.can_manage_finance()) with check (public.can_manage_finance());
create policy "audit logs admin read" on public.audit_logs
  for select using (public.is_admin());

-- Editors cannot directly overwrite stock; every quantity change must be a ledger movement.
revoke all on table public.products from anon, authenticated;
grant select (id, category_id, sku, name, slug, description, price_toman, compare_at_price_toman, status, is_demo, created_at, updated_at, brand, barcode, unit, gallery_urls, published_at)
  on public.products to anon, authenticated;
revoke update on public.products from authenticated;
revoke insert on public.products from authenticated;
grant insert (category_id, sku, name, slug, description, price_toman, compare_at_price_toman, status, is_demo, brand, barcode, unit, low_stock_threshold, gallery_urls, published_at)
  on public.products to authenticated;
grant update (category_id, sku, name, slug, description, price_toman, compare_at_price_toman, status, is_demo, brand, barcode, unit, low_stock_threshold, gallery_urls, published_at)
  on public.products to authenticated;

-- 4) Inventory ledger is the source of truth for stock changes.
create or replace function public.apply_inventory_movement()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  update public.products
     set stock_quantity = stock_quantity + new.quantity_delta,
         updated_at = now()
   where id = new.product_id
     and stock_quantity + new.quantity_delta >= 0;
  if not found then
    raise exception 'Inventory movement would make stock negative or product does not exist';
  end if;
  return new;
end;
$$;
drop trigger if exists apply_inventory_movement on public.inventory_movements;
create trigger apply_inventory_movement
  before insert on public.inventory_movements
  for each row execute function public.apply_inventory_movement();

-- Prevent editing/deleting posted stock ledger entries; use a compensating movement.
create or replace function public.prevent_inventory_ledger_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'Posted inventory movements are immutable; create a correcting movement instead';
end;
$$;
drop trigger if exists inventory_movement_no_update on public.inventory_movements;
create trigger inventory_movement_no_update before update or delete on public.inventory_movements
for each row execute function public.prevent_inventory_ledger_mutation();

-- 5) Append-only audit records for operational entities. PII is intentionally omitted.
create or replace function public.write_audit_log()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  row_id text;
begin
  row_id := coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id');
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(), lower(tg_op), tg_table_name, row_id,
    jsonb_build_object('source','database_trigger','table',tg_table_name));
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['products','destinations','orders','suppliers','purchase_orders',
    'financial_transactions','expenses','content_pages','media_assets']
  loop
    execute format('drop trigger if exists audit_%I on public.%I',t,t);
    execute format('create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',t,t);
  end loop;
end $$;

-- 6) Read-only operational summaries. security_invoker keeps underlying RLS effective.
drop view if exists public.inventory_reorder_report;
create or replace function public.get_inventory_reorder_report()
returns table(product_id uuid, sku text, product_name text, stock_quantity integer,
              reorder_threshold integer, suggested_reorder_quantity integer)
language plpgsql stable security definer
set search_path = public, pg_temp as $body$
begin
  if not public.can_manage_inventory() then
    raise exception 'Not authorized to view inventory reports';
  end if;
  return query
    select p.id, p.sku, p.name, p.stock_quantity, p.low_stock_threshold,
           greatest(p.low_stock_threshold - p.stock_quantity, 0)
    from public.products p
    where p.status <> 'archived' and p.stock_quantity <= p.low_stock_threshold
    order by p.stock_quantity asc, p.name asc;
end;
$body$;
revoke all on function public.get_inventory_reorder_report() from public, anon;
grant execute on function public.get_inventory_reorder_report() to authenticated;

create or replace view public.finance_monthly_summary
with (security_invoker = true) as
select date_trunc('month', ft.occurred_at)::date as month,
       sum(case when ft.direction = 'in' then ft.amount_toman else 0 end) as income_toman,
       sum(case when ft.direction = 'out' then ft.amount_toman else 0 end) as expense_toman,
       sum(case when ft.direction = 'in' then ft.amount_toman else -ft.amount_toman end) as net_toman
from public.financial_transactions ft
group by date_trunc('month', ft.occurred_at)::date;

create or replace view public.expense_monthly_summary
with (security_invoker = true) as
select date_trunc('month', e.expense_date)::date as month,
       e.category, sum(e.amount_toman) as total_toman, count(*) as expense_count
from public.expenses e
group by date_trunc('month', e.expense_date)::date, e.category;
grant select on public.finance_monthly_summary, public.expense_monthly_summary to authenticated;

-- Updated-at coverage for new editable entities.
drop trigger if exists set_updated_at on public.content_pages;
create trigger set_updated_at before update on public.content_pages
for each row execute function public.set_updated_at();

commit;

-- Operational notes:
-- * This migration is not applied until run against the user's Supabase project.
-- * Configure Storage bucket + object policies separately before media upload.
-- * Bootstrap the first admin only through trusted Supabase SQL editor/dashboard.
-- * Do not enable public order insertion until a server-side transactional checkout RPC exists.
