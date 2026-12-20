import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const checkout = await readFile(new URL("../supabase/migrations/20261208125103_storage_and_checkout.sql", import.meta.url), "utf8");
const idempotency = await readFile(new URL("../supabase/migrations/20261212213000_idempotent_checkout_requests.sql", import.meta.url), "utf8");
const sellerOps = await readFile(new URL("../supabase/migrations/20261212115428_seller_order_operations.sql", import.meta.url), "utf8");
const sellerAggregation = await readFile(new URL("../supabase/migrations/20261212120300_fix_seller_order_status_aggregation.sql", import.meta.url), "utf8");
const payment = await readFile(new URL("../supabase/migrations/20261208144010_record_cod_order_payment_to_finance_ledger.sql", import.meta.url), "utf8");
const returns = await readFile(new URL("../supabase/migrations/20261212193000_customer_returns_and_seller_complaints.sql", import.meta.url), "utf8");
const adminReturn = await readFile(new URL("../supabase/migrations/20261213155911_restrict_admin_return_request_to_admin.sql", import.meta.url), "utf8");

test("checkout trusts server-side prices, locks stock and rejects demo or unpublished products", () => {
  assert.match(checkout, /p\.status = 'published'/i);
  assert.match(checkout, /p\.is_demo = false/i);
  assert.match(checkout, /for update/i);
  assert.match(checkout, /v_product\.stock_quantity < v_quantity/i);
  assert.match(checkout, /v_product\.price_toman\s*\*\s*v_quantity/i);
  assert.match(checkout, /values\(v_product\.id,'sale',-v_quantity,'order'/i);
  assert.match(checkout, /revoke all on function public\.create_cod_order/i);
});

test("checkout retries use a per-user idempotency key and return the original order", () => {
  assert.match(idempotency, /unique index if not exists orders_user_checkout_request_key_idx/i);
  assert.match(idempotency, /pg_advisory_xact_lock/i);
  assert.match(idempotency, /where user_id = v_user_id\s+and checkout_request_key = p_idempotency_key/i);
  assert.match(idempotency, /return query\s+select v_existing\.id/i);
});

test("customer cancellation is owner-scoped, pending-only and releases reserved stock in the ledger", () => {
  assert.match(checkout, /v_order\.user_id <> auth\.uid\(\)/i);
  assert.match(checkout, /v_order\.status <> 'pending'/i);
  assert.match(checkout, /set_config\('kojachee\.cancel_rpc', 'on', true\)/i);
  assert.match(checkout, /'return',v_item\.quantity,'order',p_order_id/i);
  assert.match(checkout, /old\.status = 'pending' and new\.status = 'cancelled'/i);
});

test("seller fulfilment requires sequential transitions, tracking and owner authorization", () => {
  assert.match(sellerOps, /private\.is_store_owner\(v_item\.seller_store_id\)/i);
  assert.match(sellerOps, /Invalid seller order status transition/i);
  assert.match(sellerOps, /Tracking number is required before shipping/i);
  assert.match(sellerOps, /seller_order_events/i);
  assert.match(sellerAggregation, /Owner-managed product lines are intentionally excluded/i);
  assert.match(sellerAggregation, /Advance only one valid step at a time/i);
});

test("COD collection is finance-authorized, delivered-only and ledger-backed", () => {
  assert.match(payment, /private\.can_manage_finance\(\)/i);
  assert.match(payment, /v_order\.status<>'delivered'/i);
  assert.match(payment, /v_order\.payment_status='paid'/i);
  assert.match(payment, /is_active=true/i);
  assert.match(payment, /financial_transactions/i);
  assert.match(payment, /update public\.orders set payment_status='paid'/i);
});

test("returns require the customer's delivered and paid order item and enforce staged review", () => {
  assert.match(returns, /v_order\.user_id is distinct from auth\.uid\(\)/i);
  assert.match(returns, /v_order\.status<>'delivered'/i);
  assert.match(returns, /v_order\.payment_status<>'paid'/i);
  assert.match(returns, /order_item_id uuid not null unique/i);
  assert.match(returns, /Item must be received before refund is recorded/i);
  assert.match(returns, /refund_reference is not null/i);
  assert.match(adminReturn, /private\.is_admin\(\)/i);
  assert.match(returns, /manual refund recording; no payment transfer/i);
});
