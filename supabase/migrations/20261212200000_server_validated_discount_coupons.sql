-- Server-validated discount coupons for COD checkout.
alter table public.orders add column if not exists discount_toman bigint not null default 0 check (discount_toman >= 0);
alter table public.orders add column if not exists coupon_code text;

create table if not exists public.discount_coupons (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check (code=upper(trim(code)) and length(code) between 3 and 40),
 discount_type text not null check (discount_type in ('percent','fixed')),
 discount_value integer not null check (discount_value>0),
 min_subtotal_toman bigint not null default 0 check (min_subtotal_toman>=0),
 max_discount_toman bigint check (max_discount_toman is null or max_discount_toman>0),
 usage_limit integer check (usage_limit is null or usage_limit>0),
 per_customer_limit integer not null default 1 check (per_customer_limit>0),
 starts_at timestamptz not null default now(),
 expires_at timestamptz,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 created_by uuid references auth.users(id),
 check (expires_at is null or expires_at>starts_at),
 check ((discount_type='percent' and discount_value between 1 and 10000) or (discount_type='fixed' and discount_value<=1000000000000))
);
create table if not exists public.discount_coupon_usages (
 id uuid primary key default gen_random_uuid(),
 coupon_id uuid not null references public.discount_coupons(id) on delete restrict,
 customer_id uuid not null references auth.users(id) on delete restrict,
 order_id uuid not null unique references public.orders(id) on delete restrict,
 discount_toman bigint not null check (discount_toman>0),
 created_at timestamptz not null default now(),
 unique(coupon_id,customer_id,order_id)
);
create index if not exists discount_coupon_usages_coupon_customer_idx on public.discount_coupon_usages(coupon_id,customer_id);
alter table public.discount_coupons enable row level security;
alter table public.discount_coupon_usages enable row level security;
drop policy if exists "discount coupons admin manage" on public.discount_coupons;
create policy "discount coupons admin manage" on public.discount_coupons for all to authenticated using (public.can_manage_orders()) with check (public.can_manage_orders());
drop policy if exists "discount usages owner or admin read" on public.discount_coupon_usages;
create policy "discount usages owner or admin read" on public.discount_coupon_usages for select to authenticated using (customer_id=auth.uid() or public.can_manage_orders());
grant select,insert,update,delete on public.discount_coupons to authenticated;
grant select on public.discount_coupon_usages to authenticated;
revoke insert,update,delete on public.discount_coupon_usages from anon,authenticated;

create or replace function public.create_cod_order_with_coupon(p_items jsonb,p_shipping_address jsonb,p_customer_note text default null,p_coupon_code text default null)
returns table(order_id uuid,order_number bigint,total_toman bigint,discount_toman bigint)
language plpgsql security definer set search_path=public,pg_temp
as $fn$
declare v_coupon public.discount_coupons%rowtype; v_created record; v_subtotal bigint; v_discount bigint; v_uses integer;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if nullif(trim(coalesce(p_coupon_code,'')),'') is null then
   return query select created.order_id,created.order_number,created.total_toman,0::bigint from public.create_cod_order(p_items,p_shipping_address,p_customer_note) created;
   return;
 end if;
 select * into v_coupon from public.discount_coupons where code=upper(trim(p_coupon_code)) and is_active=true for update;
 if not found then raise exception 'کد تخفیف معتبر یا فعال نیست'; end if;
 if now()<v_coupon.starts_at or (v_coupon.expires_at is not null and now()>v_coupon.expires_at) then raise exception 'زمان استفاده از این کد تخفیف معتبر نیست'; end if;
 select count(*) into v_uses from public.discount_coupon_usages where coupon_id=v_coupon.id;
 if v_coupon.usage_limit is not null and v_uses>=v_coupon.usage_limit then raise exception 'ظرفیت استفاده از این کد تخفیف تکمیل شده است'; end if;
 select count(*) into v_uses from public.discount_coupon_usages where coupon_id=v_coupon.id and customer_id=auth.uid();
 if v_uses>=v_coupon.per_customer_limit then raise exception 'سهمیه استفاده شما از این کد تخفیف تکمیل شده است'; end if;
 for v_created in select * from public.create_cod_order(p_items,p_shipping_address,p_customer_note)
 loop
   select subtotal_toman into v_subtotal from public.orders where id=v_created.order_id;
   if v_subtotal<v_coupon.min_subtotal_toman then raise exception 'مبلغ سبد خرید به حداقل لازم برای این کد تخفیف نرسیده است'; end if;
   if v_coupon.discount_type='percent' then
     v_discount:=round(v_subtotal::numeric*v_coupon.discount_value/10000)::bigint;
     if v_coupon.max_discount_toman is not null then v_discount:=least(v_discount,v_coupon.max_discount_toman); end if;
   else v_discount:=least(v_subtotal,v_coupon.discount_value::bigint); end if;
   v_discount:=least(v_subtotal,greatest(0,v_discount));
   if v_discount<=0 then raise exception 'مبلغ تخفیف معتبر نیست'; end if;
   insert into public.discount_coupon_usages(coupon_id,customer_id,order_id,discount_toman) values(v_coupon.id,auth.uid(),v_created.order_id,v_discount);
   update public.orders set discount_toman=v_discount,coupon_code=v_coupon.code,total_toman=greatest(0,subtotal_toman+shipping_toman-v_discount),updated_at=now() where id=v_created.order_id;
   return query select v_created.order_id,v_created.order_number,(select o.total_toman from public.orders o where o.id=v_created.order_id),v_discount;
 end loop;
end;
$fn$;
revoke all on function public.create_cod_order_with_coupon(jsonb,jsonb,text,text) from public,anon;
grant execute on function public.create_cod_order_with_coupon(jsonb,jsonb,text,text) to authenticated;
