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
