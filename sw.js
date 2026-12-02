const CACHE = "analizador-v1";
self.addEventListener("install", event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(["/", "/manifest.webmanifest"]))));
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || new URL(event.request.url).pathname.includes("/.netlify/functions/")) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
