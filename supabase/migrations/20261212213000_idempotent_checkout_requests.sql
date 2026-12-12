-- Make checkout retries safe: a repeated request key for the same account
-- returns the original order instead of decrementing stock and creating a duplicate.
alter table public.orders
  add column if not exists checkout_request_key uuid;

create unique index if not exists orders_user_checkout_request_key_idx
  on public.orders (user_id, checkout_request_key)
  where checkout_request_key is not null;

create or replace function public.create_cod_order_with_coupon(
  p_items jsonb,
  p_shipping_address jsonb,
  p_customer_note text,
  p_coupon_code text,
  p_idempotency_key uuid
)
returns table(order_id uuid, order_number bigint, total_toman bigint, discount_toman bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user_id uuid := auth.uid();
  v_existing public.orders%rowtype;
  v_created record;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_idempotency_key is null then
    raise exception 'Checkout request key is required';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(v_user_id::text || ':' || p_idempotency_key::text, 0)
  );

  select * into v_existing
  from public.orders
  where user_id = v_user_id
    and checkout_request_key = p_idempotency_key;

  if found then
    return query
      select v_existing.id, v_existing.order_number,
             v_existing.total_toman, v_existing.discount_toman;
    return;
  end if;

  for v_created in
    select *
    from public.create_cod_order_with_coupon(
      p_items, p_shipping_address, p_customer_note, p_coupon_code
    )
  loop
    update public.orders
       set checkout_request_key = p_idempotency_key
     where id = v_created.order_id
       and user_id = v_user_id;

    return query
      select v_created.order_id, v_created.order_number,
             v_created.total_toman, v_created.discount_toman;
  end loop;
end;
$function$;

revoke all on function public.create_cod_order_with_coupon(jsonb,jsonb,text,text,uuid) from public, anon;
grant execute on function public.create_cod_order_with_coupon(jsonb,jsonb,text,text,uuid) to authenticated;
