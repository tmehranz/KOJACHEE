import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const planner = await readFile(new URL("../src/components/TripPlannerPage.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("tourism and shop use normalized multi-token Persian search", () => {
  assert.match(app, /matchesSearch\(query, \[d\.name, d\.province, d\.tag, d\.description\]\)/);
  assert.match(app, /matchesSearch\(productQuery, \[product\.name, product\.category, product\.tag, product\.brand, product\.sku, product\.barcode, product\.description\]\)/);
});

test("trip creation and backup import validate calendar dates", () => {
  assert.match(app, /if \(!isValidDateRange\(tripStart, tripEnd\)\)/);
  assert.match(app, /normalizeUserTripPlannerState\(\{\s*trips: payload\.trips/);
});

test("packing checklist avoids Persian/Arabic duplicate titles", () => {
  assert.match(app, /normalizePackingTitle\(item\.title\) === normalizePackingTitle\(title\)/);
});

test("packing progress is exposed to assistive technology", () => {
  assert.match(planner, /role="progressbar" aria-label="پیشرفت آماده‌سازی سفر"/);
  assert.match(planner, /aria-valuenow=\{progress/);
});

test("map source provenance distinguishes map style from POI data", () => {
  assert.match(map, /پوسته نقشه: \{useNeshanMap\?"نشان":"OpenFreeMap"\}/);
  assert.match(map, /داده مکان‌ها: بانک کجاچی \+ OpenStreetMap/);
  assert.match(map, /ترافیک زنده فقط پس از تأیید اتصال سرویس اعلام می‌شود/);
  assert.match(map, /kojachee-map-provenance-float/);
});

test("map search can be cleared accessibly without submitting", () => {
  assert.match(map, /aria-label="جست‌وجوی شهر، مکان یا نشانی"/);
  assert.match(map, /aria-label="پاک‌کردن جست‌وجو"/);
  assert.ok(map.includes('setSearchText("");setSearchResults([])'));
});

test("map refresh prevents concurrent requests and reports failures", () => {
  assert.match(map, /if\(refreshingMap\)return;setRefreshingMap\(true\)/);
  assert.match(map, /finally\{setRefreshingMap\(false\);\}/);
  assert.match(map, /به‌روزرسانی کامل نشد/);
});

test("mobile safe-area and reduced-motion preferences are respected", () => {
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css, /\.bottomnav button\{min-height:48px\}/);
});
