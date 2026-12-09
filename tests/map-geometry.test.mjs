import test from "node:test";
import assert from "node:assert/strict";
import { decodeEncodedPolyline, haversineDistanceMeters, isValidCoordinate } from "../src/lib/map-geometry.ts";

test("decodes the canonical Google encoded-polyline example in longitude/latitude order", () => {
  assert.deepEqual(decodeEncodedPolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@"), [
    [-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252],
  ]);
});

test("decodes precision six coordinates", () => {
  assert.deepEqual(decodeEncodedPolyline("??", 6), [[0, 0]]);
});

test("returns an empty route for truncated, invalid, or overlong encoded input", () => {
  assert.deepEqual(decodeEncodedPolyline("_p~"), []);
  assert.deepEqual(decodeEncodedPolyline("abc\u0000"), []);
  assert.deepEqual(decodeEncodedPolyline("~".repeat(200), 5, 10), []);
  assert.deepEqual(decodeEncodedPolyline(""), []);
});

test("rejects invalid precision and coordinates outside geographic bounds", () => {
  assert.deepEqual(decodeEncodedPolyline("abc", 9), []);
  assert.equal(isValidCoordinate({ lat: 91, lon: 0 }), false);
  assert.equal(isValidCoordinate({ lat: 0, lon: 181 }), false);
  assert.equal(isValidCoordinate({ lat: 35.7, lon: 51.4 }), true);
});

test("haversine distance is symmetric and approximately correct for one degree at the equator", () => {
  const a = { lat: 0, lon: 0 };
  const b = { lat: 0, lon: 1 };
  const distance = haversineDistanceMeters(a, b);
  assert.ok(Math.abs(distance - 111_195) < 100);
  assert.equal(haversineDistanceMeters(a, b), haversineDistanceMeters(b, a));
});


import { distanceToRouteMeters } from "../src/lib/map-geometry.ts";

test("measures GPS distance to a route segment, not only its vertices", () => {
  const route = [[0, 0], [0.02, 0]];
  assert.ok(distanceToRouteMeters({ lat: 0, lon: 0.01 }, route) < 0.1);
  const offset = distanceToRouteMeters({ lat: 0.001, lon: 0.01 }, route);
  assert.ok(offset > 100 && offset < 112);
  assert.ok(distanceToRouteMeters({ lat: 0.01, lon: 0.01 }, route) > 1000);
  assert.ok(Number.isNaN(distanceToRouteMeters({ lat: 91, lon: 0 }, route)));
});
