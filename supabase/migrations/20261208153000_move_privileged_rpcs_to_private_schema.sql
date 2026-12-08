-- Keep SECURITY DEFINER implementations outside the exposed public API schema.
create schema if not exists private authorization postgres;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- Move the privileged implementations. Existing RLS policy dependencies follow
-- the function OIDs into the private schema.
alter function public.has_role(text[]) set schema private;
alter function public.is_admin() set schema private;
alter function public.can_edit_content() set schema private;
alter function public.can_manage_finance() set schema private;
alter function public.can_manage_inventory() set schema private;
alter function public.can_manage_orders() set schema private;
alter function public.create_cod_order(jsonb, jsonb, text) set schema private;
alter function public.cancel_pending_order(uuid) set schema private;
alter function public.get_inventory_reorder_report() set schema private;

-- RLS invokes the role helpers for anonymous reads too. They return false for
-- unauthenticated callers; their implementations remain inaccessible via RPC.
grant execute on function private.has_role(text[]) to anon, authenticated, service_role;
grant execute on function private.is_admin() to anon, authenticated, service_role;
grant execute on function private.can_edit_content() to anon, authenticated, service_role;
grant execute on function private.can_manage_finance() to anon, authenticated, service_role;
grant execute on function private.can_manage_inventory() to anon, authenticated, service_role;
grant execute on function private.can_manage_orders() to anon, authenticated, service_role;

grant execute on function private.create_cod_order(jsonb, jsonb, text) to authenticated, service_role;
grant execute on function private.cancel_pending_order(uuid) to authenticated, service_role;
grant execute on function private.get_inventory_reorder_report() to authenticated, service_role;

-- Public compatibility wrappers are SECURITY INVOKER; privileged work is
-- delegated to the private SECURITY DEFINER implementations.
create function public.has_role(allowed_roles text[])
returns boolean
language sql stable security invoker
set search_path to public, pg_temp
as $function$ select private.has_role(allowed_roles); $function$;

create function public.is_admin()
returns boolean
language sql stable security invoker
set search_path to public, pg_temp
as $function$ select private.is_admin(); $function$;

create function public.can_edit_content()
returns boolean
language sql stable security invoker
set search_path to public, pg_temp
as $function$ select private.can_edit_content(); $function$;

create function public.can_manage_finance()
returns boolean
language sql stable security invoker
set search_path to public, pg_temp
as $function$ select private.can_manage_finance(); $function$;

create function public.can_manage_inventory()
returns boolean
language sql stable security invoker
set search_path to public, pg_temp
as $function$ select private.can_manage_inventory(); $function$;

create function public.can_manage_orders()
returns boolean
language sql stable security invoker
set search_path to public, pg_temp
as $function$ select private.can_manage_orders(); $function$;

create function public.create_cod_order(p_items jsonb, p_shipping_address jsonb, p_customer_note text default null)
returns table(order_id uuid, order_number bigint, total_toman bigint)
language sql security invoker
set search_path to public, pg_temp
as $function$ select * from private.create_cod_order(p_items, p_shipping_address, p_customer_note); $function$;

create function public.cancel_pending_order(p_order_id uuid)
returns boolean
language sql security invoker
set search_path to public, pg_temp
as $function$ select private.cancel_pending_order(p_order_id); $function$;

create function public.get_inventory_reorder_report()
returns table(product_id uuid, sku text, product_name text, stock_quantity integer, reorder_threshold integer, suggested_reorder_quantity integer)
language sql stable security invoker
set search_path to public, pg_temp
as $function$ select * from private.get_inventory_reorder_report(); $function$;

grant execute on function public.has_role(text[]) to anon, authenticated, service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.can_edit_content() to anon, authenticated, service_role;
grant execute on function public.can_manage_finance() to anon, authenticated, service_role;
grant execute on function public.can_manage_inventory() to anon, authenticated, service_role;
grant execute on function public.can_manage_orders() to anon, authenticated, service_role;

revoke all on function public.create_cod_order(jsonb, jsonb, text) from public, anon;
revoke all on function public.cancel_pending_order(uuid) from public, anon;
revoke all on function public.get_inventory_reorder_report() from public, anon;
grant execute on function public.create_cod_order(jsonb, jsonb, text) to authenticated, service_role;
grant execute on function public.cancel_pending_order(uuid) to authenticated, service_role;
grant execute on function public.get_inventory_reorder_report() to authenticated, service_role;
