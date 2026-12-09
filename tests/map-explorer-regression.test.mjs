import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const mapExplorer = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("overlapping OSM categories prefer the most specific selected category", () => {
  assert.match(mapExplorer, /const matchingCategories=selectedCategories\.filter/);
  assert.match(mapExplorer, /"amenity=cafe":\["cafe","restaurant"\]/);
  assert.match(mapExplorer, /"tourism=hotel":\["hotel","accommodation"\]/);
  assert.match(mapExplorer, /preferredCategory\|\|matchingCategories\[0\]\|\|"other"/);
});

test("route-stop optimization validates the full permutation and preserves fixed endpoints", () => {
  assert.match(mapExplorer, /ordered\.length!==points\.length/);
  assert.match(mapExplorer, /new Set\(ordered\)\.size!==points\.length/);
  assert.match(mapExplorer, /ordered\[0\]!==0\|\|ordered\[ordered\.length-1\]!==points\.length-1/);
  assert.match(mapExplorer, /setRouteStops\(middle\)/);
  assert.doesNotMatch(mapExplorer, /const fixedStart=ordered\[0\]/);
});


test("map discovers road-safety POIs from tagged OpenStreetMap features", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
  assert.match(source, /speed_camera:\[\["highway","speed_camera"\]\]/);
  assert.match(source, /speed_bump:\[\["traffic_calming","bump"\]/);
  assert.match(source, /traffic_signals:\[\["highway","traffic_signals"\]\]/);
  assert.match(source, /دوربین کنترل سرعت/);
});

test("map route utilities expose GPX export, recent search and endpoint swap controls", () => {
  assert.match(mapExplorer, /kojachee-map-route-quick-actions/);
  assert.match(mapExplorer, /kojachee-map-route-export-actions/);
  assert.match(mapExplorer, /kojachee-map-recent-searches/);
  assert.match(mapExplorer, /buildRouteGpx/);
  assert.match(mapExplorer, /swapRouteEndpoints/);
});

test("GPS route deviation offers explicit recalculation from the live point", () => {
  assert.match(mapExplorer, /const calculateRoute=async\(originOverride\?:Coordinate\)=>/);
  assert.match(mapExplorer, /const origin=originOverride\|\|routeStart/);
  assert.match(mapExplorer, /setOffRoutePoint\(livePoint\)/);
  assert.match(mapExplorer, /const recalculateFromOffRoute=/);
  assert.match(mapExplorer, /calculateRoute\(currentPoint\)/);
  assert.match(mapExplorer, /محاسبه مجدد از موقعیت فعلی/);
});
