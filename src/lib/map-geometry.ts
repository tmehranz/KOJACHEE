export type LngLat = [number, number];

function decodeComponent(encoded: string, cursor: { value: number }): number | null {
  let result = 0;
  let shift = 0;
  for (let group = 0; group < 6; group += 1) {
    if (cursor.value >= encoded.length) return null;
    const code = encoded.charCodeAt(cursor.value++);
    if (code < 63 || code > 126) return null;
    const byte = code - 63;
    result |= (byte & 0x1f) << shift;
    if (byte < 0x20) return result & 1 ? ~(result >>> 1) : result >>> 1;
    shift += 5;
  }
  return null;
}

/** Decode to [longitude, latitude]. Invalid/truncated/oversized payloads return []. */
export function decodeEncodedPolyline(encoded: string, precision = 5, maxPoints = 100_000): LngLat[] {
  if (typeof encoded !== "string" || encoded.length === 0 || encoded.length > maxPoints * 12) return [];
  if (!Number.isInteger(precision) || precision < 0 || precision > 7) return [];
  if (!Number.isInteger(maxPoints) || maxPoints < 1) return [];
  const factor = 10 ** precision;
  const cursor = { value: 0 };
  const points: LngLat[] = [];
  let latitude = 0;
  let longitude = 0;
  while (cursor.value < encoded.length) {
    const latitudeDelta = decodeComponent(encoded, cursor);
    const longitudeDelta = decodeComponent(encoded, cursor);
    if (latitudeDelta === null || longitudeDelta === null) return [];
    latitude += latitudeDelta;
    longitude += longitudeDelta;
    const lat = latitude / factor;
    const lon = longitude / factor;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return [];
    points.push([lon, lat]);
    if (points.length > maxPoints) return [];
  }
  return points;
}

export function isValidCoordinate(point: unknown): point is { lat: number; lon: number } {
  if (!point || typeof point !== "object") return false;
  const value = point as Record<string, unknown>;
  return typeof value.lat === "number" && Number.isFinite(value.lat) && value.lat >= -90 && value.lat <= 90
    && typeof value.lon === "number" && Number.isFinite(value.lon) && value.lon >= -180 && value.lon <= 180;
}

export function haversineDistanceMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  if (!isValidCoordinate(a) || !isValidCoordinate(b)) return Number.NaN;
  const radians = (value: number) => value * Math.PI / 180;
  const deltaLat = radians(b.lat - a.lat);
  const deltaLon = radians(b.lon - a.lon);
  const term = Math.sin(deltaLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(deltaLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(term), Math.sqrt(Math.max(0, 1 - term)));
}


/** Approximate the shortest distance in metres from a GPS point to a [lon, lat] route polyline. */
export function distanceToRouteMeters(point: { lat: number; lon: number }, route: unknown): number {
  if (!isValidCoordinate(point) || !Array.isArray(route) || route.length === 0) return Number.NaN;
  const valid: Array<[number, number]> = [];
  for (const raw of route) {
    if (!Array.isArray(raw) || raw.length < 2) continue;
    const lon = Number(raw[0]);
    const lat = Number(raw[1]);
    if (Number.isFinite(lon) && Number.isFinite(lat) && lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90) valid.push([lon, lat]);
  }
  if (valid.length === 0) return Number.NaN;
  if (valid.length === 1) return haversineDistanceMeters(point, { lat: valid[0][1], lon: valid[0][0] });
  let nearest = Number.POSITIVE_INFINITY;
  for (let index = 1; index < valid.length; index += 1) {
    const start = valid[index - 1];
    const end = valid[index];
    const meanLat = ((start[1] + end[1] + point.lat) / 3) * Math.PI / 180;
    const metresPerLon = 111_320 * Math.max(0.01, Math.cos(meanLat));
    const metresPerLat = 110_540;
    const ax = (start[0] - point.lon) * metresPerLon;
    const ay = (start[1] - point.lat) * metresPerLat;
    const bx = (end[0] - point.lon) * metresPerLon;
    const by = (end[1] - point.lat) * metresPerLat;
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const fraction = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
    nearest = Math.min(nearest, Math.hypot(ax + fraction * dx, ay + fraction * dy));
  }
  return nearest;
}
