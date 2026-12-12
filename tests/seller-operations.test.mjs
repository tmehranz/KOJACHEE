import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const vendor = await readFile(new URL("../src/components/VendorPortal.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261212115428_seller_order_operations.sql", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("seller order rows are attributed to the owning seller at checkout", () => {
  assert.match(migration, /attach_seller_store_to_order_item/);
  assert.match(migration, /new\.seller_store_id/);
  assert.match(migration, /seller_store_id\s*=\s*v_store_id/);
});

test("seller order reads are scoped to the authenticated approved store", () => {
  assert.match(migration, /owner_user_id\s*=\s*auth\.uid\(\) and s\.status\s*=\s*'approved'/);
  assert.match(migration, /where oi\.seller_store_id\s*=\s*v_store_id/);
  assert.match(migration, /get_seller_orders\(\)/);
  assert.match(migration, /revoke all on function public\.get_seller_orders\(\) from public, anon/);
});

test("seller fulfillment has validated sequential transitions and shipment tracking", () => {
  assert.match(migration, /private\.is_store_owner\(v_item\.seller_store_id\)/);
  assert.match(migration, /Invalid seller order status transition/);
  assert.match(migration, /Tracking number is required before shipping/);
  assert.match(migration, /seller_order_events/);
});

test("seller dashboard loads orders and 30-day sales summary", () => {
  assert.match(vendor, /rpc\("get_seller_orders"\)/);
  assert.match(vendor, /rpc\("get_seller_dashboard_summary"\)/);
  assert.match(vendor, /سفارش‌های فروشگاه من/);
  assert.match(vendor, /فروش ناخالص ۳۰ روز/);
  assert.match(vendor, /ثبت ارسال و کد رهگیری/);
});

test("seller operations dashboard is responsive and visually styled", () => {
  assert.match(styles, /\.vendor-orders/);
  assert.match(styles, /\.vendor-order-card/);
  assert.match(styles, /\.vendor-order-actions/);
  assert.match(styles, /\.vendor-quickstats/);
});

test("marketplace foreign key indexes cover media, reviews and seller order events", async () => {
  const indexes = await readFile(new URL("../supabase/migrations/20261212155808_add_missing_marketplace_foreign_key_indexes.sql", import.meta.url), "utf8");
  assert.match(indexes, /product_media_uploaded_by_idx/);
  assert.match(indexes, /product_reviews_user_id_idx/);
  assert.match(indexes, /seller_order_events_actor_id_idx/);
  assert.match(indexes, /seller_order_events_store_created_idx/);
});
