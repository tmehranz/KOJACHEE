import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const modals = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
const pages = await readFile(new URL("../src/components/PublicCatalogPages.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("product cards render accessible lazy-loaded images or a clear missing-image state", () => {
  assert.match(pages, /<img className="product-card-image" src=\{product\.image\} alt=\{\(publicProductsLive \? "تصویر " : "تصویر نمونه مشابه از "\) \+ product\.name\} loading="lazy" decoding="async"/);
  assert.match(pages, /تصویر محصول ثبت نشده/);
  assert.match(modals, /alt=\{\(live \? "تصویر محصول " : "تصویر نمونه مشابه از "\) \+ product\.name\}/);
  assert.match(modals, /product\.description\?\.trim\(\)/);
  assert.match(modals, /product\.shippingFeeToman/);
  assert.match(modals, /product\.shippingAdditionalUnitToman/);
});

test("product image layering keeps the visual overlay and controls readable", () => {
  assert.match(styles, /\.product-card-image\{position:absolute;z-index:0/);
  assert.match(styles, /\.productvisual:before\{content:"";position:absolute;z-index:1/);
  assert.match(styles, /\.productvisual \.product-badge\{position:absolute;top:13px;right:13px;z-index:2/);
});
