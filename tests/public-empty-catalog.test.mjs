import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const pages = await readFile(new URL("../src/components/PublicCatalogPages.tsx", import.meta.url), "utf8");

test("successful empty server product query stays empty instead of showing demo products", () => {
  assert.ok(app.includes("setPublicProducts(liveProducts);"));
  assert.ok(app.includes("setPublicProductsLive(true);"));
  assert.ok(!app.includes("setPublicProducts(liveProducts.length ? liveProducts : products)"));
  assert.ok(pages.includes('publicProducts.length === 0 ? "هنوز محصولی برای فروشگاه کجاچی منتشر نشده است."'));
  assert.ok(pages.includes("هنوز محصولی در فروشگاه منتشر نشده است."));
});

test("successful empty verified destination query stays empty instead of showing demo destinations", () => {
  assert.ok(app.includes("setPublicDestinations(liveDestinations);"));
  assert.ok(app.includes("setPublicDestinationsLive(true);"));
  assert.ok(!app.includes("setPublicDestinations(liveDestinations.length ? liveDestinations : destinations)"));
  assert.ok(pages.includes("هنوز مقصد تأییدشده‌ای منتشر نشده است"));
});

test("failed destination refresh preserves the last cached catalog instead of replacing it", () => {
  assert.ok(app.includes("setPublicProductsLive(false);"));
  assert.ok(app.includes("// Preserve the last successful destination catalog already loaded from local storage."));
  assert.ok(app.includes("setPublicDestinationsLive(false);"));
  assert.ok(!app.includes("setPublicDestinations(destinations); setPublicDestinationsLive(false);"));
  assert.ok(pages.includes("فهرست فعلی مقصدها نمونهٔ اولیه است"));
});
