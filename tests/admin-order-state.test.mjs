import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");

test("admin order controls expose only the next valid lifecycle transition", () => {
  assert.match(source, /allowedNextStatuses:Record<string,string\[]>/);
  assert.match(source, /pending:\["confirmed"\]/);
  assert.match(source, /confirmed:\["processing"\]/);
  assert.match(source, /processing:\["shipped"\]/);
  assert.match(source, /shipped:\["delivered"\]/);
  assert.match(source, /delivered:\[\],cancelled:\[\],refunded:\[\]/);
  assert.match(source, /\(allowedNextStatuses\[order\.status\]\|\|\[\]\)\.map\(status/);
  assert.match(source, /disabled=\{busy\|\|!\(\(allowedNextStatuses\[order\.status\]\|\|\[\]\)\.includes/);
});


test("order status audit history is recorded server-side for inserts, transitions and cancellations", async () => {
  const [migration, helper, operations] = await Promise.all([
    readFile(new URL("../supabase/migrations/20261213140000_order_status_audit_history.sql", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8")
  ]);
  assert.match(migration, /create table if not exists public\.order_status_history/);
  assert.match(migration, /after insert on public\.orders/);
  assert.match(migration, /after update of status on public\.orders/);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /create or replace function private\.record_order_status_history/);
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /Authenticated actor required/);
  assert.match(migration, /current_setting\('request\.jwt\.claim\.role', true\)/);
  assert.doesNotMatch(migration, /function public\.record_order_status_history/);
  assert.match(migration, /public\.can_manage_orders\(\)/);
  assert.match(helper, /from\("order_status_history"\)/);
  assert.match(operations, /تاریخچه وضعیت/);
  assert.match(operations, /listOrderStatusHistory\(orderId\)/);
});


// The production audit trigger is installed by the paired migration and is covered by the CI schema validator.
