importScripts("/consulting/sw-manifest.js");

const MANIFEST = self.__FTF_SW_MANIFEST || {
  cacheName: "ftf-consulting-v44",
  precacheUrls: [
    "/consulting/",
    "/consulting/app/",
    "/consulting/styles/ftf.css",
    "/consulting/app/app.js",
  ],
  pyEngineUrls: [],
};

const CACHE_NAME = MANIFEST.cacheName;
const CDN_CACHE_NAME = "ftf-cdn-v1";
const PRECACHE_URLS = MANIFEST.precacheUrls || [];
const PY_ENGINE_URLS = MANIFEST.pyEngineUrls || [];

const IMMUTABLE_CDN_HOSTS = new Set([
  "cdn.jsdelivr.net",
  "unpkg.com",
  "files.pythonhosted.org",
]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        // Best-effort precaching so unauthenticated public visitors never fail SW install on protected /app/ or /py/
        await Promise.allSettled(
          [...PRECACHE_URLS, ...PY_ENGINE_URLS].map(async (url) => {
            const resp = await fetch(url, { credentials: "same-origin" });
            if (resp && resp.ok && resp.type !== "opaqueredirect") {
              await cache.put(url, resp);
            }
          }),
        );
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const keep = new Set([CACHE_NAME, CDN_CACHE_NAME]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function matchWithIgnoreSearchFallback(request) {
  const exact = await caches.match(request);
  if (exact) return exact;
  return caches.match(request, { ignoreSearch: true });
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;

  // Cache-first for immutable Pyodide WASM/wheels & Leaflet CDN assets so offline .docx/.dxf works in zero-signal paddocks
  if (IMMUTABLE_CDN_HOSTS.has(url.hostname)) {
    event.respondWith(
      caches.open(CDN_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const resp = await fetch(event.request);
        if (resp && (resp.ok || resp.type === "opaque")) {
          cache.put(event.request, resp.clone()).catch(() => {});
        }
        return resp;
      }),
    );
    return;
  }

  // Only intercept same-origin requests from here on
  if (url.origin !== self.location.origin) return;

  // Cache-first for immutable climate & rules JSON datasets
  if (url.pathname.startsWith("/consulting/data/")) {
    event.respondWith(
      matchWithIgnoreSearchFallback(event.request).then(
        (cached) =>
          cached ||
          fetch(event.request).then((resp) => {
            if (resp && resp.ok) {
              const clone = resp.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
            }
            return resp;
          }),
      ),
    );
    return;
  }

  // Never cache mutable auth, file download, or explicit fresh spatial precheck endpoints
  if (
    url.pathname.startsWith("/consulting/api/auth/") ||
    url.pathname.startsWith("/consulting/api/files/") ||
    (url.pathname === "/consulting/api/spatial/precheck" && url.searchParams.get("fresh") === "1")
  ) {
    return;
  }

  // Network-first with offline cache fallback (supports ?v= query-string fallback to precached bare URLs)
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp && resp.ok && resp.type !== "opaqueredirect") {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return resp;
      })
      .catch(() => matchWithIgnoreSearchFallback(event.request)),
  );
});
