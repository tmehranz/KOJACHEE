import test from "node:test";
import assert from "node:assert/strict";
import { validateRouteAlternative } from "../src/lib/map-routing.ts";

const valid = {
  distance: 12.5, time: 900, steps: ["حرکت کن", "", 4],
  maneuvers: [{ lat: 35.7, lon: 51.4, instruction: "مستقیم" }, { lat: 100, lon: 0, instruction: "نامعتبر" }],
  coordinates: [[51.4, 35.7], [51.4, 35.7], [51.5, 35.8]],
};

test("accepts valid routes, removes duplicate geometry points and sanitizes instructions", () => {
  const result = validateRouteAlternative(valid);
  assert.ok(result);
  assert.deepEqual(result.coordinates, [[51.4, 35.7], [51.5, 35.8]]);
  assert.deepEqual(result.steps, ["حرکت کن"]);
  assert.equal(result.maneuvers.length, 1);
});

test("rejects invalid distance, duration and malformed route geometry", () => {
  assert.equal(validateRouteAlternative({ ...valid, distance: 0 }), null);
  assert.equal(validateRouteAlternative({ ...valid, time: -1 }), null);
  assert.equal(validateRouteAlternative({ ...valid, coordinates: [[0, 0], [181, 0]] }), null);
  assert.equal(validateRouteAlternative({ ...valid, coordinates: [[0, 0]] }), null);
  assert.equal(validateRouteAlternative(null), null);
});

test("rejects excessively large route payloads", () => {
  const coordinates = Array.from({ length: 100001 }, (_, index) => [index % 180, index % 90]);
  assert.equal(validateRouteAlternative({ ...valid, coordinates }), null);
});


import { validateRoutePoints } from "../src/lib/map-routing.ts";

test("validates route input coordinates and waypoint count", () => {
  assert.deepEqual(validateRoutePoints([{ lat: 35.7, lon: 51.4, label: "مبدأ" }, { lat: 36, lon: 52, label: "مقصد" }]), [
    { lat: 35.7, lon: 51.4, label: "مبدأ" }, { lat: 36, lon: 52, label: "مقصد" }
  ]);
  assert.equal(validateRoutePoints([{ lat: 91, lon: 0 }, { lat: 0, lon: 0 }]), null);
  assert.equal(validateRoutePoints([{ lat: 0, lon: 181 }, { lat: 0, lon: 0 }]), null);
  assert.equal(validateRoutePoints([{ lat: 0, lon: 0 }]), null);
  assert.equal(validateRoutePoints(Array.from({ length: 21 }, () => ({ lat: 0, lon: 0 }))), null);
});


import { buildPublicRouteFallbackUrl } from "../src/lib/map-routing.ts";

test("public route fallback selects a real walking profile instead of a car profile", () => {
  const url = buildPublicRouteFallbackUrl("pedestrian", [
    { lat: 35.6892, lon: 51.3890 }, { lat: 34.6416, lon: 50.8746 },
  ]);
  assert.ok(url);
  assert.match(url, /^https:\/\/routing\.openstreetmap\.de\/routed-foot\/route\/v1\/driving\//);
  assert.match(url, /alternatives=false/);
});

test("public route fallback selects the cycling profile and preserves intermediate stops", () => {
  const url = buildPublicRouteFallbackUrl("bicycle", [
    { lat: 35.6892, lon: 51.3890 }, { lat: 35.2, lon: 51.1 }, { lat: 34.6416, lon: 50.8746 },
  ]);
  assert.ok(url);
  assert.match(url, /routed-bike\/route\/v1\/driving\//);
  assert.equal((url.match(/;/g) || []).length, 2);
});

test("car fallback keeps its established endpoint and supports alternatives", () => {
  const url = buildPublicRouteFallbackUrl("auto", [
    { lat: 35.6892, lon: 51.3890 }, { lat: 34.6416, lon: 50.8746 },
  ], true);
  assert.ok(url);
  assert.match(url, /^https:\/\/router\.project-osrm\.org\/route\/v1\/driving\//);
  assert.match(url, /alternatives=true/);
});

test("public route fallback rejects malformed points", () => {
  assert.equal(buildPublicRouteFallbackUrl("pedestrian", [{ lat: 95, lon: 0 }, { lat: 0, lon: 0 }]), null);
});

test("route recalculation clears old route geometry and alternatives before starting a new request", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
  const start = source.indexOf("const calculateRoute=async");
  const end = source.indexOf("const optimizeRouteStops=async", start);
  const body = source.slice(start, end);
  const reset = body.indexOf("setRouteInfo(null);setRouteAlternatives([]);setSelectedRouteAlternative(0);setRouteCoordinates([]);setRouteError(\"\");setNotice(\"\");");
  assert.ok(reset >= 0);
  assert.ok(reset < body.indexOf("setRouteLoading(true)"));
  assert.ok(body.indexOf('setNotice("")') < body.indexOf("setRouteLoading(true)"));
  assert.ok(body.includes('setData({type:"FeatureCollection",features:[]})'));
});
