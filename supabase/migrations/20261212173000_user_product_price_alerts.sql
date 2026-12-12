begin;
create table if not exists public.user_product_price_alerts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 target_price_toman bigint not null check (target_price_toman > 0),
 is_active boolean not null default true,
 triggered_at timestamptz,
 triggered_price_toman bigint check (triggered_price_toman is null or triggered_price_toman >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,product_id)
);
create index if not exists user_product_price_alerts_active_idx on public.user_product_price_alerts(product_id,target_price_toman) where is_active=true;
drop trigger if exists user_product_price_alerts_set_updated_at on public.user_product_price_alerts;
create trigger user_product_price_alerts_set_updated_at before update on public.user_product_price_alerts for each row execute function public.set_updated_at();
alter table public.user_product_price_alerts enable row level security;
drop policy if exists "product price alerts owner access" on public.user_product_price_alerts;
create policy "product price alerts owner access" on public.user_product_price_alerts for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select,insert,update,delete on public.user_product_price_alerts to authenticated;
revoke all on public.user_product_price_alerts from anon,public;
create or replace function private.evaluate_product_price_alert()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_price bigint;
begin
 select p.price_toman into v_price from public.products p where p.id=new.product_id;
 if v_price is not null and v_price<=new.target_price_toman then
  new.triggered_at:=now();new.triggered_price_toman:=v_price;new.is_active:=false;
 elsif new.target_price_toman is distinct from old.target_price_toman then
  new.triggered_at:=null;new.triggered_price_toman:=null;new.is_active:=true;
 end if;
 return new;
end;
$$;
drop trigger if exists user_product_price_alerts_evaluate on public.user_product_price_alerts;
create trigger user_product_price_alerts_evaluate before insert or update of target_price_toman on public.user_product_price_alerts for each row execute function private.evaluate_product_price_alert();
create or replace function private.trigger_product_price_alerts()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 if new.price_toman<old.price_toman then
  update public.user_product_price_alerts set is_active=false,triggered_at=now(),triggered_price_toman=new.price_toman,updated_at=now()
  where product_id=new.id and is_active=true and target_price_toman>=new.price_toman;
 end if;
 return new;
end;
$$;
drop trigger if exists products_trigger_price_alerts on public.products;
create trigger products_trigger_price_alerts after update of price_toman on public.products for each row execute function private.trigger_product_price_alerts();
commit;
