import type { OfflineMapPackage, OfflineMapRoute } from "./map-offline";
import type { MapFavoriteSnapshot } from "./map-favorites";

export type CloudTripSnapshot = {
  bundle: OfflineMapPackage<MapFavoriteSnapshot>;
  routeStops: Array<{ lat: number; lon: number; label: string }>;
  routeMode: "auto" | "pedestrian" | "bicycle" | "motorcycle" | "truck" | "transit";
  routePreferences: {
    trafficStrategy: "live" | "no_traffic" | "typical";
    avoidTolls: boolean; avoidHighways: boolean; avoidTrafficZone: boolean; avoidOddEvenZone: boolean;
    truckHeight: string; truckWidth: string; truckLength: string; truckWeight: string;
    scheduleDateTime: string; scheduleType: "DepartAt" | "ArriveAt";
  };
};

const safeText = (value: unknown, max = 500): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

function normalizeTripPlace(value: unknown): MapFavoriteSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, any>;
  const id = safeText(item.id, 200);
  const name = safeText(item.name, 180);
  const category = safeText(item.category, 60);
  const latitude = Number(item.latitude);
  const longitude = Number(item.longitude);
  if (!id || !name || !category || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  const strings = (input: unknown, count: number, length: number) => Array.isArray(input)
    ? input.filter((entry): entry is string => typeof entry === "string").slice(0, count).map(entry => entry.slice(0, length)) : [];
  const source = item.source_kind;
  return {
    id, name, category, latitude, longitude,
    province: safeText(item.province, 100), city: safeText(item.city, 100), address: safeText(item.address, 300),
    description: safeText(item.description, 1000), phone: safeText(item.phone, 80), website: safeText(item.website, 500),
    opening_hours: safeText(item.opening_hours, 200), travel_modes: strings(item.travel_modes, 8, 30),
    tags: strings(item.tags, 40, 100), access_notes: safeText(item.access_notes, 500),
    safety_notes: safeText(item.safety_notes, 500), official_source_url: safeText(item.official_source_url, 500),
    verification_status: safeText(item.verification_status, 40) || "unverified",
    status: safeText(item.status, 40) || "saved", created_at: safeText(item.created_at, 60) || "",
    image_url: safeText(item.image_url, 1000),
    source_kind: source === "destination" || source === "osm" || source === "neshan" ? source : "saved",
  };
}

const validPoint = (value: any): boolean =>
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
  const places = source.places.slice(0, 300).map(normalizeTripPlace).filter(Boolean) as MapFavoriteSnapshot[];
  const route = normalizeRoute(source.route);
  const routeStops = Array.isArray(input.routeStops)
    ? input.routeStops.filter((stop: any) => validPoint(stop)).slice(0, 25).map((stop: any) => ({
      lat: stop.lat, lon: stop.lon, label: typeof stop.label === "string" ? stop.label.slice(0, 180) : "توقفگاه",
    }))
    : [];
  const allowedModes = ["auto", "pedestrian", "bicycle", "motorcycle", "truck", "transit"];
  const routeMode = allowedModes.includes(input.routeMode) ? input.routeMode : "auto";
  const preferences = input.routePreferences && typeof input.routePreferences === "object" ? input.routePreferences : {};
    const dimension = (value: unknown) => typeof value === "string" && /^\d{0,3}(?:\.\d{0,2})?$/.test(value) ? value : "";
  const trafficStrategy: "live" | "no_traffic" | "typical" = ["live", "no_traffic", "typical"].includes(preferences.trafficStrategy) ? preferences.trafficStrategy : "live";
  const scheduleType: "DepartAt" | "ArriveAt" = preferences.scheduleType === "ArriveAt" ? "ArriveAt" : "DepartAt";
  const routePreferences = {
    trafficStrategy,
    avoidTolls: preferences.avoidTolls === true,
    avoidHighways: preferences.avoidHighways === true,
    avoidTrafficZone: preferences.avoidTrafficZone === true,
    avoidOddEvenZone: preferences.avoidOddEvenZone === true,
    truckHeight: dimension(preferences.truckHeight),
    truckWidth: dimension(preferences.truckWidth),
    truckLength: dimension(preferences.truckLength),
    truckWeight: dimension(preferences.truckWeight),
    scheduleDateTime: safeText(preferences.scheduleDateTime, 32) || "",
    scheduleType,
  };
  const categories = (source.categories as unknown[]).filter((item): item is string => typeof item === "string").slice(0, 50);
  return {
    bundle: {
      id: source.id.slice(0, 120),
      title: source.title.trim().slice(0, 100),
      createdAt: source.createdAt.slice(0, 60),
      center: { lat: source.center.lat, lon: source.center.lon, zoom: Math.max(0, Math.min(24, source.center.zoom)) },
      categories: [...new Set(categories)],
      places,
      route,
    },
    routeStops,
    routeMode,
    routePreferences,
  };
}

export function mergeCloudTrips(current: CloudTripSnapshot[], incoming: CloudTripSnapshot[]): CloudTripSnapshot[] {
  const merged = new Map<string, CloudTripSnapshot>();
  for (const trip of [...current, ...incoming]) merged.set(trip.bundle.id, trip);
  return [...merged.values()].sort((a, b) => Date.parse(b.bundle.createdAt) - Date.parse(a.bundle.createdAt)).slice(0, 50);
}
