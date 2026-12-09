import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("long-press context menu can select a route endpoint or open point actions", () => {
  assert.match(map, /map\.on\("contextmenu"/);
  assert.match(map, /نقطه انتخاب‌شده با نگه‌داشتن انگشت/);
  assert.match(map, /ثبت به‌عنوان مبدأ/);
  assert.match(map, /ثبت به‌عنوان مقصد/);
  assert.match(map, /گزارش این نقطه/);
});

test("category dock tab opens a working category drawer with filters and discovery", () => {
  assert.match(map, /categoryPanelOpen&&!adminMode/);
  assert.match(map, /toggleCategory\(id\)/);
  assert.match(map, /نمایش مکان‌های انتخاب‌شده/);
  assert.match(map, /پاک‌کردن فیلترها/);
  assert.match(css, /\.kojachee-map-category-drawer/);
});

test("opening a primary map drawer closes the other drawers", () => {
  assert.match(map, /setMapPanelOpen\(value=>!value\);setShowLayers\(false\);setCategoryPanelOpen\(false\)/);
  assert.match(map, /setShowLayers\(value=>!value\);setMapPanelOpen\(false\);setCategoryPanelOpen\(false\)/);
  assert.match(map, /setCategoryPanelOpen\(value=>!value\);setMapPanelOpen\(false\);setShowLayers\(false\)/);
});

test("public transport is a separate map layer with taxi, bus, rail, airport and metro categories", () => {
  assert.match(map, /mapVisualLayer==="transit"/);
  for (const category of ["taxi","bus_stop","bus_station","transport","airport","railway","train_station","metro_entrance","ferry"]) {
    assert.match(map, new RegExp('"' + category + '"'));
  }
  assert.match(map, /taxi:\[\["amenity","taxi"\],\["amenity","taxi_rank"\]\]/);
});

test("air quality has a visible Persian action and Iran-relevant AQI labels", () => {
  assert.match(map, /کیفیت هوای محدوده/);
  assert.match(map, /شاخص کیفیت هوا \(AQI\) · طبقه‌بندی فارسی/);
  for (const label of ["پاک","قابل قبول","ناسالم برای گروه‌های حساس","بسیار ناسالم","خطرناک"]) {
    assert.ok(map.includes(label), "missing AQI label: " + label);
  }
});

test("selecting current location as route origin moves focus to destination selection", () => {
  assert.match(map, /useMyLocationAsOrigin/);
  assert.match(map, /setRouteStart\(point\);setRoutePick\("end"\)/);
  assert.match(map, /موقعیت من به‌عنوان مبدأ ثبت شد؛ اکنون مقصد را انتخاب کن/);
});

test("public transport line relations are rendered as zoom-aware route overlays", () => {
  assert.match(map, /async function loadTransitRoutes/);
  assert.match(map, /relation\["route"~"\^\(bus\|trolleybus\|tram\|train\|subway\|light_rail\|railway\)\$"\]/);
  assert.match(map, /kojachee-transit-route-line/);
  assert.match(map, /kojachee-transit-route-label/);
  assert.match(map, /"text-field":\["coalesce",\["get","ref"\],\["get","name"\]\]/);
  assert.match(map, /setVisible\("kojachee-transit-route-line",layer==="transit"\)/);
  assert.match(map, /mapVisualLayer==="transit"&&map.getZoom\(\)>=11/);
});
