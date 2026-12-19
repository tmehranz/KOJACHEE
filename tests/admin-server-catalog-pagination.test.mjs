import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8");

test("product and destination catalog fetches are bounded and abortable", () => {
  assert.match(source, /const PAGE_SIZE = 100/);
  assert.match(source, /from\("products"\)[\s\S]*?range\(0, PAGE_SIZE - 1\)\.abortSignal\(AbortSignal\.timeout\(12000\)\)/);
  assert.match(source, /from\("destinations"\)[\s\S]*?range\(0, PAGE_SIZE - 1\)\.abortSignal\(AbortSignal\.timeout\(12000\)\)/);
  assert.match(source, /range\(from, from \+ PAGE_SIZE - 1\)\.abortSignal\(AbortSignal\.timeout\(12000\)\)/);
});

test("catalog exposes server-side pagination in addition to the 50-row visible window", () => {
  assert.match(source, /loadMoreProducts = async/);
  assert.match(source, /loadMoreDestinations = async/);
  assert.match(source, /بارگذاری ۱۰۰ محصول بعدی/);
  assert.match(source, /بارگذاری ۱۰۰ مقصد بعدی/);
  assert.match(source, /نمایش ۵۰ محصول بیشتر/);
  assert.match(source, /نمایش ۵۰ مقصد بیشتر/);
});
