import type { OfflineMapPackage, OfflineMapRoute } from "./map-offline";
import { normalizeMapFavoriteSnapshot, type MapFavoriteSnapshot } from "./map-favorites";

export type CloudTripSnapshot = {
  bundle: OfflineMapPackage<MapFavoriteSnapshot>;
  routeStops: Array<{ lat: number; lon: number; label: string }>;
  routeMode: "auto" | "pedestrian" | "bicycle" | "motorcycle" | "truck" | "transit";
};

const validPoint = (value: any): value is { lat: number; lon: number } =>
  !!value && Number.isFinite(value.lat) && Number.isFinite(value.lon)
  && value.lat >= -90 && value.lat <= 90 && value.lon >= -180 && value.lon <= 180;

function normalizeRoute(value: any): OfflineMapRoute | null {
  if (!value || typeof value !== "object") return null;
  const coordinates = Array.isArray(value.coordinates)
    ? value.coordinates.filter((point: any) => Array.isArray(point) && point.length >= 2
      && Number.isFinite(point[0]) && Number.isFinite(point[1])
      && point[0] >= -180 && point[0] <= 180 && point[1] >= -90 && point[1] <= 90).slice(0, 20000) as Array<[number, number]>
    : [];
  if (coordinates.length < 2) return null;
  const normalizeEndpoint = (point: any) => validPoint(point)
    ? { lat: point.lat, lon: point.lon, ...(typeof point.label === "string" ? { label: point.label.slice(0, 180) } : {}) }
    : null;
  return {
    start: normalizeEndpoint(value.start),
    end: normalizeEndpoint(value.end),
    coordinates,
    ...(Number.isFinite(value.distance) && value.distance >= 0 ? { distance: value.distance } : {}),
    ...(Number.isFinite(value.time) && value.time >= 0 ? { time: value.time } : {}),
    steps: Array.isArray(value.steps) ? value.steps.filter((step: unknown) => typeof step === "string").slice(0, 100).map((step: string) => step.slice(0, 500)) : [],
    maneuvers: Array.isArray(value.maneuvers) ? value.maneuvers.filter((item: any) => validPoint(item) && typeof item.instruction === "string").slice(0, 500).map((item: any) => ({ lat: item.lat, lon: item.lon, instruction: item.instruction.slice(0, 500) })) : [],
  };
}

/** Strictly validate and whitelist a complete cloud trip before storing or restoring it. */
export function normalizeCloudTripSnapshot(value: unknown): CloudTripSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, any>;
  const source = input.bundle;
  if (!source || typeof source !== "object" || typeof source.id !== "string" || !source.id.trim()
    || typeof source.title !== "string" || !source.title.trim()
    || typeof source.createdAt !== "string" || !source.center
    || !validPoint(source.center) || !Number.isFinite(source.center.zoom)
    || !Array.isArray(source.categories) || !Array.isArray(source.places)) return null;
  const places = source.places.slice(0, 300).map(normalizeMapFavoriteSnapshot).filter(Boolean) as MapFavoriteSnapshot[];
  const route = normalizeRoute(source.route);
  const routeStops = Array.isArray(input.routeStops)
    ? input.routeStops.filter((stop: any) => validPoint(stop)).slice(0, 25).map((stop: any) => ({
      lat: stop.lat, lon: stop.lon, label: typeof stop.label === "string" ? stop.label.slice(0, 180) : "توقفگاه",
    }))
    : [];
  const allowedModes = ["auto", "pedestrian", "bicycle", "motorcycle", "truck", "transit"];
  const routeMode = allowedModes.includes(input.routeMode) ? input.routeMode : "auto";
  return {
    bundle: {
      id: source.id.slice(0, 120),
      title: source.title.trim().slice(0, 100),
      createdAt: source.createdAt.slice(0, 60),
      center: { lat: source.center.lat, lon: source.center.lon, zoom: Math.max(0, Math.min(24, source.center.zoom)) },
      categories: [...new Set(source.categories.filter((item: unknown) => typeof item === "string").slice(0, 50))],
      places,
      route,
    },
    routeStops,
    routeMode,
  };
}

export function mergeCloudTrips(current: CloudTripSnapshot[], incoming: CloudTripSnapshot[]): CloudTripSnapshot[] {
  const merged = new Map<string, CloudTripSnapshot>();
  for (const trip of [...incoming, ...current]) merged.set(trip.bundle.id, trip);
  return [...merged.values()].slice(0, 50);
}
