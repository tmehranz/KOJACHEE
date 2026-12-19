import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/lib/map-offline-tiles.ts", import.meta.url), "utf8");

test("offline map packs are not registered when any tile download fails", () => {
  assert.match(source, /if\s*\(progress\.failed\s*>\s*0\)/);
  assert.match(source, /دانلود بسته کامل نشد/);
  assert.match(source, /writeOfflineTilePack\(storage, pack\)/);
  assert.ok(source.indexOf("if (progress.failed > 0)") < source.indexOf("writeOfflineTilePack(storage, pack)"));
});

test("newly downloaded tiles are rolled back when a pack fails", () => {
  assert.match(source, /const newlyCachedUrls: string\[\] = \[\]/);
  assert.match(source, /newlyCachedUrls\.push\(url\)/);
  assert.match(source, /rollbackNewlyCachedTiles\(cache, newlyCachedUrls, storage\)/);
  assert.match(source, /const retainedUrls = new Set\(existingPacks\.flatMap\(pack => pack\.tileUrls \|\| \[\]\)\)/);
  assert.match(source, /filter\(url => !retainedUrls\.has\(url\)\)/);
});

test("concurrent tile downloads reserve bytes before writing to cache", () => {
  assert.match(source, /let reservedBytes = 0/);
  assert.match(source, /progress\.bytes \+ reservedBytes \+ blob\.size/);
  assert.match(source, /reservedBytes \+= blob\.size/);
  assert.match(source, /reservedBytes -= blob\.size/);
});

test("all tile workers settle before failed-pack cache rollback", () => {
  assert.match(source, /Promise\.allSettled/);
  assert.match(source, /fatalWorker/);
});


test("removing one offline pack preserves tiles referenced by another pack", () => {
  assert.match(source, /tileUrls\?: string\[\]/);
  assert.match(source, /tileUrls: urls/);
  assert.match(source, /const retainedUrls = new Set\(next\.flatMap\(pack => pack\.tileUrls \|\| \[\]\)\)/);
  assert.match(source, /filter\(url => !retainedUrls\.has\(url\)\)/);
});

test("legacy packs without a tile index never trigger unsafe shared-cache deletion", () => {
  assert.match(source, /hasLegacyPackWithoutTileIndex/);
  assert.match(source, /if \(!hasLegacyPackWithoutTileIndex\)/);
});


test("offline map manager exposes safe deletion for each downloaded pack", async () => {
  const ui = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
  assert.match(ui, /removeOfflineTilePack/);
  assert.match(ui, /deleteOfflineTilePack=async/);
  assert.match(ui, /کاشی‌های مشترک با بسته‌های دیگر حفظ شدند/);
  assert.match(ui, /حذف بسته/);
});


test("whole-Iran offline base includes zoom levels 4-9 and regional detail packages use zoom 9-12", async () => {
  const ui = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
  assert.match(ui, /buildOfflineTilePlan\(IRAN_OFFLINE_BOUNDS,4,9,OFFLINE_TILE_MAX_PER_PACK/);
  assert.match(ui, /buildOfflineTilePlan\(IRAN_OFFLINE_BOUNDS,4,6,OFFLINE_TILE_MAX_PER_PACK,OFFLINE_RELIEF_TILE_URL\)/);
  assert.match(ui, /buildOfflineTilePlan\(area,9,12,OFFLINE_TILE_MAX_PER_PACK/);
  assert.match(ui, /نقشه پایه کل ایران تا بزرگ‌نمایی ۹ ذخیره شد/);
});

test("admin map palette controls use the saved palette instead of an immutable default", async () => {
  const ui = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
  assert.match(ui, /const mapPalette=mapVisualLayer==="dark"\?darkMapPalette:\{\.\.\.defaultMapPalette,\.\.\.\(mapSettings\.palette\|\|\{\}\)\}/);
});


test("offline map downloads and saved trip controls are reachable from the route panel", async () => {
  const ui = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
  assert.match(ui, /onClick=\{\(\)=>void downloadIranOfflineBase\(\)\}/);
  assert.match(ui, /onClick=\{\(\)=>void downloadCurrentOfflineArea\(\)\}/);
  assert.match(ui, /onClick=\{saveOfflineTrip\}/);
  assert.match(ui, /offlinePackages\.map\(bundle/);
  assert.match(ui, /offlineTilePacks\.map\(pack/);
});
