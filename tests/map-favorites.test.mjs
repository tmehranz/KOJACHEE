import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMapFavoriteSnapshot, mergeMapFavoriteIds } from "../src/lib/map-favorites.ts";

test("map favorite snapshots validate coordinates and whitelist safe fields", () => {
  const valid = normalizeMapFavoriteSnapshot({
    id: "osm:node:123", name: "آبشار نمونه", category: "nature", latitude: 35.1, longitude: 51.2,
    description: "توضیح", tags: ["waterfall"], unexpected_secret: "discard",
  });
  assert.equal(valid?.id, "osm:node:123");
  assert.deepEqual(valid?.tags, ["waterfall"]);
  assert.equal("unexpected_secret" in (valid || {}), false);
  assert.equal(normalizeMapFavoriteSnapshot({ id: "x", name: "bad", category: "nature", latitude: 95, longitude: 0 }), null);
  assert.equal(normalizeMapFavoriteSnapshot(null), null);
});

test("map favorite ID merge is unique, stable and bounded", () => {
  assert.deepEqual(mergeMapFavoriteIds(["a", "b", "a"], ["b", "c"]), ["a", "b", "c"]);
});
