-- ZarinPal online payment attempts. All gateway secrets and authority records stay server-side.
create extension if not exists pg_cron;
create table if not exists public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  provider text not null default 'zarinpal' check (provider = 'zarinpal'),
  authority text unique,
  amount_toman bigint not null check (amount_toman > 0),
  amount_irr bigint not null check (amount_irr = amount_toman * 10),
  status text not null default 'requested' check (status in ('requested','redirected','verified','failed')),
  gateway_ref_id text,
  gateway_code integer,
  expires_at timestamptz not null default (now() + interval '20 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verified_at timestamptz
);

alter table public.payment_attempts enable row level security;
revoke all on public.payment_attempts from public, anon, authenticated;
grant all on public.payment_attempts to service_role;
create index if not exists payment_attempts_status_expiry_idx
  on public.payment_attempts(status, expires_at);
create unique index if not exists financial_transactions_online_order_payment_uidx
  on public.financial_transactions(reference_id)
  where reference_type = 'order' and category = 'online_order_payment';

insert into public.financial_accounts(name, account_type, currency, opening_balance, is_active)
select 'درگاه زرین‌پال', 'bank', 'IRT', 0, true
where not exists (
  select 1 from public.financial_accounts where name = 'درگاه زرین‌پال'
);

create or replace function public.create_zarinpal_order_with_coupon(
  p_items jsonb,
  p_shipping_address jsonb,
  p_customer_note text,
  p_coupon_code text,
  p_idempotency_key uuid
)
returns table(order_id uuid, order_number bigint, total_toman bigint, discount_toman bigint)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_scoped_key uuid;
  v_created record;
  v_order public.orders%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_idempotency_key is null then raise exception 'Checkout request key is required'; end if;

  v_scoped_key := md5('kojachee:zarinpal:' || v_user_id::text || ':' || p_idempotency_key::text)::uuid;

  for v_created in
    select * from public.create_cod_order_with_coupon(
      p_items, p_shipping_address, p_customer_note, p_coupon_code, v_scoped_key
    )
  loop
    select * into v_order from public.orders where id = v_created.order_id for update;
    if not found then raise exception 'Order not found after checkout'; end if;
    if v_order.payment_method = 'zarinpal' and v_order.payment_status = 'paid' then
      return query select v_created.order_id, v_created.order_number, v_created.total_toman, v_created.discount_toman;
      return;
    end if;
    if v_order.status <> 'pending' then raise exception 'Only pending orders can start online payment'; end if;
    if v_order.payment_status = 'paid' then
      raise exception 'Order is already paid by another method';
    end if;
    if v_order.payment_status not in ('unpaid','pending') then
      raise exception 'Order is not eligible for online payment';
    end if;

    update public.orders
       set payment_method = 'zarinpal',
           payment_status = 'pending',
           updated_at = now()
     where id = v_order.id and user_id = v_user_id;

    return query
      select v_created.order_id, v_created.order_number, v_created.total_toman, v_created.discount_toman;
  end loop;
end;
$function$;

revoke all on function public.create_zarinpal_order_with_coupon(jsonb,jsonb,text,text,uuid) from public, anon;
grant execute on function public.create_zarinpal_order_with_coupon(jsonb,jsonb,text,text,uuid) to authenticated;
comment on function public.create_zarinpal_order_with_coupon(jsonb,jsonb,text,text,uuid) is
  'Creates an idempotent customer order and marks it as awaiting ZarinPal payment; amount and inventory are calculated server-side.';

create or replace function public.record_zarinpal_payment(
  p_authority text,
  p_ref_id text,
  p_amount_irr bigint
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_attempt public.payment_attempts%rowtype;
  v_order public.orders%rowtype;
  v_account_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role required';
  end if;
  if nullif(btrim(p_authority),'') is null or nullif(btrim(p_ref_id),'') is null then
    raise exception 'Payment authority and reference are required';
  end if;

  select * into v_attempt
  from public.payment_attempts
  where authority = p_authority
  for update;
  if not found then raise exception 'Payment attempt not found'; end if;
  if v_attempt.status = 'verified' then return true; end if;
  if v_attempt.status not in ('requested','redirected') then
    raise exception 'Payment attempt is not eligible for verification';
  end if;
  if v_attempt.amount_irr <> p_amount_irr then raise exception 'Verified amount does not match payment attempt'; end if;

  select * into v_order
  from public.orders
  where id = v_attempt.order_id
  for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.user_id is distinct from v_attempt.user_id
     or v_order.payment_method <> 'zarinpal'
     or v_order.total_toman * 10 <> p_amount_irr then
    raise exception 'Order and payment attempt do not match';
  end if;
  if v_order.payment_status = 'paid' and v_order.status in ('confirmed','processing','shipped','delivered') then
    update public.payment_attempts
       set status = 'verified', gateway_ref_id = p_ref_id, verified_at = coalesce(verified_at,now()), updated_at = now()
     where id = v_attempt.id;
    return true;
  end if;
  if v_order.status <> 'pending' or v_order.payment_status not in ('pending','unpaid') then
    raise exception 'Order is not awaiting payment';
  end if;

  select id into v_account_id
  from public.financial_accounts
  where name = 'درگاه زرین‌پال' and is_active = true
  order by created_at asc
  limit 1;
  if v_account_id is null then raise exception 'Active ZarinPal financial account is missing'; end if;

  insert into public.financial_transactions(
    account_id,direction,amount_toman,category,reference_type,reference_id,description,created_by
  )
  values(
    v_account_id,'in',v_attempt.amount_toman,'online_order_payment','order',v_order.id,
    'پرداخت آنلاین سفارش کجاچی از طریق زرین‌پال · مرجع ' || p_ref_id,v_order.user_id
  )
  on conflict (reference_id)
  where reference_type = 'order' and category = 'online_order_payment'
  do nothing;

  update public.orders
     set payment_status = 'paid',
         status = 'confirmed',
         updated_at = now()
   where id = v_order.id;

  update public.payment_attempts
     set status = 'verified',
         gateway_ref_id = p_ref_id,
         gateway_code = 100,
         verified_at = now(),
         updated_at = now()
   where id = v_attempt.id;

  return true;
end;
$function$;

revoke all on function public.record_zarinpal_payment(text,text,bigint) from public, anon, authenticated;
grant execute on function public.record_zarinpal_payment(text,text,bigint) to service_role;

create or replace function public.cancel_zarinpal_order(
  p_order_id uuid,
  p_reason text default 'پرداخت زرین‌پال ناموفق یا منقضی شد'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_attempt public.payment_attempts%rowtype;
  v_has_attempt boolean := false;
  v_order public.orders%rowtype;
  v_item record;
begin
  if auth.role() is distinct from 'service_role' and session_user <> 'postgres' then
    raise exception 'Service role required';
  end if;

  select * into v_attempt
  from public.payment_attempts
  where order_id = p_order_id
  for update;
  v_has_attempt := found;
  if v_has_attempt and v_attempt.status = 'verified' then return false; end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;
  if not found then raise exception 'Order not found'; end if;

  if v_order.status = 'pending' and v_order.payment_method = 'zarinpal'
     and v_order.payment_status in ('pending','unpaid') then
    perform set_config('kojachee.cancel_rpc', 'on', true);
    update public.orders
       set status = 'cancelled',
           payment_status = 'failed',
           updated_at = now()
     where id = v_order.id;

    for v_item in
      select product_id, quantity from public.order_items
      where order_id = v_order.id and product_id is not null
    loop
      insert into public.inventory_movements(
        product_id,movement_type,quantity_delta,reference_type,reference_id,note,created_by
      )
      values(
        v_item.product_id,'return',v_item.quantity,'order',v_order.id,
        coalesce(nullif(btrim(p_reason),''),'پرداخت آنلاین ناموفق'),v_order.user_id
      );
    end loop;
  end if;

  if v_has_attempt then
    update public.payment_attempts
       set status = 'failed', updated_at = now()
     where id = v_attempt.id and status <> 'verified';
  end if;
  return true;
end;
$function$;

revoke all on function public.cancel_zarinpal_order(uuid,text) from public, anon, authenticated;
grant execute on function public.cancel_zarinpal_order(uuid,text) to service_role;

create or replace function private.cancel_pending_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_item record;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.user_id <> auth.uid() and not public.can_manage_orders() then
    raise exception 'Not authorized to cancel this order';
  end if;
  if v_order.status <> 'pending' then
    raise exception 'Only pending orders can be cancelled';
  end if;
  if v_order.payment_method = 'zarinpal' and v_order.payment_status = 'pending' then
    raise exception 'Online payment is in progress; wait for the gateway result before cancelling';
  end if;
  perform set_config('kojachee.cancel_rpc', 'on', true);
  update public.orders set status = 'cancelled', updated_at = now() where id = p_order_id;
  for v_item in
    select product_id, quantity from public.order_items
     where order_id = p_order_id and product_id is not null
  loop
    insert into public.inventory_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,note,created_by)
    values(v_item.product_id,'return',v_item.quantity,'order',p_order_id,'بازگشت موجودی سفارش لغوشده',auth.uid());
  end loop;
  return true;
end;
$function$;

revoke all on function private.cancel_pending_order(uuid) from public, anon, authenticated;
grant execute on function private.cancel_pending_order(uuid) to authenticated;
create or replace function public.expire_zarinpal_payment_attempts()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_attempt record;
  v_count integer := 0;
begin
  if auth.role() is distinct from 'service_role' and session_user <> 'postgres' then
    raise exception 'Service role required';
  end if;
  for v_attempt in
    select order_id
    from public.payment_attempts
    where status = 'requested'
      and expires_at <= now()
    order by expires_at
    for update skip locked
  loop
    perform public.cancel_zarinpal_order(v_attempt.order_id,'مهلت پرداخت آنلاین به پایان رسید');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$function$;

revoke all on function public.expire_zarinpal_payment_attempts() from public, anon, authenticated;
grant execute on function public.expire_zarinpal_payment_attempts() to service_role;

do $schedule$
begin
  if exists (select 1 from cron.job where jobname = 'kojachee-expire-zarinpal-payments') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'kojachee-expire-zarinpal-payments';
  end if;
  perform cron.schedule(
    'kojachee-expire-zarinpal-payments',
    '*/2 * * * *',
    'select public.expire_zarinpal_payment_attempts();'
  );
end
$schedule$;
