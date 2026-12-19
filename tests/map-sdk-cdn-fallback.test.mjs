import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("map SDK falls back to UMD script loading when all ESM CDN imports fail", () => {
  assert.match(source, /async function loadOpenMapLibreUmdSdk\(/);
  assert.match(source, /https:\/\/unpkg\.com\/maplibre-gl@5\.16\.0\/dist\/maplibre-gl\.js/);
  assert.match(source, /https:\/\/cdn\.jsdelivr\.net\/npm\/maplibre-gl@5\.16\.0\/dist\/maplibre-gl\.js/);
  assert.match(source, /https:\/\/unpkg\.com\/maplibre-gl@4\.7\.1\/dist\/maplibre-gl\.js/);
  assert.match(source, /https:\/\/cdn\.jsdelivr\.net\/npm\/maplibre-gl@4\.7\.1\/dist\/maplibre-gl\.js/);
  assert.match(source, /await loadOpenMapLibreUmdSdk\(\)/);
  assert.match(source, /sdk\?\.Map&&sdk\?\.NavigationControl&&sdk\?\.ScaleControl/);
});

test("UMD fallback validates the SDK before map construction and bounds each CDN wait", () => {
  assert.match(source, /for\(const \[index,url\] of urls\.entries\(\)\)/);
  assert.match(source, /withMapLoadTimeout\(load\(url\),7000/);
  assert.match(source, /mapProvider:"openfreemap"/);
  assert.match(source, /script\.onerror=\(\)=>\{script\.remove\(\);reject/);
});


test("Neshan SDK failures and broken Neshan styles fall back to OpenFreeMap", () => {
  assert.match(source, /existing\?\.Map&&existing\?\.NavigationControl&&existing\?\.ScaleControl/);
  assert.match(source, /sdk\?\.Map&&sdk\?\.NavigationControl&&sdk\?\.ScaleControl\)resolve\(sdk\)/);
  assert.equal((source.match(/mapProvider==="openfreemap"\?current:\{\.\.\.current,mapProvider:"openfreemap"\}/g) || []).length, 3);
  assert.match(source, /نقشه نشان در دسترس نبود؛ نقشه پایه کجاچی جایگزین شد/);
  assert.match(source, /بارگذاری نقشه نشان طول کشید؛ نقشه پایه کجاچی جایگزین شد/);
  assert.match(source, /سبک نقشه نشان بارگذاری نشد؛ نقشه پایه کجاچی جایگزین شد/);
  assert.doesNotMatch(source, /const mapLibreModuleUrl=/);
});
