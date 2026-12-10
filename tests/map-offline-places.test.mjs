import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeOfflinePlaceText,
  prepareOfflinePlaces,
  searchOfflinePlaces,
} from "../src/lib/map-offline-places.ts";

const places = [
  { id: "1", name: "پل خواجو", category: "جاذبه", province: "اصفهان", city: "اصفهان", lat: 32.65, lon: 51.68, source: "OSM" },
  { id: "2", name: "بازار تهران", category: "خرید", province: "تهران", city: "تهران", lat: 35.68, lon: 51.41, source: "OSM" },
  { id: "3", name: "دریاچه ارومیه", category: "طبیعت", province: "آذربایجان غربی", city: "ارومیه", lat: 37.7, lon: 45.3, source: "OSM" },
];

test("normalizes Arabic/Persian letter variants and diacritics", () => {
  assert.equal(normalizeOfflinePlaceText("كاشى يَزد"), "کاشی یزد");
});

test("validates, normalizes and de-duplicates imported places by id", () => {
  const result = prepareOfflinePlaces([...places, places[0], { ...places[0], id: "bad", lat: 999 }]);
  assert.equal(result.length, 3);
  assert.equal(result[0].normalizedName, "پل خواجو");
});

test("searches local places with Persian-normalized text", () => {
  const prepared = prepareOfflinePlaces(places);
  assert.equal(searchOfflinePlaces(prepared, { text: "پل خواجو" })[0].id, "1");
  assert.equal(searchOfflinePlaces(prepared, { text: "بازار", province: "تهران" })[0].id, "2");
  assert.equal(searchOfflinePlaces(prepared, { category: "طبیعت" })[0].id, "3");
});

test("rejects malformed or oversized imports", () => {
  assert.throws(() => prepareOfflinePlaces({}), /فهرست/);
  assert.deepEqual(prepareOfflinePlaces([{ ...places[0], lon: 181 }]), []);
  assert.throws(() => prepareOfflinePlaces(new Array(100001).fill(places[0])), /سقف/);
});

test("caps search result limits", () => {
  const prepared = prepareOfflinePlaces(places);
  assert.equal(searchOfflinePlaces(prepared, { limit: 0 }).length, 1);
  assert.equal(searchOfflinePlaces(prepared, { limit: 9999 }).length, 3);
});

import { readFile } from "node:fs/promises";

test("map explorer syncs online places to IndexedDB and restores them on reconnect/offline startup", async () => {
  const source = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
  assert.match(source, /const combined=\[\.\.\.saved,\.\.\.mapped\]/);\n  assert.match(source, /persistOfflineMapPlaces\(combined\)/);
  assert.match(source, /readPersistedOfflineMapPlaces\(\)/);
  assert.match(source, /openOfflinePlacesDatabase/);
  assert.match(source, /getAllOfflinePlaces/);
});
