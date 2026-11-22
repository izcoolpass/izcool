/*
 * izcool pass service worker (D92). Its only job: when a page cannot load, show offline.html.
 *
 * It NEVER stores a page that was loaded signed in, an API answer, a photo or a logo. The cache
 * holds only offline.html, offline.css, offline.js and the three brand images the page shows (static files with
 * no data, fetched without cookies). The member's carteirinha salva (D93) lives in the page's own storage, written by the
 * card screen and erased at sign-in; it never holds a photo or a CPF. Bump VERSION to replace the cache.
 */
const VERSION = "3";
const CACHE = `izcool-offline-v${VERSION}`;
const OFFLINE_FILES = ["/offline.html", "/offline.css", "/offline.js", "/brand/izcool-pass-logo.svg", "/brand/izcool-pass-logo-negativo.svg", "/brand/zeca.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(OFFLINE_FILES.map((url) => new Request(url, { credentials: "omit", cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const fromCache = (path) => caches.match(path).then((r) => r || Response.error());

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Pages: always the network. Only when it fails, the stored offline page.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => fromCache("/offline.html")));
    return;
  }
  // The offline page's own files. Nothing else is ever answered from the cache.
  if (OFFLINE_FILES.includes(url.pathname) && url.pathname !== "/offline.html") {
    event.respondWith(fetch(request).catch(() => fromCache(url.pathname)));
  }
});
