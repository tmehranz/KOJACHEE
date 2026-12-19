import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("admin ideas and sellers have dedicated top-level management sections", () => {
  const consoleSource = read("../src/components/AdminConsole.tsx");
  assert.match(consoleSource, /\["ideas",\s*"ایده‌ها"\]/);
  assert.match(consoleSource, /\["sellers",\s*"فروشندگان"\]/);
  assert.match(consoleSource, /section === "ideas"/);
  assert.match(consoleSource, /section === "sellers"/);
  assert.match(consoleSource, /AdminResearchBank initialTab="ideas"/);
  assert.match(consoleSource, /AdminResearchBank initialTab="suppliers"/);
  assert.match(consoleSource, /section === "data".*AdminDataBank mode="custom"/s);
});

test("demo products are fetched for display but remain non-purchasable", () => {
  const adminData = read("../src/lib/adminData.ts");
  const app = read("../src/App.tsx");
  const store = read("../src/components/PublicCatalogPages.tsx");
  const modal = read("../src/components/PublicModals.tsx");
  const query = adminData.slice(adminData.indexOf("export async function listPublishedProducts"), adminData.indexOf("export async function listPublishedDestinations"));
  assert.match(query, /\.eq\("status", "published"\)/);
  assert.doesNotMatch(query, /\.eq\("is_demo", false\)/);
  assert.match(app, /isDemo: Boolean\(row\.is_demo\)/);
  assert.match(app, /stockQuantity: row\.is_demo \? 0/);
  assert.match(store, /آزمایشی · غیرقابل سفارش/);
  assert.match(store, /product\.isDemo\s*\?/);
  assert.match(store, /product\.isDemo\s*\?\s*"قیمت آزمایشی"/);
  assert.match(store, /product\.isDemo \? "آزمایشی" : toman\(product\.price\)/);
  assert.match(modal, /Boolean\(product\.isDemo\)/);
  assert.match(modal, /live&&!product\.isDemo&&<div className="productmodal-meta">/);
  assert.match(modal, /product\.isDemo\?<strong className="product-price">قیمت آزمایشی<\/strong>/);
  assert.match(modal, /!product\.isDemo/);
});


test("ideas and sellers remain directly accessible from the admin navigation", () => {
  const consoleSource = read("../src/components/AdminConsole.tsx");
  assert.doesNotMatch(consoleSource, /\{section === "overview" \? <div className="admin-tabs"/);
  assert.match(consoleSource, /onClick=\{\(\) => navigateSection\("ideas"\)\}/);
  assert.match(consoleSource, /onClick=\{\(\) => navigateSection\("sellers"\)\}/);
});

test("server product creation and CSV import require a product image", () => {
  const catalogSource = read("../src/components/AdminServerCatalog.tsx");
  assert.match(catalogSource, /if\s*\(!product\.name\.trim\(\)\s*\|\|\s*!product\.image\.trim\(\)/);
  assert.match(catalogSource, /if\s*\(!values\.image_url\s*\|\|\s*!isHttpUrl\(values\.image_url\)\)/);
  assert.match(catalogSource, /uploadMediaAsset/);
  assert.match(catalogSource, /نشانی تصویر \(الزامی\)/);
});


test("published demo products remain visible with an explicit missing-image placeholder while real products require imagery", () => {
  const adminData = read("../src/lib/adminData.ts");
  const store = read("../src/components/PublicCatalogPages.tsx");
  const start = adminData.indexOf("export async function listPublishedProducts");
  const end = adminData.indexOf("export async function listPublishedDestinations");
  const query = adminData.slice(start, end);
  assert.match(query, /return\s+\(data\s*\?\?\s*\[\]\)\.filter\(/);
  assert.match(query, /Boolean\(item\.is_demo\) \|\| hasGalleryImage \|\| hasLinkedImage/);
  assert.match(query, /gallery_urls/);
  assert.match(query, /product_media/);
  assert.match(store, /تصویر محصول ثبت نشده/);
  assert.match(store, /آزمایشی · غیرقابل سفارش/);
});
