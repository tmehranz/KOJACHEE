import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [app, catalog, operations, anonGrants, productGrants, demoReadPolicy] = await Promise.all([
  read("../src/App.tsx"),
  read("../src/components/AdminServerCatalog.tsx"),
  read("../src/components/AdminOperations.tsx"),
  read("../supabase/migrations/20261208150100_restrict_anonymous_table_mutations.sql"),
  read("../supabase/migrations/20261208150200_restore_product_catalog_grants_and_finish_fk_indexes.sql"),
  read("../supabase/migrations/20261208160000_exclude_demo_catalog_from_public_reads.sql")
]);

test("checkout cannot proceed until shipping fee is configured", () => {
  assert.match(app, /disabled=\{shippingFee === null\}/);
  assert.match(app, /siteSettings\.shippingFeeToman === null/);
  assert.match(app, /Shipping fee is not configured|هزینه ارسال هنوز توسط مدیر تعیین نشده است/);
});

test("COD checkout sends the original database product UUID", () => {
  assert.match(app, /product_id:product\.dbId/);
  assert.match(app, /supabase\.rpc\("create_cod_order"/);
});

test("catalog media picker uses the database file_name column", () => {
  assert.match(catalog, /asset\.file_name/);
  assert.doesNotMatch(catalog, /asset\.filename/);
});

test("admin operations keeps independent panels available after a query fails", () => {
  assert.match(operations, /Promise\.allSettled/);
  assert.match(operations, /بخش‌های سالم همچنان در دسترس‌اند/);
});

test("anonymous users cannot mutate public tables", () => {
  assert.match(anonGrants, /REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER[\s\S]*FROM anon/);
});

test("product catalog grants public reads and authenticated editor writes", () => {
  assert.match(productGrants, /GRANT SELECT ON TABLE public\.products TO anon, authenticated/);
  assert.match(productGrants, /GRANT INSERT, UPDATE, DELETE ON TABLE public\.products TO authenticated/);
});

test("published demo products and destinations remain private", () => {
  assert.match(demoReadPolicy, /status = 'published' AND is_demo = false/);
  assert.match(demoReadPolicy, /CREATE POLICY "destination media public read"/);
  assert.match(demoReadPolicy, /CREATE POLICY "media public read"/);
});
test("editing a product preserves its saved server category", () => {
  assert.match(catalog, /categories\(name\)/);
  assert.match(catalog, /category:item\.categories\?\.name\s*\|\|\s*"تجهیزات سفر"/);
});

test("catalog loading and archiving recover from thrown network errors", () => {
  assert.match(catalog, /catch \(error\) \{\s*setNotice\("دریافت اطلاعات ناموفق بود:/);
  assert.match(catalog, /finally \{\s*setLoading\(false\);/);
  assert.match(catalog, /بایگانی انجام نشد:/);
  assert.match(catalog, /finally \{\s*setSaving\(false\);/);
});

