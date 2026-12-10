const CACHE_NAME = "kojachee-shell-v3";
const MAP_CACHE_NAME = "kojachee-map-runtime-v1";
const MAP_CACHE_LIMIT = 12000;
const OFFLINE_TILE_CACHE_NAME = "kojachee-offline-map-tiles-v1";

function isMapRuntimeResource(url) {
  return (url.origin === self.location.origin && url.pathname.includes("/data/transit/")) || ["tiles.openfreemap.org","server.arcgisonline.com","tile.opentopomap.org","tiles.mapterhorn.com","static.neshan.org"].includes(url.hostname) ||
    (url.hostname === "unpkg.com" && (url.pathname.includes("/maplibre-gl@6.21.0/dist/") || url.pathname.includes("/@neshan-maps-platform/maplibre-sdk@6.16.0/dist/")));
}

async function trimMapCache(cache) {
  const keys = await cache.keys();
  if (keys.length > MAP_CACHE_LIMIT) {
    await Promise.all(keys.slice(0, keys.length - MAP_CACHE_LIMIT).map(key => cache.delete(key)));
  }
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const scope = self.registration.scope;
    const files = [
      scope,
      scope + "manifest.webmanifest",
      scope + "kojachee.svg"
    ];

    // Vite emits a manifest containing the hashed JS/CSS bundle paths.
    // Precache those local assets so the first successful online visit
    // can be followed by a usable offline app shell.
    try {
      const manifestController = new AbortController();
      const manifestTimeout = setTimeout(() => manifestController.abort(), 3500);
      const response = await fetch(scope + ".vite/manifest.json", { cache: "no-store", signal: manifestController.signal }).finally(() => clearTimeout(manifestTimeout));
      if (response.ok) {
        const manifest = await response.json();
        for (const entry of Object.values(manifest)) {
          if (entry.file) files.push(new URL(entry.file, scope).href);
          if (Array.isArray(entry.css)) {
            for (const file of entry.css) files.push(new URL(file, scope).href);
          }
          if (Array.isArray(entry.assets)) {
            for (const file of entry.assets) files.push(new URL(file, scope).href);
          }
        }
      }
    } catch {
      // Keep the basic shell available if the build manifest cannot be read.
    }

    await Promise.all([...new Set(files)].map(async file => {
      try { await cache.add(file); } catch { /* Skip optional or unavailable assets. */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(key => key.startsWith("kojachee-") && key !== CACHE_NAME && key !== MAP_CACHE_NAME && key !== OFFLINE_TILE_CACHE_NAME)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const scope = self.registration.scope;

  // Cache only the map renderer and public base-map resources. Search, GPS,
  // routing, reports and other live APIs remain network-only.
  if (url.origin !== self.location.origin && isMapRuntimeResource(url)) {
    event.respondWith((async () => {
      const offlineCache = await caches.open(OFFLINE_TILE_CACHE_NAME);
      const offlineTile = await offlineCache.match(request);
      if (offlineTile) return offlineTile;
      const cache = await caches.open(MAP_CACHE_NAME);
      const cached = await cache.match(request);
      const refresh = fetch(request).then(async response => {
        if (response.ok) {
          await cache.put(request, response.clone());
          await trimMapCache(cache);
        }
        return response;
      });
      if (cached) {
        event.waitUntil(refresh.then(() => undefined).catch(() => undefined));
        return cached;
      }
      try { return await refresh; }
      catch { return new Response("", { status: 504, statusText: "Map resource unavailable offline" }); }
    })());
    return;
  }

  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(scope);
      const refresh = fetch(request).then(async response => {
        if (response.ok) await cache.put(scope, response.clone());
        return response;
      });
      // Installed users get the cached app shell immediately; refresh happens
      // in the background so a slow or filtered network cannot block startup.
      if (cached) {
        event.waitUntil(refresh.then(() => undefined).catch(() => undefined));
        return cached;
      }
      try {
        return await refresh;
      } catch {
        return new Response(
          "کجاچی در حالت آفلاین است. اتصال اینترنت را بررسی کن.",
          { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
        );
      }
    })());
    return;
  }

  // Hashed build assets are immutable; cache-first avoids unnecessary requests.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return new Response("", { status: 504, statusText: "Offline asset unavailable" });
    }
  })());
});
