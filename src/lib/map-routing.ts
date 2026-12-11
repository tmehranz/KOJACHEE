export type RouteCoordinate = [number, number];
export type ValidatedRoute = {
  distance: number;
  time: number;
  steps: string[];
  maneuvers: Array<{ lat: number; lon: number; instruction: string }>;
  coordinates: RouteCoordinate[];
};

/** Reject malformed route payloads before they can be drawn or shown as navigation data. */
export function validateRouteAlternative(value: unknown): ValidatedRoute | null {
  if (!value || typeof value !== "object") return null;
  const route = value as Record<string, unknown>;
  const distance = Number(route.distance);
  const time = Number(route.time);
  if (!Number.isFinite(distance) || distance <= 0 || !Number.isFinite(time) || time <= 0) return null;
  if (!Array.isArray(route.coordinates) || route.coordinates.length < 2 || route.coordinates.length > 100_000) return null;
  const coordinates: RouteCoordinate[] = [];
  for (const point of route.coordinates) {
    if (!Array.isArray(point) || point.length < 2) return null;
    const lon = Number(point[0]);
    const lat = Number(point[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    const previous = coordinates[coordinates.length - 1];
    if (!previous || previous[0] !== lon || previous[1] !== lat) coordinates.push([lon, lat]);
  }
  if (coordinates.length < 2) return null;
  const steps = Array.isArray(route.steps)
    ? route.steps.filter((step): step is string => typeof step === "string" && step.trim().length > 0).slice(0, 100)
    : [];
  const maneuvers = Array.isArray(route.maneuvers)
    ? route.maneuvers.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const maneuver = item as Record<string, unknown>;
        const lat = Number(maneuver.lat);
        const lon = Number(maneuver.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return [];
        return [{ lat, lon, instruction: typeof maneuver.instruction === "string" ? maneuver.instruction.slice(0, 500) : "ادامه مسیر" }];
      }).slice(0, 500)
    : [];
  return { distance, time, steps, maneuvers, coordinates };
}


/** Validate route waypoints before sending them to any routing provider. */
export function validateRoutePoints(value: unknown): Array<{ lat: number; lon: number; label: string }> | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > 20) return null;
  const points: Array<{ lat: number; lon: number; label: string }> = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const point = item as Record<string, unknown>;
    const lat = Number(point.lat);
    const lon = Number(point.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    points.push({ lat, lon, label: typeof point.label === "string" ? point.label.slice(0, 180) : "" });
  }
  return points;
}


/** Build an explicitly mode-correct public OSRM fallback URL. */
export function buildPublicRouteFallbackUrl(
  mode: "auto" | "pedestrian" | "bicycle",
  points: unknown,
  includeAlternatives = false,
): string | null {
  const validated = validateRoutePoints(points);
  if (!validated) return null;
  const base = mode === "auto"
    ? "https://router.project-osrm.org/route/v1/driving/"
    : mode === "pedestrian"
      ? "https://routing.openstreetmap.de/routed-foot/route/v1/driving/"
      : "https://routing.openstreetmap.de/routed-bike/route/v1/driving/";
  const coordinates = validated.map(point => point.lon + "," + point.lat).join(";");
  const params = new URLSearchParams({
    overview: "full",
    geometries: "geojson",
    steps: "true",
    alternatives: mode === "auto" && includeAlternatives ? "true" : "false",
  });
  return base + coordinates + "?" + params.toString();
}
