import test from "node:test";
import assert from "node:assert/strict";
import {
  OFFLINE_MAP_STORAGE_KEY, OFFLINE_MAP_MAX_PACKAGES,
  readOfflineMapPackages, saveOfflineMapPackage, removeOfflineMapPackage
} from "../src/lib/map-offline.ts";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: key => { values.delete(key); },
    clear: () => values.clear(),
    key: index => [...values.keys()][index] ?? null,
    get length() { return values.size; }
  } as Storage;
}

const makePackage = (id: string) => ({
  id, title: "سفر تست", createdAt: "2026-12-09T10:00:00.000Z",
  center: { lat: 35.7, lon: 51.4, zoom: 11 },
  categories: ["tourism", "nature"],
  places: [{ id: "p1", name: "مکان تست", latitude: 35.7, longitude: 51.4 }],
  route: { start: { lat: 35.7, lon: 51.4 }, end: { lat: 36, lon: 52 }, coordinates: [[51.4, 35.7], [52, 36]] as [number, number][], steps: ["حرکت کن"] }
});

test("stores, reads and restores a saved offline map package", () => {
  const storage = memoryStorage();
  const saved = saveOfflineMapPackage(storage, makePackage("one"));
  assert.equal(saved.length, 1);
  assert.equal(readOfflineMapPackages(storage)[0].places.length, 1);
  assert.equal(readOfflineMapPackages(storage)[0].route?.coordinates.length, 2);
});

test("replaces package with same id and keeps newest packages within limit", () => {
  const storage = memoryStorage();
  for (let index = 0; index < OFFLINE_MAP_MAX_PACKAGES + 2; index++) saveOfflineMapPackage(storage, makePackage(String(index)));
  assert.equal(readOfflineMapPackages(storage).length, OFFLINE_MAP_MAX_PACKAGES);
  assert.equal(readOfflineMapPackages(storage)[0].id, "6");
  saveOfflineMapPackage(storage, { ...makePackage("6"), title: "به‌روزشده" });
  assert.equal(readOfflineMapPackages(storage)[0].title, "به‌روزشده");
});

test("removes a package and tolerates corrupt local storage", () => {
  const storage = memoryStorage();
  saveOfflineMapPackage(storage, makePackage("one"));
  assert.equal(removeOfflineMapPackage(storage, "one").length, 0);
  storage.setItem(OFFLINE_MAP_STORAGE_KEY, "{bad json");
  assert.deepEqual(readOfflineMapPackages(storage), []);
});

test("rejects invalid center coordinates", () => {
  const storage = memoryStorage();
  assert.throws(() => saveOfflineMapPackage(storage, { ...makePackage("bad"), center: { lat: 95, lon: 0, zoom: 10 } }), /معتبر نیست/);
});
