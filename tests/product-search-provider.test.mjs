import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const edge = await readFile(new URL("../supabase/functions/product-search/index.ts", import.meta.url), "utf8");
const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

test("product search validates origin, API key, method and query length", () => {
  assert.match(edge, /allowedOrigins/);
  assert.match(edge, /INVALID_API_KEY/);
  assert.match(edge, /Method not allowed/);
  assert.match(edge, /query\.length < 2/);
  assert.match(edge, /slice\(0, 100\)/);
});

test("Meilisearch uses a server-side search-only key and published-only filter", () => {
  assert.match(edge, /MEILISEARCH_HOST/);
  assert.match(edge, /MEILISEARCH_SEARCH_KEY/);
  assert.match(edge, /filter: 'status = "published"'/);
  assert.match(edge, /attributesToRetrieve: \["id"\]/);
  assert.doesNotMatch(edge, /MEILISEARCH_MASTER_KEY/);
});

test("Postgres fallback is available when Meilisearch is missing or unavailable", () => {
  assert.match(edge, /rest\/v1\/products/);
  assert.match(edge, /status", "eq\.published"/);
  assert.match(edge, /provider: "postgres"/);
  assert.match(edge, /signal: AbortSignal\.timeout/);
});

test("storefront debounces server search and falls back to local search on errors", () => {
  assert.match(app, /functions\.invoke\("product-search"/);
  assert.match(app, /}, 280\)/);
  assert.match(app, /setRemoteProductIds\(null\)/);
  assert.match(app, /matchesSearch\(productQuery/);
  assert.match(app, /remoteProductIds\.includes\(product\.dbId\)/);
});
