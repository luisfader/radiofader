// Service worker de la app Radio Fader.
// Solo se ocupa de las páginas (navegación): primero la red, y si no hay
// conexión, la última copia guardada. El audio y la programación van siempre
// directo a la red, así la radio nunca suena "vieja".
const CACHE = "radiofader-app-v1";
const SHELL = ["./", "manifest.webmanifest", "app/icon-192.png", "app/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("./"))
      )
  );
});
