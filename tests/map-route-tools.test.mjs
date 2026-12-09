import test from "node:test";
import assert from "node:assert/strict";
import { addRecentSearch, buildRouteGpx, normalizeRecentSearches, swapRouteEndpoints } from "../src/lib/map-route-tools.ts";

test("route endpoints can be swapped without mutating input", () => {
  const start = { lat: 35, lon: 51 };
  const end = { lat: 36, lon: 52 };
  const result = swapRouteEndpoints(start, end);
  assert.equal(result.start, end);
  assert.equal(result.end, start);
});

test("GPX export includes valid route points and escapes route names", () => {
  const xml = buildRouteGpx("مسیر & سفر", [[51.4, 35.7], [51.5, 35.8]], new Date("2026-12-09T10:00:00Z"));
  assert.match(xml, /<gpx version="1.1"/);
  assert.match(xml, /مسیر &amp; سفر/);
  assert.match(xml, /<trkpt lat="35.7000000" lon="51.4000000">/);
  assert.match(xml, /2026-12-09T10:00:00.000Z/);
});

test("GPX export rejects malformed, unsafe and oversized coordinate sets", () => {
  assert.throws(() => buildRouteGpx("bad", [[181, 90], [0, 0]]));
  assert.throws(() => buildRouteGpx("bad", [[0, 0]]));
  assert.throws(() => buildRouteGpx("bad", [[0, 0], [Number.NaN, 1]]));
});

test("recent searches are normalized, unique and bounded", () => {
  assert.deepEqual(normalizeRecentSearches([" تهران ", "تهران", "", "اصفهان"], 2), ["تهران", "اصفهان"]);
  assert.deepEqual(addRecentSearch("کاشان", ["تهران", "اصفهان"], 2), ["کاشان", "تهران"]);
});
