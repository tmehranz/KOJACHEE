import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sync = await readFile(new URL("../supabase/functions/meilisearch-sync/index.ts", import.meta.url), "utf8");

test("Meilisearch reindex requires a verified user and admin profile role", () => {
  assert.match(sync, /auth\/v1\/user/);
  assert.match(sync, /profiles/);
  assert.match(sync, /profiles\?\.\[0\]\?\.role !== "admin"/);
  assert.match(sync, /Administrator access required/);
});

test("reindex secrets remain server-side and are never accepted from the request body", () => {
  assert.match(sync, /MEILISEARCH_ADMIN_KEY/);
  assert.match(sync, /parsedHost\.protocol !== "https:"/);
  assert.match(sync, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(sync, /body\?\.adminKey|body\?\.serviceRoleKey|body\?\.masterKey/);
});

test("reindex configures searchable and filterable catalog fields and reads published rows only", () => {
  assert.match(sync, /searchableAttributes: \["name", "brand", "category_label", "description", "sku", "barcode"\]/);
  assert.match(sync, /filterableAttributes: \["status", "is_demo", "category_label", "brand"\]/);
  assert.match(sync, /productsUrl\.searchParams\.set\("status", "eq\.published"\)/);
  assert.match(sync, /batchSize = 500/);
  assert.doesNotMatch(sync, /method: "DELETE"/);
  assert.match(sync, /waitForMeiliTask/);
  assert.match(sync, /task\.status === "succeeded"/);
});

test("index payload contains catalog fields only and does not include customer data", () => {
  assert.match(sync, /id,name,brand,category_label,description,sku,barcode,status,is_demo,price_toman,stock_quantity/);
  assert.doesNotMatch(sync, /customer_phone|shipping_address|user_id|email/);
});
