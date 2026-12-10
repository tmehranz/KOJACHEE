-- Auditable supplier quote history and purchase-order lifecycle events.
create table if not exists public.supplier_product_price_history (
 id uuid primary key default gen_random_uuid(),
 supplier_id uuid not null references public.suppliers(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 cost_toman bigint,
 lead_time_days integer,
 recorded_at timestamptz not null default now(),
 recorded_by uuid references auth.users(id) on delete set null,
 source text not null default 'admin_quote',
 constraint supplier_price_history_cost_nonnegative check(cost_toman is null or cost_toman>=0),
 constraint supplier_price_history_lead_time_range check(lead_time_days is null or lead_time_days between 0 and 180)
);
create index if not exists supplier_price_history_product_supplier_time_idx on public.supplier_product_price_history(product_id,supplier_id,recorded_at desc);
alter table public.supplier_product_price_history enable row level security;
drop policy if exists supplier_price_history_inventory_read on public.supplier_product_price_history;
create policy supplier_price_history_inventory_read on public.supplier_product_price_history for select to authenticated using (private.can_manage_inventory());
revoke all on public.supplier_product_price_history from anon,authenticated;
grant select on public.supplier_product_price_history to authenticated;

create or replace function private.capture_supplier_product_price_history()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 if tg_op='INSERT' or new.cost_toman is distinct from old.cost_toman or new.lead_time_days is distinct from old.lead_time_days then
  insert into public.supplier_product_price_history(supplier_id,product_id,cost_toman,lead_time_days,recorded_by,source)
  values(new.supplier_id,new.product_id,new.cost_toman,new.lead_time_days,auth.uid(),'admin_quote');
 end if;
 return new;
end $$;
drop trigger if exists supplier_product_price_history_capture on public.supplier_products;
create trigger supplier_product_price_history_capture after insert or update of cost_toman,lead_time_days on public.supplier_products
for each row execute function private.capture_supplier_product_price_history();

create table if not exists public.purchase_order_events (
 id uuid primary key default gen_random_uuid(),
 purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
 event_type text not null,
 from_status text,
 to_status text,
 note text,
 actor_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists purchase_order_events_order_time_idx on public.purchase_order_events(purchase_order_id,created_at desc);
alter table public.purchase_order_events enable row level security;
drop policy if exists purchase_order_events_inventory_read on public.purchase_order_events;
create policy purchase_order_events_inventory_read on public.purchase_order_events for select to authenticated using (private.can_manage_inventory());
revoke all on public.purchase_order_events from anon,authenticated;
grant select on public.purchase_order_events to authenticated;

create or replace function private.capture_purchase_order_event()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 if tg_op='INSERT' then
  insert into public.purchase_order_events(purchase_order_id,event_type,to_status,note,actor_id)
  values(new.id,'created',new.status,'سفارش خرید ایجاد شد',coalesce(auth.uid(),new.created_by));
 elsif new.status is distinct from old.status then
  insert into public.purchase_order_events(purchase_order_id,event_type,from_status,to_status,note,actor_id)
  values(new.id,'status_changed',old.status,new.status,
    case new.status when 'sent' then 'سفارش برای تأمین‌کننده ارسال شد' when 'partially_received' then 'بخشی از سفارش دریافت شد' when 'received' then 'تمام اقلام سفارش دریافت شد' when 'cancelled' then 'سفارش لغو شد' else 'وضعیت سفارش تغییر کرد' end,
    coalesce(auth.uid(),new.created_by));
 end if;
 return new;
end $$;
drop trigger if exists purchase_order_event_capture on public.purchase_orders;
create trigger purchase_order_event_capture after insert or update of status on public.purchase_orders
for each row execute function private.capture_purchase_order_event();

create or replace function private.mark_purchase_order_sent(p_purchase_order_id uuid)
returns void language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_status text;
begin
 if auth.uid() is null or not private.can_manage_inventory() then raise exception 'Inventory permission required'; end if;
 select status into v_status from public.purchase_orders where id=p_purchase_order_id for update;
 if not found then raise exception 'Purchase order not found'; end if;
 if v_status<>'draft' then raise exception 'Only draft purchase orders can be marked as sent'; end if;
 if not exists(select 1 from public.purchase_order_items where purchase_order_id=p_purchase_order_id) then raise exception 'Purchase order has no items'; end if;
 update public.purchase_orders set status='sent',updated_at=now() where id=p_purchase_order_id;
end $$;
create or replace function public.mark_purchase_order_sent(p_purchase_order_id uuid)
returns void language sql set search_path=public,pg_temp as $$ select private.mark_purchase_order_sent(p_purchase_order_id); $$;

create or replace function public.get_supplier_product_price_history(p_product_id uuid)
returns table(supplier_id uuid,supplier_name text,current_cost_toman bigint,previous_cost_toman bigint,change_percent numeric,recorded_at timestamptz,lead_time_days integer,previous_recorded_at timestamptz)
language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 if auth.uid() is null or not private.can_manage_inventory() then raise exception 'Inventory permission required'; end if;
 return query
 with ranked as (
  select h.supplier_id,h.cost_toman,h.recorded_at,h.lead_time_days,
    row_number() over(partition by h.supplier_id order by h.recorded_at desc,h.id desc) rn,
    lag(h.cost_toman) over(partition by h.supplier_id order by h.recorded_at,h.id) prior_cost,
    lag(h.recorded_at) over(partition by h.supplier_id order by h.recorded_at,h.id) prior_at
  from public.supplier_product_price_history h where h.product_id=p_product_id
 )
 select r.supplier_id,s.name,r.cost_toman,r.prior_cost,
  case when r.prior_cost is not null and r.prior_cost>0 and r.cost_toman is not null
    then round((r.cost_toman-r.prior_cost)::numeric/r.prior_cost*100,1) else null end,
  r.recorded_at,r.lead_time_days,r.prior_at
 from ranked r join public.suppliers s on s.id=r.supplier_id where r.rn=1
 order by r.cost_toman asc nulls last,s.name;
end $$;

create or replace function public.get_purchase_order_timeline(p_purchase_order_id uuid)
returns table(id uuid,event_type text,from_status text,to_status text,note text,actor_id uuid,created_at timestamptz)
language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 if auth.uid() is null or not private.can_manage_inventory() then raise exception 'Inventory permission required'; end if;
 if not exists(select 1 from public.purchase_orders po where po.id=p_purchase_order_id) then raise exception 'Purchase order not found'; end if;
 return query select e.id,e.event_type,e.from_status,e.to_status,e.note,e.actor_id,e.created_at
 from public.purchase_order_events e where e.purchase_order_id=p_purchase_order_id order by e.created_at,e.id;
end $$;

revoke all on function public.mark_purchase_order_sent(uuid) from public,anon;
revoke all on function public.get_supplier_product_price_history(uuid) from public,anon;
revoke all on function public.get_purchase_order_timeline(uuid) from public,anon;
grant execute on function public.mark_purchase_order_sent(uuid) to authenticated,service_role;
grant execute on function public.get_supplier_product_price_history(uuid) to authenticated,service_role;
grant execute on function public.get_purchase_order_timeline(uuid) to authenticated,service_role;
