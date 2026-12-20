import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(
  new URL("../supabase/migrations/20261221010000_seller_reputation_summary.sql", import.meta.url),
  "utf8",
);

test("seller reputation uses paid seller order items and delivered fulfilment", () => {
  assert.match(sql, /o\.payment_status = 'paid'/i);
  assert.match(sql, /o\.status = 'delivered'/i);
  assert.match(sql, /oi\.seller_status = 'delivered'/i);
  assert.match(sql, /rejected_or_cancelled_items/i);
});

test("only approved verified-purchase reviews contribute to seller rating", () => {
  assert.match(sql, /pr\.status = 'approved'/i);
  assert.match(sql, /pr\.verified_purchase = true/i);
  assert.match(sql, /avg\(pr\.rating\)/i);
});

test("seller response metrics use answered product questions", () => {
  assert.match(sql, /pq\.answer is not null/i);
  assert.match(sql, /pq\.answered_at - pq\.created_at/i);
});

test("seller reputation score is hidden until five paid items", () => {
  assert.match(sql, /when paid_items < 5 then null/i);
  assert.match(sql, /'insufficient_data'/i);
  assert.match(sql, /'rated'/i);
});

test("public view exposes aggregates only and has explicit read grants", () => {
  assert.match(sql, /create or replace view public\.seller_reputation_summary/i);
  assert.match(sql, /revoke all on public\.seller_reputation_summary from public/i);
  assert.match(sql, /grant select on public\.seller_reputation_summary to anon, authenticated/i);
  assert.doesNotMatch(sql, /customer_phone|shipping_address|user_id/i);
});

test("vendor portal displays reputation metrics from the owner-scoped aggregate RPC", async () => {
  const ui = await readFile(
    new URL("../src/components/VendorPortal.tsx", import.meta.url),
    "utf8",
  );
  assert.match(ui, /get_my_seller_reputation/);
  assert.match(ui, /اعتبار و کیفیت فروشگاه/);
  assert.match(ui, /امتیاز عمومی پس از ثبت حداقل ۵ قلم سفارش پرداخت‌شده/);
  assert.match(ui, /verified_average_rating/);
  assert.match(ui, /average_response_hours/);
});
