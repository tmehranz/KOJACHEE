import test from "node:test";
import assert from "node:assert/strict";
import {
  buildOfflineTilePlan, IRAN_OFFLINE_BOUNDS, OFFLINE_TILE_MAX_PER_PACK,
  OFFLINE_TILE_URL, readOfflineTilePacks, OFFLINE_TILE_PACKS_KEY
} from "../src/lib/map-offline-tiles.ts";

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
}

test("creates a bounded Iran-wide overview tile plan", () => {
  const urls = buildOfflineTilePlan(IRAN_OFFLINE_BOUNDS, 4, 7);
  assert.ok(urls.length > 0);
  assert.ok(urls.length < 3000);
  assert.ok(urls.every(url => url.startsWith("https://tiles.openfreemap.org/planet/latest/")));
  assert.equal(new Set(urls).size, urls.length);
});

test("creates regional tile plans and rejects plans above provider limits", () => {
  const urls = buildOfflineTilePlan({ west: 51.2, south: 35.5, east: 51.7, north: 36.0 }, 9, 12);
  assert.ok(urls.length > 0 && urls.length <= OFFLINE_TILE_MAX_PER_PACK);
  assert.throws(() => buildOfflineTilePlan({ west: 44, south: 25, east: 64, north: 40 }, 4, 12), /۳۰۰۰/);
});

test("rejects invalid bounds and zoom levels", () => {
  assert.throws(() => buildOfflineTilePlan({ west: 10, south: 20, east: 5, north: 30 }, 4, 7), /معتبر نیست/);
  assert.throws(() => buildOfflineTilePlan(IRAN_OFFLINE_BOUNDS, 2, 17), /بزرگ‌نمایی/);
});

test("reads only valid offline tile pack metadata", () => {
  const storage = memoryStorage();
  storage.setItem(OFFLINE_TILE_PACKS_KEY, JSON.stringify([
    { id: "iran", title: "ایران", minZoom: 4, maxZoom: 7, tileCount: 80, downloadedAt: "2026-12-09", bytes: 1024 },
    { id: 2, title: "خراب" }
  ]));
  assert.equal(readOfflineTilePacks(storage).length, 1);
});
