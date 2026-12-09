import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261208125058_phase_1_5_hardening.sql", import.meta.url), "utf8");
const initial = await readFile(new URL("../supabase/migrations/20261208125051_initial_schema.sql", import.meta.url), "utf8");
const phase2 = await readFile(new URL("../supabase/migrations/20261208125103_storage_and_checkout.sql", import.meta.url), "utf8");
const triggerHardening = await readFile(new URL("../supabase/migrations/20261208125128_trigger_function_privilege_hardening.sql", import.meta.url), "utf8");
const security = await readFile(new URL("../supabase/migrations/20261208135831_restrict_public_function_execution.sql", import.meta.url), "utf8");
const privateFunctions = await readFile(new URL("../supabase/migrations/20261208140253_move_privileged_rpcs_to_private_schema.sql", import.meta.url), "utf8");
const checkoutShipping = await readFile(new URL("../supabase/migrations/20261208142220_configure_shipping_fee_for_cod_checkout.sql", import.meta.url), "utf8");
const customerSync = await readFile(new URL("../supabase/migrations/20261208143518_sync_customer_crm_with_auth_and_orders.sql", import.meta.url), "utf8");
const financeExpense = await readFile(new URL("../supabase/migrations/20261208143803_add_atomic_expense_recording.sql", import.meta.url), "utf8");
const orderPayment = await readFile(new URL("../supabase/migrations/20261208144010_record_cod_order_payment_to_finance_ledger.sql", import.meta.url), "utf8");
const procurement = await readFile(new URL("../supabase/migrations/20261208144251_add_purchase_order_and_receiving_workflow.sql", import.meta.url), "utf8");
const fkIndexes = await readFile(new URL("../supabase/migrations/20261208150000_index_missing_foreign_key_columns.sql", import.meta.url), "utf8");
const anonPrivileges = await readFile(new URL("../supabase/migrations/20261208150100_restrict_anonymous_table_mutations.sql", import.meta.url), "utf8");
const productGrants = await readFile(new URL("../supabase/migrations/20261208150200_restore_product_catalog_grants_and_finish_fk_indexes.sql", import.meta.url), "utf8");
const demoReadPolicy = await readFile(new URL("../supabase/migrations/20261208160000_exclude_demo_catalog_from_public_reads.sql", import.meta.url), "utf8");
const authRls = await readFile(new URL("../supabase/migrations/20261208140446_optimize_auth_rls_policy_evaluation.sql", import.meta.url), "utf8");
const splitPolicies = await readFile(new URL("../supabase/migrations/20261208140530_split_rls_write_policies.sql", import.meta.url), "utf8");
const profileUpdate = await readFile(new URL("../supabase/migrations/20261208140542_combine_profile_update_policy.sql", import.meta.url), "utf8");
const publicMapQuota = await readFile(new URL("../supabase/migrations/20261209034029_public_map_api_quota.sql", import.meta.url), "utf8");
const mapReportPolicyFix = await readFile(new URL("../supabase/migrations/20261209034114_deduplicate_map_reports_read_policies.sql", import.meta.url), "utf8");
const verifiedDestinations = await readFile(new URL("../supabase/migrations/20261209034941_require_verified_destinations_for_public.sql", import.meta.url), "utf8");
const destinationIntegrity = await readFile(new URL("../supabase/migrations/20261209035541_destination_data_integrity_constraints.sql", import.meta.url), "utf8");
const destinationCoordinateFix = await readFile(new URL("../supabase/migrations/20261209035604_fix_destination_coordinate_pair_constraint.sql", import.meta.url), "utf8");
const productComparePrice = await readFile(new URL("../supabase/migrations/20261209035631_enforce_product_compare_price_order.sql", import.meta.url), "utf8");
const required = [
  "create table if not exists public.content_pages",
  "create table if not exists public.media_assets",
  "create table if not exists public.destination_media",
  "create or replace function public.has_role",
  "create policy \"profile admin manage\"",
  "create policy \"content pages editor manage\"",
  "create policy \"inventory warehouse manage\"",
  "create policy \"financial transactions finance admin\"",
  "create or replace function public.apply_inventory_movement",
  "create or replace function public.write_audit_log",
  "create or replace function public.get_inventory_reorder_report",
  "create or replace view public.finance_monthly_summary",
  "revoke all on table public.products from anon, authenticated",
  "create or replace function public.guard_profile_role_change"
];
const lower = migration.toLowerCase();
const missing = required.filter((needle) => !lower.includes(needle.toLowerCase()));
const dollarTags = [...migration.matchAll(/\$[a-zA-Z_]*\$/g)].map((match) => match[0]);
const tagCounts = new Map();
for (const tag of dollarTags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
const checks = [
  ["no escaped newline sequences in SQL", !migration.includes("\\n")],
  ["all dollar-quoted SQL blocks are paired", [...tagCounts.values()].every((count) => count % 2 === 0)],
  ["no untagged single-dollar function delimiters", !/^set search_path = .* as \$$/m.test(migration) && !/^\$;$/m.test(migration)],
  ["inventory RPC has a single valid PL/pgSQL block", /set search_path = public, pg_temp as \$body\$\nbegin\n  if not public\.can_manage_inventory\(\) then[\s\S]*?end;\n\$body\$;/i.test(migration)],
  ["direct client order insert is removed", /drop policy if exists "order owner create" on public\.orders/i.test(migration) && !/create policy "order owner create"/i.test(migration)],
  ["first admin can be bootstrapped by trusted DB operator", /session_user not in \('postgres','supabase_admin'\)/i.test(migration)],
  ["inventory report RPC is role-gated", /if not public\.can_manage_inventory\(\) then/i.test(migration)],
  ["finance summary views are granted to authenticated", /grant select on public\.finance_monthly_summary, public\.expense_monthly_summary to authenticated/i.test(migration)],
  ["products are not directly writable by broad table grants", /revoke all on table public\.products from anon, authenticated/i.test(migration)]
];
const schemaChecks = [
  ["initial migration defines the profile role column", /role text not null default 'customer'/i.test(initial)],
  ["initial migration disables direct client order insert", /drop policy if exists "order owner create" on public\.orders/i.test(initial)],
  ["storage bucket read/write policies are scoped", phase2.toLowerCase().includes("insert into storage.buckets") && phase2.toLowerCase().includes("kojachee media public read") && phase2.toLowerCase().includes("public.can_edit_content()")],
  ["checkout requires auth and rejects demo products", phase2.includes("v_user_id is null") && phase2.includes("p.is_demo = false")],
  ["checkout locks products and derives prices from database", phase2.toLowerCase().includes("for update") && phase2.includes("v_product.price_toman")],
  ["checkout RPC is restricted to authenticated users", phase2.includes("revoke all on function public.create_cod_order(jsonb,jsonb,text) from public, anon") && phase2.includes("grant execute on function public.create_cod_order(jsonb,jsonb,text) to authenticated")],
  ["order cancellation restores stock and status transitions are guarded", phase2.includes("'return',v_item.quantity") && phase2.includes("create or replace function public.guard_order_status_transition") && phase2.includes("current_setting('kojachee.cancel_rpc', true) = 'on'")]
];
const securityChecks = [
  ["role helpers are not callable by anon", /revoke all on function public\.has_role\(text\[\]\) from public, anon/i.test(security) && /revoke all on function public\.is_admin\(\) from public, anon/i.test(security)],
  ["RLS auto-enable trigger is not exposed as RPC", /revoke all on function public\.rls_auto_enable\(\) from public, anon, authenticated, service_role/i.test(security)],
  ["authenticated role retains required role helper access", /grant execute on function public\.has_role\(text\[\]\) to authenticated, service_role/i.test(security)]
];
const privateChecks = [
  ["privileged implementations are moved to private schema", privateFunctions.toLowerCase().includes("alter function public.has_role(text[]) set schema private") && privateFunctions.toLowerCase().includes("alter function public.create_cod_order(jsonb, jsonb, text) set schema private")],
  ["public compatibility RPCs run as invoker", (privateFunctions.match(/security invoker/gi) || []).length >= 9],
  ["private business RPCs are restricted to authenticated users", privateFunctions.toLowerCase().includes("grant execute on function private.create_cod_order(jsonb, jsonb, text) to authenticated, service_role")]
];
const latestHardeningChecks = [
  ["foreign-key index migration only adds missing leading-column B-tree indexes", fkIndexes.includes("indnkeyatts >= cardinality(c.conkey)") && fkIndexes.includes("CREATE INDEX IF NOT EXISTS")],
  ["anonymous users cannot mutate public tables", anonPrivileges.includes("REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER") && anonPrivileges.includes("FROM anon")],
  ["product catalog grants permit public reads and authenticated editor writes", productGrants.includes("GRANT SELECT ON TABLE public.products TO anon, authenticated") && productGrants.includes("GRANT INSERT, UPDATE, DELETE ON TABLE public.products TO authenticated")],
  ["remaining foreign-key indexes are added and duplicate indexes removed", productGrants.includes("destination_media_media_id_idx") && productGrants.includes("favorites_destination_id_idx") && productGrants.includes("supplier_products_product_id_idx") && productGrants.includes("DROP INDEX IF EXISTS public.idx_orders_user_id_fk")],
  ["demo products and destinations are excluded from public reads", demoReadPolicy.includes("status = 'published' AND is_demo = false") && demoReadPolicy.includes("CREATE POLICY \"destination media public read\"") && demoReadPolicy.includes("CREATE POLICY \"media public read\"")]
];
const operationsChecks = [
  ["trigger functions are not exposed as direct RPCs", triggerHardening.toLowerCase().includes("revoke all on function public.write_audit_log() from public, anon, authenticated") && triggerHardening.toLowerCase().includes("revoke all on function public.apply_inventory_movement() from public, anon, authenticated")],
  ["auth uid calls are wrapped for statement-level evaluation", authRls.includes("(select auth.uid())") && authRls.includes("alter policy")],
  ["administrative write policies are separated from read policies", splitPolicies.includes("for insert to authenticated") && splitPolicies.includes("for update to authenticated") && splitPolicies.includes("for delete to authenticated")],
  ["profile self/admin update access is consolidated", profileUpdate.includes("profile self or admin update") && profileUpdate.includes("private.is_admin()")],
  ["COD checkout requires configured shipping and includes it in total", checkoutShipping.includes("Shipping fee is not configured") && checkoutShipping.includes("v_total := v_subtotal + v_shipping") && checkoutShipping.includes("v_shipping,v_total")],
  ["auth signups and orders sync into customer CRM", customerSync.includes("customers_profile_id_uidx") && customerSync.includes("on conflict (profile_id)") && customerSync.includes("insert into public.orders(customer_id,user_id") ],
  ["expense recording atomically creates a finance outflow", financeExpense.includes("private.record_expense") && financeExpense.includes("insert into public.expenses") && financeExpense.includes("insert into public.financial_transactions") && financeExpense.includes("security invoker")],
  ["delivered order payment is recorded atomically as finance income", orderPayment.includes("Only delivered orders can be marked as paid") && orderPayment.includes("insert into public.financial_transactions") && orderPayment.includes("payment_status='paid'")],
  ["purchase receipts update inventory through a guarded RPC", procurement.includes("private.create_purchase_order") && procurement.includes("private.receive_purchase_order") && procurement.includes("insert into public.inventory_movements") && procurement.includes("private.can_manage_inventory()")]
];
const publicMapQuotaChecks = [
  ["public map quota stores only a hashed network identifier", publicMapQuota.includes("client_hash text") && publicMapQuota.includes("^[0-9a-f]{64}$") && !/inet|ip_address|client_ip/i.test(publicMapQuota)],
  ["public map quota table is protected from client access", publicMapQuota.includes("alter table public.public_map_api_usage enable row level security") && publicMapQuota.includes("revoke all on table public.public_map_api_usage from public, anon, authenticated")],
  ["public map quota RPC is service-role only and atomic", publicMapQuota.includes("on conflict (client_hash, window_start)") && publicMapQuota.includes("grant execute on function public.consume_public_map_neshan_quota(text, integer) to service_role")],
];
const mapReportPolicyChecks = [
  ["anonymous map reports only expose verified, unexpired rows", mapReportPolicyFix.includes("for select") && mapReportPolicyFix.includes("to anon") && mapReportPolicyFix.includes("status = 'verified' and expires_at > now()")],
  ["authenticated map report readers have a single combined policy", mapReportPolicyFix.includes('create policy "map reports authenticated read"') && mapReportPolicyFix.includes("or private.can_edit_content()") && !mapReportPolicyFix.includes('create policy "map reports editor read"')],
];
const verifiedDestinationChecks = [
  ["anonymous destination reads require published, non-demo, verified records", verifiedDestinations.includes("to anon") && verifiedDestinations.includes("verification_status = 'verified'") && verifiedDestinations.includes("is_demo = false")],
  ["authenticated destination readers retain editor access without overlapping public policies", verifiedDestinations.includes('create policy "destinations authenticated read"') && verifiedDestinations.includes("private.can_edit_content()") && !verifiedDestinations.includes("to public")],
];
const destinationIntegrityChecks = [
  ["verified destinations require a source and verification timestamp", destinationIntegrity.includes("official_source_url is not null") && destinationIntegrity.includes("source_verified_at is not null")],
  ["published non-demo destinations must be verified", destinationIntegrity.includes("status <> 'published'") && destinationIntegrity.includes("verification_status = 'verified'")],
  ["destination coordinates and visit duration are bounded", destinationIntegrity.includes("latitude between -90 and 90") && destinationIntegrity.includes("longitude between -180 and 180") && destinationIntegrity.includes("visit_duration_minutes between 1 and 10080")],
];
const destinationCoordinateChecks = [
  ["destination latitude and longitude must be both null or both valid", destinationCoordinateFix.includes("(latitude is null) = (longitude is null)") && destinationCoordinateFix.includes("latitude between -90 and 90") && destinationCoordinateFix.includes("longitude between -180 and 180")],
];
const productComparePriceChecks = [
  ["product compare-at price cannot be lower than sale price", productComparePrice.includes("compare_at_price_toman is null") && productComparePrice.includes("compare_at_price_toman >= price_toman")],
];
const failed = checks.filter(([, passed]) => !passed);
const failedPrivate = privateChecks.filter(([, passed]) => !passed);
const failedOperations = operationsChecks.filter(([, passed]) => !passed);
const failedLatestHardening = latestHardeningChecks.filter(([, passed]) => !passed);
const failedSecurity = securityChecks.filter(([, passed]) => !passed);
const failedSchema = schemaChecks.filter(([, passed]) => !passed);
const failedPublicMapQuota = publicMapQuotaChecks.filter(([, passed]) => !passed);
const failedMapReportPolicy = mapReportPolicyChecks.filter(([, passed]) => !passed);
const failedVerifiedDestinations = verifiedDestinationChecks.filter(([, passed]) => !passed);
const failedDestinationIntegrity = destinationIntegrityChecks.filter(([, passed]) => !passed);
const failedDestinationCoordinates = destinationCoordinateChecks.filter(([, passed]) => !passed);
const failedProductComparePrice = productComparePriceChecks.filter(([, passed]) => !passed);
if (missing.length || failed.length || failedSchema.length || failedSecurity.length || failedPrivate.length || failedOperations.length || failedLatestHardening.length || failedPublicMapQuota.length || failedMapReportPolicy.length || failedVerifiedDestinations.length || failedDestinationIntegrity.length || failedDestinationCoordinates.length || failedProductComparePrice.length) {
  console.error("Supabase migration validation failed.");
  if (missing.length) console.error("Missing required SQL:", missing);
  for (const [label] of [...failed, ...failedSchema, ...failedSecurity, ...failedPrivate, ...failedOperations, ...failedLatestHardening, ...failedPublicMapQuota, ...failedMapReportPolicy, ...failedVerifiedDestinations, ...failedDestinationIntegrity, ...failedDestinationCoordinates, ...failedProductComparePrice]) console.error("Failed:", label);
  process.exit(1);
}
const phase2DollarTags = [...phase2.matchAll(/\$[a-zA-Z_]*\$/g)].map((match) => match[0]);
const phase2TagCounts = new Map();
for (const tag of phase2DollarTags) phase2TagCounts.set(tag, (phase2TagCounts.get(tag) ?? 0) + 1);
if (phase2.includes("\\n") || ![...phase2TagCounts.values()].every((count) => count % 2 === 0)) {
  console.error("Phase 2 migration contains malformed newline escapes or unpaired dollar-quoted blocks.");
  process.exit(1);
}
console.log("Supabase migration structure validated (" + (required.length + checks.length + schemaChecks.length + securityChecks.length + privateChecks.length + operationsChecks.length + latestHardeningChecks.length + publicMapQuotaChecks.length + mapReportPolicyChecks.length + verifiedDestinationChecks.length + destinationIntegrityChecks.length + destinationCoordinateChecks.length + productComparePriceChecks.length + 2) + " checks).");
