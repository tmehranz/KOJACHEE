import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/migrations/20261220230000_verified_purchase_reviews.sql", import.meta.url),
  "utf8",
);

test("verified-purchase reviews are linked to a real order item", () => {
  assert.match(migration, /order_item_id uuid/);
  assert.match(migration, /references public\.order_items\(id\)/i);
  assert.match(migration, /create unique index if not exists product_reviews_order_item_id_uidx/i);
});

test("verified-purchase status is computed by the database", () => {
  assert.match(migration, /new\.verified_purchase := false/i);
  assert.match(migration, /o\.user_id = new\.user_id/i);
  assert.match(migration, /o\.status = 'delivered'/i);
  assert.match(migration, /o\.payment_status = 'paid'/i);
  assert.match(migration, /new\.verified_purchase := true/i);
  assert.match(migration, /before insert or update of product_id, user_id, order_item_id, verified_purchase/i);
});

test("unmatched or undelivered order items cannot verify a review", () => {
  assert.match(migration, /oi\.product_id = new\.product_id/i);
  assert.match(migration, /oi\.seller_status = 'delivered'/i);
  assert.match(migration, /Verified purchase requires a matching delivered and paid order item/i);
});

test("product review UI offers eligible delivered orders and labels verified reviews", async () => {
  const ui = await readFile(
    new URL("../src/components/PublicModals.tsx", import.meta.url),
    "utf8",
  );
  assert.match(ui, /order_item_id:reviewOrderItemId\|\|null/);
  assert.match(ui, /orders\.status","delivered"/);
  assert.match(ui, /orders\.payment_status","paid"/);
  assert.match(ui, /verified_purchase/);
  assert.match(ui, /خرید تأییدشده/);
});
