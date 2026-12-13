import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("marketplace commission and seller settlement RPCs require admin role", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261213155701_restrict_financial_rpc_to_admin.sql", import.meta.url), "utf8");
  const functions = [
    "admin_set_marketplace_commission",
    "admin_create_seller_settlement",
    "admin_mark_seller_settlement_paid"
  ];
  for (const name of functions) {
    const start = migration.indexOf("function public." + name);
    assert.ok(start >= 0, "missing migration for " + name);
    const next = migration.indexOf("$function$;", start);
    const body = migration.slice(start, next + 11);
    assert.match(body, /security definer/i);
    assert.match(body, /set search_path = ''/i);
    assert.match(body, /auth\.uid\(\) is null or not private\.is_admin\(\)/i);
    assert.doesNotMatch(body, /can_manage_orders\(\)/);
  }
});

test("admin return-request state transitions require administrator role", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261213155911_restrict_admin_return_request_to_admin.sql", import.meta.url), "utf8");
  assert.match(migration, /function public\.admin_update_return_request/i);
  assert.match(migration, /security definer/i);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /auth\.uid\(\) is null or not private\.is_admin\(\)/i);
  assert.doesNotMatch(migration, /can_manage_orders\(\)/);
});

test("customer and seller RPCs keep their ownership-scoped access model", async () => {
  const migrations = await readFile(new URL("../supabase/migrations/20261212193000_customer_returns_and_seller_complaints.sql", import.meta.url), "utf8");
  const sellerOrders = await readFile(new URL("../supabase/migrations/20261212115428_seller_order_operations.sql", import.meta.url), "utf8");
  assert.match(migrations, /v_order\.user_id is distinct from auth\.uid\(\)/);
  assert.match(migrations, /s\.owner_user_id=auth\.uid\(\)/);
  assert.match(sellerOrders, /private\.is_store_owner/);
});
