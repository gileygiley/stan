// Bump CACHE when you change the file list below.
const CACHE = "stans-ski-v11";
const SHELL = [
  "./", "index.html", "settings.html", "about.html", "itinerary.html", "lifts.html", "language.html", "snow.html", "webcam.html", "eat.html", "drink.html", "resorts.js", "places.js", "lifts.js", "apres.json", "hours.js",
  "styles.css", "app.js", "theme.js", "snow-data.js", "ridge.svg", "fonts/nunito.woff2", "stan.svg", "sestriere.jpeg", "manifest.webmanifest",
  "icon-192.png", "icon-512.png",
  "itinerary.txt", "eat-notes.json", "phrases.txt", "stan_text.txt", "translations.json"
];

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
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return; // let external requests pass through

  // "Reload" buttons ask for a fresh copy: network first, fall back to cache.
  if (req.cache === "reload" || req.cache === "no-store") {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req.url, copy));
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // Pages, scripts and styles: try the network first (so updates show on the very next visit),
  // but fall back to the saved copy after 2.5 s or when offline.
  if (req.mode === "navigate" || /\.(html|js|css|json|txt|webmanifest)$/.test(url.pathname) || url.pathname.endsWith("/")) {
    e.respondWith(
      new Promise((resolve) => {
        const fallback = () => caches.match(req, { ignoreSearch: true }).then((c) => c && resolve(c));
        const timer = setTimeout(fallback, 2500);
        fetch(req).then((res) => {
          clearTimeout(timer);
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); resolve(res); }
          else caches.match(req, { ignoreSearch: true }).then((c) => resolve(c || res));
        }).catch(() => { clearTimeout(timer); caches.match(req, { ignoreSearch: true }).then((c) => c ? resolve(c) : resolve(Response.error())); });
      })
    );
    return;
  }

  // Everything else (fonts, images): serve from cache instantly, refresh in the background.
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
