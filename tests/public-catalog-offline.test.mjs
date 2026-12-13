import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");

test("offline cache is limited to anonymous published public catalog reads", () => {
  assert.match(worker, /function isPublicCatalogDataRequest/);
  assert.match(worker, /authorization !== "Bearer " \+ apiKey/);
  assert.match(worker, /searchParams\.get\("status"\) !== "eq\.published"/);
  assert.match(worker, /searchParams\.get\("is_demo"\) !== "eq\.false"/);
  assert.match(worker, /searchParams\.get\("verification_status"\) !== "eq\.verified"/);
  assert.match(worker, /\["products", "destinations", "content_pages"\]/);
  assert.match(worker, /user_id\|email\|phone\|token\|password/);
});

test("offline public catalog fallback is network-first and bounded", () => {
  assert.match(worker, /PUBLIC_DATA_CACHE_LIMIT = 40/);
  assert.match(worker, /await cache\.put\(request, response\.clone\(\)\)/);
  assert.match(worker, /const cached = await cache\.match\(request\)/);
  assert.match(worker, /Public catalog data is not available offline yet/);
  assert.match(worker, /key !== PUBLIC_DATA_CACHE_NAME/);
});
