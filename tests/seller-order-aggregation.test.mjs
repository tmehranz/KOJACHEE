import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261212120300_fix_seller_order_status_aggregation.sql", import.meta.url), "utf8");

test("seller order lifecycle advances the parent order only through valid global states", () => {
  assert.match(migration, /status='pending' and v_order_status='confirmed'/);
  assert.match(migration, /status='confirmed' and v_order_status='processing'/);
  assert.match(migration, /status='processing' and v_order_status='shipped'/);
  assert.match(migration, /status='shipped' and v_order_status='delivered'/);
});

test("multi-vendor parent order waits until every seller line reaches the same fulfillment threshold", () => {
  assert.match(migration, /bool_and\(oi\.seller_status in \('accepted','preparing','shipped','delivered'\)\) then 'confirmed'/);
  assert.match(migration, /bool_and\(oi\.seller_status in \('preparing','shipped','delivered'\)\) then 'processing'/);
  assert.match(migration, /bool_and\(oi\.seller_status in \('shipped','delivered'\)\) then 'shipped'/);
});

test("mixed carts with owner-managed product lines do not get seller-driven parent status changes", () => {
  assert.match(migration, /oi\.seller_store_id is null/);
  assert.match(migration, /if not v_has_owner_items then/);
});

test("cancelled orders cannot be moved back into seller fulfillment", () => {
  assert.match(migration, /Cancelled orders cannot be fulfilled/);
});
