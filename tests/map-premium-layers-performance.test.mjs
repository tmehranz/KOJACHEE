import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("map public controls are reduced to a clear right-side vertical rail", () => {
  assert.ok(map.includes('aria-label="ابزارهای اصلی نقشه"'));
  assert.ok(map.includes('aria-label="لایه‌های نقشه"'));
  assert.ok(map.includes('aria-label="مسیریابی"'));
  assert.ok(map.includes('aria-label="موقعیت من"'));
  assert.ok(!map.includes('aria-label="کیفیت هوا"'));
  assert.ok(css.includes(".kojachee-map-app:not(.kojachee-map-admin) .kojachee-map-right-tools{"));
});

test("map provides 2D and 3D view controls with camera pitch", () => {
  assert.ok(map.includes('setMapView3D(false);mapRef.current?.easeTo({pitch:0,bearing:0,duration:450})'));
  assert.ok(map.includes('setMapView3D(true);mapRef.current?.easeTo({pitch:52,bearing:-12,duration:650})'));
});

test("map includes dedicated Kojachee travel, street, terrain, vegetation and minimal styles", () => {
  for (const layer of ['گردشگری کجاچی','خیابان‌ها','عوارض و طبیعت','پوشش طبیعی','مینیمال','شب']) assert.ok(map.includes(layer));
  assert.ok(map.includes('const layerCategories=["tourism","nature","camping","viewpoint"]'));
  assert.ok(map.includes("void findNearbyOSM(layerCategories)"));
});

test("location lookup uses a fast cached network fix before requesting high accuracy GPS", () => {
  assert.ok(map.includes('enableHighAccuracy:false,timeout:5500,maximumAge:120000'));
  assert.ok(map.includes('enableHighAccuracy:true,timeout:9000,maximumAge:30000'));
});

test("premium layer drawer and controls adapt to mobile screens", () => {
  assert.ok(css.includes(".kojachee-map-layer-grid"));
  assert.ok(css.includes("@media(max-width:600px)"));
  assert.ok(css.includes("backdrop-filter:blur(22px)"));
});
