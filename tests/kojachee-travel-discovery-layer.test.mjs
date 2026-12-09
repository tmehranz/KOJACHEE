import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("Kojachee travel layer searches the map viewport instead of only changing local filters", () => {
  assert.ok(source.includes('const layerCategories=["tourism","nature","camping","viewpoint","accommodation","picnic_site","historical","park","entertainment","garden","services"]'));
  assert.ok(source.includes("void findNearbyOSM(layerCategories)"));
  assert.ok(source.includes('setMapVisualLayer("kojachee")'));
});

test("travel discovery covers attractions, protected nature, peaks, waterfalls and camping", () => {
  for (const tag of [
    '["tourism","attraction"]',
    '["historic","archaeological_site"]',
    '["natural","waterfall"]',
    '["natural","peak"]',
    '["boundary","protected_area"]',
    '["tourism","camp_site"]',
    '["tourism","wilderness_hut"]',
    '["tourism","viewpoint"]'
  ]) assert.ok(source.includes(tag), "missing map tag " + tag);
});

test("nearby results use a bounded in-memory cache to avoid repeat network calls", () => {
  assert.ok(source.includes("const nearbyPlacesCache=new Map"));
  assert.ok(source.includes("const NEARBY_CACHE_TTL=10*60*1000"));
  assert.ok(source.includes("nearbyPlacesCache.set(cacheKey"));
  assert.ok(source.includes("nearbyPlacesCache.size>40"));
});

test("nearby search has a fallback endpoint and bounded request timeout", () => {
  assert.ok(source.includes('"https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"'));
  assert.ok(source.includes("window.setTimeout(()=>controller.abort(),11000)"));
  assert.ok(source.includes("[out:json][timeout:16]"));
});

test("external map results are explicitly marked unverified until reviewed", () => {
  assert.ok(source.includes('verification_status:"unverified"'));
  assert.ok(source.includes("اطلاعات بیرونی تا بررسی کجاچی تأییدشده محسوب نمی‌شوند") || source.includes("هنوز توسط کجاچی بررسی نشده"));
});
