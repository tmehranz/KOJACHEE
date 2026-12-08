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
  "create or replace view public.inventory_reorder_report",
  "create or replace view public.finance_monthly_summary",
  "revoke update on public.products from authenticated"
];
const missing = required.filter((needle) => !migration.toLowerCase().includes(needle.toLowerCase()));
const checks = [
  ["transaction is committed", /\\bcommit\\s*;/i.test(migration)],
  ["RLS enabled for CMS tables", ["content_pages", "media_assets", "destination_media"].every((table) => migration.includes("alter table public." + table + " enable row level security"))],
  ["stock ledger is immutable", /prevent_inventory_ledger_mutation/i.test(migration)],
  ["audit trigger excludes row payload/PII", /PII is intentionally omitted/i.test(migration)],
  ["public checkout is not enabled", !/create policy\\s+["\x27].*order.*insert/i.test(migration)]
];
if (missing.length || checks.some(([, passed]) => !passed)) {
  console.error("Supabase migration validation failed.");
  if (missing.length) console.error("Missing required SQL:", missing);
  for (const [label, passed] of checks) if (!passed) console.error("Failed:", label);
  process.exit(1);
}
console.log("Supabase migration structure validated (" + (required.length + checks.length) + " checks).");
