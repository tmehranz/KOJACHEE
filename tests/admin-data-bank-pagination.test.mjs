import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminDataBank.tsx", import.meta.url), "utf8");

test("seller stores are loaded and appended in bounded 100-row pages", () => {
  assert.match(source, /range\(0,99\)\.abortSignal\(AbortSignal\.timeout\(12000\)\)/);
  assert.match(source, /range\(from,from\+99\)\.abortSignal\(AbortSignal\.timeout\(12000\)\)/);
  assert.match(source, /loadMoreStores=async/);
  assert.match(source, /بارگذاری ۱۰۰ فروشگاه بعدی/);
  assert.match(source, /storesHasMore/);
});
