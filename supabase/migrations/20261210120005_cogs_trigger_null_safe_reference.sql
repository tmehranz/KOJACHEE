-- Make the COGS trigger explicitly ignore non-order movements, including NULL references.
create or replace function private.capture_sale_cost_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_unit_cost bigint;
  v_updated integer;
begin
  if new.movement_type is distinct from 'sale'
     or new.reference_type is distinct from 'order'
     or new.reference_id is null
     or new.quantity_delta >= 0 then
    return new;
  end if;

  select round(
    sum(receipt.quantity_delta::numeric * poi.unit_cost_toman::numeric)
    / nullif(sum(receipt.quantity_delta), 0)
  )::bigint
  into v_unit_cost
  from public.inventory_movements receipt
  join public.purchase_order_items poi
    on poi.purchase_order_id = receipt.reference_id
   and poi.product_id = receipt.product_id
  where receipt.product_id = new.product_id
    and receipt.movement_type = 'purchase_receipt'
    and receipt.reference_type = 'purchase_order'
    and receipt.quantity_delta > 0
    and receipt.created_at <= new.created_at;

  update public.order_items
     set unit_cost_snapshot_toman = v_unit_cost,
         cogs_recorded_at = new.created_at
   where order_id = new.reference_id
     and product_id = new.product_id;

  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'Sale inventory movement has no matching order item';
  end if;
  return new;
end;
$function$;
