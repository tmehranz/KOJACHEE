import test from "node:test";
import assert from "node:assert/strict";
import {
  buildOfflineTilePlan, downloadOfflineTilePack, IRAN_OFFLINE_BOUNDS, OFFLINE_TILE_MAX_PER_PACK,
  OFFLINE_TILE_URL, readOfflineTilePacks, OFFLINE_TILE_PACKS_KEY, OFFLINE_TILE_CACHE
} from "../src/lib/map-offline-tiles.ts";

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
}

test("creates a bounded Iran-wide overview tile plan", () => {
  const urls = buildOfflineTilePlan(IRAN_OFFLINE_BOUNDS, 4, 9);
  assert.equal(urls.length, 1104);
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


test("failed download rollback preserves tiles referenced by an existing pack", async () => {
  const storage = memoryStorage();
  const sharedUrl = "https://tiles.example.test/1/1/1.pbf";
  const failedUrl = "https://tiles.example.test/1/1/2.pbf";
  storage.setItem(OFFLINE_TILE_PACKS_KEY, JSON.stringify([{
    id: "existing-pack", title: "بسته قبلی", minZoom: 1, maxZoom: 1,
    tileCount: 1, downloadedAt: "2026-12-13T00:00:00.000Z", bytes: 10,
    tileUrls: [sharedUrl]
  }]));
  const entries = new Map();
  const cache = {
    match: async request => entries.get(request.url),
    put: async (request, response) => entries.set(request.url, response),
    delete: async request => entries.delete(typeof request === "string" ? request : request.url)
  };
  const cacheStorage = { open: async name => { assert.equal(name, OFFLINE_TILE_CACHE); return cache; } };
  await assert.rejects(downloadOfflineTilePack({
    id: "new-pack", title: "بسته جدید", urls: [sharedUrl, failedUrl],
    minZoom: 1, maxZoom: 1, storage, cacheStorage,
    fetcher: async request => request.url === sharedUrl
      ? new Response("tile-data", { status: 200 })
      : new Response("unavailable", { status: 503 })
  }), /دانلود بسته کامل نشد/);
  assert.equal(entries.has(sharedUrl), true, "shared tile must remain available to the existing pack");
  assert.equal(entries.has(failedUrl), false, "failed tile must not be cached");
  assert.deepEqual(readOfflineTilePacks(storage).map(pack => pack.id), ["existing-pack"]);
});
