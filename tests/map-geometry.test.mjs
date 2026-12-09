import test from "node:test";
import assert from "node:assert/strict";
import { decodeEncodedPolyline, haversineDistanceMeters, isValidCoordinate } from "../src/lib/map-geometry.ts";

test("decodes the canonical Google encoded-polyline example in longitude/latitude order", () => {
  assert.deepEqual(decodeEncodedPolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@"), [
    [-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252],
  ]);
});

test("decodes precision six coordinates", () => {
  assert.deepEqual(decodeEncodedPolyline("g|`|@_ibE", 6), [[-122.4194, 37.7749]]);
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
