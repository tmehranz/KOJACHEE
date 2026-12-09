import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");

test("service worker retains runtime map cache across shell upgrades", () => {
  assert.match(worker, /key !== CACHE_NAME && key !== MAP_CACHE_NAME && key !== OFFLINE_TILE_CACHE_NAME/);
});

test("service worker caches visited satellite, terrain and Neshan style resources", () => {
  for (const host of ["tiles.openfreemap.org", "server.arcgisonline.com", "tile.opentopomap.org", "tiles.mapterhorn.com", "static.neshan.org"]) {
    assert.ok(worker.includes(host), "missing offline runtime cache host: " + host);
  }
  assert.match(worker, /MAP_CACHE_LIMIT = 12000/);
  assert.match(worker, /OFFLINE_TILE_CACHE_NAME = "kojachee-offline-map-tiles-v1"/);
  assert.match(worker, /offlineCache\.match\(request\)/);
});

test("service worker keeps live search, GPS and routing APIs network-only", () => {
  assert.match(worker, /if \(url\.origin !== self\.location\.origin && isMapRuntimeResource\(url\)\)/);
  assert.match(worker, /if \(url\.origin !== self\.location\.origin \|\| !url\.href\.startsWith\(scope\)\) return;/);
});
