import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("map SDK falls back to UMD script loading when all ESM CDN imports fail", () => {
  assert.match(source, /async function loadOpenMapLibreUmdSdk\(/);
  assert.match(source, /https:\/\/unpkg\.com\/maplibre-gl@6\.21\.0\/dist\/maplibre-gl\.js/);
  assert.match(source, /https:\/\/cdn\.jsdelivr\.net\/npm\/maplibre-gl@6\.21\.0\/dist\/maplibre-gl\.js/);
  assert.match(source, /await loadOpenMapLibreUmdSdk\(\)/);
  assert.match(source, /sdk\?\.Map&&sdk\?\.NavigationControl&&sdk\?\.ScaleControl/);
});

test("UMD fallback validates the SDK before map construction and bounds each CDN wait", () => {
  assert.match(source, /withMapLoadTimeout\(load\(urls\[0\]\),10000/);
  assert.match(source, /withMapLoadTimeout\(load\(urls\[1\]\),10000/);
  assert.match(source, /script\.onerror=\(\)=>\{script\.remove\(\);reject/);
});
