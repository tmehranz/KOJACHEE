-- Trigger functions are invoked by PostgreSQL triggers, not by client RPC calls.
-- Restrict direct execution to the database owner and trusted service role.
revoke all on function public.apply_inventory_movement() from public, anon, authenticated;
revoke all on function public.guard_order_status_transition() from public, anon, authenticated;
revoke all on function public.guard_profile_role_change() from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.prevent_inventory_ledger_mutation() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.write_audit_log() from public, anon, authenticated;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
grant execute on function public.apply_inventory_movement() to service_role;
grant execute on function public.guard_order_status_transition() to service_role;
grant execute on function public.guard_profile_role_change() to service_role;
grant execute on function public.handle_new_auth_user() to service_role;
grant execute on function public.prevent_inventory_ledger_mutation() to service_role;
grant execute on function public.set_updated_at() to service_role;
grant execute on function public.write_audit_log() to service_role;
