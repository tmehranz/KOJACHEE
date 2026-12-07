const CACHE_NAME = "kojachee-shell-v2";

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
      const response = await fetch(scope + ".vite/manifest.json", { cache: "no-store" });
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
      keys.filter(key => key.startsWith("kojachee-") && key !== CACHE_NAME)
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
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(scope, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(scope)) || new Response(
          "کجاچی در حالت آفلاین است. برای بارگذاری کامل، یک‌بار در حالت آنلاین وارد برنامه شو.",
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
