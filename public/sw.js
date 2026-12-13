const CACHE_NAME = "kojachee-shell-v6";
const PUBLIC_DATA_CACHE_NAME = "kojachee-public-data-v1";
const PUBLIC_DATA_CACHE_LIMIT = 40;
const MAP_CACHE_NAME = "kojachee-map-runtime-v1";
const MAP_CACHE_LIMIT = 12000;
const OFFLINE_TILE_CACHE_NAME = "kojachee-offline-map-tiles-v1";
const IMAGE_CACHE_NAME = "kojachee-public-images-v1";
const IMAGE_CACHE_LIMIT = 250;

function isMapRuntimeResource(url) {
  return (url.origin === self.location.origin && url.pathname.includes("/data/transit/")) || ["tiles.openfreemap.org","server.arcgisonline.com","tile.opentopomap.org","tiles.mapterhorn.com","static.neshan.org"].includes(url.hostname) ||
    (url.hostname === "unpkg.com" && (url.pathname.includes("/maplibre-gl@6.21.0/dist/") || url.pathname.includes("/@neshan-maps-platform/maplibre-sdk@6.16.0/dist/"))) ||
    (url.hostname === "cdn.jsdelivr.net" && url.pathname.includes("/maplibre-gl@6.21.0/")) ||
    (url.hostname === "esm.sh" && url.pathname.startsWith("/maplibre-gl@6.21.0"));
}

function isPublicCatalogDataRequest(request, url) {
  if (url.hostname !== "istrgsypaozpyudpdkeg.supabase.co" || !url.pathname.startsWith("/rest/v1/")) return false;
  const table = url.pathname.slice("/rest/v1/".length);
  if (!["products", "destinations", "content_pages"].includes(table)) return false;
  const apiKey = request.headers.get("apikey");
  const authorization = request.headers.get("authorization");
  // Only anonymous public reads are cacheable. Never persist a signed-in user's JWT response.
  if (!apiKey || authorization !== "Bearer " + apiKey) return false;
  if (url.searchParams.get("status") !== "eq.published") return false;
  if (table === "products" || table === "destinations") {
    if (url.searchParams.get("is_demo") !== "eq.false") return false;
  }
  if (table === "destinations" && url.searchParams.get("verification_status") !== "eq.verified") return false;
  const selection = url.searchParams.get("select") || "";
  if (!selection || selection === "*" || /user_id|email|phone|token|password/i.test(selection)) return false;
  return true;
}

async function trimPublicDataCache(cache) {
  const keys = await cache.keys();
  if (keys.length > PUBLIC_DATA_CACHE_LIMIT) {
    await Promise.all(keys.slice(0, keys.length - PUBLIC_DATA_CACHE_LIMIT).map(key => cache.delete(key)));
  }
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

    // Install only the minimal shell. Lazy route chunks (map/admin) are
    // cached on first use by the runtime fetch handler, not during install.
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
      keys.filter(key => key.startsWith("kojachee-") && key !== CACHE_NAME && key !== MAP_CACHE_NAME && key !== OFFLINE_TILE_CACHE_NAME && key !== IMAGE_CACHE_NAME && key !== PUBLIC_DATA_CACHE_NAME)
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

  // Keep only explicitly public, published catalog reads available for offline fallback.
  // Requests carrying a signed-in user's access token are deliberately never cached.
  if (isPublicCatalogDataRequest(request, url)) {
    event.respondWith((async () => {
      const cache = await caches.open(PUBLIC_DATA_CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) {
          await cache.put(request, response.clone());
          await trimPublicDataCache(cache);
        }
        return response;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        return new Response(JSON.stringify({ message: "Public catalog data is not available offline yet." }), {
          status: 503,
          headers: { "Content-Type": "application/json; charset=utf-8" }
        });
      }
    })());
    return;
  }

  // Cache public editorial images for faster repeat visits on constrained networks.
  const isPublicImage = request.destination === "image" && (
    url.hostname === "images.unsplash.com" ||
    (url.hostname === "istrgsypaozpyudpdkeg.supabase.co" && url.pathname.startsWith("/storage/v1/object/public/"))
  );
  if (isPublicImage) {
    event.respondWith((async () => {
      const cache = await caches.open(IMAGE_CACHE_NAME);
      const cached = await cache.match(request);
      // Public image URLs are immutable/versioned in the content workflow.
      // Return cached bytes immediately; never delay rendering for a background revalidation.
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok || response.type === "opaque") {
          await cache.put(request, response.clone());
          const keys = await cache.keys();
          if (keys.length > IMAGE_CACHE_LIMIT) await Promise.all(keys.slice(0, keys.length - IMAGE_CACHE_LIMIT).map(key => cache.delete(key)));
        }
        return response;
      } catch {
        return new Response("", { status: 504, statusText: "Image unavailable offline" });
      }
    })());
    return;
  }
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
