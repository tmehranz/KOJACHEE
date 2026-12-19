import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [operations, catalog, marketplace, worker, data, styles] = await Promise.all([
  readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/AdminMarketplace.tsx", import.meta.url), "utf8"),
  readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
  readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/styles.css", import.meta.url), "utf8")
]);

test("admin operations fetches only the active workspace instead of all 14 datasets", () => {
  assert.match(operations, /if\(tab==="overview"\)/);
  assert.match(operations, /else if\(tab==="orders"\)/);
  assert.match(operations, /else if\(tab==="inventory"\)/);
  assert.match(operations, /else if\(tab==="finance"\)/);
  assert.match(operations, /Promise\.allSettled\(requests\.map\(item=>withAdminTimeout\(item\.run\(\),item\.label\)\)\)/);
  assert.doesNotMatch(operations, /Promise\.allSettled\(\[\s*listSuppliers\(\),listCustomers\(\),listContentPages\(\),listMediaAssets\(\),listOrders\(\)/);
});

test("admin workspaces cache completed reads and discard stale responses", () => {
  assert.match(operations, /loadedTabs\.current\.has\(tab\)/);
  assert.match(operations, /loadedTabs\.current\.add\(tab\)/);
  assert.match(operations, /sequence!==loadSequence\.current/);
  assert.match(operations, /await load\(true\)/);
});

test("large admin catalogs and queues have bounded first-load queries", () => {
  assert.match(catalog, /products"[\s\S]{0,500}?\.range\(0, PAGE_SIZE - 1\)/);
  assert.match(catalog, /destinations"[\s\S]{0,500}?\.range\(0, PAGE_SIZE - 1\)/);
  assert.match(marketplace, /seller_stores"[\s\S]{0,500}?\.limit\(200\)/);
  assert.match(marketplace, /product_questions"[\s\S]{0,300}?\.limit\(50\)/);
  assert.match(data, /from\("media_assets"\)[\s\S]{0,250}?\.limit\(200\)/);
});

test("repeat visits serve cached public images without waiting on the network", () => {
  const branch = worker.slice(worker.indexOf("if (isPublicImage)"), worker.indexOf("// Cache only the map renderer"));
  assert.match(branch, /if \(cached\) return cached/);
  assert.doesNotMatch(branch, /event\.waitUntil/);
});

test("offscreen admin rows use content visibility to reduce mobile paint and layout work", () => {
  assert.match(styles, /content-visibility:auto/);
  assert.match(styles, /contain-intrinsic-size:auto 150px/);
});
