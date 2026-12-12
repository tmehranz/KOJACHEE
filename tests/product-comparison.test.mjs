import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/components/PublicCatalogPages.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("store exposes an accessible product comparison action on each product card", () => {
  assert.match(page, /product-compare-btn/);
  assert.match(page, /aria-pressed=\{compareIds\.includes\(product\.id\)\}/);
  assert.match(page, /مقایسه کالا/);
});

test("comparison is limited to three products and supports removing individual products", () => {
  assert.match(page, /current\.length >= 3/);
  assert.match(page, /setCompareIds\(current => current\.filter\(id => id !== product\.id\)\)/);
  assert.match(page, /پاک‌کردن مقایسه/);
});

test("comparison includes price, seller, stock, shipping and product specifications", () => {
  for (const label of ["قیمت فروش", "فروشنده", "موجودی", "هزینه پایه ارسال", "شناسه کالا"]) {
    assert.ok(page.includes(label), "missing comparison row: " + label);
  }
  assert.match(page, /specificationLabels\.map/);
  assert.match(page, /specifications\?\.find\(spec => spec\.label === label\)\?\.value/);
});

test("comparison table remains horizontally scrollable and responsive", () => {
  assert.match(page, /product-compare-scroll/);
  assert.match(styles, /\.product-compare-scroll\{overflow-x:auto/);
  assert.match(styles, /@media\(max-width:600px\).*product-compare-panel/s);
});
