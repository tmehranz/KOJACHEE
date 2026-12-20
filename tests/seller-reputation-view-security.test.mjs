import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/migrations/20261221020000_secure_seller_reputation_view.sql", import.meta.url),
  "utf8",
);
const ui = await readFile(new URL("../src/components/VendorPortal.tsx", import.meta.url), "utf8");

test("seller reputation aggregate view is moved out of the exposed public schema", () => {
  assert.match(migration, /alter view public\.seller_reputation_summary set schema private/i);
  assert.match(migration, /revoke all on private\.seller_reputation_summary from public, anon, authenticated/i);
});

test("seller reputation RPC requires authentication and scopes the result to the approved owner", () => {
  assert.match(migration, /auth\.uid\(\) is null/i);
  assert.match(migration, /s\.owner_user_id = auth\.uid\(\)/i);
  assert.match(migration, /s\.status = 'approved'/i);
  assert.match(migration, /where v\.seller_store_id = v_store_id/i);
  assert.match(migration, /revoke all on function public\.get_my_seller_reputation\(\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.get_my_seller_reputation\(\) to authenticated/i);
});

test("vendor portal uses the seller-scoped RPC rather than querying the aggregate view", () => {
  assert.match(ui, /rpc\("get_my_seller_reputation"\)/);
  assert.doesNotMatch(ui, /from\("seller_reputation_summary"\)/);
});
