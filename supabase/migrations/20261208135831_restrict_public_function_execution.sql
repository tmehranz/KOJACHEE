-- Restrict role-check helper RPCs to signed-in sessions.
-- Authenticated execution is retained because RLS policies and privileged
-- business RPCs call these helpers to enforce role-based authorization.
revoke all on function public.has_role(text[]) from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.can_edit_content() from public, anon;
revoke all on function public.can_manage_finance() from public, anon;
revoke all on function public.can_manage_inventory() from public, anon;
revoke all on function public.can_manage_orders() from public, anon;

grant execute on function public.has_role(text[]) to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.can_edit_content() to authenticated, service_role;
grant execute on function public.can_manage_finance() to authenticated, service_role;
grant execute on function public.can_manage_inventory() to authenticated, service_role;
grant execute on function public.can_manage_orders() to authenticated, service_role;

-- This event-trigger function is internal infrastructure, not an RPC endpoint.
revoke all on function public.rls_auto_enable() from public, anon, authenticated, service_role;
