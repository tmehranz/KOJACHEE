import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("map places use native clustered GeoJSON rendering instead of per-place DOM markers", () => {
  assert.match(map, /cluster:true,clusterMaxZoom:13,clusterRadius:48/);
  assert.match(map, /kojachee-place-clusters/);
  assert.match(map, /getClusterExpansionZoom/);
  assert.match(map, /kojachee-place-points-circle/);
  assert.match(map, /kojachee-place-points-icon/);
  assert.doesNotMatch(map, /const renderMarkers=\(\)=>\{/);
});

test("map viewport refresh is debounced and its cache is stable across small viewport changes", () => {
  assert.match(map, /window\.setTimeout\(refresh,700\)/);
  assert.match(map, /cacheBounds=.*Math\.round\(value\*100\)/);
  assert.match(map, /nearbyPlacesCache\.get\(cacheKey\)/);
});

test("cluster and point click handlers resolve the selected place from the latest visible-place set", () => {
  assert.match(map, /visiblePlacesRef\.current=visiblePlaces/);
  assert.match(map, /getClusterExpansionZoom/);
  assert.match(map, /visiblePlacesRef\.current\.find\(item=>item\.id===id\)/);
  assert.match(map, /else map\.once\("style\.load",applyPlaceLayers\)/);
});
