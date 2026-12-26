/*
 * RSCC service worker: caches the app shell only.
 *  - Navigations: network first, fall back to the cached index.html, so the SPA
 *    opens offline on any route.
 *  - /assets/* (content-hashed by Vite): cache first.
 *  - API traffic is NEVER cached here. Offline data lives in IndexedDB, managed by
 *    the app (outbox + read-only snapshots), where it can be reasoned about.
 * Bump VERSION to drop old caches.
 */
const VERSION = "rscc-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(["/", "/manifest.webmanifest"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API lives on another origin / is never cached

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put("/", copy)); return res; })
        .catch(() => caches.match("/")),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(request, copy)); }
        return res;
      })),
    );
  }
});
