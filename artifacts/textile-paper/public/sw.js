/* Cache only the static app shell and versioned public code. Never cache API
   responses, account responses, uploads, HTML form posts, or opaque responses. */
const CACHE = "textile-paper-static-v1";
const SHELL_PATH = "/sign-in";
function cacheableAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/assets/")) return /\.(?:js|css|svg|woff2?|ttf|png|webp|ico)$/.test(url.pathname);
  if (url.pathname === "/account-logo.svg" || url.pathname === "/favicon.svg") return true;
  return url.pathname.startsWith("/api/__clerk/npm/") && /\.js$/.test(url.pathname);
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.add(SHELL_PATH);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith("textile-paper-static-") && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate" && url.origin === self.location.origin && !url.pathname.startsWith("/api/")) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          const cache = await caches.open(CACHE);
          await cache.put(SHELL_PATH, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request)) || (await caches.match(SHELL_PATH))
          || new Response("Connect to the internet once to cache the Textile Paper Builder workspace.", {
            status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
      }
    })());
    return;
  }
  if (!cacheableAsset(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && (response.type === "basic" || response.type === "cors") && !response.headers.has("set-cookie")) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return new Response("", { status: 503, statusText: "Offline asset unavailable" });
    }
  })());
});
