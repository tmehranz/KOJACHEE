export type TileBounds = { west: number; south: number; east: number; north: number };
export type OfflineTilePack = {
  id: string;
  title: string;
  minZoom: number;
  maxZoom: number;
  tileCount: number;
  downloadedAt: string;
  bytes: number;
  /** Exact cached tile URLs owned by this pack; optional for legacy metadata. */
  tileUrls?: string[];
};
export type TileDownloadProgress = { completed: number; total: number; bytes: number; cached: number; failed: number };

export const OFFLINE_TILE_CACHE = "kojachee-offline-map-tiles-v1";
export const OFFLINE_TILE_PACKS_KEY = "kojachee-offline-map-packs-v1";
export const OFFLINE_TILE_URL = "https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf";
export const OFFLINE_RELIEF_TILE_URL = "https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png";
export async function resolveOpenFreeMapOfflineAssets(styleUrl: string, fetcher: typeof fetch = fetch): Promise<string[]> {
  const response = await fetcher(styleUrl, { cache: "no-cache" });
  if (!response.ok) throw new Error("دریافت سبک نقشه آفلاین ناموفق بود.");
  const style = await response.json() as {
    glyphs?: string; sprite?: string;
    sources?: Record<string, { url?: string }>;
    layers?: Array<{ layout?: Record<string, unknown> }>;
  };
  const assets = new Set<string>([styleUrl, "https://tiles.openfreemap.org/planet"]);
  for (const source of Object.values(style.sources || {})) if (source.url?.startsWith("https://tiles.openfreemap.org/")) assets.add(source.url);
  if (style.sprite) {
    for (const suffix of [".json", ".png", "@2x.json", "@2x.png"]) assets.add(style.sprite + suffix);
  }
  if (style.glyphs) {
    const stacks = new Set<string>();
    for (const layer of style.layers || []) {
      const fonts = layer.layout?.["text-font"];
      const values = Array.isArray(fonts) ? fonts : typeof fonts === "string" ? [fonts] : [];
      for (const font of values) if (typeof font === "string" && font.trim()) stacks.add(font.trim());
    }
    const ranges = ["0-255", "1536-1791", "1792-2047"];
    for (const stack of stacks) for (const range of ranges) {
      assets.add(style.glyphs.replace("{fontstack}", encodeURIComponent(stack)).replace("{range}", range));
    }
  }
  return [...assets];
}
export async function resolveOpenFreeMapTileTemplate(fetcher: typeof fetch = fetch): Promise<string> {
  const response = await fetcher("https://tiles.openfreemap.org/planet", { cache: "no-cache" });
  if (!response.ok) throw new Error("دریافت نشانی نسخه جاری نقشه ناموفق بود.");
  const metadata = await response.json() as { tiles?: unknown };
  const template = Array.isArray(metadata.tiles) ? metadata.tiles.find((item): item is string => typeof item === "string" && item.includes("{z}") && item.includes("{x}") && item.includes("{y}")) : null;
  if (!template) throw new Error("قالب کاشی‌های نقشه در پاسخ سرویس پیدا نشد.");
  return template;
}
export const OFFLINE_TILE_MAX_PER_PACK = 3000;
export const OFFLINE_TILE_MAX_BYTES_PER_PACK = 48 * 1024 * 1024;
export const OFFLINE_TILE_CONCURRENCY = 3;
export const IRAN_OFFLINE_BOUNDS: TileBounds = { west: 44.0, south: 25.0, east: 64.0, north: 40.0 };

function clampLatitude(latitude: number): number {
  return Math.max(-85.05112878, Math.min(85.05112878, latitude));
}
function lonToTileX(lon: number, zoom: number): number {
  return Math.max(0, Math.min(2 ** zoom - 1, Math.floor((lon + 180) / 360 * 2 ** zoom)));
}
function latToTileY(lat: number, zoom: number): number {
  const rad = clampLatitude(lat) * Math.PI / 180;
  const value = (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 * 2 ** zoom;
  return Math.max(0, Math.min(2 ** zoom - 1, Math.floor(value)));
}
export function buildOfflineTilePlan(bounds: TileBounds, minZoom: number, maxZoom: number, maxTiles = OFFLINE_TILE_MAX_PER_PACK, tileTemplate = OFFLINE_TILE_URL): string[] {
  if (![bounds.west, bounds.south, bounds.east, bounds.north].every(Number.isFinite)
    || bounds.west < -180 || bounds.east > 180 || bounds.south < -90 || bounds.north > 90
    || bounds.west >= bounds.east || bounds.south >= bounds.north) {
    throw new Error("محدوده جغرافیایی برای دانلود نقشه معتبر نیست.");
  }
  if (!Number.isInteger(minZoom) || !Number.isInteger(maxZoom) || minZoom < 0 || maxZoom > 16 || minZoom > maxZoom) {
    throw new Error("سطح بزرگ‌نمایی بسته آفلاین معتبر نیست.");
  }
  const urls: string[] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const minX = lonToTileX(bounds.west, z);
    const maxX = lonToTileX(bounds.east, z);
    const minY = latToTileY(bounds.north, z);
    const maxY = latToTileY(bounds.south, z);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        urls.push(tileTemplate.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)));
        if (urls.length > maxTiles) {
          throw new Error("این محدوده در این سطح بزرگ‌نمایی بیش از سقف ۳۰۰۰ کاشی است. محدوده کوچک‌تری انتخاب یا سطح بزرگ‌نمایی را کمتر کن.");
        }
      }
    }
  }
  return urls;
}
export function readOfflineTilePacks(storage: Pick<Storage, "getItem">): OfflineTilePack[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(OFFLINE_TILE_PACKS_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is OfflineTilePack => !!item && typeof item === "object"
      && typeof item.id === "string" && typeof item.title === "string"
      && Number.isInteger(item.tileCount) && Number.isFinite(item.bytes)
      && Number.isInteger(item.minZoom) && Number.isInteger(item.maxZoom)
      && typeof item.downloadedAt === "string"
      && (item.tileUrls === undefined || (Array.isArray(item.tileUrls) && item.tileUrls.every((url: unknown) => typeof url === "string")))).slice(0, 20);
  } catch { return []; }
}
async function rollbackNewlyCachedTiles(
  cache: Cache,
  urls: string[],
  storage: Pick<Storage, "getItem">
): Promise<void> {
  const existingPacks = readOfflineTilePacks(storage);
  // A legacy pack has no URL index, so its dependencies are unknown. Preserve
  // the cache rather than risk deleting tiles that an older pack still needs.
  if (existingPacks.some(pack => !Array.isArray(pack.tileUrls))) return;
  const retainedUrls = new Set(existingPacks.flatMap(pack => pack.tileUrls || []));
  const removableUrls = [...new Set(urls)].filter(url => !retainedUrls.has(url));
  await Promise.all(removableUrls.map(url => cache.delete(url)));
}

function writeOfflineTilePack(storage: Pick<Storage, "getItem" | "setItem">, pack: OfflineTilePack): void {
  const next = [pack, ...readOfflineTilePacks(storage).filter(item => item.id !== pack.id)].slice(0, 20);
  storage.setItem(OFFLINE_TILE_PACKS_KEY, JSON.stringify(next));
}
export async function downloadOfflineTilePack(options: {
  id: string; title: string; urls: string[]; minZoom: number; maxZoom: number;
  onProgress?: (progress: TileDownloadProgress) => void;
  fetcher?: typeof fetch;
  cacheStorage?: CacheStorage;
  storage?: Pick<Storage, "getItem" | "setItem">;
}): Promise<OfflineTilePack> {
  const urls = [...new Set(options.urls)];
  if (!urls.length) throw new Error("هیچ کاشی نقشه‌ای برای دانلود انتخاب نشده است.");
  if (urls.length > OFFLINE_TILE_MAX_PER_PACK) throw new Error("هر بسته حداکثر می‌تواند ۳۰۰۰ کاشی داشته باشد.");
  const fetcher = options.fetcher || fetch;
  const cacheStorage = options.cacheStorage || caches;
  const storage = options.storage || localStorage;
  const cache = await cacheStorage.open(OFFLINE_TILE_CACHE);
  const progress: TileDownloadProgress = { completed: 0, total: urls.length, bytes: 0, cached: 0, failed: 0 };
  let cursor = 0;
  let exceeded = false;
  let reservedBytes = 0;
  const newlyCachedUrls: string[] = [];
  const worker = async () => {
    while (true) {
      const index = cursor++;
      if (index >= urls.length || exceeded) return;
      const url = urls[index];
      try {
        const request = new Request(url, { method: "GET", mode: "cors" });
        const existing = await cache.match(request);
        if (existing) {
          progress.cached++;
          options.onProgress?.({ ...progress });
          continue;
        }
        const response = await fetcher(request);
        if (!response.ok) {
          if (response.status !== 404 && response.status !== 204) progress.failed++;
        } else {
          const clone = response.clone();
          const blob = await clone.blob();
          if (progress.bytes + reservedBytes + blob.size > OFFLINE_TILE_MAX_BYTES_PER_PACK) {
            exceeded = true;
            progress.failed++;
            throw new Error("حجم دانلود از سقف ایمن ۴۸ مگابایت عبور کرد؛ سطح بزرگ‌نمایی را کاهش بده.");
          }
          reservedBytes += blob.size;
          try {
            await cache.put(request, response);
            newlyCachedUrls.push(url);
            progress.bytes += blob.size;
          } finally {
            reservedBytes -= blob.size;
          }
        }
      } catch (error) {
        if (error instanceof Error && error.message.includes("سقف ایمن")) throw error;
        progress.failed++;
      } finally {
        progress.completed++;
        options.onProgress?.({ ...progress });
      }
    }
  };
  const workerResults = await Promise.allSettled(
    Array.from({ length: Math.min(OFFLINE_TILE_CONCURRENCY, urls.length) }, () => worker())
  );
  const fatalWorker = workerResults.find(result => result.status === "rejected");
  if (fatalWorker?.status === "rejected") {
    await rollbackNewlyCachedTiles(cache, newlyCachedUrls, storage);
    throw fatalWorker.reason;
  }
  if (progress.failed > 0) {
    await Promise.all(newlyCachedUrls.map(url => cache.delete(url)));
    throw new Error(`دانلود بسته کامل نشد؛ ${progress.failed} کاشی ناموفق بود. بسته ناقص ذخیره نشد؛ دوباره تلاش کن.`);
  }
  if (progress.bytes === 0 && progress.cached === 0) throw new Error("دانلود کاشی‌های نقشه انجام نشد؛ اتصال اینترنت یا دسترسی سرویس نقشه را بررسی کن.");
  const pack: OfflineTilePack = {
    id: options.id, title: options.title, minZoom: options.minZoom, maxZoom: options.maxZoom,
    tileCount: urls.length, downloadedAt: new Date().toISOString(), bytes: progress.bytes, tileUrls: urls
  };
  writeOfflineTilePack(storage, pack);
  return pack;
}
export async function removeOfflineTilePack(
  id: string,
  urls: string[],
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
  cacheStorage: CacheStorage = caches
): Promise<OfflineTilePack[]> {
  const packs = readOfflineTilePacks(storage);
  const next = packs.filter(pack => pack.id !== id);
  const hasLegacyPackWithoutTileIndex = next.some(pack => !Array.isArray(pack.tileUrls));
  const retainedUrls = new Set(next.flatMap(pack => pack.tileUrls || []));

  // Older pack records did not store their tile index. In that case, keep the
  // shared cache intact rather than risk breaking an older still-installed pack.
  if (!hasLegacyPackWithoutTileIndex) {
    const cache = await cacheStorage.open(OFFLINE_TILE_CACHE);
    const removableUrls = [...new Set(urls)].filter(url => !retainedUrls.has(url));
    await Promise.all(removableUrls.map(url => cache.delete(url)));
  }
  storage.setItem(OFFLINE_TILE_PACKS_KEY, JSON.stringify(next));
  return next;
}

export async function clearOfflineTilePacks(
  storage: Pick<Storage, "removeItem"> = localStorage,
  cacheStorage: CacheStorage = caches
): Promise<void> {
  await cacheStorage.delete(OFFLINE_TILE_CACHE);
  storage.removeItem(OFFLINE_TILE_PACKS_KEY);
}
