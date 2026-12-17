// Tiene in memoria l'app perché si apra anche senza rete.
// Il dominio github.io è condiviso con gli altri siti dell'account:
// si toccano solo le cache che iniziano con "steno-".
const CACHE = "steno-v1";
const FILES = ["./", "style.css", "app.js", "api.js", "lib.js", "manifest.webmanifest", "fonts/atkinson-400.woff2", "fonts/atkinson-700.woff2", "icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("steno-") && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

// Prima la rete (così gli aggiornamenti arrivano subito), poi la copia salvata.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const key = request.mode === "navigate" ? new URL("./", self.registration.scope).href : request;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) event.waitUntil(cache.put(key, response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(key);
      if (saved) return saved;
      throw error;
    }
  })());
});
