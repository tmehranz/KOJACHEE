create or replace function private.get_supplier_purchase_balances()
returns table(
  purchase_order_id uuid, supplier_id uuid, supplier_name text,
  total_toman bigint, paid_toman bigint, outstanding_toman bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or not private.can_manage_finance() then
    raise exception 'Finance permission required';
  end if;
  return query
  select po.id, po.supplier_id, s.name, po.total_toman,
    coalesce(payments.paid_toman, 0)::bigint,
    greatest(po.total_toman - coalesce(payments.paid_toman, 0), 0)::bigint
  from public.purchase_orders po
  join public.suppliers s on s.id = po.supplier_id
  left join lateral (
    select sum(ft.amount_toman)::bigint as paid_toman
    from public.financial_transactions ft
    where ft.reference_type = 'purchase_order' and ft.reference_id = po.id
      and ft.category = 'supplier_payment' and ft.direction = 'out'
  ) payments on true
  where po.status <> 'cancelled'
  order by po.created_at desc;
end;
$function$;

create or replace function public.get_supplier_purchase_balances()
returns table(
  purchase_order_id uuid, supplier_id uuid, supplier_name text,
  total_toman bigint, paid_toman bigint, outstanding_toman bigint
)
language sql
stable
set search_path = public, pg_temp
as $function$
  select * from private.get_supplier_purchase_balances();
$function$;

revoke all on function private.get_supplier_purchase_balances() from public, anon;
grant execute on function private.get_supplier_purchase_balances() to authenticated, service_role;
revoke all on function public.get_supplier_purchase_balances() from public, anon;
grant execute on function public.get_supplier_purchase_balances() to authenticated, service_role;
