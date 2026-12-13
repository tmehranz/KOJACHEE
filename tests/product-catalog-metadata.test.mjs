import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8");
const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const modals = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
const model = await readFile(new URL("../src/data.ts", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261209035631_enforce_product_compare_price_order.sql", import.meta.url), "utf8");

test("product administration captures SKU, brand, barcode, unit, compare price, and low-stock threshold", () => {
  for (const field of ["sku", "brand", "barcode", "unit", "compare_at_price_toman", "low_stock_threshold"]) {
    assert.ok(admin.includes(field), "missing product field: " + field);
  }
  assert.ok(admin.includes("compareAtPrice < price"));
  assert.ok(admin.includes("lowStockThreshold < 0"));
});

test("product details receive commercial identifiers and discount metadata", () => {
  assert.match(app, /brand: row\.brand \|\| ""/);
  assert.match(app, /sku: row\.sku \|\| ""/);
  assert.match(app, /barcode: row\.barcode \|\| ""/);
  assert.match(app, /compareAtPrice: row\.compare_at_price_toman/);
  assert.match(modals, /product\.compareAtPrice && product\.compareAtPrice > product\.price/);
  assert.match(model, /compareAtPrice\?: number \| null/);
});

test("product detail view shows identifiers and per-product shipping costs", () => {
  assert.match(modals, /productmodal-identifiers/);
  assert.match(modals, /productmodal-meta/);
  assert.match(modals, /product\.shippingFeeToman/);
  assert.match(modals, /product\.shippingAdditionalUnitToman/);
  assert.match(styles, /\.productmodal-identifiers/);
  assert.match(styles, /\.productmodal-prices del/);
});

test("database enforces compare-at price to be at least the sale price", () => {
  assert.match(migration, /compare_at_price_toman is null[\s\S]*compare_at_price_toman >= price_toman/);
});

test("admin supports safe bulk editing of product metadata and technical specifications", () => {
  for (const token of ["bulkBrand", "bulkUnit", "bulkLowStock", "bulkStatus", "bulkSpecifications", "updateSelectedProductMetadata", "product_specifications", "onConflict: \"product_id,label\""]) {
    assert.ok(admin.includes(token), "missing bulk metadata capability: " + token);
  }
  assert.match(admin, /selected\.length > 50/);
  assert.match(admin, /Number\.isSafeInteger\(threshold\)/);
  assert.match(admin, /مشخصات فنی/);
});
