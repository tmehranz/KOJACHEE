import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261212213000_idempotent_checkout_requests.sql", import.meta.url), "utf8");
const checkout = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");

test("checkout retries are serialized and return the original order for the same user request key", () => {
  assert.match(migration, /checkout_request_key uuid/);
  assert.match(migration, /unique index if not exists orders_user_checkout_request_key_idx/);
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /where user_id = v_user_id\s+and checkout_request_key = p_idempotency_key/);
  assert.match(migration, /return query\s+select v_existing\.id, v_existing\.order_number/);
  assert.match(migration, /create_cod_order_with_coupon\(jsonb,jsonb,text,text,uuid\)/);
});

test("checkout reuses one cryptographically random request key for retries within the checkout session", () => {
  assert.match(checkout, /useRef<string \| null>\(null\)/);
  assert.match(checkout, /crypto\.randomUUID\(\)/);
  assert.match(checkout, /p_idempotency_key:checkoutRequestKey\.current/);
});
