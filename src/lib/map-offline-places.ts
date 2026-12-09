export type OfflinePlace = {
  id: string;
  name: string;
  normalizedName?: string;
  category: string;
  province?: string;
  city?: string;
  lat: number;
  lon: number;
  description?: string;
  source: string;
  sourceUpdatedAt?: string;
  savedAt?: string;
};

export type OfflinePlaceQuery = {
  text?: string;
  category?: string;
  province?: string;
  city?: string;
  limit?: number;
};

export const OFFLINE_PLACES_DB = "kojachee-offline-places";
export const OFFLINE_PLACES_STORE = "places";
export const OFFLINE_PLACES_DB_VERSION = 1;
export const OFFLINE_PLACES_MAX_IMPORT = 100_000;

export function normalizeOfflinePlaceText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200c\u200f\u200e]/g, " ")
    .toLocaleLowerCase("fa")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function validPlace(value: unknown): value is OfflinePlace {
  if (!value || typeof value !== "object") return false;
  const place = value as Record<string, unknown>;
  return typeof place.id === "string" && place.id.trim().length > 0
    && typeof place.name === "string" && place.name.trim().length > 0
    && typeof place.category === "string" && place.category.trim().length > 0
    && typeof place.lat === "number" && Number.isFinite(place.lat) && place.lat >= -90 && place.lat <= 90
    && typeof place.lon === "number" && Number.isFinite(place.lon) && place.lon >= -180 && place.lon <= 180
    && typeof place.source === "string" && place.source.trim().length > 0\n    && (place.province === undefined || typeof place.province === "string")\n    && (place.city === undefined || typeof place.city === "string")\n    && (place.description === undefined || typeof place.description === "string")\n    && (place.sourceUpdatedAt === undefined || typeof place.sourceUpdatedAt === "string");
}

export function prepareOfflinePlaces(values: unknown): OfflinePlace[] {
  if (!Array.isArray(values)) throw new Error("فهرست مکان‌های آفلاین معتبر نیست.");
  if (values.length > OFFLINE_PLACES_MAX_IMPORT) throw new Error("تعداد مکان‌ها از سقف مجاز واردسازی بیشتر است.");
  const byId = new Map<string, OfflinePlace>();
  for (const value of values) {
    if (!validPlace(value)) continue;
    const name = value.name.trim().slice(0, 180);
    const normalizedName = normalizeOfflinePlaceText(name);
    if (!normalizedName) continue;
    byId.set(value.id, {
      ...value,
      id: value.id.trim().slice(0, 240),
      name,
      normalizedName,
      category: value.category.trim().slice(0, 80),
      province: value.province?.trim().slice(0, 100),
      city: value.city?.trim().slice(0, 100),
      description: value.description?.trim().slice(0, 1200),
      source: value.source.trim().slice(0, 160),
    });
  }
  return [...byId.values()];
}

export function searchOfflinePlaces<T extends OfflinePlace>(places: T[], query: OfflinePlaceQuery): T[] {
  const text = normalizeOfflinePlaceText(query.text || "");
  const category = normalizeOfflinePlaceText(query.category || "");
  const province = normalizeOfflinePlaceText(query.province || "");
  const city = normalizeOfflinePlaceText(query.city || "");
  const limit = Number.isFinite(query.limit) ? Math.max(1, Math.min(500, Math.floor(query.limit!))) : 100;
  return places.filter(place => {
    const name = place.normalizedName || normalizeOfflinePlaceText(place.name);
    const haystack = [name, normalizeOfflinePlaceText(place.description || ""), normalizeOfflinePlaceText(place.city || ""), normalizeOfflinePlaceText(place.province || "")].join(" ");
    return (!text || haystack.includes(text))
      && (!category || normalizeOfflinePlaceText(place.category) === category)
      && (!province || normalizeOfflinePlaceText(place.province || "") === province)
      && (!city || normalizeOfflinePlaceText(place.city || "") === city);
  }).slice(0, limit);
}

export function openOfflinePlacesDatabase(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(OFFLINE_PLACES_DB, OFFLINE_PLACES_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(OFFLINE_PLACES_STORE)) {
        const store = database.createObjectStore(OFFLINE_PLACES_STORE, { keyPath: "id" });
        store.createIndex("category", "category", { unique: false });
        store.createIndex("province", "province", { unique: false });
        store.createIndex("city", "city", { unique: false });
        store.createIndex("normalizedName", "normalizedName", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("بازکردن پایگاه مکان‌های آفلاین ناموفق بود."));
    request.onblocked = () => reject(new Error("به‌روزرسانی پایگاه مکان‌های آفلاین مسدود شده است."));
  });
}

export async function upsertOfflinePlaces(database: IDBDatabase, values: unknown): Promise<number> {
  const places = prepareOfflinePlaces(values);
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(OFFLINE_PLACES_STORE, "readwrite");
    const store = transaction.objectStore(OFFLINE_PLACES_STORE);
    for (const place of places) store.put({ ...place, savedAt: new Date().toISOString() });
    transaction.oncomplete = () => resolve(places.length);
    transaction.onerror = () => reject(transaction.error || new Error("ذخیره مکان‌های آفلاین ناموفق بود."));
    transaction.onabort = () => reject(transaction.error || new Error("ذخیره مکان‌های آفلاین لغو شد."));
  });
}

export async function getAllOfflinePlaces(database: IDBDatabase): Promise<OfflinePlace[]> {
  return new Promise((resolve, reject) => {
    const request = database.transaction(OFFLINE_PLACES_STORE, "readonly").objectStore(OFFLINE_PLACES_STORE).getAll();
    request.onsuccess = () => resolve((request.result as OfflinePlace[]).filter(validPlace));
    request.onerror = () => reject(request.error || new Error("خواندن مکان‌های آفلاین ناموفق بود."));
  });
}

export async function clearOfflinePlaces(database: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(OFFLINE_PLACES_STORE, "readwrite");
    transaction.objectStore(OFFLINE_PLACES_STORE).clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("پاک‌سازی مکان‌های آفلاین ناموفق بود."));
    transaction.onabort = () => reject(transaction.error || new Error("پاک‌سازی مکان‌های آفلاین لغو شد."));
  });
}
