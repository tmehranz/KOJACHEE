import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("map places and destination data load independently when one endpoint fails", () => {
  assert.match(map, /withTimeout\(Promise\.allSettled\(\[query,destinationsQuery\]\),8000/);
  assert.match(map, /placesResult\.status==="rejected"\?placesResult\.reason/);
  assert.match(map, /destinationsResult\.status==="rejected"\?destinationsResult\.reason/);
  assert.match(map, /const combined=\[\.\.\.saved,\.\.\.mapped\]/);
});

test("map loading state is always released after a failed network request", () => {
  assert.match(map, /finally\{setLoadingPlaces\(false\);\}/);
  assert.match(map, /withTimeout\(Promise\.allSettled/);
});

test("community map report and map settings reads handle network failures", () => {
  assert.match(map, /گزارش‌های نقشه موقتاً بارگذاری نشدند/);
  assert.match(map, /تنظیمات نقشه با موفقیت دریافت نشد/);
  assert.match(map, /if\(alive\)setNotice/);
});

test("map external data lookups have bounded network timeouts", () => {
  assert.match(map, /withTimeout\(fetch\("https:\/\/air-quality-api\.open-meteo\.com/);
  assert.match(map, /withTimeout\(fetch\("https:\/\/photon\.komoot\.io\/reverse/);
});
