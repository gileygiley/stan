// Bump CACHE when you change the file list below.
const CACHE = "stans-ski-v323";
// Saved lift, piste, snow and weather data lives in its own cache, which is NOT cleared when the app updates,
// so the last good copy is still there with no signal on the mountain.
const DATA = "stans-ski-data";
const DATA_RE = /\/(rates|lifts|lift-status|places|avalanche|snow-depths|apres-geo|pistes-elevation)\.json$|\/(pistes|pistes-lines|weather)-[a-z]+\.json$|\/(map-(solden|ischgl)\.json|piste-map-(solden|ischgl)\.jpg)$/;   // the last group: saved only on phones set to that region (map.save in resorts.js)
const HEADER = "x-stan-save";   // set by app.js when it saves data itself: those requests go straight to the network
const store = (url) => (DATA_RE.test(new URL(url).pathname) ? DATA : CACHE);
const SHELL = [
  "./", "index.html", "about.html", "itinerary.html", "lifts.html", "language.html", "snow.html", "webcam.html", "cam-pics.js", "eat.html", "drink.html", "resorts.js", "meet.js", "sos.js", "places.js", "lifts.js", "pistes.html", "piste-guide.js", "piste-notes.json", "apres.json", "hours.js",
  "styles.css", "app.js", "theme.js", "snow-data.js", "resort-pick.js", "sun.js", "ridge.svg", "fonts/nunito.woff2", "stan.svg", "manifest.webmanifest",
  "icon-192.png", "icon-512.png",
  "costs.html", "costs.js", "costs-sheet.js", "itinerary.enc.json", "plan-lock.js", "eat-notes.json", "phrases.txt", "stan_text.txt", "translations.json"
];

// Nice to have offline, but the app still installs if one of these is missing.
const OPTIONAL = ["sw.js", "whats-new.json", "releases.html", "swear-words.json", "plan-edit.html", "admin.html", "newyear.js", "christmas.js", "sleigh.svg", "gondolas.svg", "map.html", "livemap.html", "route.html", "route.js", "route-checks.js", "fun.html", "avatar.js", "piste-paste.js", "scores.js", "slalom.js", "slalom-fun.js", "yeti.js", "jump.js", "stacker.js", "freestyle.js", "snowball.js", "bigcheese.js", "bluebird.js", "tracks.js", "cuckoo.js", "huthop.js", "server-config.js", "routepdf.js", "map-points.json", "piste-map.jpg", "map-lech.json", "piste-map-lech.jpg", "map-montafon.json", "map-sierranevada.json", "piste-map-sierranevada.jpg", "piste-map-sierranevada-key.jpg", "piste-map-montafon.jpg"];

self.addEventListener("install", (e) => {
  // "no-cache" asks GitHub whether each file changed, so a new version is never built from the browser's older copies.
  const fresh = (u) => new Request(u, { cache: "no-cache" });
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map(fresh)).then(() => Promise.all(OPTIONAL.map((u) => c.add(fresh(u)).catch(() => {}))))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== DATA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ---------- Weak signal ----------
// A phone can show bars while nothing comes through. If the server hasn't answered after WAIT, the saved copy is shown,
// and for the next WEAK_MS everything else comes from the saved copy at once (so one page doesn't wait several times over).
// The network is still asked in the background: the answer refreshes the saved copy, and a quick one ends weak mode.
const WAIT = 1500, WAIT_RELOAD = 8000, WEAK_MS = 30000, GIVE_UP = 25000, GIVE_UP_SAVED = 8000;
let weakUntil = 0;
const savedFor = new Map();   // pages that were given a saved copy, and why: "weak" (no answer yet) or "down" (the request failed)
// Chrome also keeps scripts in memory between pages for as long as their headers allow, without asking this worker. So what pages get says "always check".
const checked = (res) => {
  if (!res || !res.ok || res.type !== "basic" || res.redirected) return res;
  const headers = new Headers(res.headers); headers.set("Cache-Control", "no-cache");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};
const saved = (req) => caches.open(store(req.url)).then((c) => c.match(req, { ignoreSearch: true })).then(checked);
function tellWeak(e, why = "weak") {
  const id = e.resultingClientId || e.clientId;
  if (!id || savedFor.has(id)) return;
  savedFor.set(id, why);
  if (savedFor.size > 50) savedFor.delete(savedFor.keys().next().value);
  self.clients.get(id).then((c) => c && c.postMessage({ stan: why })).catch(() => {});
}
// app.js asks this when it starts, because the page itself may have come from the saved copy before it could listen.
self.addEventListener("message", (e) => {
  if (e.data && e.data.stan === "weak?" && e.source && savedFor.has(e.source.id)) e.source.postMessage({ stan: savedFor.get(e.source.id) });
});

function networkFirst(e, req, wait) {
  // GitHub lets the browser reuse a file for 10 minutes without asking, which kept phones on the previous version after a release
  // (and put its old files in the new version's cache). "no-cache" always asks; the answer is tiny when nothing has changed.
  const ask = /^(no-cache|no-store|reload)$/.test(req.cache) ? req.cache : "no-cache";
  const started = Date.now(), ctrl = new AbortController();
  let giveUp = setTimeout(() => ctrl.abort(), GIVE_UP), answered = false;   // only until the answer starts, so a slow download can finish
  const net = fetch(req, { signal: ctrl.signal, cache: ask }).then(async (res) => {
    answered = true; clearTimeout(giveUp);
    if (Date.now() - started < WAIT) weakUntil = 0;
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(store(req.url)).then((c) => c.put(req.url.split(/[?#]/)[0], copy)).catch(() => {})); }
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(new Promise((resolve) => {
    const late = () => saved(req).then((c) => { if (!c || answered) return;
      tellWeak(e); resolve(c);
      // Dead requests left waiting would hold up new ones when the signal comes back
      clearTimeout(giveUp); giveUp = setTimeout(() => ctrl.abort(), GIVE_UP_SAVED);
    });
    let timer = 0;
    if (wait === WAIT && Date.now() < weakUntil) late();
    else timer = setTimeout(() => { weakUntil = Date.now() + WEAK_MS; late(); }, wait);
    net.then((res) => {
      clearTimeout(timer);
      if (res.ok) resolve(checked(res)); else saved(req).then((c) => resolve(c || res));
    }).catch(() => { clearTimeout(timer); clearTimeout(giveUp); saved(req).then((c) => { if (c) tellWeak(e, "down"); resolve(c || Response.error()); }); });
  }));
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return; // let external requests pass through
  if (req.headers.get(HEADER)) return;

  // Pages read this file only for the version number, and the copy saved with this version is the right one.
  // (Asking the network could also queue behind the browser's own stuck check for updates and look like a weak signal.)
  if (url.pathname.endsWith("/sw.js")) return e.respondWith(saved(req).then((c) => c || fetch(req)));

  // "Reload" buttons ask for a fresh copy, so give the network longer.
  if (req.cache === "reload") return networkFirst(e, req, WAIT_RELOAD);

  // Pages, scripts, styles and data: the network first (so updates show on the very next visit), else the saved copy.
  if (req.mode === "navigate" || /\.(html|js|css|json|txt|webmanifest)$/.test(url.pathname) || url.pathname.endsWith("/")) return networkFirst(e, req, WAIT);

  // Everything else (fonts, images): serve from cache instantly, refresh in the background.
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached && Date.now() < weakUntil) return cached;      // don't use up a weak signal refreshing pictures
      const ctrl = new AbortController(), timer = cached && setTimeout(() => ctrl.abort(), GIVE_UP_SAVED);
      const network = fetch(req, { signal: ctrl.signal }).then((res) => {
        clearTimeout(timer);
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached || Response.error());
      return cached || network;
    })
  );
});
