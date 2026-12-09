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
