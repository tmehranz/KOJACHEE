import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/202612080002_phase_1_5_hardening.sql", import.meta.url), "utf8");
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
  "revoke update on public.products from authenticated"
];
const lower = migration.toLowerCase();
const missing = required.filter((needle) => !lower.includes(needle.toLowerCase()));
const checks = [
  ["transaction is committed", lower.includes("commit;")],
  ["RLS enabled for CMS tables", ["content_pages", "media_assets", "destination_media"].every((table) => lower.includes("alter table public." + table + " enable row level security"))],
  ["stock ledger is immutable", lower.includes("prevent_inventory_ledger_mutation")],
  ["audit trigger excludes row payload/PII", lower.includes("pii is intentionally omitted")],
  ["public checkout is not enabled", !lower.includes('create policy "order owner create"')],
  ["inventory report RPC is role-gated", lower.includes("if not public.can_manage_inventory() then")]
];
if (missing.length || checks.some(([, passed]) => !passed)) {
  console.error("Supabase migration validation failed.");
  if (missing.length) console.error("Missing required SQL:", missing);
  for (const [label, passed] of checks) if (!passed) console.error("Failed:", label);
  process.exit(1);
}
console.log("Supabase migration structure validated (" + (required.length + checks.length) + " checks).");
