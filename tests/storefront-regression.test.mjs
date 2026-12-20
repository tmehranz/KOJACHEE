import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const store = await readFile(new URL("../src/components/PublicCatalogPages.tsx", import.meta.url), "utf8");
const modals = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("live catalog refresh sanitizes persisted cart against current product stock", () => {
  assert.match(app, /if \(!publicProductsLive\) return;\s*setCart\(current => normalizeStoreCart\(current, publicProducts\)\)/);
  assert.match(app, /summarizeStoreCart\(cart, publicProducts\)/);
});

test("deleted products cannot leave a broken product detail modal", () => {
  assert.match(app, /selectedProduct !== null && publicProducts\.some\(product => product\.id === selectedProduct\)/);
  assert.match(app, /setSelectedProduct\(null\)/);
});

test("store search indexes brand, SKU, barcode and product description", () => {
  assert.match(app, /matchesSearch\(productQuery, \[product\.name, product\.category, product\.tag, product\.brand, product\.sku, product\.barcode, product\.description\]\)/);
});

test("store listing supports an explicit in-stock-only filter", () => {
  assert.match(app, /storeInStockOnly/);
  assert.match(app, /!storeInStockOnly \|\| \(product\.stockQuantity \?\? 0\) > 0/);
  assert.match(store, /aria-pressed=\{storeInStockOnly\}/);
  assert.match(store, /فقط موجودها/);
});

test("product card and detail modal both respect stock and per-line quantity caps", () => {
  assert.match(store, /updateStoreCartQuantity\(current, product, 1\)/);
  assert.match(store, /quantity >= maximum/);
  assert.match(modals, /canAdd: boolean/);
  assert.match(modals, /disabled=\{(?:Boolean\(product\.isDemo\) \|\| )?!live \|\| !available \|\| !canAdd\}/);
});

test("checkout auth and order submission always release busy state after thrown network errors", () => {
  assert.match(modals, /ارتباط با سرویس حساب کاربری برقرار نشد/);
  assert.match(modals, /وضعیت سفارش مشخص نیست/);
  assert.match(modals, /finally \{\s*setBusy\(false\);\s*\}/);
});

test("store UI exposes clear search, accessible filter state, and an empty-result recovery action", () => {
  assert.match(store, /aria-label="جست‌وجوی محصولات"/);
  assert.match(store, /aria-label="پاک‌کردن جست‌وجو"/);
  assert.match(store, /نمایش همه محصولات/);
  assert.match(store, /مشخصات و جزئیات/);
});

test("store visual system is mobile responsive and respects reduced-motion preference", () => {
  assert.match(styles, /\.store-hero/);
  assert.match(styles, /@media\(max-width:620px\)[\s\S]*?\.productgrid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)[\s\S]*?\.store-hero:before/);
});


test("store and tourism memoized listings refresh when the server catalog changes", () => {
  assert.ok(app.includes("useMemo(() => publicDestinations.filter(d =>"));
  assert.ok(app.includes("}), [publicDestinations, query, provinceFilter, tagFilter, regionFilter, seasonFilter]);"));
  assert.ok(app.includes("publicProducts.filter(product =>"));
  assert.ok(app.includes("}, [publicProducts, productCategory, productQuery, remoteProductIds, sortProducts, storeInStockOnly]);"));
});


test("storefront uses one compact mobile hero and communicates live catalog status there", () => {
  assert.doesNotMatch(store, /PageTitle eyebrow="تجهیزات راه و طبیعت"/);
  assert.match(store, /<p>\{description\}<\/p>/);
  assert.match(store, /کاتالوگ سرور در دسترس است، اما هنوز کالایی برای فروش منتشر نشده است/);
});


test("mobile store hero stays compact and gives product discovery priority", () => {
  assert.match(styles, /\.store-hero\{display:block;min-height:0;padding:14px 15px 15px/);
  assert.match(styles, /\.store-hero-benefits span:nth-child\(3\)\{display:none\}/);
  assert.match(styles, /\.store-hero-art\{position:absolute/);
});
