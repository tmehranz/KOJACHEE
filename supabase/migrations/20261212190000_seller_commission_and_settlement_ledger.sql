-- Marketplace seller commission and settlement ledger.
create table if not exists public.marketplace_commission_settings (
  id boolean primary key default true check (id),
  commission_bps integer not null default 1000 check (commission_bps between 0 and 5000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.marketplace_commission_settings(id, commission_bps) values (true, 1000) on conflict (id) do nothing;

create table if not exists public.seller_settlement_batches (
  id uuid primary key default gen_random_uuid(),
  seller_store_id uuid not null references public.seller_stores(id) on delete restrict,
  gross_toman bigint not null check (gross_toman >= 0),
  commission_toman bigint not null check (commission_toman >= 0),
  net_toman bigint not null check (net_toman >= 0),
  commission_bps integer not null check (commission_bps between 0 and 5000),
  status text not null default 'pending' check (status in ('pending','paid')),
  payment_reference text,
  payment_note text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  paid_at timestamptz,
  paid_by uuid references auth.users(id),
  check (net_toman = gross_toman - commission_toman),
  check ((status = 'paid' and paid_at is not null and paid_by is not null) or status = 'pending')
);
create index if not exists seller_settlement_batches_store_created_idx on public.seller_settlement_batches(seller_store_id, created_at desc);

create table if not exists public.seller_settlement_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.seller_settlement_batches(id) on delete restrict,
  order_item_id uuid not null unique references public.order_items(id) on delete restrict,
  gross_toman bigint not null check (gross_toman >= 0),
  commission_toman bigint not null check (commission_toman >= 0),
  net_toman bigint not null check (net_toman = gross_toman - commission_toman),
  created_at timestamptz not null default now()
);
create index if not exists seller_settlement_items_batch_idx on public.seller_settlement_items(batch_id);

alter table public.marketplace_commission_settings enable row level security;
alter table public.seller_settlement_batches enable row level security;
alter table public.seller_settlement_items enable row level security;

drop policy if exists "commission settings admin read" on public.marketplace_commission_settings;
create policy "commission settings admin read" on public.marketplace_commission_settings for select to authenticated using (public.can_manage_orders());
drop policy if exists "settlement batches seller or admin read" on public.seller_settlement_batches;
create policy "settlement batches seller or admin read" on public.seller_settlement_batches for select to authenticated using (
  public.can_manage_orders() or exists (select 1 from public.seller_stores s where s.id = seller_store_id and s.owner_user_id = auth.uid())
);
drop policy if exists "settlement items seller or admin read" on public.seller_settlement_items;
create policy "settlement items seller or admin read" on public.seller_settlement_items for select to authenticated using (
  public.can_manage_orders() or exists (
    select 1 from public.seller_settlement_batches b join public.seller_stores s on s.id = b.seller_store_id
    where b.id = batch_id and s.owner_user_id = auth.uid()
  )
);
grant select on public.marketplace_commission_settings, public.seller_settlement_batches, public.seller_settlement_items to authenticated;
revoke insert, update, delete on public.marketplace_commission_settings, public.seller_settlement_batches, public.seller_settlement_items from anon, authenticated;

-- Snapshot the seller on every order line so future product ownership changes cannot rewrite the sales attribution.
create or replace function public.snapshot_order_item_seller()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $fn$
begin
  if new.product_id is not null then
    select p.seller_store_id into new.seller_store_id from public.products p where p.id = new.product_id;
  end if;
  return new;
end;
$fn$;
drop trigger if exists snapshot_order_item_seller on public.order_items;
create trigger snapshot_order_item_seller before insert on public.order_items for each row execute function public.snapshot_order_item_seller();
revoke all on function public.snapshot_order_item_seller() from public, anon, authenticated;

create or replace function public.admin_set_marketplace_commission(p_commission_bps integer)
returns integer language plpgsql security definer set search_path = public, pg_temp
as $fn$
begin
  if auth.uid() is null or not public.can_manage_orders() then raise exception 'Not authorized'; end if;
  if p_commission_bps is null or p_commission_bps < 0 or p_commission_bps > 5000 then raise exception 'Commission must be between 0 and 5000 basis points'; end if;
  update public.marketplace_commission_settings set commission_bps=p_commission_bps, updated_at=now(), updated_by=auth.uid() where id=true;
  return p_commission_bps;
end;
$fn$;

create or replace function public.admin_create_seller_settlement(p_seller_store_id uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare v_batch_id uuid; v_bps integer; v_gross bigint; v_commission bigint; v_net bigint;
begin
  if auth.uid() is null or not public.can_manage_orders() then raise exception 'Not authorized'; end if;
  perform 1 from public.seller_stores where id=p_seller_store_id and status='approved' for update;
  if not found then raise exception 'Approved seller store not found'; end if;
  select commission_bps into v_bps from public.marketplace_commission_settings where id=true;
  if v_bps is null then raise exception 'Commission settings are missing'; end if;
  select coalesce(sum(oi.line_total_toman),0) into v_gross
  from public.order_items oi join public.orders o on o.id=oi.order_id
  where oi.seller_store_id=p_seller_store_id and oi.seller_status='delivered' and o.status='delivered' and o.payment_status='paid'
    and not exists(select 1 from public.seller_settlement_items si where si.order_item_id=oi.id);
  if v_gross<=0 then raise exception 'No eligible delivered and paid order items are available'; end if;
  v_commission:=round(v_gross::numeric*v_bps/10000)::bigint; v_net:=v_gross-v_commission;
  insert into public.seller_settlement_batches(seller_store_id,gross_toman,commission_toman,net_toman,commission_bps,created_by)
  values(p_seller_store_id,v_gross,v_commission,v_net,v_bps,auth.uid()) returning id into v_batch_id;
  insert into public.seller_settlement_items(batch_id,order_item_id,gross_toman,commission_toman,net_toman)
  select v_batch_id,eligible.id,eligible.line_total_toman,
    round(eligible.line_total_toman::numeric*v_bps/10000)::bigint,
    eligible.line_total_toman-round(eligible.line_total_toman::numeric*v_bps/10000)::bigint
  from public.order_items eligible join public.orders o on o.id=eligible.order_id
  where eligible.seller_store_id=p_seller_store_id and eligible.seller_status='delivered' and o.status='delivered' and o.payment_status='paid'
    and not exists(select 1 from public.seller_settlement_items si where si.order_item_id=eligible.id);
  update public.seller_settlement_batches b set gross_toman=t.gross,commission_toman=t.commission,net_toman=t.net
  from (select sum(gross_toman) gross,sum(commission_toman) commission,sum(net_toman) net from public.seller_settlement_items where batch_id=v_batch_id) t
  where b.id=v_batch_id;
  return v_batch_id;
end;
$fn$;

create or replace function public.admin_mark_seller_settlement_paid(p_batch_id uuid,p_payment_reference text,p_payment_note text default null)
returns boolean language plpgsql security definer set search_path = public, pg_temp
as $fn$
begin
  if auth.uid() is null or not public.can_manage_orders() then raise exception 'Not authorized'; end if;
  if length(trim(coalesce(p_payment_reference,'')))<3 or length(p_payment_reference)>160 then raise exception 'A valid payment reference is required'; end if;
  update public.seller_settlement_batches set status='paid',payment_reference=trim(p_payment_reference),
    payment_note=left(trim(coalesce(p_payment_note,'')),1000),paid_at=now(),paid_by=auth.uid()
  where id=p_batch_id and status='pending';
  if not found then raise exception 'Pending settlement batch not found'; end if;
  return true;
end;
$fn$;

revoke all on function public.admin_set_marketplace_commission(integer) from public, anon;
revoke all on function public.admin_create_seller_settlement(uuid) from public, anon;
revoke all on function public.admin_mark_seller_settlement_paid(uuid,text,text) from public, anon;
grant execute on function public.admin_set_marketplace_commission(integer) to authenticated;
grant execute on function public.admin_create_seller_settlement(uuid) to authenticated;
grant execute on function public.admin_mark_seller_settlement_paid(uuid,text,text) to authenticated;
