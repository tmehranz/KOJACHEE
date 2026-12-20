import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261221030000_zarinpal_online_payments.sql", import.meta.url), "utf8");
const payment = await readFile(new URL("../supabase/functions/zarinpal-payment/index.ts", import.meta.url), "utf8");
const callback = await readFile(new URL("../supabase/functions/zarinpal-callback/index.ts", import.meta.url), "utf8");
const checkout = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const config = await readFile(new URL("../supabase/config.toml", import.meta.url), "utf8");

test("payment attempts are server-only and amounts are stored in Toman and Rial", () => {
  assert.match(migration, /create table if not exists public\.payment_attempts/);
  assert.match(migration, /alter table public\.payment_attempts enable row level security/i);
  assert.match(migration, /revoke all on public\.payment_attempts from public, anon, authenticated/i);
  assert.match(migration, /grant all on public\.payment_attempts to service_role/i);
  assert.match(migration, /amount_irr bigint not null check \(amount_irr = amount_toman \* 10\)/i);
});

test("ZarinPal checkout order creation is authenticated and idempotent", () => {
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /md5\('kojachee:zarinpal:'/);
  assert.match(migration, /public\.create_cod_order_with_coupon/);
  assert.match(migration, /payment_method = 'zarinpal'/);
  assert.match(migration, /grant execute on function public\.create_zarinpal_order_with_coupon[\s\S]*to authenticated/i);
});

test("payment verification is service-role-only and idempotently records the financial ledger", () => {
  assert.match(migration, /auth\.role\(\) is distinct from 'service_role'/);
  assert.match(migration, /public\.financial_transactions/);
  assert.match(migration, /online_order_payment/);
  assert.match(migration, /payment_status = 'paid'/);
  assert.match(migration, /status = 'confirmed'/);
  assert.match(migration, /on conflict \(reference_id\)/i);
});

test("failed payment releases stock and user cancellation cannot race an online payment", () => {
  assert.match(migration, /cancel_zarinpal_order\(\s*p_order_id uuid/i);
  assert.match(migration, /movement_type,quantity_delta/);
  assert.match(migration, /payment_method = 'zarinpal' and v_order\.payment_status = 'pending'/i);
  assert.match(migration, /expire_zarinpal_payment_attempts/);
  assert.match(migration, /where status = 'requested'/);
});

test("ZarinPal SDK request converts Toman to Rial and never trusts a client amount", () => {
  assert.match(payment, /npm:zarinpal-node-sdk@2\.2\.0|zarinpal-node-sdk/);
  assert.match(payment, /amountIrr=amountToman\*10/);
  assert.match(payment, /create_zarinpal_order_with_coupon/);
  assert.match(payment, /ZARINPAL_MERCHANT_ID/);
  assert.match(payment, /ZARINPAL_SANDBOX/);
  assert.match(payment, /gateway\.payments\.create/);
  assert.match(payment, /gateway\.payments\.getRedirectUrl/);
  assert.doesNotMatch(payment, /body\?\.amount_toman|body\?\.amount_irr/);
});

test("callback verifies authority with ZarinPal before recording a paid order", () => {
  assert.match(callback, /gateway\.verifications\.verify/);
  assert.match(callback, /code!==100&&code!==101/);
  assert.match(callback, /record_zarinpal_payment/);
  assert.match(callback, /cancel_zarinpal_order/);
  assert.match(callback, /redirect\("success"/);
});

test("checkout preserves COD and adds the optional online payment route", () => {
  assert.match(checkout, /paymentMethod==="zarinpal"/);
  assert.match(checkout, /functions\.invoke\("zarinpal-payment"/);
  assert.match(checkout, /create_cod_order_with_coupon/);
  assert.match(checkout, /پرداخت در محل/);
  assert.match(checkout, /پرداخت آنلاین زرین‌پال/);
  assert.match(app, /params\.get\("payment"\)/);
  assert.match(app, /setCart\(\{\}\)/);
  assert.match(config, /\[functions\.zarinpal-payment\]\s+verify_jwt = false/);
  assert.match(config, /\[functions\.zarinpal-callback\]\s+verify_jwt = false/);
});

test("concurrent payment retries do not cancel another request's active attempt", () => {
  assert.match(payment, /attemptCreated/);
  assert.match(payment, /PAYMENT_ATTEMPT_EXISTS/);
  assert.match(payment, /existingAttempts\.length===0/);
  assert.match(payment, /duplicateGateway\.payments\.getRedirectUrl/);
});
