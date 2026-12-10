-- Give inventory events a deterministic serialization order.
-- The sale-cost trigger runs after apply_inventory_movement has locked/updated the product row,
-- so assigning the sequence here follows the actual stock-ledger order even inside one transaction.
create sequence if not exists public.inventory_movements_ledger_sequence_seq;

alter table public.inventory_movements
  add column if not exists ledger_sequence bigint;

with numbered as (
  select id, row_number() over(order by created_at, id)::bigint as sequence_number
  from public.inventory_movements
  where ledger_sequence is null
)
update public.inventory_movements im
   set ledger_sequence = numbered.sequence_number
  from numbered
 where im.id = numbered.id;

select setval(
  'public.inventory_movements_ledger_sequence_seq',
  coalesce((select max(ledger_sequence) + 1 from public.inventory_movements), 1),
  false
);

create unique index if not exists inventory_movements_ledger_sequence_uidx
  on public.inventory_movements(ledger_sequence);

alter table public.inventory_movements
  alter column ledger_sequence set not null;

create or replace function private.capture_sale_cost_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_event record;
  v_stock_quantity bigint := 0;
  v_stock_value numeric := 0;
  v_cost_known boolean := true;
  v_remove_quantity bigint;
  v_unit_cost bigint;
  v_updated integer;
begin
  if new.ledger_sequence is null then
    new.ledger_sequence := nextval('public.inventory_movements_ledger_sequence_seq');
  end if;

  if new.movement_type is distinct from 'sale'
     or new.reference_type is distinct from 'order'
     or new.reference_id is null
     or new.quantity_delta >= 0 then
    return new;
  end if;

  for v_event in
    select
      im.movement_type,
      im.quantity_delta,
      poi.unit_cost_toman as receipt_unit_cost,
      returned.unit_cost_snapshot_toman as return_unit_cost
    from public.inventory_movements im
    left join public.purchase_order_items poi
      on im.movement_type = 'purchase_receipt'
     and im.reference_type = 'purchase_order'
     and poi.purchase_order_id = im.reference_id
     and poi.product_id = im.product_id
    left join lateral (
      select oi.unit_cost_snapshot_toman
      from public.order_items oi
      where im.movement_type = 'return'
        and im.reference_type = 'order'
        and oi.order_id = im.reference_id
        and oi.product_id = im.product_id
      limit 1
    ) returned on true
    where im.product_id = new.product_id
      and im.ledger_sequence < new.ledger_sequence
    order by im.ledger_sequence
  loop
    if v_event.movement_type = 'purchase_receipt' and v_event.quantity_delta > 0 then
      if v_stock_quantity = 0 then
        v_stock_value := 0;
        v_cost_known := true;
      end if;
      if v_event.receipt_unit_cost is null then
        v_cost_known := false;
      elsif v_cost_known then
        v_stock_value := v_stock_value
          + v_event.quantity_delta::numeric * v_event.receipt_unit_cost::numeric;
      end if;
      v_stock_quantity := v_stock_quantity + v_event.quantity_delta;

    elsif v_event.movement_type in ('sale', 'damage') and v_event.quantity_delta < 0 then
      v_remove_quantity := abs(v_event.quantity_delta::bigint);
      if v_cost_known and v_stock_quantity > 0 then
        v_stock_value := greatest(
          0,
          v_stock_value - (v_remove_quantity::numeric * v_stock_value / v_stock_quantity)
        );
      end if;
      v_stock_quantity := greatest(0, v_stock_quantity - v_remove_quantity);
      if v_stock_quantity = 0 then
        v_stock_value := 0;
        v_cost_known := true;
      end if;

    elsif v_event.movement_type = 'return' and v_event.quantity_delta > 0 then
      if v_stock_quantity = 0 then
        v_stock_value := 0;
        v_cost_known := true;
      end if;
      if v_event.return_unit_cost is null then
        v_cost_known := false;
      elsif v_cost_known then
        v_stock_value := v_stock_value
          + v_event.quantity_delta::numeric * v_event.return_unit_cost::numeric;
      end if;
      v_stock_quantity := v_stock_quantity + v_event.quantity_delta;

    elsif v_event.movement_type in ('opening', 'adjustment') then
      if v_event.quantity_delta > 0 then
        if v_stock_quantity = 0 then
          v_stock_value := 0;
          v_cost_known := true;
        end if;
        v_cost_known := false;
        v_stock_quantity := v_stock_quantity + v_event.quantity_delta;
      elsif v_event.quantity_delta < 0 then
        v_remove_quantity := abs(v_event.quantity_delta::bigint);
        if v_cost_known and v_stock_quantity > 0 then
          v_stock_value := greatest(
            0,
            v_stock_value - (v_remove_quantity::numeric * v_stock_value / v_stock_quantity)
          );
        end if;
        v_stock_quantity := greatest(0, v_stock_quantity - v_remove_quantity);
        if v_stock_quantity = 0 then
          v_stock_value := 0;
          v_cost_known := true;
        end if;
      end if;

    elsif v_event.quantity_delta <> 0 then
      v_cost_known := false;
      v_stock_quantity := greatest(0, v_stock_quantity + v_event.quantity_delta);
      if v_stock_quantity = 0 then
        v_stock_value := 0;
        v_cost_known := true;
      end if;
    end if;
  end loop;

  if v_cost_known and v_stock_quantity > 0 then
    v_unit_cost := round(v_stock_value / v_stock_quantity)::bigint;
  else
    v_unit_cost := null;
  end if;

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
