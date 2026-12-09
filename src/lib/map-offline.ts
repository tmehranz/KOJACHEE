export type OfflineMapCenter = { lat: number; lon: number; zoom: number };
export type OfflineMapRoute = {
  start: { lat: number; lon: number; label?: string } | null;
  end: { lat: number; lon: number; label?: string } | null;
  coordinates: Array<[number, number]>;
  distance?: number;
  time?: number;
  steps?: string[];
  maneuvers?: Array<{ lat: number; lon: number; instruction: string }>;
};
export type OfflineMapPackage<TPlace = unknown> = {
  id: string;
  title: string;
  createdAt: string;
  center: OfflineMapCenter;
  categories: string[];
  places: TPlace[];
  route?: OfflineMapRoute | null;
};

export const OFFLINE_MAP_STORAGE_KEY = "kojachee-map-offline-v1";
export const OFFLINE_MAP_MAX_PACKAGES = 5;
export const OFFLINE_MAP_MAX_PLACES = 300;
export const OFFLINE_MAP_MAX_BYTES = 1_200_000;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function validCoordinate(lat: unknown, lon: unknown): boolean {
  return typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90
    && typeof lon === "number" && Number.isFinite(lon) && lon >= -180 && lon <= 180;
}

function isOfflinePackage(value: unknown): value is OfflineMapPackage {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  const center = item.center as Record<string, unknown> | null;
  return typeof item.id === "string" && item.id.length > 0
    && typeof item.title === "string" && typeof item.createdAt === "string"
    && !!center && validCoordinate(center.lat, center.lon)
    && typeof center.zoom === "number" && Number.isFinite(center.zoom)
    && Array.isArray(item.categories) && Array.isArray(item.places);
}

export function readOfflineMapPackages<TPlace = unknown>(storage: StorageLike): OfflineMapPackage<TPlace>[] {
  try {
    const raw = storage.getItem(OFFLINE_MAP_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isOfflinePackage).slice(0, OFFLINE_MAP_MAX_PACKAGES) as OfflineMapPackage<TPlace>[];
  } catch {
    return [];
  }
}

export function saveOfflineMapPackage<TPlace>(storage: StorageLike, bundle: OfflineMapPackage<TPlace>): OfflineMapPackage<TPlace>[] {
  if (!isOfflinePackage(bundle)) throw new Error("اطلاعات بسته آفلاین معتبر نیست.");
  const normalized: OfflineMapPackage<TPlace> = {
    ...bundle,
    title: bundle.title.trim().slice(0, 100) || "سفر ذخیره‌شده",
    categories: [...new Set(bundle.categories.filter(item => typeof item === "string"))].slice(0, 50),
    places: bundle.places.slice(0, OFFLINE_MAP_MAX_PLACES),
    route: bundle.route ? {
      ...bundle.route,
      coordinates: bundle.route.coordinates.filter(point => Array.isArray(point) && point.length >= 2 && validCoordinate(point[1], point[0])).slice(0, 20_000),
      steps: (bundle.route.steps || []).filter(step => typeof step === "string").slice(0, 100),
      maneuvers: (bundle.route.maneuvers || []).filter(step => Number.isFinite(step.lat) && Number.isFinite(step.lon) && step.lat >= -90 && step.lat <= 90 && step.lon >= -180 && step.lon <= 180 && typeof step.instruction === "string").slice(0, 500)
    } : null
  };
  const existing = readOfflineMapPackages<TPlace>(storage).filter(item => item.id !== normalized.id);
  const next = [normalized, ...existing].slice(0, OFFLINE_MAP_MAX_PACKAGES);
  const serialized = JSON.stringify(next);
  if (new TextEncoder().encode(serialized).length > OFFLINE_MAP_MAX_BYTES) {
    throw new Error("حجم داده‌های این بسته زیاد است؛ تعداد مکان‌ها یا اطلاعات مسیر را کاهش بده.");
  }
  storage.setItem(OFFLINE_MAP_STORAGE_KEY, serialized);
  return next;
}

export function removeOfflineMapPackage<TPlace = unknown>(storage: StorageLike, id: string): OfflineMapPackage<TPlace>[] {
  const next = readOfflineMapPackages<TPlace>(storage).filter(item => item.id !== id);
  storage.setItem(OFFLINE_MAP_STORAGE_KEY, JSON.stringify(next));
  return next;
}
