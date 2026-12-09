import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const proxy = await readFile(new URL("../supabase/functions/kojachee-neshan-services/index.ts", import.meta.url), "utf8");

test("Neshan proxy only accepts the configured application origins and POST requests", () => {
  assert.match(proxy, /const allowedOrigins = new Set\(\[/);
  assert.match(proxy, /https:\/\/tmehranz\.github\.io/);
  assert.match(proxy, /if \(origin && !allowedOrigins\.has\(origin\)\)/);
  assert.match(proxy, /if \(req\.method !== "POST"\)/);
  assert.match(proxy, /"Access-Control-Allow-Methods": "POST, OPTIONS"/);
});

test("Neshan proxy authenticates a registered Supabase user before using the service key", () => {
  assert.match(proxy, /\/auth\/v1\/user/);
  assert.match(proxy, /if \(!authorization\?\.startsWith\("Bearer "\)\)/);
  assert.match(proxy, /user\?\.is_anonymous === true/);
  assert.match(proxy, /const neshanKey = Deno\.env\.get\("NESHAN_SERVICE_KEY"\)/);
  assert.match(proxy, /if \(!neshanKey\)/);
});

test("Neshan proxy enforces an atomic per-user quota before calling the upstream API", () => {
  assert.match(proxy, /consume_map_neshan_quota/);
  assert.match(proxy, /p_limit: 50/);
  assert.match(proxy, /if \(allowed !== true\)/);
  assert.match(proxy, /RATE_LIMITED/);
  assert.ok(proxy.indexOf("consume_map_neshan_quota") < proxy.indexOf("const upstream = await fetch(neshanUrl"));
});

test("nearby search validates supported layers and clamps the search radius", () => {
  assert.match(proxy, /action === "nearby"/);
  assert.match(proxy, /const allowedLayers = new Set\(\[/);
  assert.match(proxy, /"campground"/);
  assert.match(proxy, /"natural_feature"/);
  assert.match(proxy, /"restaurant"/);
  assert.match(proxy, /Math\.max\(100, Math\.min\(10000/);
});

test("route analysis endpoints retain bounded coordinate and timeout contracts", () => {
  assert.match(proxy, /action === "direction_historical"/);
  assert.match(proxy, /7 \* 86400000/);
  assert.match(proxy, /action === "optimize_stops"/);
  assert.match(proxy, /points\.length > 12/);
  assert.match(proxy, /action === "map_matching"/);
  assert.match(proxy, /points\.length > 1000/);
  assert.match(proxy, /AbortSignal\.timeout\(18000\)/);
});
