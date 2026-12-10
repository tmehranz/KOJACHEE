create or replace function private.record_supplier_payment(
  p_purchase_order_id uuid,
  p_account_id uuid,
  p_amount_toman bigint,
  p_description text default null
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user_id uuid := auth.uid();
  v_order public.purchase_orders%rowtype;
  v_paid bigint := 0;
  v_remaining bigint;
begin
  if v_user_id is null or not private.can_manage_finance() then
    raise exception 'Finance permission required';
  end if;
  if p_amount_toman is null or p_amount_toman <= 0 or p_amount_toman > 1000000000000 then
    raise exception 'Supplier payment amount is outside the permitted range';
  end if;
  select * into v_order from public.purchase_orders where id = p_purchase_order_id for update;
  if not found then raise exception 'Purchase order not found'; end if;
  if v_order.status = 'cancelled' then raise exception 'Cancelled purchase orders cannot be paid'; end if;
  perform 1 from public.financial_accounts where id = p_account_id and is_active = true for update;
  if not found then raise exception 'Active financial account not found'; end if;
  select coalesce(sum(amount_toman), 0)::bigint into v_paid
  from public.financial_transactions
  where reference_type = 'purchase_order' and reference_id = p_purchase_order_id
    and category = 'supplier_payment' and direction = 'out';
  v_remaining := v_order.total_toman - v_paid;
  if v_remaining <= 0 then raise exception 'Purchase order has no outstanding supplier balance'; end if;
  if p_amount_toman > v_remaining then raise exception 'Supplier payment exceeds outstanding purchase order balance'; end if;
  insert into public.financial_transactions(
    account_id, direction, amount_toman, category, reference_type, reference_id,
    description, occurred_at, created_by
  )
  values (
    p_account_id, 'out', p_amount_toman, 'supplier_payment', 'purchase_order',
    p_purchase_order_id,
    left(coalesce(nullif(trim(p_description), ''), 'پرداخت به تأمین‌کننده بابت سفارش خرید ' || left(p_purchase_order_id::text, 8)), 500),
    now(), v_user_id
  );
  return v_remaining - p_amount_toman;
end;
$function$;

create or replace function public.record_supplier_payment(
  p_purchase_order_id uuid, p_account_id uuid, p_amount_toman bigint, p_description text default null
)
returns bigint
language sql
set search_path = public, pg_temp
as $function$
  select private.record_supplier_payment(p_purchase_order_id, p_account_id, p_amount_toman, p_description);
$function$;

revoke all on function private.record_supplier_payment(uuid, uuid, bigint, text) from public, anon;
grant execute on function private.record_supplier_payment(uuid, uuid, bigint, text) to authenticated, service_role;
revoke all on function public.record_supplier_payment(uuid, uuid, bigint, text) from public, anon;
grant execute on function public.record_supplier_payment(uuid, uuid, bigint, text) to authenticated, service_role;
