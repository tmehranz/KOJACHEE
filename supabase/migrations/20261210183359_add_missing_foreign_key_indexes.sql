-- Cover foreign-key lookups that were missing indexes in the procurement workflow.
-- These indexes support joins, ownership/audit lookups, and parent-row updates/deletes.
create index if not exists idx_product_replenishment_settings_preferred_supplier_id
  on public.product_replenishment_settings (preferred_supplier_id);

create index if not exists idx_product_replenishment_settings_updated_by
  on public.product_replenishment_settings (updated_by);

create index if not exists idx_purchase_order_events_actor_id
  on public.purchase_order_events (actor_id);

create index if not exists idx_supplier_product_price_history_recorded_by
  on public.supplier_product_price_history (recorded_by);

create index if not exists idx_supplier_product_price_history_supplier_id
  on public.supplier_product_price_history (supplier_id);
