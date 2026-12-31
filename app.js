// Shared bits for every page: chosen resort, theme, bottom tab bar, snowfall, haptics, confetti, offline worker.
(() => {
  "use strict";
  const root = document.documentElement;
  const page = document.body.dataset.page || "home";
  const Stan = (window.Stan = {});
  // Chrome fires this once, early. Keep it so the home page can offer an Install button.
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__installEvt = e; dispatchEvent(new Event("stans-installable")); });
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (sel, el = document) => el.querySelector(sel);

  // ---------- Units (⚙️ > Units) ----------
  // All data, sums and saved sentences stay metric: only what is shown is converted, at the last moment. The defaults are the UK's (Marcus):
  // miles for distances, but metres below about 1 km, never yards. Kept inside stans-route-opts, so it is in the private backup without a server change.
  // The SOS box, the location message on Home and the games are always metric, so don't use this there.
  const UNIT_ROWS = [["temp", "Temperature", ["c", "°C"], ["f", "°F"]], ["wind", "Wind", ["mph", "mph"], ["kmh", "km/h"]], ["dist", "Distance", ["mi", "Miles"], ["km", "Kilometres"]],
    ["height", "Height", ["m", "Metres"], ["ft", "Feet"]], ["snow", "Snow", ["cm", "cm"], ["in", "Inches"]]];
  Stan.units = (() => {
    const opts = () => { try { const o = JSON.parse(localStorage.getItem("stans-route-opts") || "null"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } };
    const now = {};
    const read = () => { const u = opts().units || {}; UNIT_ROWS.forEach(([k, , a, b]) => { now[k] = u[k] === b[0] ? b[0] : a[0]; }); };
    read();
    const num = (n, d = 0) => (+n.toFixed(d) || 0).toLocaleString("en-GB", { maximumFractionDigits: d });      // || 0: never "-0"
    const inch = (cm) => { const n = cm / 2.54; return num(n, n < 3 ? 1 : 0); };
    const U = {
      now,
      set(k, v) { const o = opts(); o.units = { ...now, [k]: v }; try { localStorage.setItem("stans-route-opts", JSON.stringify(o)); } catch (_) {} now[k] = v; },
      // The numbers alone, for places where the unit stands apart, and the units to go with them
      tempN: (c) => (c == null ? "–" : num(now.temp === "f" ? c * 1.8 + 32 : c)),
      windN: (k) => (k == null ? "–" : num(now.wind === "mph" ? k / 1.609344 : k)),
      heightN: (m) => (m == null ? "–" : num(now.height === "ft" ? m / 0.3048 : m)),
      snowN: (cm) => (cm == null ? "–" : now.snow === "in" ? inch(cm) : num(cm, 1)),
      windU: () => (now.wind === "mph" ? "mph" : "km/h"), heightU: () => now.height, snowU: () => (now.snow === "in" ? "inches" : "cm"),
      temp: (c) => U.tempN(c) + (now.temp === "f" ? "°F" : "°C"),
      wind: (k) => U.windN(k) + " " + U.windU(),
      height: (m) => U.heightN(m) + " " + now.height,
      snow: (cm) => { const n = U.snowN(cm); return n + (now.snow === "in" ? (n === "1" ? " inch" : " inches") : " cm"); },
      // metres in; short distances are in metres whatever is chosen
      dist(m) {
        if (m < 950) return Math.max(10, Math.round(m / 10) * 10) + " m";
        const v = m / (now.dist === "mi" ? 1609.344 : 1000), n = num(v, v < 100 ? 1 : 0);
        return n + (now.dist === "km" ? " km" : n === "1" ? " mile" : " miles");
      },
      // A finished metric sentence (Stan's tips, warnings, the resort comparison): saved ones too, so changing units needs no new forecast
      text: (s) => String(s == null ? "" : s)
        .replace(/(\d+(?:\.\d+)?) km\/h/g, (_, n) => U.wind(+n))
        .replace(/by about (\d+)°C/g, (_, n) => "by about " + (now.temp === "f" ? num(n * 1.8) + "°F" : n + "°C"))      // a difference, not a temperature
        .replace(/(-?\d+)°C/g, (_, n) => U.temp(+n))
        .replace(/(\d+(?:\.\d+)?) cm\b/g, (_, n) => U.snow(+n))
        .replace(/(\d+(?:\.\d+)?) km\b(?!\/)/g, (_, n) => U.dist(n * 1000)),
      // Heights written as text, such as "2,702 m" for a webcam
      elev: (s) => String(s || "").replace(/(\d[\d,]*) m\b/g, (all, n) => (now.height === "ft" ? U.height(+n.replace(/,/g, "")) : all)),
      name: () => { const v = UNIT_ROWS.map(([k, , a]) => (now[k] === a[0] ? "a" : "b")).join(""); return v === "aaaaa" ? "UK" : v === "abbaa" ? "Metric" : "My own"; }
    };
    return U;
  })();
  document.querySelectorAll("[data-units]").forEach((e) => { e.textContent = Stan.units.text(e.textContent); });      // fixed text in a page, written in metric

  // Version after the copyright, e.g. " v1.2.03" for 203: the cache number in sw.js, so there is only one number to bump per release.
  // The last two digits come last, whatever is before them goes in the middle (1206 is v1.12.06).
  const appVersion = () => fetch("sw.js").then((r) => (r.ok ? r.text() : "")).then((t) => +(t.match(/stans-ski-v(\d+)/) || [])[1] || 0).catch(() => 0);
  const versionText = (n) => `v1.${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")}`;
  Stan.versionText = versionText;
  function showVersion(el = document) {
    appVersion().then((n) => { if (n) el.querySelectorAll(".app-version").forEach((s) => { s.textContent = " " + versionText(n); }); });
  }

  // ---------- Chosen ski area (set on first launch or in Settings) ----------
  const area = ResortData.current();
  Stan.area = area;
  if (area) document.documentElement.dataset.area = area.id;
  Stan.chooseArea = (id) => {
    const a = ResortData.get(id);
    if (!a) return;
    try {
      localStorage.setItem(ResortData.KEY, id);
      localStorage.setItem("stans-area-geo", a.centre.lat + "," + a.centre.lon);   // theme.js reads this for sunrise/sunset
      localStorage.removeItem("stans-lang");                                         // Lingo goes back to the local language
      localStorage.removeItem("stans-resort");                                       // snow/cams village filter
    } catch (_) {}
  };
  // A shared meeting place (meet.js, only on route.html) brings its own region, so it opens on a phone set to another region, or to none yet.
  const meetLink = window.Meet ? Meet.parse(location.hash) : null;
  if (meetLink && (!area || area.id !== meetLink.a)) {
    try { sessionStorage.setItem("stans-meet-was", area ? area.id : "none"); } catch (_) {}
    Stan.chooseArea(meetLink.a);
    if (ResortData.chosenId() === meetLink.a) { location.reload(); return; }      // not if this browser can't store anything: that would go round forever
  }
  // The person picks another region: a link in the address must not switch it straight back.
  Stan.dropSharedLink = () => { if (/^#[mr]=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); };
  // A region's main country as a waving flag, drawn here because Windows browsers show emoji flags as two letters.
  // Bands are [colour, from, to] as parts of the flag, top to bottom or (`up`) left to right. `say` names the country for screen readers.
  const FLAGS = {
    it: { name: "Italy", up: true, bands: [["#009246", 0, 1 / 3], ["#fff", 1 / 3, 2 / 3], ["#ce2b37", 2 / 3, 1]] },
    fr: { name: "France", up: true, bands: [["#0b2f8a", 0, 1 / 3], ["#fff", 1 / 3, 2 / 3], ["#e1000f", 2 / 3, 1]] },
    at: { name: "Austria", bands: [["#d8202f", 0, 1 / 3], ["#fff", 1 / 3, 2 / 3], ["#d8202f", 2 / 3, 1]] },
    es: { name: "Spain", bands: [["#c60b1e", 0, 1 / 4], ["#ffc400", 1 / 4, 3 / 4], ["#c60b1e", 3 / 4, 1]] }
  };
  let flagNo = 0;
  Stan.flag = (a, say) => {
    const f = FLAGS[a.cc]; if (!f) return say ? "" : "🏔️";
    const W = 36, H = 20, id = "flagFold" + ++flagNo, wave = (x) => 5 - 2.8 * Math.sin((x / W) * Math.PI * 2);
    const piece = (x0, x1, y0, y1) => {
      const xs = Array.from({ length: 19 }, (_, i) => x0 + ((x1 - x0) * i) / 18), at = (x, y) => (x + 1).toFixed(2) + " " + (wave(x) + y * H).toFixed(2);
      return "M" + xs.map((x) => at(x, y0)).join("L") + "L" + xs.reverse().map((x) => at(x, y1)).join("L") + "Z";
    };
    const all = piece(0, W, 0, 1);
    return `<svg class="flag" viewBox="0 0 38 30" ${say ? `role="img" aria-label="${f.name}"` : 'aria-hidden="true"'}><defs><linearGradient id="${id}"><stop offset="0" stop-opacity=".1"/><stop offset=".25" stop-color="#fff" stop-opacity=".28"/><stop offset=".52" stop-opacity=".26"/><stop offset=".78" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-opacity=".2"/></linearGradient></defs>`
      + f.bands.map(([c, p, q]) => `<path fill="${c}" d="${f.up ? piece(p * W, q * W, 0, 1) : piece(0, W, p, q)}"/>`).join("")
      + `<path fill="url(#${id})" stroke="#0a2846" stroke-opacity=".45" stroke-width=".9" stroke-linejoin="round" d="${all}"/></svg>`;
  };

  // First launch (or after the region was cleared): a full-screen welcome with the region choice, on whatever page was opened. It reloads once a region is picked.
  if (!area) {
    const h = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const w = document.createElement("div");
    w.id = "welcome"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-labelledby", "welcomeTitle");
    w.style.cssText = "position:fixed;inset:0;z-index:100;overflow:auto;padding:max(16px,env(safe-area-inset-top)) 16px 24px;background:var(--bg,#071426);color:var(--text,inherit)";
    w.innerHTML = `<div style="max-width:520px;margin:0 auto">
      <img src="stan.svg" alt="" width="72" height="72" style="display:block;border-radius:22px;margin:8px 0 10px">
      <h1 id="welcomeTitle" style="margin:0">Welcome to Ski with Stan</h1>
      <p class="muted" style="font-weight:700;margin:4px 0 14px">Where are you skiing? Pick your ski region and I'll bring in all the villages you can ski to from it. You can change it any time by tapping its name under a page title.</p>
      <div class="resort-list" role="radiogroup" aria-label="Region">${ResortData.ORDER.map((id) => {
        const a = ResortData.get(id), n = a.villages.length;
        const linked = n > 1 ? `${n} villages: ${a.villages.slice(0, 4).map((v) => v.name.replace(/ \(by bus\)/, "")).join(", ")}${n > 4 ? "…" : ""}` : "";
        return `<button type="button" class="resort-card" role="radio" aria-checked="false" data-id="${id}"><span class="rc-flag" aria-hidden="true">${Stan.flag(a)}</span>
          <span class="rc-text"><b>${h(a.name)}</b><small>${h(a.nickname || a.name)} · ${h(a.country)}</small><small>${h(linked)}</small></span><span class="rc-go" aria-hidden="true">›</span></button>`;
      }).join("")}</div>
      <p class="fine copyright" style="text-align:left;margin:16px 0 0"><a href="about.html">© 2026 Marcus Giles<span class="app-version"></span> · About</a></p></div>`;
    const mount = () => {
      document.body.append(w);
      w.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest(".resort-card"); if (!b) return; Stan.chooseArea(b.dataset.id); location.reload(); });
      const f = w.querySelector(".resort-card"); if (f) f.focus({ preventScroll: true });
    };
    showVersion(w);
    if (document.body) mount(); else addEventListener("DOMContentLoaded", mount);
    return;
  }

  // ---------- Hidden deep links ----------
  // Not shown anywhere. Any page + #Name jumps somewhere useful, e.g. map.html#PlanARoute opens the route finder,
  // snow.html#Forecast opens that section of the Snow page, index.html#Avalanche scrolls to the bulletin. Names ignore case,
  // spaces, dashes and underscores (#PlanARoute = #plan-a-route). Unknown names are left alone.
  // The games in the Fun menu, on the games homepage and in Results, always A to Z by `label` (Marcus). A game is added here only when it is live; the rest of what it needs is in CLAUDE.md, "Games menu and shared scores".
  Stan.GAMES = [
    { id: "slalom", label: "Slalom", emoji: "⛷️", icon: "M5 21V4l6 3-6 3M15 21V9l6 3-6 3" },
    { id: "stacker", label: "Stacker", emoji: "☕", icon: "M6 13h9v5a3 3 0 01-3 3H9a3 3 0 01-3-3zM15 14.5h1.5a2 2 0 010 4H15M7 13V6h7v7M14 7.5h1.5a1.8 1.8 0 010 3.6H14M8.5 3.5q1-1 0-2M12 3.5q1-1 0-2" },
    { id: "freestyle", label: "Freestyle", emoji: "🤸", icon: "M2 20c5 0 8-1 10-6M12 14v6h10M9 9a5 5 0 119 3M18 8v4h-4" },
    { id: "jump", label: "Ski jump", emoji: "🎿", icon: "M2 5c6 1 8 7 12 8M14 17c3 0 5 3 8 3M12 6.5l5 1.500 4-2M10.500 9.500L21 7.500" },
    { id: "snowball", label: "Snowballs", emoji: "❄️", icon: "M12 21a5.5 5.5 0 100-11 5.5 5.5 0 000 11zM12 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM10.8 6h.01M13.2 6h.01M6.6 14L3 11.5M17.4 14l3.600-2.500" },
    { id: "yeti", label: "Yeti chase", emoji: "👣", icon: "M5 9C3 7 3 4 3 3c3 0 5 1 6 3h6c1-2 3-3 6-3 0 1 0 4-2 6v5a7 7 0 01-14 0zM9 11v1M15 11v1M9 16h6" },
    { id: "bigcheese", label: "Big Cheese", emoji: "🧀", icon: "M3 11L15 4q6 1 6 7v8H3zM3 11h18M8 15h.01M15 15.500h.01M11.500 17h.01" },
    { id: "bluebird", label: "Bluebird day", emoji: "🌤️", icon: "M7 20h10a4 4 0 00.5-8 5.5 5.5 0 00-10.6 1A3.5 3.5 0 007 20zM16 2.5v2M21.5 5L20 6.5M10.5 5L12 6.5M22.5 11H21" },
    { id: "tracks", label: "Fresh Tracks", emoji: "🐾", icon: "M4 4h16v16H4zM4 9h6M14 4v7h6M9 20v-6h6M14 15h1" },
    { id: "cuckoo", label: "Cuckoo Chalet", emoji: "🔔", icon: "M3 11l9-8 9 8M5 9.500V18h14V9.500M12 9a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM12 11v1.500l1 .8M9 18v3M15 18v2" },
    { id: "huthop", label: "Hut Hopper", emoji: "☕", icon: "M5 9h11v7a4 4 0 01-4 4H9a4 4 0 01-4-4zM16 11h2a2.5 2.5 0 010 5h-2M8 3q-1 1.500 0 3M12 3q-1 1.500 0 3" }
  ].sort((a, b) => a.label.localeCompare(b.label, "en"));
  const gameHref = (g) => "fun.html?s=" + g.id;
  const hkey = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const GO = {                       // name -> page (replaces the current page; the hash is dropped so nothing loops)
    planaroute: "route.html", findaroute: "route.html", route: "route.html", routefinder: "route.html", routeplanner: "route.html",
    getmehome: "route.html?home=1", takemehome: "route.html?home=1",
    livemap: "livemap.html",
    pistemap: "map.html?pic=1", picturemap: "map.html?pic=1", picture: "map.html?pic=1",
    map: "map.html", maps: "map.html",
    pistes: "pistes.html", pisteguide: "pistes.html", runs: "pistes.html",
    lifts: "lifts.html", liftstatus: "lifts.html",
    snow: "snow.html", snowreport: "snow.html", snownow: "snow.html", forecast: "snow.html?s=forecast", snowfall: "snow.html?s=forecast", snowdepth: "snow.html", wheretoski: "snow.html?s=ski",
    webcams: "webcam.html", webcam: "webcam.html", cams: "webcam.html", webcammap: "livemap.html?cams=1", cammap: "livemap.html?cams=1",
    eat: "eat.html", food: "eat.html", restaurants: "eat.html",
    drink: "drink.html", bars: "drink.html", apres: "drink.html",
    lingo: "language.html", language: "language.html", phrases: "language.html",
    fun: "fun.html", kids: "fun.html", challenges: "fun.html", passport: "fun.html?s=pass", pistepassport: "fun.html?s=pass", profilepicture: "fun.html?s=pic", games: "fun.html?s=games", allgames: "fun.html?s=games",
    costs: "costs.html", expenses: "costs.html", plan: "itinerary.html", itinerary: "itinerary.html",
    lunchbookings: "itinerary.html?s=lunch", lunches: "itinerary.html?s=lunch", tripinfo: "itinerary.html?s=info",
    settings: "index.html", about: "about.html", releasenotes: "releases.html", releases: "releases.html", whatsnew: "releases.html", home: "index.html"
  };
  for (const g of Stan.GAMES) GO[g.id] = GO[hkey(g.label)] = gameHref(g);      // #Slalom and so on
  const tile = (id) => `.tile[data-tile="${id}"]`;
  const HERE = {                     // name -> a section of the page you are already on
    home: { avalanche: "#avyBox", avy: "#avyBox", recommendations: "#kitCard", stansrecommendations: "#kitCard", whattowear: "#kitCard",
            emergency: ".map-sos", sos: ".map-sos" },
    snow: { summary: tile("summary"), now: tile("summary"), snownow: tile("summary"), snowfall: tile("snowfall"), depth: tile("depth"), snowdepth: tile("depth"),
            sun: tile("sun"), sunandslopes: tile("sun"), slopes: tile("sun"), wheretoski: tile("resort") + "," + tile("sun"), bestresort: tile("resort"), forecast: tile("forecast"), "7dayforecast": tile("forecast"),
            official: tile("official"), officialreports: tile("official") },
    settings: { voice: "#voiceCard", lingovoice: "#voiceCard" }
  };
  let jumpId = 0;                    // a newer jump cancels the delayed re-aims of an older one
  const jumpTo = (sel) => {
    const me = ++jumpId;
    let touched = false, tries = 0;
    ["wheel", "touchstart", "keydown"].forEach((ev) => addEventListener(ev, () => { touched = true; }, { once: true, passive: true }));
    const go = (first) => {
      if (me !== jumpId) return;
      const el = document.querySelector(sel);
      if (!el) { if (++tries < 40) setTimeout(() => go(first), 200); return; }
      if (touched) return;                // the user has taken over: never pull them back
      if (Stan.reveal) Stan.reveal(el);
      el.style.scrollMarginTop = "76px";
      el.scrollIntoView({ behavior: first && !reduceMotion ? "smooth" : "auto", block: "start" });
      if (first) { el.classList.add("deeplink-hit"); setTimeout(() => el.classList.remove("deeplink-hit"), 2400); setTimeout(() => go(false), 1300); setTimeout(() => go(false), 3200); }
    };
    go(true);
  };
  const deepLink = () => {
    let k = "";
    try { k = hkey(decodeURIComponent(location.hash.slice(1))); } catch (_) {}
    if (!k) return false;
    const sel = (HERE[page] || {})[k];
    if (sel) { jumpTo(sel); return false; }
    const dest = GO[k];
    if (!dest) return false;
    if (dest.startsWith("itinerary.html") && !(area && area.id === "sestriere")) return false;      // the Plan tab is Sestriere only
    const here = location.pathname.split("/").pop() || "index.html";
    const [file, q] = dest.split("?");
    if (file === here && (!q || location.search.includes(q))) { scrollTo(0, 0); return false; }
    location.replace(dest);
    return true;
  };
  if (deepLink()) return;
  addEventListener("hashchange", deepLink);

  // ---------- Tiny helpers ----------
  Stan.$ = $;
  Stan.buzz = (ms = 12) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} };
  Stan.wiggle = (el) => {
    if (!el || reduceMotion) return;
    el.classList.remove("wiggle");
    void el.offsetWidth;
    el.classList.add("wiggle");
    el.addEventListener("animationend", () => el.classList.remove("wiggle"), { once: true });
  };
  let toastTimer;
  Stan.toast = (msg) => {
    let t = $(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  };
  Stan.fetchText = async (url, fresh) => {
    const res = await fetch(url, fresh ? { cache: "reload" } : undefined);
    if (!res.ok) throw new Error(res.status);
    return res.text();
  };
  Stan.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- Nickname: asked once when the app opens, shown in the header, used by Stan's tips and for saving to the server ----------
  // Stored on this phone as {nick, token, saved, pinned, off}. `saved`: results exist under it (records from before v136 have no flag and count as saved).
  // `pinned`: true once the server has a PIN for it, false if it hasn't, missing if the server hasn't said. The PIN itself is never stored here.
  // `off`: they removed their results, so don't reserve it again by itself.
  // `ask` = {nick, t}: the nickname this phone has asked for while new users are vetted (Admin tab). Until Marcus lets them in there is no `nick`, so nothing uses or sends it.
  // `was` = nicknames this phone had until now whose results, scores, PIN and backup the server still has to move to `nick` (no signal yet, or a server from before v193).
  // `fresh` = {u, t}: when the server wrote the last move (u) and this phone heard of it (t). Sent along for three minutes, so an old copy on the server can't undo the move.
  const NICK_KEY = "stans-nick", NICK_OK = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,22}[\p{L}\p{N}]$/u;   // same rule as worker/stan-results.js
  Stan.nickId = () => { try { const o = JSON.parse(localStorage.getItem(NICK_KEY) || "null"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } };
  Stan.nick = () => { const n = Stan.nickId().nick; return typeof n === "string" && NICK_OK.test(n) ? n : ""; };
  // How a nickname is written on screen: "powder PETE" shows as "Powder Pete". Storage and the server keep what was typed.
  Stan.titleCase = (t) => String(t || "").replace(/[^\s_-]+/g, (w) => { const [a, ...r] = w; return a.toLocaleUpperCase() + r.join("").toLocaleLowerCase(); });
  // The Admin tab is for the nickname Stan, once the results server has said it belongs to this phone (`pinned` is set only then).
  // This only decides what is shown. The nickname list is guarded by the server itself (POST /admin), and publishing the plan by GitHub.
  Stan.isAdmin = () => Stan.nick().toLowerCase() === "stan" && typeof Stan.nickId().pinned === "boolean";
  Stan.nickShown = () => Stan.titleCase(Stan.nick());
  Stan.setNickId = (o) => { try { localStorage.setItem(NICK_KEY, JSON.stringify(o)); } catch (_) {} dispatchEvent(new Event("stans-nick")); };
  const newToken = () => { try { return crypto.randomUUID(); } catch (_) { return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join("-"); } };
  try { localStorage.removeItem("stans-team"); } catch (_) {}      // left by team challenges, removed in v177
  Stan.setNick = (nick, flags = {}) => {
    const { reserved, take, ...id } = Stan.nickId(), same = id.nick && id.nick.toLowerCase() === nick.toLowerCase(); delete id.ask;      // the two dropped ones are from v138
    Stan.setNickId(same ? { ...id, nick, token: id.token || newToken(), ...flags } : { nick, token: id.token || newToken(), saved: false, was: wasNicks(nick), ...flags });
  };
  // Every nickname that still has to move to `nick`: the ones waiting already, and the one this phone has now
  const sameNick = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
  const wasNicks = (nick) => { const id = Stan.nickId(); return [...new Set([...(Array.isArray(id.was) ? id.was : []), id.nick])].filter((x) => x && !sameNick(x, nick)).slice(-8); };
  // Goes along with whatever is sent under `nick`. `join`: the server already knew it as this phone's, so it keeps its own PIN.
  Stan.moving = (nick) => {
    const id = Stan.nickId(), was = wasNicks(nick), f = id.fresh, same = sameNick(id.nick, nick);
    return { ...(was.length ? { was, join: same && typeof id.pinned === "boolean" } : {}), ...(same && f && Date.now() - f.t < 180000 ? { at: f.u } : {}) };
  };
  // What to remember after the server has answered under this nickname. `moved` is missing from servers that can't move anything.
  Stan.settled = (j) => (Array.isArray(j.moved) ? { was: undefined, ...(j.at ? { fresh: { u: j.at, t: Date.now() } } : {}) } : {});

  // One box for the nickname and PIN questions. `submit` gets the typed text and answers {value} to close with it, or {err} to show and stay open.
  // Resolves to that value, or to null for the second button or Escape.
  // `pin` masks what is typed. `again` is the label of a second field for typing a new PIN twice; `submit` gets it as its second argument.
  // The masking is CSS on a text field, so the phone's password manager doesn't offer to save the PIN. Browsers without it get a password field.
  const MASK = !window.CSS || CSS.supports("-webkit-text-security", "disc");
  // `secret`: a password instead of a PIN, for the nickname Stan.
  const pinField = (id, d, secret) => secret ? `<input id="${id}" class="nick-field" type="password" maxlength="64" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" aria-describedby="${d}" />` : `<input id="${id}" class="nick-field" type="${MASK ? "text" : "password"}" inputmode="numeric" maxlength="4" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-describedby="${d}" style="letter-spacing:.4em;-webkit-text-security:disc" />`;
  const askBox = ({ id, title, note, label, pin, secret, again, value = "", yes, no, fine = "", danger, submit }) => new Promise((resolve) => {
    const back = document.activeElement, ov = document.createElement("div");
    ov.id = id; ov.className = "modal-backdrop open"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", id + "Title");
    ov.innerHTML = `<div class="modal" style="max-height:92vh;overflow:auto">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px"><img src="stan.svg" alt="" width="52" height="52" style="flex:none;border-radius:16px"><h2 id="${id}Title" style="margin:0"></h2></div>
      <p id="${id}Note" style="margin:0 0 10px;font-weight:700;line-height:1.4"></p>
      ${label ? `<label for="${id}In" class="fine" style="display:block;margin-bottom:4px">${label}</label>
      ${pin ? pinField(id + "In", id + "Err " + id + "Fine", secret) : `<input id="${id}In" class="nick-field" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-describedby="${id}Err ${id}Fine" maxlength="24" autocapitalize="words" />`}` : ""}
      ${again ? `<label for="${id}In2" class="fine" style="display:block;margin:10px 0 4px">${again}</label>${pinField(id + "In2", id + "Err", secret)}` : ""}
      <div id="${id}Err" class="fine" style="color:var(--nick-err);min-height:1.2em;margin-top:6px" role="alert"></div>
      ${yes ? `<button id="${id}Yes" class="btn btn-primary btn-block" type="button" style="margin-top:6px"></button>` : ""}
      <button id="${id}No" class="btn btn-block" type="button" style="margin-top:10px"></button>
      <p id="${id}Fine" class="fine" style="margin:12px 0 0;line-height:1.4">${fine}</p></div>`;
    const q = (s) => ov.querySelector("#" + id + s), input = q("In"), input2 = q("In2"), go$ = q("Yes");
    q("Title").textContent = title; q("Note").textContent = note || ""; q("Note").hidden = !note; q("No").textContent = no; q("Fine").hidden = !fine;
    if (go$) { go$.textContent = yes; if (danger) go$.classList.replace("btn-primary", "btn-danger"); }
    if (input) input.value = value;
    let busy = false;
    const lock = (b) => { busy = b; ov.querySelectorAll("button, input").forEach((x) => { x.disabled = b; }); if (go$) go$.textContent = b ? (danger ? "Deleting…" : "Checking…") : yes; };
    const done = (v) => { removeEventListener("keydown", onKey, true); ov.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); resolve(v); };
    const go = async () => {
      if (busy) return;
      q("Err").textContent = ""; lock(true);
      const r = await submit(input ? input.value.trim().replace(/\s+/g, " ") : "", input2 ? input2.value.trim().replace(/\s+/g, " ") : "");
      if (r.value) { done(r.value); return; }
      lock(false); q("Err").textContent = r.err; if (pin) input.value = ""; if (input2) input2.value = ""; (input || go$).focus();
    };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); if (!busy) done(null); } };      // capture: only this box closes, not one underneath
    addEventListener("keydown", onKey, true);
    if (go$) go$.addEventListener("click", go);
    q("No").addEventListener("click", () => done(null));
    if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (input2 && !input2.value) input2.focus(); else go(); } });
    if (input2) {
      if (!secret) input.addEventListener("input", () => { if (/^\d{4}$/.test(input.value) && !input2.value) input2.focus(); });      // on to the second one
      input2.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
    }
    document.body.append(ov); (input || q("No")).focus({ preventScroll: true });
  });

  Stan.askBox = askBox;      // for costs.html

  // ---------- Talking to the results server about nicknames ----------
  let srvUrl = null;
  const serverUrl = () => srvUrl || (srvUrl = new Promise((res) => {
    const fin = () => res((window.STAN_RESULTS_URL || "").replace(/\/+$/, ""));
    if (window.STAN_RESULTS_URL !== undefined) { fin(); return; }
    const s = document.createElement("script"); s.src = "server-config.js"; s.onload = fin; s.onerror = () => { srvUrl = null; res(""); }; document.head.append(s);
  }));
  // Answers {status, j}; status 0 = no answer (no signal, or nothing within 6 seconds or `patience`).
  const ask = async (path, body, method = body ? "POST" : "GET", patience = 6000, more = {}) => {
    if (!navigator.onLine) return { status: 0, j: {} };
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), patience);
    try {
      let id = Stan.nickId();
      if (!id.token) { id = { ...id, token: newToken() }; Stan.setNickId(id); }      // kept first, so a lost answer can't lock this phone out of its own name
      const url = await serverUrl(); if (!url) return { status: 0, j: {} };
      const r = await fetch(url + path, { method, cache: "no-store", signal: ctrl.signal, ...more,
        ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(body.nick && path !== "/claim" && Stan.moving(body.nick).at ? { at: Stan.moving(body.nick).at } : {}), ...body, token: id.token }) } : {}) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 409 && j.error === "inactive" && path !== "/me" && body && sameNick(body.nick, Stan.nick())) Stan.nowGone(j.until, j.pin);
      return { status: r.status, j };
    } catch (_) { return { status: 0, j: {} }; } finally { clearTimeout(timer); }
  };
  Stan.server = ask;      // for scores.js
  // Receipts in Costs, for costs.js: a line of JSON, then the file. Answers { status, j }, or { status, file } with the bytes of a receipt.
  Stan.serverFile = async (more, file) => {
    if (!navigator.onLine) return { status: 0, j: {} };
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 60000);
    try {
      const nick = Stan.nick(), at = Stan.moving(nick).at, url = await serverUrl(); if (!url) return { status: 0, j: {} };
      const head = JSON.stringify({ nick, token: Stan.nickId().token, ...(at ? { at } : {}), ...more }) + "\n";
      const r = await fetch(url + "/receipt", { method: "POST", cache: "no-store", signal: ctrl.signal, body: new Blob(file ? [head, file] : [head]) });
      if (r.ok && !file) return { status: r.status, file: await r.arrayBuffer() };
      return { status: r.status, j: await r.json().catch(() => ({})) };
    } catch (_) { return { status: 0, j: {} }; } finally { clearTimeout(timer); }
  };
  const dropReceipts = () => { try { indexedDB.deleteDatabase("stans-receipts"); } catch (_) {} };      // this phone's copies (costs.js)
  // Holds the nickname for this phone. Answers {st: "ok" | "taken" | "wait" | "no" | "held" | "later", saved, pin}. "wait" = Marcus has to let this phone in first, "no" = turned away,
  // "held" = someone else has asked for this nickname, "later" = it couldn't be done now. `pin` is missing from servers that don't know PINs.
  const reserveNick = async (nick) => {
    const id = Stan.nickId(), same = id.nick && id.nick.toLowerCase() === nick.toLowerCase();
    // `release` is for servers from before v193, which let go of the old nickname if nothing was saved under it. Never for Stan: then anyone could take the Admin nickname.
    const old = id.nick && !same && !sameNick(id.nick, "stan") ? id.nick : "", go = Stan.moving(nick);
    const { status, j } = await ask("/reserve", { nick, release: old, ...go, area: ResortData.chosenId() || "" }, "POST", go.was ? 15000 : 6000);
    if (status === 403 && j.error === "vetting") return { st: j.st === "no" ? "no" : "wait" };
    if (status === 409 && j.st === "held") return { st: "held" };
    if (status === 409 && j.error === "inactive") return { st: "gone", until: j.until, pin: j.pin };      // deleted by this phone less than 30 days ago
    if (status === 200) return { st: "ok", saved: !!j.saved, pin: j.pin, pic: j.pic, ...Stan.settled(j), moved: j.moved };
    if (status === 409) return { st: "taken", pin: j.pin, until: j.until };      // `until`: deleted on another phone, erased then
    if (status === 400 && j.error === "nick" && nick.length > 16) return { st: "long" };      // a server from before v199
    if (status !== 404) return { st: "later" };
    // A server without reservations: at least look whether somebody has saved results under this name
    if (same && id.saved !== false) return { st: "later" };
    const all = await ask("/results");
    return ((all.j && all.j.rows) || []).some((x) => String(x.nick).toLowerCase() === nick.toLowerCase()) ? { st: "taken" } : { st: "later" };
  };
  Stan.adminList = () => ask("/admin", { nick: Stan.nick() });      // every registered nickname, for the phone that owns "Stan" only
  Stan.adminMail = () => ask("/admin", { nick: Stan.nick(), mail: true });      // sends Marcus a test email and answers what went wrong, if anything
  Stan.adminVet = (on) => ask("/admin", { nick: Stan.nick(), vet: on });      // vetting of new users on or off
  Stan.adminDecide = (nick, st) => ask("/admin", { nick: Stan.nick(), decide: { nick, st } });      // "yes" lets someone in, "no" turns them away
  Stan.adminPlan = (key) => ask("/admin", { nick: Stan.nick(), plan: key });      // the plan's key = anyone with a nickname can read it without the password, false = password needed
  Stan.adminTrips = () => ask("/costs", { nick: Stan.nick(), act: "trips" });      // the names of all trips in Costs, never what is in them
  Stan.adminDropTrip = (id) => ask("/costs", { nick: Stan.nick(), act: "drop", trip: id });      // erases a trip for everybody
  Stan.planKey = () => ask("/plan", { nick: Stan.nick() });      // the plan's key while Marcus has switched the password off, for plan-lock.js
  Stan.askPlanOpen = (vet) => askBox({ id: "planOff", danger: true, title: "Switch the password off?", yes: "Yes, no password", no: "Keep the password",
    note: `Anyone with a nickname can then read your dates away, flights and hotel.${vet ? "" : " Vet new users is off, so anyone with the link to Ski with Stan can pick a nickname."}`, fine: "You can switch the password back on, but that can't take back what people have already seen or copied.", submit: async () => ({ value: true }) });
  const keepNick = (nick, r) => {
    const all = r.st === "ok" && Array.isArray(r.moved);
    if (all && r.moved.length) scoresAs(nick);      // the server has moved them, so the games needn't ask for it again
    Stan.setNick(nick, r.st === "ok" ? { saved: r.saved, pinned: r.pin, off: undefined, ...(all ? { was: undefined } : {}), ...(r.fresh ? { fresh: r.fresh } : {}) } : {});
    if (r.st === "ok") heardPic(nick, r.pic);
  };
  // Marks this phone's game scores as sent under `nick`. Otherwise the games ask the server to move them from the nickname they were sent under before.
  const scoresAs = (nick) => {
    for (const k of Object.keys(localStorage).filter((x) => x === "stans-slalom" || x.startsWith("stans-game-")))
      try { const s = JSON.parse(localStorage.getItem(k) || "null"); if (s && s.as) { s.as = nick; localStorage.setItem(k, JSON.stringify(s)); } } catch (_) {}
  };

  // ---------- Earlier nicknames that this phone still has on the server ----------
  // From before v193, when results stayed behind under the old nickname, or because this phone has just taken over another of its owner's nicknames.
  // The person decides, because two people may have shared the phone. Answers the server's last word, or null when nothing was moved.
  const ALONE_KEY = "stans-nick-alone";      // "1" = looked, and there was nothing left or they are to stay separate
  const alone = () => { try { localStorage.setItem(ALONE_KEY, "1"); } catch (_) {} };
  const andList = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0]);
  const bringAlong = async () => {
    const nick = Stan.nick(), { status, j } = await ask("/reserve", { nick, find: true }, "POST", 15000);
    if (status !== 200 || !Array.isArray(j.others)) return null;      // no answer, or a server that can't do this: next time
    if (Stan.nick() !== nick) return null;
    if (!j.others.length) { alone(); return null; }
    const who = andList(j.others.map((x) => `\u201C${Stan.titleCase(x)}\u201D`)), me = `\u201C${Stan.titleCase(nick)}\u201D`, many = j.others.length > 1;
    const yes = await askBox({ id: "nickJoin", title: "Is this you too?", yes: "Yes, move everything", no: "No, keep them apart", submit: async () => ({ value: true }),
      note: `${who} ${many ? "were" : "was"} used on this phone before. Shall I move ${many ? "their" : "its"} results, game scores and backup to ${me}?`,
      fine: `${many ? "Those nicknames are" : "That nickname is"} then free for anyone to use. This can't be undone. Where both have results, the best ones are kept.` });
    alone();
    if (!yes || Stan.nick() !== nick) return null;
    Stan.setNickId({ ...Stan.nickId(), was: j.others });      // kept first: if the answer gets lost, it is tried again by itself
    const r = await reserveNick(nick); if (Stan.nick() !== nick) return null;
    if (r.st === "ok") { keepNick(nick, r); Stan.toast(`Everything is now under ${Stan.titleCase(nick)} \u2714`); }
    else Stan.toast("Couldn't move it just now. I'll try again later.");
    return r.st === "ok" ? r : null;
  };
  // A nickname was just moved to this phone with its PIN. The one this phone had before is only brought along if they say so, so nothing may move it meanwhile.
  const claimed = async (nick, r) => {
    const had = wasNicks(nick).length > 0; scoresAs(nick); forgetSaved(); try { localStorage.removeItem(ALONE_KEY); } catch (_) {}
    if (r.pic) setPic({ code: r.pic, sent: nick.toLowerCase() });      // the picture belongs to the nickname, so it comes along
    keepNick(nick, r); Stan.setNickId({ ...Stan.nickId(), was: undefined });
    return (had && (await bringAlong())) || r;
  };
  Stan.claimed = claimed;      // for fun.html
  // Moves what couldn't be moved when the nickname was changed; else looks once for leftovers.
  let settlingNick = false;
  const settleNick = async () => {
    const id = Stan.nickId(), nick = Stan.nick(), late = "stans-was-later", seen = (k) => { try { return sessionStorage.getItem(k) === "1"; } catch (_) { return false; } };
    if (settlingNick || !nick || typeof id.pinned !== "boolean" || id.off || page === "about" || seen(late) || $(".modal-backdrop.open, #welcome, #mapNote, .ny, .sl, .game-full")) return;
    const was = wasNicks(nick);
    if (!was.length && (getLS(ALONE_KEY) || (id.fresh && Date.now() - id.fresh.t < 180000))) return;
    settlingNick = true;
    try {
      if (!was.length) { if (!(await bringAlong()) && !getLS(ALONE_KEY)) sessionStorage.setItem(late, "1"); return; }
      const r = await reserveNick(nick);
      if (Stan.nick() !== nick || r.st !== "ok") return;
      keepNick(nick, r);
      if (!Array.isArray(r.moved)) sessionStorage.setItem(late, "1");      // the server needs its update first
      else if (r.moved.length) Stan.toast(`Everything from ${andList(r.moved.map(Stan.titleCase))} is now under ${Stan.titleCase(nick)} \u2714`);
    } catch (_) {} finally { settlingNick = false; }
  };
  // After a change of nickname: what happened to everything saved under the old one
  Stan.movedText = () => {
    const id = Stan.nickId(), was = wasNicks(Stan.nick());
    if (!was.length) return "";
    return `What you saved as ${andList(was.map(Stan.titleCase))} moves over by itself ${typeof id.pinned === "boolean" ? "once the results server has been updated" : "when there's a signal"}.`;
  };

  // ---------- Vetting: with this on in the Admin tab, a new phone's nickname waits until Marcus lets it in ----------
  // The rest of the app works meanwhile, without a nickname (never block the maps or the SOS button).
  const waitBox = (nick) => askBox({ id: "vetWait", title: "Your request is in", no: "OK, see you tomorrow",
    note: `Thanks ${Stan.titleCase(nick)}. I'll take your request to the pisteurs to see if your pass needs revoking. Come back tomorrow to see if you can login.`,
    fine: "Until then you can use the rest of the app without a nickname." });
  // Keeps the request on this phone instead of the nickname, and says so. A second "wait" in the same visit is `quiet`.
  const nowWaiting = async (nick, quiet) => {
    const { ask: was, token } = Stan.nickId(), same = was && was.nick === nick;
    if (!same || Stan.nick()) Stan.setNickId({ token, ask: { nick, t: Date.now() } });
    if (!quiet) { stopVisit(); await waitBox(nick); }
  };
  // For pages that are only for people with a nickname the results server knows (the trip plan). Shows a card in `box` until there is one, then calls `go` once.
  // It keeps working without signal, because the phone remembers that the server said yes. This is the app's own check; what the server hands out, it checks itself.
  Stan.needNick = (box, go) => {
    let open = false, tried = false, run = 0;
    const card = (title, text, button, tap) => {
      box.innerHTML = `<div class="card"><p style="margin:0"><strong>${title}</strong></p><p class="muted" role="status" style="margin:8px 0 0;font-weight:700">${text}</p>${button ? `<button class="btn btn-block" type="button" style="margin-top:12px">${button}</button>` : ""}</div>`;
      if (button) box.querySelector("button").addEventListener("click", tap);
    };
    const look = async () => {
      const me = ++run, id = Stan.nickId(), nick = Stan.nick();
      if (nick && typeof id.pinned === "boolean") { if (!open) { open = true; box.replaceChildren(); go(); } return; }
      if (open) { location.reload(); return; }      // the nickname was deleted or moved while the page was open
      if (!nick) {
        if (id.ask) card("🎫 Waiting for your nickname", `The plan opens once ${Stan.esc(Stan.titleCase(id.ask.nick))} has been let in.`);
        else card("🎫 Nickname needed", "Only people with a nickname can see the plan.", "Choose a nickname", () => Stan.chooseNick());
        return;
      }
      if (!tried) {
        tried = true; card("🎫 Checking your nickname", "One moment…");
        const r = await reserveNick(nick);
        if (Stan.nick() !== nick) return;
        if (r.st === "wait" || r.st === "no") { Stan.vetNick(); return; }
        if (r.st === "ok") { keepNick(nick, r); return; }
        if (me !== run) return;
        if (r.st === "taken" || r.st === "held") { card("🎫 Nickname needed", `${Stan.esc(Stan.titleCase(nick))} belongs to another phone.`, "Choose a nickname", () => Stan.chooseNick()); return; }
      }
      card("🎫 Couldn't check your nickname", "The plan needs a signal the first time.", "Try again", () => { tried = false; look(); });
    };
    addEventListener("stans-nick", look); addEventListener("online", () => { if (!open) { tried = false; look(); } });
    look();
  };
  const stopVisit = () => { try { sessionStorage.setItem("stans-nick-later", "1"); } catch (_) {} };      // no more nickname questions until Stan is opened again
  // Turned away. Forgets the request; they may ask again with another nickname, and Marcus sees that this phone was turned away before.
  const turnedAway = async (nick) => {
    const { token } = Stan.nickId(); Stan.setNickId({ token }); stopVisit();
    const again = await askBox({ id: "vetNo", title: "Not this time", yes: "Ask with another nickname", no: "Close", submit: async () => ({ value: true }),
      note: `Sorry ${Stan.titleCase(nick)}. The pisteurs have turned down your request, so you can't have a nickname for now.`, fine: "You can still use the rest of the app without one." });
    return again ? Stan.chooseNick({ title: "Pick another nickname" }) : null;
  };
  // Has Marcus answered? Looks when Stan is opened, comes back to the front or gets a signal. The waiting message is shown once per visit, an answer always.
  let asking = 0;
  const checkAsk = async () => {
    const a = Stan.nickId().ask, boxes = ".modal-backdrop.open, #welcome, #mapNote, .ny, .sl, .game-full";
    if (Stan.nick() || !a || !NICK_OK.test(a.nick || "") || page === "about" || Date.now() - asking < 60000 || $(boxes)) return;
    asking = Date.now();
    const r = await reserveNick(a.nick), now = Stan.nickId().ask;
    if (Stan.nick() || !now || now.nick !== a.nick) return;
    if ($(boxes)) { asking = 0; return; }      // something else is open: next time
    if (r.st === "wait") { let seen = false; try { seen = sessionStorage.getItem("stans-nick-later") === "1"; } catch (_) {} await nowWaiting(a.nick, seen); return; }
    if (r.st === "no") { await turnedAway(a.nick); return; }
    if (r.st === "held" || r.st === "taken") { Stan.setNickId({ token: Stan.nickId().token }); await Stan.chooseNick({ title: "Pick another nickname", note: `\u201C${Stan.titleCase(a.nick)}\u201D is taken now. What else could I call you?`, no: "Not now" }); stopVisit(); return; }
    if (r.st !== "ok") return;
    keepNick(a.nick, r); Stan.buzz(15);
    await askBox({ id: "vetYes", title: "You're in!", no: "Let's go", note: `Good news, ${Stan.titleCase(a.nick)}. The pisteurs checked your pass and it's all yours.` });
    if (r.pin === false) await Stan.setPin();
  };
  // Saving found that this nickname has to be vetted first (Marcus removed it on the server while vetting was on)
  Stan.vetNick = async () => { const nick = Stan.nick(), r = await reserveNick(nick); if (r.st === "wait") await nowWaiting(nick); else if (r.st === "no") await turnedAway(nick); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkAsk(); });

  // ---------- PIN: needed to use the nickname on another phone ----------
  const PIN_OK = /^\d{4}$/, PIN_EASY = /^(\d)\1{3}$|^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)$/;      // same rules as the server
  const waitText = (s) => (s >= 5400 ? Math.ceil(s / 3600) + " hours" : s >= 90 ? Math.ceil(s / 60) + " minutes" : "a minute");
  // Sets or replaces the PIN. Only the phone that has the nickname can do this, and it doesn't need the old PIN.
  Stan.setPin = async () => {
    const nick = Stan.nick(), again = Stan.nickId().pinned === true;
    if (sameNick(nick, "stan")) return adminPass(nick);
    const ok = await askBox({ id: "pinAsk", pin: true, label: "New PIN, 4 digits", again: "Same PIN again", title: again ? "Change your PIN" : "Choose a PIN", yes: "Save PIN", no: again ? "Cancel" : "Later",
      note: `Your PIN proves that \u201C${Stan.titleCase(nick)}\u201D is yours. It stops anyone else taking your nickname and changing your results, and lets you bring it, your ticks and your settings to a new phone.${again ? "" : " Until you choose one, your nickname can't be moved to another phone."}`,
      fine: "<b>What we save:</b> only your nickname, PIN, picture (if you make one) and Fun statistics (region, points, Carv score, level, pistes, badges and streak), just for fun. With your own PIN, also a private copy of which pistes and challenges you've ticked and when, and your settings, so your PIN can bring them to a new phone. It all saves by itself. Everyone using Ski with Stan can see your Fun statistics and your best score of the day in each game, unless you turn that off with the ⚙️ button. Other people never see the private copy. If you use Costs, also the trip's names, costs and receipts, which only the people in that trip can see in the app. Stan, the person who runs this app, is emailed each new or changed nickname and each deleted account (never the PIN), and may have to let new people in first. We never ask for personal information such as your real name, email or phone number, and your location is never sent to our server. <a href=\"about.html#s-privacy\">Privacy</a><br><br>Don't use the PIN of your phone or bank card. If you forget it, set a new one on this phone with the ⚙️ button.",
      submit: async (v, v2) => {
        if (!PIN_OK.test(v)) return { err: "Use exactly 4 digits." };
        if (PIN_EASY.test(v)) return { err: "That one is too easy to guess. Try another." };
        if (v !== v2) return { err: v2 ? "The two PINs don't match. Enter them again." : "Enter the same PIN in both boxes." };
        const { status, j } = await ask("/pin", { nick, pin: v });
        return status === 200 && j.pin ? { value: true } : { err: status === 409 ? "Another phone has this nickname now." : "Couldn't save it. Check your signal and try again." };
      } });
    if (ok) { Stan.setNick(nick, { pinned: true }); Stan.toast("PIN saved 🔑"); }
    else { try { sessionStorage.setItem("stans-pin-later", "1"); } catch (_) {} }
    return !!ok;
  };
  // The nickname Stan opens the Admin tab, so it has a password instead of a PIN. Same rule as the server.
  const adminPass = async (nick) => {
    const ok = await askBox({ id: "pinAsk", pin: true, secret: true, label: "Admin password, at least 10 characters", again: "Same password again", title: "Admin password", yes: "Save password", no: "Not now",
      note: "The nickname Stan opens the Admin tab, so it needs a password instead of a PIN. You only need it to move Stan to another phone.",
      fine: "Four random words work well. Don't use the trip password, and keep it somewhere safe: Stan's server only has a scrambled copy.",
      submit: async (v, v2) => {
        if (v.length < 10) return { err: "Use at least 10 characters." };
        if (v !== v2) return { err: "The two passwords don't match. Enter them again." };
        const { status, j } = await ask("/pin", { nick, pin: v });
        return status === 200 && j.pin ? { value: true } : { err: status === 409 ? "Another phone has this nickname now." : status === 400 ? "The results server needs its latest update first." : "Couldn't save it. Check your signal and try again." };
      } });
    if (ok) { Stan.setNick(nick, { pinned: true }); Stan.toast("Admin password saved 🔑"); }
    else { try { sessionStorage.setItem("stans-pin-later", "1"); } catch (_) {} }
    return !!ok;
  };
  const pinLater = () => { try { return sessionStorage.getItem("stans-pin-later") === "1"; } catch (_) { return false; } };

  // The nickname belongs to another phone. Answers {st: "ok", ...} when the right PIN moved it here, "other" to pick another (also when the box is closed).
  Stan.claimNick = async (nick, hasPin, until) => {
    const who = "\u201C" + Stan.titleCase(nick) + "\u201D", boss = sameNick(nick, "stan"), word = boss ? "admin password" : "PIN";
    if (hasPin === false && !until) {
      await askBox({ id: "pinClaim", title: "Already taken", no: "Pick another", note: who + " belongs to another phone and has no " + word + " yet, so it can't be moved.",
        fine: "<b>Is it yours?</b> Choose one on the phone that has it: tap the ⚙️ button there, then Profile. Then try this nickname again here. If you don't have that phone any more, ask whoever gave you the app." });
      return "other";
    }
    if (until && !hasPin) {
      await askBox({ id: "pinClaim", title: "Not available", no: "Pick another", note: `${who} was deleted and is kept for its owner until ${dayText(until)}.`,
        fine: "<b>Is it yours?</b> It has no PIN, so only the phone you deleted it on can bring it back: tap the ⚙️ button there, then Profile." });
      return "other";
    }
    if (hasPin === undefined) {      // an older results server, which can't move nicknames
      await askBox({ id: "pinClaim", title: "Already taken", no: "Pick another", note: who + " belongs to another phone, and I can't move nicknames between phones yet.",
        fine: "<b>Is it yours?</b> The results server needs an update before a PIN can move it here. Ask whoever gave you the app, then try this nickname again. Its saved results are kept." });
      return "other";
    }
    const r = await askBox({ id: "pinClaim", pin: true, secret: boss, label: boss ? "Admin password" : "PIN", title: "Is this you?", yes: "Yes, it's me", no: "No, pick another",
      note: until ? `${who} was deleted and is kept for its owner until ${dayText(until)}. If that's you, enter its ${word} to bring everything back on this phone.` : who + " is already taken. If it's yours, enter its " + word + " to use it on this phone.",
      fine: "Its saved Fun results come with it, along with any backup of your ticks and settings, and the other phone can't save under it any more." + (until ? " Forgotten the PIN? Bring it back on the phone you deleted it on, or ask whoever gave you the app." : " Forgotten the PIN? Set a new one on that phone with the ⚙️ button, or ask whoever gave you the app."),
      submit: async (v) => {
        if (boss ? v.length < 10 : !PIN_OK.test(v)) return { err: boss ? "It has at least 10 characters." : "Enter the 4 digits." };
        const { status, j } = await ask("/claim", { nick, pin: v });
        if (status === 200) return { value: { st: "ok", saved: !!j.saved, pin: j.pin, pic: j.pic } };
        if (status === 403 && j.error === "pin") return { err: `That's not the ${word}. ${j.left} ${j.left === 1 ? "try" : "tries"} left.` };
        if (status === 429 && j.error === "busy") return { err: "The server is busy. Try again in a minute." };
        if (status === 429) return { err: `Too many wrong tries. Try again in ${waitText(j.wait || 60)}, or save a new ${boss ? "password" : "PIN"} on the phone that has it.` };
        if (status === 409) return { err: "The results server is an earlier version that can't do this yet. It needs the latest update." };
        return { err: "Couldn't check it. Look at your signal and try again." };
      } });
    return r || "other";
  };

  // ---------- Private backup on the results server: piste passport, challenge ticks and settings ----------
  // Kept up to date by itself for a nickname with its own PIN (see "Points and backup save themselves"). Comes back to a new phone when the nickname is moved there with its PIN, or with "Get my backup".
  // Ticks are only ever added to a phone, never taken off. Never put these in PREFS: the trip plan's key, the nickname record (it holds the phone's code),
  // recent routes, or anything with a position. worker/stan-results.js has the same list and drops everything else.
  const PREFS = ["stans-area", "stans-resort", "stans-lang", "stans-voice", "stans-theme-mode", "stans-snow-mode", "stans-route-opts", "stans-route-colours",
    "stans-terrain", "stans-pistes2", "stans-map-note-off", "stans-carv", ...ResortData.ORDER.map((id) => "stans-last-lift:" + id)];
  // {rev, sent, ticks, at, tried}: rev = the backup this phone last had, so the server knows whether it may be replaced. sent, ticks = fingerprints of what the server took last (everything, and
  // only the ticks), at = when. tried = fingerprints of the last few attempts: if an answer got lost, the server's "newer" backup is this phone's own and there is nothing to merge or ask.
  const BACKUP_KEY = "stans-backup";
  const getLS = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  // Puts challenge ticks that sit among the pistes where they belong: v150 and v151 didn't know them when they took in a backup, and would count them as pistes.
  Stan.tidyTicks = (S) => {
    for (const id of Object.keys(S.passport || {})) for (const k of Object.keys(S.passport[id] || {})) {
      const m = /^@(\d{4}-\d\d-\d\d)\|(.+)$/.exec(k); if (!m) continue;
      S.days = S.days || {}; const dk = id + "|" + m[1], day = (S.days[dk] = S.days[dk] || {}); day.done = day.done || {};
      if (!day.done[m[2]]) day.done[m[2]] = S.passport[id][k];
      delete S.passport[id][k];
    }
    return S;
  };
  const kidsData = () => { try { const o = JSON.parse(getLS("stans-kids") || "null"); return o && typeof o === "object" ? Stan.tidyTicks(o) : {}; } catch (_) { return {}; } };
  const kidsLost = () => { try { const o = JSON.parse(getLS("stans-kids") || "null"); return !o || typeof o !== "object"; } catch (_) { return true; } };      // no ticks file at all (not the same as everything unticked)
  const bakRec = () => { try { const o = JSON.parse(getLS(BACKUP_KEY) || "null"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } };
  const setBak = (o) => { try { localStorage.setItem(BACKUP_KEY, JSON.stringify({ ...bakRec(), ...o })); } catch (_) {} };
  // Fingerprint of ticks and settings, the same for what this phone sends and what the server gives back, whatever the order
  const print = (o) => { const t = JSON.stringify(o); let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) + c | 0; } return [t.length, a >>> 0, b >>> 0].map((x) => x.toString(36)).join("."); };
  const inOrder = (o) => Object.entries(o || {}).sort(([x], [y]) => (x < y ? -1 : 1));
  const prints = (pass, prefs) => { const p = inOrder(pass).map(([id, t]) => [id, inOrder(t).map(([k, v]) => [k, Math.floor(v)])]).filter(([, t]) => t.length); return { ticks: print(p), all: print([p, inOrder(prefs)]) }; };
  // One at a time: two saves crossing each other would look like another phone's
  let saveLine = Promise.resolve();
  const inLine = (f) => { const p = saveLine.then(f); saveLine = p.catch(() => {}); return p; };
  // Challenge ticks travel inside each region's piste ticks, as "@2026-12-23|e-sun": 10 (day, challenge, points), so the results server needs no change for them.
  const allTicks = () => {
    const S = kidsData(), o = {};
    for (const id of ResortData.ORDER) o[id] = { ...((S.passport || {})[id] || {}) };
    for (const k of Object.keys(S.days || {})) {
      const [id, date] = k.split("|"), done = (S.days[k] || {}).done || {};
      if (o[id]) for (const c of Object.keys(done)) o[id]["@" + date + "|" + c] = done[c];
    }
    return o;
  };
  const myPrefs = () => Object.fromEntries(PREFS.map((k) => [k, getLS(k)]).filter(([, v]) => v !== null));
  // Adds the backup's ticks to this phone's. Answers how many were new, or -1 if the phone couldn't store them.
  // Each tick is stored once, under its piste or its day and challenge, so a tick both sides have is never counted twice.
  const mergeTicks = (ticks) => {
    const S = kidsData(), have = allTicks(); let n = 0; S.passport = S.passport || {};
    for (const id of ResortData.ORDER) {
      const from = (ticks || {})[id]; if (!from) continue;
      const mine = (S.passport[id] = S.passport[id] || {});
      for (const k of Object.keys(from)) if (!have[id][k]) { mine[k] = from[k]; n++; }
    }
    Stan.tidyTicks(S);
    if (n) { try { localStorage.setItem("stans-kids", JSON.stringify(S)); } catch (_) { return -1; } dispatchEvent(new Event("stans-kids")); }
    return n;
  };
  const applyPrefs = (prefs) => {
    const id = prefs["stans-area"];
    if (id && ResortData.ORDER.includes(id) && id !== area.id) Stan.chooseArea(id);      // first: it resets the Lingo language and the village
    try { PREFS.forEach((k) => { if (k !== "stans-area" && typeof prefs[k] === "string") localStorage.setItem(k, prefs[k]); }); } catch (_) {}
  };
  // Takes in what the server sent: ticks straight away, settings only after asking, because the phone may already be set up. Answers {added, prefs}, or null if it failed.
  // `canAsk`: whether the question about settings may come up now; if not, "later" and the backup counts as not taken in yet.
  const takeBackup = async (j, canAsk = () => true) => {
    const added = mergeTicks(j.pass); if (added < 0) return null;
    const now = myPrefs(), p = j.prefs || {}, differs = PREFS.some((k) => typeof p[k] === "string" && p[k] !== now[k]);
    let prefs = false;
    if (differs && !canAsk()) return "later";
    if (differs) {
      const reg = p["stans-area"] && ResortData.ORDER.includes(p["stans-area"]) ? ResortData.get(p["stans-area"]).name : "";
      prefs = !!(await askBox({ id: "prefAsk", title: "Use your saved settings?", yes: "Use saved settings", no: "Keep this phone's",
        note: (added ? `${added} ${added === 1 ? "tick is" : "ticks are"} back on this phone. ` : "") + `Your backup also has your settings${reg ? `, with ${reg} as your region` : ""}.`,
        fine: "Settings are your region, theme, snow effect, Lingo language and voice, map and route choices, and the Carv switch.",
        submit: async () => ({ value: true }) }));
      if (prefs) applyPrefs(p);
    }
    setBak({ rev: j.rev, sent: undefined, ticks: undefined });
    return { added, prefs };
  };
  const reloadSoon = () => setTimeout(() => { if (page === "itinerary") location.href = "index.html"; else location.reload(); }, 1500);
  // Saves the ticks and settings. Answers {st: "ok" | "pin" | "wait" | "taken" | "old" | "later" | "fail", added, prefs}; `prefs` = settings came in, so the page needs reloading.
  Stan.backup = (o) => inLine(() => backupNow(o));
  const backupNow = async ({ askPin = true, canAsk, more } = {}) => {
    const got = { added: 0, prefs: false }, nick = Stan.nick(), lost = kidsLost(); let asked = !askPin, merged = false;
    for (let i = 0; i < 5; i++) {
      const pass = allTicks(), prefs = myPrefs(), f = prints(pass, prefs), b = bakRec();
      setBak({ tried: [...(b.tried || []).filter((x) => x !== f.all), f.all].slice(-4) });      // kept first, in case the answer gets lost
      const { status, j } = await ask("/backup", { nick, pass, prefs, rev: lost && !merged ? "" : b.rev || "" }, "POST", 6000, more);      // ticks gone from this phone: never replace a backup with that
      if (Stan.nick() !== nick) return { st: "fail", ...got };
      if (status === 404) return { st: "old", ...got };
      if (status === 409) return { st: "taken", ...got };
      if (status !== 200) return { st: "fail", ...got };
      if (j.st === "ok") { setBak({ rev: j.rev, sent: f.all, ticks: f.ticks, at: Date.now(), tried: undefined }); dispatchEvent(new Event("stans-points")); return { st: "ok", ...got }; }
      if (j.st === "wait") return { st: "wait", ...got };
      if (j.st === "pin") { if (asked || !(await Stan.setPin())) return { st: "pin", ...got }; asked = true; continue; }
      if (j.st !== "merge") return { st: "fail", ...got };
      const own = prints(j.pass, j.prefs).all; merged = true;
      if (own === b.sent || (b.tried || []).includes(own)) {      // this phone's own last one
        const n = lost ? mergeTicks(j.pass) : 0; if (n < 0) return { st: "fail", ...got };
        got.added += n; setBak({ rev: j.rev }); continue;
      }
      const t = await takeBackup(j, canAsk); if (!t || t === "later") return { st: t || "fail", ...got };      // another phone saved last: put the two together, then send again
      got.added += t.added; got.prefs = got.prefs || t.prefs;
    }
    return { st: "fail", ...got };
  };
  Stan.backupText = (st) => ({ ok: "Ticks and settings backed up ✔", pin: "Ticks and settings not backed up: choose a PIN first (⚙️ button).", wait: "Your last backup is still settling in. Try again in a few minutes.",
    taken: "Another phone has this nickname now, so nothing was backed up.", old: "Ticks and settings can't be backed up yet: the results server needs an update first." }[st] || "Couldn't back up your ticks and settings. Check your signal and try again.");
  // Brings the backup to this phone. `say`: also speak up when there's nothing to bring. Reloads the page if settings came in.
  Stan.restoreBackup = (o) => inLine(() => restoreNow(o));
  const restoreNow = async ({ say = false } = {}) => {
    const nick = Stan.nick(); if (!nick) return;
    const { status, j } = await ask("/restore", { nick }), tell = (t) => { if (say) Stan.toast(t); };
    if (status === 404) return tell("The results server needs an update before it can do this.");
    if (status === 409) return tell("Another phone has this nickname now.");
    if (status !== 200) return Stan.toast("Couldn't get your backup. Try Get my backup in the Piste Passport (under Maps) later.");
    if (j.st === "wait") return Stan.toast("Your backup isn't ready yet. Try Get my backup in the Piste Passport (under Maps) in a few minutes.");
    if (j.st !== "ok") return tell("There's no backup for " + Stan.titleCase(nick) + " yet.");
    const t = await takeBackup(j); if (!t) return Stan.toast("Couldn't store your backup on this phone.");
    if (t.prefs) { Stan.toast("Your settings are back. Reloading…"); reloadSoon(); }
    else if (t.added) Stan.toast(`Your backup is back: ${t.added} ${t.added === 1 ? "tick" : "ticks"} added 📘`);
    else tell("This phone already has everything in your backup.");
  };

  // ---------- Profile picture ----------
  // `stans-pic` = {code, sent}: code = the picture (avatar.js), "" for just the first letter, missing if never chosen; sent = the nickname (lower case) the server has it under.
  // The server keeps it with the nickname, so a PIN brings it to a new phone and a change of nickname takes it along. It isn't in the backup.
  const PIC_KEY = "stans-pic";
  const picStore = () => { try { const o = JSON.parse(localStorage.getItem(PIC_KEY) || "null"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } };
  const setPic = (o) => { try { localStorage.setItem(PIC_KEY, JSON.stringify(o)); } catch (_) {} dispatchEvent(new Event("stans-pic")); };
  // What the server says it has. Taken over if nothing was chosen on this phone; missing from servers that don't know pictures.
  const heardPic = (nick, pic) => {
    const o = picStore(); if (typeof pic !== "string") return;
    if (o.code === undefined ? pic : o.code === pic) setPic({ code: pic, sent: nick.toLowerCase() });
  };
  let picJob = null, picOld = false;
  // Sends the picture if the server doesn't have it yet. Answers "ok", "old" (server without pictures) or "later".
  const sendPic = () => picJob || (picJob = (async () => {
    await 0;                                                                    // `picJob` must be set before the end below clears it
    try {
      for (let i = 0; i < 3; i++) {
        const { code, sent } = picStore(), nick = Stan.nick();
        if (code === undefined || !nick || sent === nick.toLowerCase()) return "ok";
        if (picOld) return "old";
        if (typeof Stan.nickId().pinned !== "boolean" || Stan.isOffline()) return "later";
        const { status, j } = await ask("/pic", { nick, pic: code });
        if (status === 404) { picOld = true; return "old"; }
        if (status !== 200) return "later";
        if (picStore().code === code) { setPic({ code, sent: nick.toLowerCase() }); return "ok"; }
        await new Promise((f) => setTimeout(f, 1200));      // changed meanwhile: send the newer one (the server takes one write a second)
      }
      return "later";
    } finally { picJob = null; }
  })());
  let picLib = null;
  const picReady = () => (window.StanPic ? Promise.resolve(true) : picLib || (picLib = new Promise((res) => {
    const s = document.createElement("script"); s.src = "avatar.js"; s.onload = () => { res(true); dispatchEvent(new Event("stans-pic")); }; s.onerror = () => { picLib = null; res(false); }; document.head.append(s);
  })));
  // The picture to show beside a nickname, as ready HTML. `code` is what the server said, `me` = this phone's own, which may be newer. Decoration only: the name is always beside it.
  Stan.picHtml = (nick, code, me) => {
    if (!window.StanPic) return "";
    const own = me ? picStore().code : undefined, pic = own === undefined ? code : own;
    return pic ? StanPic.svg(pic) : String(nick).toLowerCase() === "stan" ? '<img class="pic" src="stan.svg" alt="">' : StanPic.letter(nick);
  };
  // The same in a list, as a button that shows it larger (a tap, because phones have no hover)
  Stan.picSee = (nick, code, me) => { const pic = Stan.picHtml(nick, code, me), n = Stan.esc(Stan.titleCase(nick)); return pic && `<button class="pic-see" type="button" data-n="${n}" aria-haspopup="dialog" aria-label="${n}: show picture larger">${pic}</button>`; };
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".pic-see"); if (!b || $("#picSee")) return;
    Stan.buzz(8);
    const ov = document.createElement("div"); ov.id = "picSee"; ov.className = "modal-backdrop open"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "picSeeT");
    ov.innerHTML = `<div class="modal pic-show">${b.innerHTML}<h2 id="picSeeT">${Stan.esc(b.dataset.n)}</h2><button class="btn btn-block" type="button">Close</button></div>`;
    const onKey = (k) => { if (k.key === "Escape") { k.stopPropagation(); shut(); } else if (k.key === "Tab") { k.preventDefault(); ov.querySelector(".btn").focus(); } };
    const shut = () => { removeEventListener("keydown", onKey, true); ov.remove(); if (b.isConnected) b.focus({ preventScroll: true }); };
    addEventListener("keydown", onKey, true); ov.addEventListener("click", shut);      // a tap anywhere closes it
    document.body.append(ov); ov.querySelector(".btn").focus({ preventScroll: true });
  });
  Stan.changePic = async () => {
    if (!Stan.nick()) return;
    if (!(await picReady())) { Stan.toast("Couldn't load the pictures. Check your signal and try again."); return; }
    const old = picStore(), code = await StanPic.pick({ code: old.code, nick: Stan.nick() }); if (code === null || code === old.code) return;
    setPic({ code });
    const st = await sendPic();
    Stan.toast(st === "ok" ? "Picture saved ✔" : st === "old" ? "Saved on this phone. Others see it once the results server is updated." : "Saved on this phone. It's sent when there's a signal.");
  };
  // Fun > Profile picture: also makes sense without a nickname, while waiting to be let in and after Delete my account
  Stan.openPic = async () => {
    const g = goneNick(), a = Stan.nickId().ask;
    if (!Stan.nick()) {
      if (a) { await askBox({ id: "picWait", title: "Not just yet", no: "OK", note: `You can make a picture as soon as ${Stan.titleCase(a.nick)} has been let in.` }); return; }
      if (g) { if (!(await Stan.comeBack(g))) return; }
      else if (!(await Stan.chooseNick({ title: "First, a nickname", note: "Your picture goes with your nickname in Results.", yes: "Save nickname" }))) return;
    }
    await Stan.changePic();
  };
  // "Log in" = having a nickname. The usual nickname box, which also moves an existing nickname here with its PIN. Not a second request while they wait to be let in, and a deleted
  // account is offered back first. `why` = a sentence in front, from whatever needs it (the games). Answers true when there is a nickname.
  Stan.logIn = async (why = "") => {
    const g = goneNick(), a = Stan.nickId().ask, pre = why ? why + " " : ""; if (Stan.nick()) return true;
    if (a) { await askBox({ id: "logWait", title: "Not just yet", no: "OK", note: `${pre}You can play again as soon as ${Stan.titleCase(a.nick)} has been let in.` }); return !!Stan.nick(); }
    if (g) return !!(await Stan.comeBack(g));
    const n = await Stan.chooseNick({ title: "Log in", note: pre + "Type your nickname. If you use it on another phone, its PIN moves it here. New here? Pick any nickname you like.", yes: "Continue" });
    if (n) Stan.toast(("Hello, " + Stan.titleCase(n) + "! 🎿 " + Stan.movedText()).trim());
    return !!n;
  };
  setTimeout(() => sendPic(), 4000);
  addEventListener("stans-nick", () => setTimeout(() => sendPic(), 1500)); addEventListener("stans-net", () => setTimeout(() => sendPic(), 3000));

  // The whole conversation: ask, reserve, sort out a taken name, then ask for a PIN. Stores the result and answers the nickname, or null if nothing changed.
  const LONG = "Stan's server only takes nicknames of up to 16 characters until it has been updated. Pick a shorter one for now.";
  Stan.chooseNick = async (opts = {}) => {
    let o = opts;
    for (;;) {
      const a = await askBox({ id: "nickAsk", label: "Nickname", title: "What should I call you?", yes: "Save nickname", no: "Cancel", ...o,
        fine: 'Please don\'t use your real name. Stan\'s server keeps your nickname. Stan, the person who runs this app, is emailed it (with your ski region if you\'re new) and may need to let you in. <b>Everyone using Ski with Stan can see your Fun points and your best game scores of the day.</b> Turn that off with the ⚙️ button. <a href="about.html#s-privacy">Privacy</a>',
        submit: async (v) => {
          if (!NICK_OK.test(v)) return { err: "Use 2 to 24 letters, numbers, spaces, _ or -." };
          const r = await reserveNick(v);
          return r.st === "long" ? { err: LONG } : { value: { nick: v, r } };
        } });
      if (!a) return null;
      if (a.r.st === "wait") { await nowWaiting(a.nick); return null; }
      if (a.r.st === "no") return turnedAway(a.nick);
      if (a.r.st === "gone") { if (await Stan.comeBack({ nick: a.nick, ...a.r })) return Stan.nick(); o = { ...opts, title: "Pick another nickname", note: "What else could I call you?", value: "" }; continue; }
      if (a.r.st === "held") { o = { ...opts, title: "Pick another nickname", note: "\u201C" + Stan.titleCase(a.nick) + "\u201D isn't available. What else could I call you?", value: "" }; continue; }
      let r = a.r.st === "taken" ? await Stan.claimNick(a.nick, a.r.pin, a.r.until) : a.r;
      if (r !== "other") {
        if (a.r.st === "taken") r = await claimed(a.nick, r); else keepNick(a.nick, r);
        if (r.pin === false) await Stan.setPin();
        else if (a.r.st === "taken" && opts.restore !== false) await Stan.restoreBackup();      // moved here with its PIN
        return a.nick;
      }
      o = { ...opts, title: "Pick another nickname", note: "\u201C" + Stan.titleCase(a.nick) + "\u201D is taken. What else could I call you?", value: "" };
    }
  };
  Stan.changeNick = async () => {
    const old = Stan.nick(), n = await Stan.chooseNick(!old ? {} : { title: "Change nickname", value: old,
      note: "Your results, picture, game scores, PIN and backup move with you. " + (Stan.isAdmin() ? "The nickname Stan stays reserved for this phone: change back whenever you need the Admin tab." : `\u201C${Stan.titleCase(old)}\u201D is then free for anyone to use.`) });
    return n && n !== old ? n : null;
  };
  // ---------- Deleting the account: inactive for 30 days, then erased by the server (v204) ----------
  // `stans-nick-gone` = {nick, until, pin}: the account this phone deleted, while it can still come back. `pin`: it has its own PIN, so another phone can bring it back too.
  // The phone's code (`token`) stays in the nickname record, because it is what proves the account is theirs. Ticks, points and settings on the phone stay as they are.
  const GONE_KEY = "stans-nick-gone";
  const dayText = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  const goneNick = () => {
    let g = null; try { g = JSON.parse(localStorage.getItem(GONE_KEY) || "null"); } catch (_) {}
    if (g && g.nick && g.until > Date.now()) return g;
    if (g) try { localStorage.removeItem(GONE_KEY); } catch (_) {}
    return null;
  };
  const eachGame = (f) => { for (const k of Object.keys(localStorage).filter((x) => x === "stans-slalom" || x.startsWith("stans-game-")))
    try { const s = JSON.parse(localStorage.getItem(k) || "null"); if (s) { f(s); localStorage.setItem(k, JSON.stringify(s)); } } catch (_) {} };
  // Forgets the nickname on this phone. `until` is missing if the server had nothing to keep, or erased it at once (servers before v204).
  const forgetNick = (until, pin) => {
    const { nick, token } = Stan.nickId();
    stopVisit(); try { sessionStorage.removeItem("stans-pin-later"); } catch (_) {}      // don't ask for a new nickname straight away
    try { localStorage.removeItem(PIC_KEY); if (until && nick) localStorage.setItem(GONE_KEY, JSON.stringify({ nick, until, pin: !!pin })); else if (nick) localStorage.removeItem(BACKUP_KEY); localStorage.removeItem("stans-costs"); } catch (_) {}
    forgetSaved(); dropReceipts();
    eachGame((s) => { delete s.as; Object.values(s.days || {}).forEach((d) => { delete d.sent; d.local = true; }); });      // game scores stay here, but aren't sent again by themselves
    Stan.setNickId((until && nick) || goneNick() ? { token } : {});
  };
  // The server says this phone's nickname is deleted, though the phone didn't know: the answer to the deletion had got lost.
  Stan.nowGone = (until, pin) => { forgetNick(until, pin); Stan.toast("Your account is deleted. You can bring it back under ⚙️ > Profile."); };
  Stan.deleteAccount = async () => {
    const asked = !Stan.nick() && Stan.nickId().ask, nick = Stan.nick() || (asked && asked.nick) || ""; if (!nick) return false;
    const who = `\u201C${Stan.titleCase(nick)}\u201D`; let rest = 0, pin = false;
    if (!asked) {      // Can the server keep it for 30 days? An older one erases at once, and then the box must say so.
      const { status, j } = await ask("/reserve", { nick, find: true }, "POST", 15000);
      if (Stan.nick() !== nick) return false;
      if (status !== 200 && status !== 404 && status !== 409) { Stan.toast("Couldn't reach the server, so nothing was deleted. Check your signal and try again."); return false; }
      rest = Number(j.rest) || 0; pin = Stan.nickId().pinned === true;
    }
    const last = dayText(Date.now() + rest * 864e5);
    const gone = await askBox({ id: "accDel", danger: true, title: asked ? "Cancel your request?" : "Delete your account?", yes: asked ? "Yes, cancel it" : "Yes, delete my account", no: "Keep it",
      note: asked ? `This takes your request for ${who} off the server.`
        : rest ? `${who} disappears from Results and the games straight away. You can change your mind until ${last} and find everything as it was. After that your nickname, PIN, picture, results, game scores and backup are erased for good.`
        : `This deletes ${who}, its PIN and picture, all its saved results in every region, the backup of your ticks and settings, and your game scores from the server. Anything saved under earlier nicknames from this phone goes too. It can't be undone.`,
      fine: asked ? "" : rest ? (pin ? "<b>To come back:</b> tap the ⚙️ button, then Profile, on this phone. On another phone, enter your nickname and PIN." : "<b>You have no PIN</b>, so only this phone can bring your account back. To be able to use another phone, keep it for now and choose a PIN first.")
          + "<br><br>Nobody else can take your nickname in that time. Earlier nicknames from this phone are deleted with it. Costs you added to a shared trip stay there for the others. Your ticks, points and settings stay on this phone, and your points are shared again if you pick a new nickname. Stan, the person who runs this app, is emailed when an account is deleted."
        : "Your ticks, points and settings stay on this phone, but there will be no copy to bring back if you lose it. To clear your ticks and points as well, use Clear saved data afterwards. Stan, the person who runs this app, is emailed when an account is deleted.",
      submit: async () => {
        const { status, j } = await ask("/me", { nick }, "DELETE", 15000);
        if (status === 200 && j.ok) return { value: { until: j.until } };
        return { err: status === 409 ? "Another phone has this nickname now, so it can only be deleted there." : "Couldn't confirm that it's deleted. Check your signal and try again." };
      } });
    if (!gone) return false;
    forgetNick(asked ? 0 : gone.until, pin);
    Stan.toast(asked ? "Your request has been cancelled" : gone.until ? `Account deleted. You can come back until ${dayText(gone.until)}` : "Your account has been deleted");
    return true;
  };
  // Brings back an account this phone deleted: `g` = {nick, until, pin}. Answers true when it is back.
  Stan.comeBack = async (g) => {
    const who = `\u201C${Stan.titleCase(g.nick)}\u201D`;
    const r = await askBox({ id: "accBack", title: "Welcome back?", yes: "Yes, bring it back", no: "Not now",
      note: `Shall I bring back ${who}? Your results, game scores, picture, PIN and backup return as they were.`, fine: `Otherwise everything is erased on ${dayText(g.until)}.`,
      submit: async () => {
        const { status, j } = await ask("/reserve", { nick: g.nick, back: true }, "POST", 15000);
        if (status === 200) return { value: { st: "ok", saved: !!j.saved, pin: j.pin, pic: j.pic, ...Stan.settled(j), moved: j.moved } };
        if (status === 410) return { value: { st: "erased" } };
        if (status === 409 && j.error === "taken") return { value: { st: "moved" } };
        return { err: "Couldn't bring it back just now. Check your signal and try again." };
      } });
    if (!r) return false;
    try { localStorage.removeItem(GONE_KEY); } catch (_) {}
    if (r.st !== "ok") { dispatchEvent(new Event("stans-nick")); Stan.toast(r.st === "erased" ? "Sorry, that account has already been erased." : "That account is in use on another phone. Enter its nickname and PIN to move it here."); return false; }
    eachGame((s) => Object.values(s.days || {}).forEach((d) => { delete d.local; }));      // sent again: the server keeps the best of each day
    const now = await claimed(g.nick, r);
    Stan.buzz(15); Stan.toast(`Welcome back, ${Stan.titleCase(g.nick)}! 🎿`);
    if (now.pin === false) await Stan.setPin();
    return true;
  };
  // "Share my scores" under the ⚙️ button, for game scores and Fun points (v209; "Share my game scores" before, and whoever had that off stays off for both). Shared unless this is off (Marcus's decision, v176). `stans-share-scores`: "0" = off, "1" = turned on by hand, missing = on,
  // except for games that were stopped one by one in an older version (`share: false` in the game's own store). Never turn it back on by itself. It isn't in the backup.
  const SHARE_KEY = "stans-share-scores", scoreKey = (g) => (g.id === "slalom" ? "stans-slalom" : "stans-game-" + g.id);
  const scoreStore = (k) => { try { const o = JSON.parse(localStorage.getItem(k) || "null"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } };
  const shareMode = () => { try { return localStorage.getItem(SHARE_KEY) || ""; } catch (_) { return ""; } };
  Stan.scoreShare = {
    of: (store) => shareMode() === "1" || (shareMode() !== "0" && store.share !== false),
    stopped: () => Stan.GAMES.filter((g) => !Stan.scoreShare.of(scoreStore(scoreKey(g)))),
    // The switch as it stands on the screen. The Fun points follow it.
    on: () => shareMode() === "1" || (shareMode() !== "0" && Stan.scoreShare.stopped().length < Stan.GAMES.length),
    set: (on) => { try { localStorage.setItem(SHARE_KEY, on ? "1" : "0"); } catch (_) {} if (on && Stan.nickId().off) Stan.setNickId({ ...Stan.nickId(), off: undefined }); dispatchEvent(new Event("stans-share")); }
  };
  // Game scores that are still only on this phone (played without a signal) are sent when Stan is opened on any page. On the Fun page scores.js does this itself.
  // Waits until the server knows the nickname, so a new one is registered only once.
  let sending = false;
  const sendScores = async () => {
    const nick = Stan.nick();
    if (page === "kids" || sending || document.hidden || !navigator.onLine || !nick || typeof Stan.nickId().pinned !== "boolean") return;
    sending = true; let sent = 0;
    try {
      for (const g of Stan.GAMES) {
        const k = scoreKey(g), o = scoreStore(k), moved = o.as && o.as.toLowerCase() !== nick.toLowerCase();
        const wait = Object.entries(o.days || {}).filter(([, x]) => x && x.t !== undefined && !x.sent && !x.local);
        if (!Stan.scoreShare.of(o) || (!wait.length && !moved)) continue;
        const slalom = g.id === "slalom";
        const r = await ask(slalom ? "/slalom" : "/scores", { nick, game: g.id, [slalom ? "times" : "scores"]: Object.fromEntries(wait.map(([d, x]) => [d, [x.t, x.m]])), was: moved ? o.as : "" });
        if (Stan.nick() !== nick || r.status === 0 || r.status === 409 || r.status === 403) break;      // changed meanwhile, no answer, or the nickname isn't this phone's: later, or on Fun, which explains it
        if (r.status !== 200 || !r.j.ok) continue;
        const now = scoreStore(k);      // read again: a game may have been played in another window meanwhile
        now.as = nick; for (const [d, x] of wait) if (now.days && now.days[d] && now.days[d].t === x.t) { now.days[d].sent = true; sent++; }
        try { localStorage.setItem(k, JSON.stringify(now)); } catch (_) {}
      }
    } finally { sending = false; }
    if (sent) Stan.toast(sent === 1 ? "Your game score has been sent ✔" : "Your game scores have been sent ✔");
  };
  addEventListener("load", () => setTimeout(sendScores, 2500));
  addEventListener("online", () => setTimeout(sendScores, 2500));
  ["stans-nick", "stans-share"].forEach((ev) => addEventListener(ev, () => setTimeout(sendScores, 500)));
  addEventListener("stans-net", () => { if (!Stan.isOffline()) setTimeout(sendScores, 2500); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sendScores(); });
  // ---------- Points and backup save themselves (v209, Marcus's decision) ----------
  // Works from what the phone has stored, so any page can send what was ticked without a signal. Nothing is sent without a nickname the server has confirmed (`pinned`),
  // so not while somebody waits to be let in or has deleted their account. Points need "Share my scores" on; the private backup needs an own PIN and doesn't depend on the switch.
  // `stans-results` = {as, area: {id: {p, c, n, s, t, fp, fc}}, b: {id: badges}, told}: what the server has for the nickname `as`: points, Carv score, pistes, streak, when sent.
  // fp, fc = points and Carv score the server had before this phone sent any. Until this phone gets past them it sends no lower ones: it may be a new or emptied phone.
  // Every save is a write on Cloudflare's free plan (1,000 a day for everybody), so only real changes go, grouped.
  const RES_KEY = "stans-results", GAP = 60000, TICK_GAP = 180000, PREF_GAP = 3 * 3600000, BOXES = ".modal-backdrop.open, #welcome, #mapNote, .ny, .sl, .game-full";
  // Points, Carv score, pistes and streak in one region, from the ticks alone. Carv ticks (ids starting "c-") are a score of their own.
  Stan.tally = (S, id) => {
    const days = S.days || {}, on = new Set(), pistes = Object.keys((S.passport || {})[id] || {}).length; let points = pistes * 5, carv = 0, streak = 0;
    for (const k of Object.keys(days)) {
      const [a, date] = k.split("|"); if (a !== id) continue;
      for (const [c, v] of Object.entries((days[k] || {}).done || {})) { if (c.startsWith("c-")) carv += v; else points += v; on.add(date); }
    }
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: ResortData.get(id).tz || "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const back = (d) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
    for (let d = on.has(today) ? today : back(today); on.has(d) && streak < 400; d = back(d)) streak++;      // today not done yet doesn't break yesterday's streak
    return { points, carv, pistes, streak };
  };
  const resRec = () => {
    let o = null; try { o = JSON.parse(getLS(RES_KEY) || "null"); } catch (_) {}
    o = o && typeof o === "object" ? o : {}; const as = Stan.nick().toLowerCase();
    return { as, area: o.as === as && o.area ? o.area : {}, b: o.b || {}, told: o.told };
  };
  const setRes = (f) => { const o = resRec(); f(o); try { localStorage.setItem(RES_KEY, JSON.stringify(o)); } catch (_) {} };
  // The nickname has changed hands or is gone: what this phone knew about the server no longer counts. `rev` stays, for coming back.
  function forgetSaved() { setRes((o) => { o.area = {}; }); if (getLS(BACKUP_KEY)) setBak({ sent: undefined, ticks: undefined, at: undefined, tried: undefined }); }
  const known = () => !!Stan.nick() && typeof Stan.nickId().pinned === "boolean";
  const held = (t, s) => !!s && s.fp !== undefined && t.points < s.fp;
  const isDue = (t, s) => (!s ? t.points > 0 || t.carv > 0 : !held(t, s) && (t.points !== s.p || Math.max(t.carv, s.fc || 0) !== s.c || t.pistes !== s.n || t.streak !== s.s));
  // Every region whose results the server hasn't got as they are now
  const dueAreas = () => {
    if (!known() || !Stan.scoreShare.on() || Stan.nickId().off || kidsLost()) return [];
    const S = kidsData(), o = resRec(); return ResortData.ORDER.map((id) => ({ id, t: Stan.tally(S, id), s: o.area[id] })).filter((x) => isDue(x.t, x.s));
  };
  const dueBackup = (now) => {      // how long until the backup is due (ms), or -1 if the server has it all
    if (!known() || Stan.nickId().pinned !== true) return -1;
    const b = bakRec(), f = prints(allTicks(), myPrefs()); if (f.all === b.sent) return -1;
    return Math.max(0, (b.at || 0) + (f.ticks !== b.ticks ? (now ? 0 : TICK_GAP) : PREF_GAP) - Date.now());
  };
  let saveT = 0, autoOn = false, lastPts = 0, pause = 120000, trouble = "";      // trouble: "" | "off" (no answer) | "taken" (another phone has the nickname)
  Stan.saveSoon = (ms = 8000) => { clearTimeout(saveT); saveT = setTimeout(autoSave, ms); };
  const canAsk = () => !document.hidden && !["map", "about"].includes(page) && !$(BOXES);
  // Answers "" when done, otherwise what stopped it
  const sendPoints = async (nick, more) => {
    let due = dueAreas(); if (!due.length) return "";
    if (due.some((x) => !x.s)) {      // first time under this nickname: look at what is there already
      const r = await ask("/results"); if (r.status !== 200 || !Array.isArray(r.j.rows)) return "off";
      if (Stan.nick() !== nick) return "";
      setRes((o) => due.filter((x) => !x.s).forEach(({ id, t }) => {
        const w = r.j.rows.find((q) => sameNick(q.nick, nick) && q.area === id); if (!w) return;
        const c = +w.carv || 0; o.area[id] = w.points === t.points ? { p: w.points, c, n: w.pistes, s: w.streak, t: Date.now(), ...(t.carv < c ? { fc: c } : {}) } : { fp: w.points, fc: c };
      }));
      due = dueAreas();
    }
    let n = 0;
    for (const { id, t, s } of due) {
      if (n) await new Promise((f) => setTimeout(f, 1500));      // the server takes one write a second
      const c = Math.max(t.carv, (s && s.fc) || 0);
      const { status, j } = await ask("/save", { nick, area: id, points: t.points, carv: c, pistes: t.pistes, badges: resRec().b[id] || 0, streak: t.streak }, "POST", 6000, more);
      if (Stan.nick() !== nick) return "";
      if (status === 400 && j.error === "area") continue;      // a server that doesn't know this region yet
      if (status === 403 && j.error === "vetting") { if (page === "kids" && canAsk()) Stan.vetNick(); return "off"; }
      if (status !== 200) return status === 409 ? "taken" : "off";
      n++; lastPts = Date.now();
      setRes((o) => { o.area[id] = { p: t.points, c, n: t.pistes, s: t.streak, t: Date.now(), ...(t.carv < c ? { fc: c } : {}) }; });
      const me = Stan.nickId(); if (me.saved === false || (typeof j.pin === "boolean" && j.pin !== me.pinned)) Stan.setNickId({ ...me, saved: true, pinned: j.pin });
    }
    if (n && !resRec().told && !document.hidden && !$(BOXES)) { setRes((o) => { o.told = 1; }); Stan.toast("Your Fun points now show in Results. You can turn that off under ⚙️ > Profile."); }
    return "";
  };
  // `leaving`: the app is going to the background, so don't wait any longer
  async function autoSave(leaving) {
    const nick = Stan.nick(), more = leaving === true ? { keepalive: true } : {}; clearTimeout(saveT);
    if (autoOn || !known() || wasNicks(nick).length || settlingNick || (document.hidden && leaving !== true)) return;
    const pts = () => dueAreas().length > 0, wait = dueBackup(leaving === true);
    if (!pts() && wait < 0) { if (trouble === "off") trouble = ""; dispatchEvent(new Event("stans-points")); return; }
    if (!navigator.onLine || Stan.isOffline()) { dispatchEvent(new Event("stans-points")); return; }
    autoOn = true; let r = null, next = 0;
    try {
      await inLine(async () => {
        if (Stan.nick() !== nick) return;
        // The backup first: it brings in ticks this phone doesn't have, and then the points are right
        if (wait === 0) {
          const first = !bakRec().rev; r = await backupNow({ askPin: false, canAsk, more: JSON.stringify(allTicks()).length < 50000 ? more : {} });
          if (r.st === "ok" && first && pts()) await new Promise((f) => setTimeout(f, 2500));      // after the first one the server writes the nickname's record a second time
          if (Stan.nick() !== nick) return;
        }
        const early = lastPts + GAP - Date.now(); if (pts() && early > 0 && leaving !== true) { next = early; return; }
        trouble = r && r.st === "taken" ? "taken" : await sendPoints(nick, more);
        if (!trouble && r && ["fail", "wait", "later"].includes(r.st)) next = pause;
      });
    } catch (_) { trouble = "off"; } finally { autoOn = false; }
    if (r && r.added) Stan.toast(`Your backup is back: ${r.added} ${r.added === 1 ? "tick" : "ticks"} added 📘`);
    if (r && r.prefs) { reloadSoon(); return; }
    if (trouble === "off" || next === pause) { next = pause; pause = Math.min(pause * 2, 1800000); } else pause = 120000;
    if (!next && trouble !== "taken") { const w = dueBackup(); if (pts()) next = GAP; else if (w > 0 && w <= TICK_GAP) next = w; }      // ticked meanwhile
    if (next) Stan.saveSoon(Math.max(next, 1000));
    dispatchEvent(new Event("stans-points"));
  }
  // For the Fun page. The badge count needs the list of pistes, which only that page reads.
  Stan.badgeCount = (id, n) => { if (resRec().b[id] !== n) setRes((o) => { o.b[id] = n; }); };
  // Someone reset a section on purpose, so lower points are right
  Stan.pointsReset = (id, chal) => setRes((o) => { const s = o.area[id]; if (s) { delete s.fp; if (chal) delete s.fc; } });
  // This phone's own rows as they are now, for Results; `rows` = the server's, read at the time `at`. A row the server lost or has wrong some minutes after it was sent is sent again.
  Stan.myResults = (rows, at) => {
    if (!known() || !Stan.scoreShare.on() || Stan.nickId().off || trouble === "taken" || kidsLost()) return [];
    const S = kidsData(), o = resRec(), out = []; let again = false;
    for (const id of ResortData.ORDER) {
      const t = Stan.tally(S, id), s = o.area[id], w = rows.find((q) => sameNick(q.nick, o.as) && q.area === id);
      if (s && s.p !== undefined && at - s.t > 180000 && (w ? w.points !== s.p || (+w.carv || 0) !== s.c : s.p > 0 && rows.length < 500)) { setRes((x) => { delete x.area[id].p; }); again = true; }
      if (held(t, s) || (!s && w) || (!s && !t.points && !t.carv)) continue;
      out.push({ nick: Stan.nick(), area: id, points: t.points, carv: Math.max(t.carv, (s && s.fc) || 0), pistes: t.pistes, streak: t.streak });
    }
    if (again) Stan.saveSoon(1000);
    return out;
  };
  // One line for the Fun page: where the points and the backup are
  Stan.pointsNote = () => {
    const id = Stan.nickId(), who = Stan.nickShown(), own = "Your points are only on this phone";
    if (!who) return id.ask ? `${own} until your nickname has been let in.` : `${own}. Add a nickname with the ⚙️ button to be in Results.`;
    if (trouble === "taken") return `Another phone has your nickname now, so your points stay on this phone. Tap the ⚙️ button, then Profile, to change your nickname or move it back here.`;
    const due = dueAreas().length > 0, h = resRec().area[area.id], low = h && !kidsLost() && held(Stan.tally(kidsData(), area.id), h), wait = Stan.isOffline() || trouble === "off";
    const pts = id.off ? `${own}, because you removed your results. To share them, turn "Share my scores" off and on under ⚙️ > Profile.`
      : !Stan.scoreShare.on() ? `${own}: "Share my scores" is off under ⚙️ > Profile.`
      : !known() || (due && wait) ? "Your points are sent to Results by themselves when there's a signal."
      : low ? `Results keeps your ${h.fp} points from before until you pass them.`
      : due ? `Updating your points in Results as ${who}…` : `Your points show in Results as ${who}. Turn this off under ⚙️ > Profile.`;
    const bak = id.pinned === false ? " Choose a PIN there to keep a private backup too." : id.pinned === true && bakRec().sent && dueBackup() < 0 ? " Private backup up to date ✔" : "";
    return pts + bak;
  };
  Stan.lastBackup = () => bakRec().at || 0;
  addEventListener("load", () => Stan.saveSoon(5000));
  addEventListener("online", () => Stan.saveSoon(4000));
  addEventListener("stans-net", () => { if (!Stan.isOffline()) Stan.saveSoon(4000); dispatchEvent(new Event("stans-points")); });
  addEventListener("stans-kids", () => Stan.saveSoon());
  ["stans-nick", "stans-share"].forEach((ev) => addEventListener(ev, () => { trouble = ""; Stan.saveSoon(4000); }));
  document.addEventListener("visibilitychange", () => { if (document.hidden) autoSave(true); else Stan.saveSoon(2000); });
  // Once per visit: reserve a nickname that couldn't be reserved when it was chosen, and ask for a PIN if it has none.
  let reserving = false;
  const reserveLater = async () => {
    const id = Stan.nickId(), nick = Stan.nick(), boxes = "#nickAsk, #pinAsk, #pinClaim, #mapNote, .ny, .sl, .game-full, .modal-backdrop.open", stop = (k) => { try { sessionStorage.setItem(k, "1"); } catch (_) {} };
    if (reserving || !nick || id.pinned === true || id.off || page === "about" || pinLater() || $(boxes)) return;
    try { if (sessionStorage.getItem("stans-nick-later") === "1") return; } catch (_) {}
    reserving = true;
    try {
      let r = await reserveNick(nick), moved = false;
      if (Stan.nick() !== nick || $(boxes)) return;      // something else happened meanwhile
      if (r.st === "taken") {
        r = await Stan.claimNick(nick, r.pin, r.until);
        if (r === "other") { if (!(await Stan.chooseNick({ title: "Pick another nickname", note: "What else could I call you?", no: "Not now" }))) stop("stans-nick-later"); return; }
        moved = true;
      }
      if (r.st === "wait") { await nowWaiting(nick); return; }
      if (r.st === "no") { await turnedAway(nick); return; }
      if (r.st === "held") { if (!(await Stan.chooseNick({ title: "Pick another nickname", note: "\u201C" + Stan.titleCase(nick) + "\u201D isn't available. What else could I call you?", no: "Not now" }))) stop("stans-nick-later"); return; }
      if (r.st === "long") { if (!(await Stan.chooseNick({ title: "Pick a shorter nickname", note: LONG, value: nick, no: "Not now" }))) stop("stans-nick-later"); return; }      // chosen without a signal
      if (r.st !== "ok") return;
      if (moved) r = await claimed(nick, r); else keepNick(nick, r);
      if (!moved && r.moved && r.moved.length) Stan.toast(`Everything from ${andList(r.moved.map(Stan.titleCase))} is now under ${Stan.titleCase(nick)} \u2714`);
      if (r.pin === false) await Stan.setPin(); else if (moved) await Stan.restoreBackup(); else if (r.pin === undefined) stop("stans-nick-later");      // a server that doesn't know PINs: enough for this visit
    } finally { reserving = false; }
  };
  // For costs.html: the server says this nickname belongs to another phone now. Moves it back with its PIN, or lets them pick another. Every change fires `stans-nick`.
  Stan.regainNick = async () => {
    if (reserving) return; reserving = true;
    try {
      const nick = Stan.nick(), r = await reserveNick(nick); if (!nick || Stan.nick() !== nick) return;
      if (r.st === "ok") { keepNick(nick, r); return; }
      if (r.st === "wait") { await nowWaiting(nick); return; }
      if (r.st === "no") { await turnedAway(nick); return; }
      if (r.st === "later") { Stan.toast("No answer from Stan's server. Try again in a minute."); return; }
      const c = r.st === "taken" ? await Stan.claimNick(nick, r.pin, r.until) : "other";
      if (c === "other") { await Stan.chooseNick({ title: "Pick another nickname", note: "What should I call you on this phone?", no: "Not now" }); return; }
      await claimed(nick, c); if (Stan.nickId().pinned === true) await Stan.restoreBackup();
    } finally { reserving = false; }
  };
  Stan.checkPin = () => { if (!pinLater()) return Stan.setPin(); };
  addEventListener("online", () => setTimeout(async () => { await reserveLater(); settleNick(); checkAsk(); }, 1500));
  // The opening question. "Not now" is remembered for this visit only. Not asked on About (it holds the privacy notes) or the plan editor.
  const greetNewcomer = async () => {
    if (Stan.nick()) { await reserveLater(); settleNick(); return; }
    if (Stan.nickId().ask) { checkAsk(); return; }
    if (goneNick()) return;              // they deleted their account: Profile has the way back, so no question about a nickname
    if (meetLink) return;                // someone sent them a meeting place: that comes first, and the question waits for the next page
    try { if (page === "about" || /plan-edit/.test(location.pathname) || sessionStorage.getItem("stans-nick-later") === "1") return; } catch (_) { return; }
    const n = await Stan.chooseNick({ note: "Hi, I'm Stan! Pick a nickname and I'll use it in my tips.", yes: "That's me", no: "Not now" });
    if (n) { Stan.buzz(15); if (!$(".toast.show")) Stan.toast("Nice to meet you, " + Stan.titleCase(n) + "! 🎿"); }
    else { try { sessionStorage.setItem("stans-nick-later", "1"); } catch (_) {} }
  };

  // ---------- Links to a section ----------
  // Link = this page + #s-<header text>, e.g. snow.html#s-7-day-forecast. Opening such a link scrolls to that header. Nothing on
  // screen makes these links any more (the icons went in v217), but people have shared them, so they must keep working
  // (retrying while the page is still filling in). The "s-" prefix keeps it clear of the hidden deep-link names above.
  const HDR = "main.app h2, main.app h3, main.app .card-title:not(:has(h2, h3)), main.app .tile-name, main.app .card > b:first-child, main.app [data-hdr]";
  const hdrSlug = (t) => String(t).trim().split(/\n/)[0].toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "section";
  const hdrList = () => [...document.querySelectorAll(HDR)].filter((e) => e.textContent.trim());
  const anchorOf = (el) => { const base = hdrSlug(el.textContent), same = hdrList().filter((e) => hdrSlug(e.textContent) === base), n = same.indexOf(el); return "s-" + base + (n > 0 ? "-" + (n + 1) : ""); };
  {
    let anchorRun = 0;
    const jumpAnchor = () => {
      let rawHash = ""; try { rawHash = decodeURIComponent(location.hash.slice(1)); } catch (_) {}
      const m = /^(s-[\p{L}\p{N}-]+)$/iu.exec(rawHash); if (!m) return;
      const me = ++anchorRun; let tries = 0, touched = false;
      ["wheel", "touchstart", "keydown"].forEach((ev) => addEventListener(ev, () => { touched = true; }, { once: true, passive: true }));
      const go = (first) => {
        if (me !== anchorRun) return;
        const want = m[1].toLowerCase(), can = (x) => x.getClientRects().length || (Stan.reveal && x.closest(".tile[hidden]"));
        const at = (id) => hdrList().find((x) => can(x) && anchorOf(x) === id);
        const el = at(want) || (page === "home" && /^s-stan-s-recommendations/.test(want) && at("s-stan-s-recommendations")) || (page === "snow" && at(want === "s-best-resort-for-the-weather" ? "s-best-for-weather-and-snow" : want.replace(/-2$/, "")));      // links copied from the Snow page before v187 can end in -2; before v218 the badge ("Tomorrow") was part of the link to Stan's recommendations
        if (!el) { if (++tries < 40) setTimeout(() => go(first), 200); return; }
        if (touched) return;
        if (Stan.reveal) Stan.reveal(el);
        el.style.scrollMarginTop = "76px"; el.scrollIntoView({ block: "start" });
        if (first) { el.classList.add("deeplink-hit"); setTimeout(() => el.classList.remove("deeplink-hit"), 2400); setTimeout(() => go(false), 1300); }
      };
      go(true);
    };
    jumpAnchor(); addEventListener("hashchange", jumpAnchor);
  }

  // ---------- Theme: Auto (sunrise/sunset at your resort) / Light / Dark. theme.js sets the first value in <head>. ----------
  const THEME_COLOR = { dark: "#071426", light: "#a9dcff" };
  const THEME_MODES = ["auto", "light", "dark"];
  const THEME_LABEL = { auto: "Auto", light: "Day", dark: "Night" };      // Auto follows sunrise and sunset
  function applyTheme() {
    const mode = StanTheme.mode(), t = StanTheme.resolve(mode);
    root.dataset.theme = t;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = THEME_COLOR[t];
    const btn = $("#themeBtn");
    if (btn) {
      btn.querySelector(".ic").textContent = t === "dark" ? "🌙" : "☀️";
      btn.querySelector(".val").textContent = THEME_LABEL[mode] + (mode === "auto" ? (t === "dark" ? " (night now)" : " (day now)") : "");
    }
  }

  // Trip costs added without a signal are sent from whatever page is open next. costs.js does it; other pages load it only when something is waiting.
  const sendCosts = () => {
    if (page === "costs" || window.Costs || !navigator.onLine || Stan.nickId().pinned !== true) return;
    let q = {}; try { const c = JSON.parse(localStorage.getItem("stans-costs") || "{}"); q = { ...c.q, ...c.f }; } catch (_) {}
    if (!Object.values(q).some((x) => !x.bad)) return;
    const s = document.createElement("script"); s.src = "costs.js"; s.onload = async () => { const n = await window.Costs.flush(); if (n) Stan.toast(n === 1 ? "Your cost has been sent ✔" : `${n} costs have been sent ✔`); }; document.head.append(s);
  };
  addEventListener("load", () => setTimeout(sendCosts, 3000)); addEventListener("online", () => setTimeout(sendCosts, 3000));

  // ---------- Automatic offline saving ----------
  // Puts a region's map, route, places, snow and weather files in the same cache sw.js reads, without needing each page opened first.
  const SAVE_EVERY = 3 * 36e5;
  const savedAt = (id) => { try { return +localStorage.getItem("stans-saved-at:" + id) || 0; } catch (_) { return 0; } };
  const saveRegion = async (id) => {
    if (!window.caches) return false;
    const files = ["rates.json", "lifts.json", "lift-status.json", "places.json", "avalanche.json", "snow-depths.json", "apres-geo.json", `pistes-${id}.json`, `pistes-lines-${id}.json`, `weather-${id}.json`,
      ...((((window.ResortData || {}).AREAS || {})[id] || {}).map || {}).save || []];      // a picture map that isn't part of the app's own download
    try {
      const cache = await caches.open("stans-ski-data");
      const done = await Promise.all(files.map(async (f) => {
        const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 45000);
        try {
          const res = await fetch(f, { cache: "no-cache", headers: { "x-stan-save": "1" }, signal: ctrl.signal });
          if (!res.ok) return res.status === 404;      // not every region has every file
          await cache.put(new URL(f, location.href).href, res);
          return true;
        } catch (_) { return false; } finally { clearTimeout(timer); }
      }));
      if (!done.every(Boolean)) return false;
      localStorage.setItem("stans-saved-at:" + id, String(Date.now()));
      dispatchEvent(new Event("stans-saved"));
      return true;
    } catch (_) { return false; }
  };
  {
    let busy = false, lastTry = 0;
    const autoSave = async () => {
      if (busy || !navigator.onLine || document.hidden || Date.now() - lastTry < 60000) return;
      if (Date.now() - savedAt(area.id) < SAVE_EVERY) return;
      busy = true; lastTry = Date.now();
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (_) {}
      await saveRegion(area.id);
      busy = false;
    };
    addEventListener("load", () => setTimeout(autoSave, 1500));     // after the page has what it needs
    addEventListener("online", () => setTimeout(autoSave, 1500));
    document.addEventListener("visibilitychange", autoSave);
    setInterval(autoSave, 5 * 60000);
  }

  // ---------- App bar + bottom tab bar ----------
  const IC = {
    pistes: "M12 3l7 16H5zM10 11c4 1.500 0 3 4 5",
    lifts: "M2 6l20 3M7 7.5v5h5v-4M16 8.5v5h5v-4", map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
    route: "M6 18a2 2 0 100-.01M18 6a2 2 0 100-.01M8 17c7 0 1-9 8-10.5", eat: "M6 3v7a2 2 0 002 2v9M10 3v7a2 2 0 01-2 2M8 3v6M17 21V3c-2.2 1.4-3.5 4-3.5 7.5H17",
    drink: "M4 4h16l-8 9zM12 13v7M8 20h8", plan: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"
  };
  // The Cams tab lists the region's villages. With only one village there is nothing to choose, so it stays a plain link.
  const PIN = "M12 21c4-5 6.500-8 6.500-11.500a6.500 6.500 0 00-13 0C5.500 13 8 16 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z", CAM = "M3 8h4l2-3h6l2 3h4v11H3zM12 17.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z";
  const camTowns = area && area.villages.length > 1 ? [{ href: "webcam.html?s=all", label: "All", icon: CAM }, { href: "livemap.html?cams=1", label: "Map", icon: IC.map }, ...area.villages.map((v) => ({ href: "webcam.html?s=" + v.id, label: v.name, icon: PIN }))] : null;
  // Tabs. "Plan", "Snow", "Maps", "Fuel", "Cams" and "Fun" open a small menu of their own pages, so the bar stays short enough to read.
  const TABS_ALL = [
    { id: "home", href: "index.html", label: "Home", icon: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
    { id: "plan", label: "Plan", menuLabel: "Trip plan", icon: IC.plan, pages: ["plan"],
      items: [{ href: "itinerary.html", label: "Itinerary", icon: IC.plan }, { href: "itinerary.html?s=lunch", label: "Lunch bookings", icon: IC.eat }, { href: "itinerary.html?s=info", label: "Trip info", icon: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5.500M12 7.500h.01" }] },
    { id: "snow", label: "Snow", menuLabel: "Snow and weather", icon: "M12 2v20M4.5 7l15 10M19.5 7l-15 10M9 4l3 2.5L15 4M9 20l3-2.5 3 2.5", pages: ["snow"],
      items: [{ href: "snow.html", label: "Now", icon: "M14 14.500V5a2 2 0 00-4 0v9.500a4 4 0 104 0zM12 9v8" }, { href: "snow.html?s=forecast", label: "Forecast", icon: IC.plan },
        { href: "snow.html?s=ski", label: "Where to ski", icon: "M2 19l7-12 4 6 2-3 7 9zM17 6.500a2 2 0 100-4 2 2 0 000 4z" }] },
    { id: "nav", label: "Maps", menuLabel: "Maps and lifts", icon: "M12 3a9 9 0 100 18 9 9 0 000-18zM15.5 8.5l-2 5-5 2 2-5z", pages: ["lifts", "map", "pistes"],
      items: [{ href: "lifts.html", label: "Lifts", icon: IC.lifts }, { href: "pistes.html", label: "Pistes", icon: IC.pistes }, { href: "fun.html?s=pass", label: "Passport", icon: "M5 3h14v18H5zM12 7a3 3 0 100 6 3 3 0 000-6zM9 17h6" },
        { href: "map.html", label: "Map", icon: IC.map, also: ["livemap.html"] }, { href: "route.html", label: "Route", icon: IC.route }] },
    { id: "fuel", label: "Fuel", menuLabel: "Food and drink", icon: IC.eat, pages: ["eat", "drink"],
      items: [{ href: "eat.html", label: "Eat", icon: IC.eat }, { href: "drink.html", label: "Drink", icon: IC.drink }] },
    { id: "cams", label: "Cams", icon: CAM, ...(camTowns ? { menuLabel: "Webcams", pages: ["cams"], items: camTowns } : { href: "webcam.html" }) },
    { id: "lingo", href: "language.html", label: "Lingo", icon: "M4 5h16v11H9l-5 4z" },
    { id: "kids", label: "Fun", menuLabel: "Fun", icon: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z", pages: ["kids"],
      items: [{ href: "fun.html", label: "Challenges", icon: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 12h.01" },
        { id: "games", label: "Games", icon: "M7 8h10a5 5 0 015 5v1a3 3 0 01-5.5 1.7L15 14H9l-1.5 1.7A3 3 0 012 14v-1a5 5 0 015-5zM7 9.8v3M5.5 11.3h3M16.5 11.3h.01",
          items: [{ href: "fun.html?s=games", label: "All games", icon: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" }, ...Stan.GAMES.map((g) => ({ href: gameHref(g), label: g.label, icon: g.icon }))] },
        { href: "fun.html?s=pic", label: "Profile picture", icon: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 20c0-4 3.6-6 8-6s8 2 8 6" },
        { href: "fun.html?s=res", label: "Results", icon: "M7 4h10v6a5 5 0 01-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 15v5M8 20h8" }] }
  ];
  // The trip plan exists only for the Sestriere trip
  const TABS = TABS_ALL.filter((t) => t.id !== "plan" || (area && area.id === "sestriere"));
  const app = $(".app");
  if (app) {
    const bar = document.createElement("header");
    bar.className = "appbar";
    bar.innerHTML = `<div class="brand"><a class="brand-pic" href="index.html" tabindex="-1" aria-hidden="true"><img src="stan.svg" alt="" width="42" height="42"></a><div class="brand-text"><a href="index.html">Ski with Stan</a><small id="whoAmI" class="who" hidden></small><button id="logIn" class="who" type="button" aria-haspopup="dialog" hidden>Log in</button></div></div>
      <div class="bar-btns"><button id="settingsBtn" class="icon-btn" type="button" aria-haspopup="dialog" aria-label="Settings" title="Settings"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button></div>`;
    app.prepend(bar);
    // The page's own SOS link goes to the corner. It is written in each page, so it still dials 112 if this script fails.
    const sosBtn = $(".map-sos"); if (sosBtn) bar.lastElementChild.append(sosBtn);

    // ---------- The cog's menu and the boxes behind it ----------
    // The menu starts with the page's own settings: a [data-cog="emoji label"] button in the page is moved in as its first row, and keeps its own click handler.
    // #regionOv, #meOv and #dataOv are opened from the menu, #regionOv also by tapping the region's name under a page title ([data-region]).
    const box = (id, title, html) => {
      const ov = document.createElement("div");
      ov.id = id; ov.className = "modal-backdrop"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", id + "T");
      ov.innerHTML = `<div class="modal" style="max-height:90vh;overflow:auto"><h2 id="${id}T" style="margin:0 0 4px">${title}</h2>${html}<button class="btn btn-block" data-shut type="button" style="margin-top:14px">Close</button></div>`;
      document.body.append(ov);
      let from = null;
      const me = {
        el: ov,
        open: () => { from = document.activeElement; if (!from || from.closest(".modal-backdrop") || from === document.body) from = $("#settingsBtn"); ov.classList.add("open"); ov.querySelector("[data-shut]").focus({ preventScroll: true }); ov.firstElementChild.scrollTop = 0; },
        shut: () => { ov.classList.remove("open"); if (from) from.focus({ preventScroll: true }); }
      };
      ov.addEventListener("click", (e) => { if (e.target === ov || e.target.closest("[data-shut]")) me.shut(); });
      addEventListener("keydown", (e) => { if (e.key === "Escape" && ov.classList.contains("open")) me.shut(); });
      return me;
    };
    const setRow = (id, icon, label, more) => `<button id="${id}" class="set-row" type="button"${more ? ' aria-haspopup="dialog"' : ""}><span class="ic" aria-hidden="true">${icon}</span><span class="tx">${label}</span><span class="val"></span>${more ? '<span class="go" aria-hidden="true">›</span>' : ""}</button>`;
    const menu = box("cogOv", "Settings", `<div class="set-list">${setRow("regionBtn", "🏔️", "Ski region", true)}${setRow("themeBtn", "🌙", "Day / night")}${setRow("snowBtn", "❄️", "Falling snow")}${setRow("unitsBtn", "📏", "Units", true)}${setRow("meBtn", "👤", "Profile", true)}${setRow("dataBtn", "⬇️", "Offline and saved data", true)}<a class="set-row" href="releases.html"><span class="ic" aria-hidden="true">📝</span><span class="tx">Release notes</span><span class="go" aria-hidden="true">›</span></a><a class="set-row" href="about.html"><span class="ic" aria-hidden="true">ℹ️</span><span class="tx">About Ski with Stan</span><span class="go" aria-hidden="true">›</span></a></div>`);
    const cog = $("[data-cog]");
    if (cog) {
      const [icon, ...label] = cog.dataset.cog.split(" ");
      cog.className = "set-row page"; cog.innerHTML = `<span class="ic" aria-hidden="true">${icon}</span><span class="tx">${label.join(" ")}</span><span class="go" aria-hidden="true">›</span>`;
      if (cog.id !== "pisteGear") cog.hidden = false;      // Snow shows its own only where pistes are listed
      cog.addEventListener("click", menu.shut, true);
      menu.el.querySelector(".set-list").prepend(cog);
    }
    $("#settingsBtn").addEventListener("click", () => { Stan.buzz(10); menu.open(); });
    // ---------- Ski region: switch without leaving the page ----------
    const escH = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const cur = ResortData.chosenId();
    const region = box("regionOv", "Ski region", `<p class="fine" style="margin:0 0 12px">Pick your ski region. You'll stay on this page, and its linked villages load too.</p>
      <div class="resort-list" role="radiogroup" aria-label="Region">${ResortData.ORDER.map((id) => {
        const a = ResortData.get(id), n = a.villages.length;
        const linked = n > 1 ? `${n} villages: ${a.villages.slice(0, 4).map((v) => v.name.replace(/ \(by bus\)/, "")).join(", ")}${n > 4 ? "…" : ""}` : "";
        return `<button type="button" class="resort-card${id === cur ? " active" : ""}" role="radio" aria-checked="${id === cur}" data-id="${id}">
          <span class="rc-flag" aria-hidden="true">${Stan.flag(a)}</span>
          <span class="rc-text"><b>${escH(a.name)}</b><small>${escH(a.nickname || a.name)} · ${escH(a.country)}</small><small>${escH(linked)}</small></span>
          <span class="rc-go" aria-hidden="true">${id === cur ? "✓" : "›"}</span></button>`;
      }).join("")}</div>`), rov = region.el;
    const me = box("meOv", "Profile", `<button id="picBtn" class="btn btn-block pic-row-btn" type="button" style="margin-top:12px"><span class="p"></span><span class="t"></span></button>
      <button id="backBtn" class="btn btn-block" type="button" style="margin-top:10px" hidden></button>
      <button id="nickBtn" class="btn btn-block" type="button" style="margin-top:10px"></button>
      <button id="pinBtn" class="btn btn-block" type="button" style="margin-top:10px">🔑 Nickname PIN</button>
      <button id="bakBtn" class="btn btn-block" type="button" style="margin-top:10px"></button>
      <p id="bakNote" class="fine" style="margin:6px 0 0" role="status" aria-live="polite"></p>
      <button id="shareSw" class="btn btn-block switch-row" type="button" role="switch" aria-checked="false" aria-describedby="shareNote" style="margin-top:10px"><span>🏆 Share my scores</span><i aria-hidden="true"></i></button>
      <p id="shareNote" class="fine" style="margin:6px 0 0"></p>
      <button id="delBtn" class="btn btn-block" type="button" style="margin-top:10px">🗑️ Delete my account</button>`);
    const data = box("dataOv", "Offline and saved data", `<p id="offNote" class="fine" style="margin:6px 0 12px" role="status" aria-live="polite"></p>
      <button id="offBtn" class="btn btn-block" type="button">⬇️ Save all regions now</button>
      <button id="clearBtn" class="btn btn-block" type="button" style="margin-top:10px">🧹 Clear saved data</button>`);
    // Every choice is saved at once. The page is written again when the box closes; the Route page redoes its route itself and stops the event.
    const units = box("unitsOv", "Units", UNIT_ROWS.map(([k, label, ...two]) => `<h3 id="un-${k}" class="un-h">${label} <span class="fine" data-eg="${k}"></span></h3>
      <div class="seg" role="group" aria-labelledby="un-${k}">${two.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}">${t}</button>`).join("")}</div>`).join("") + '<p class="fine" style="margin:10px 0 0">The SOS box and the games always use metric units.</p>');
    const EG = { temp: () => Stan.units.temp(-4), wind: () => "gusts " + Stan.units.wind(60), dist: () => Stan.units.dist(2000) + ", " + Stan.units.dist(300), height: () => Stan.units.height(2035), snow: () => Stan.units.snow(20) };
    const paintUnits = () => {
      units.el.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-pressed", String(Stan.units.now[b.dataset.k] === b.dataset.v)));
      units.el.querySelectorAll("[data-eg]").forEach((e) => { e.textContent = EG[e.dataset.eg](); });
      $("#unitsBtn .val").textContent = Stan.units.name();
    };
    let unitsWere = "";
    paintUnits();
    units.el.addEventListener("click", (e) => { const b = e.target.closest(".seg button"); if (!b) return; Stan.buzz(10); Stan.units.set(b.dataset.k, b.dataset.v); paintUnits(); });
    new MutationObserver(() => {
      if (units.el.classList.contains("open") || !unitsWere || unitsWere === JSON.stringify(Stan.units.now)) return;
      unitsWere = "";
      if (dispatchEvent(new CustomEvent("stans-units", { cancelable: true }))) location.reload();
    }).observe(units.el, { attributes: true, attributeFilter: ["class"] });
    const go = (id, b, before) => $(id).addEventListener("click", () => { Stan.buzz(10); if (before) before(); menu.shut(); b.open(); });
    go("#unitsBtn", units, () => { unitsWere = JSON.stringify(Stan.units.now); }); go("#regionBtn", region); go("#meBtn", me, () => paintShare()); go("#dataBtn", data);
    $("#regionBtn .val").textContent = area.name;
    // The region's name under a page title: always shows where you are, and a tap changes it
    Stan.regionTag = () => `<button type="button" class="region-tap" aria-haspopup="dialog" title="Change ski region">${escH(area.name)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`;
    document.querySelectorAll("[data-region]").forEach((e) => { e.innerHTML = Stan.regionTag(); });
    document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".region-tap")) { Stan.buzz(10); region.open(); } });
    rov.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest(".resort-card"); if (!b) return;
      const id = b.dataset.id; Stan.buzz(15);
      if (id === cur) { region.shut(); return; }
      Stan.chooseArea(id); Stan.dropSharedLink();
      // The plan page exists only for the Sestriere trip, so leave it; every other page reloads in place.
      if (page === "itinerary") location.href = "index.html"; else location.reload();
    });
    const paintNick = () => {
      const n = Stan.nickShown(), w = $("#whoAmI"), asked = !n && Stan.nickId().ask;
      w.textContent = (n && Stan.isAdmin() ? n + " (admin)" : n) || (asked ? "Waiting to be let in" : ""); w.hidden = !n && !asked; $("#logIn").hidden = !w.hidden;
      $("#meBtn .val").textContent = n ? "" : asked ? "Waiting" : "None yet";
      $("#nickBtn").textContent = n ? "✏️ Nickname: " + n : asked ? "⏳ Waiting: " + Stan.titleCase(asked.nick) : "✏️ Add a nickname";
      const g = goneNick(); $("#backBtn").hidden = !g; if (g) $("#backBtn").innerHTML = `<span style="overflow-wrap:anywhere">↩️ Bring back ${escH(Stan.titleCase(g.nick))}<br><small style="font-weight:700">Erased on ${dayText(g.until)}</small></span>`;
      $("#delBtn").hidden = !n && !asked; $("#delBtn").textContent = asked ? "🗑️ Cancel my request" : "🗑️ Delete my account";
      $("#bakBtn").hidden = $("#bakNote").hidden = !n;
      $("#pinBtn").hidden = !n || Stan.nickId().pinned === undefined;      // shown once the server is known to keep PINs
    };
    paintNick(); addEventListener("stans-nick", paintNick);
    const paintPic = () => {
      const n = Stan.nick(), code = picStore().code; if (n && !window.StanPic) picReady();
      const html = n ? Stan.picHtml(n, "", true) : "";
      $("#picBtn").hidden = !n; $("#picBtn .p").innerHTML = html; $("#picBtn .t").textContent = code ? "Change my picture" : "Make my picture";
      $("#meBtn .ic").innerHTML = html || "👤";
    };
    paintPic(); ["stans-nick", "stans-pic"].forEach((ev) => addEventListener(ev, paintPic));
    $("#picBtn").addEventListener("click", () => { Stan.buzz(10); Stan.changePic(); });
    const stampText = (t) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const paintBak = () => {
      const own = Stan.nickId().pinned === true, t = own && Stan.lastBackup();
      $("#bakBtn").textContent = own ? "☁️ Back up now" : "☁️ Start my backup";
      if (!$("#bakBtn").disabled) $("#bakNote").textContent = own ? `Your settings, passport and challenge ticks are backed up by themselves, for you only.${t ? ` Last time: ${stampText(t)}.` : ""} Your nickname and PIN bring them to a new phone.`
        : "Choose a PIN and Stan's server keeps a private copy of your settings, passport and challenge ticks up to date by itself. Your nickname and PIN bring it to a new phone.";
    };
    $("#bakBtn").addEventListener("click", async () => {
      const btn = $("#bakBtn"), note = $("#bakNote"); btn.disabled = true; note.textContent = "Backing up…";
      const r = await Stan.backup();
      btn.disabled = false; paintBak(); note.textContent = Stan.backupText(r.st);
      if (r.prefs) reloadSoon();
    });
    paintBak(); ["stans-nick", "stans-points"].forEach((ev) => addEventListener(ev, paintBak));
    const paintShare = () => {
      const no = Stan.scoreShare.stopped().map((g) => g.label), on = Stan.scoreShare.on();
      $("#shareSw").setAttribute("aria-checked", String(on));
      $("#shareNote").textContent = !on ? "Off: new points and game scores stay on this phone. What was already shared stays in Results. Turning it on also sends your best game scores from the last two weeks."
        : `On: everyone using Ski with Stan can see your Fun points and your best game scores of the day, with your nickname. Never your private backup.${no.length ? ` Not for ${no.length > 1 ? no.slice(0, -1).join(", ") + " and " + no[no.length - 1] : no[0]}, which you stopped earlier.` : ""}`;
    };
    paintShare(); addEventListener("stans-share", paintShare);
    $("#shareSw").addEventListener("click", () => { Stan.buzz(10); Stan.scoreShare.set($("#shareSw").getAttribute("aria-checked") !== "true"); });
    $("#nickBtn").addEventListener("click", async () => {
      const n = await Stan.changeNick();
      if (n) { Stan.toast(("Hello, " + Stan.titleCase(n) + "! 🎿 " + Stan.movedText()).trim()); }
    });
    // "Log in" under the app's name, only without a nickname (Marcus)
    $("#logIn").addEventListener("click", () => { Stan.buzz(10); Stan.logIn(); });
    $("#pinBtn").addEventListener("click", () => Stan.setPin());
    $("#delBtn").addEventListener("click", () => Stan.deleteAccount());
    $("#backBtn").addEventListener("click", () => { const g = goneNick(); if (g) Stan.comeBack(g); });
    // Offline data. The chosen region is saved automatically (see "Automatic offline saving"); the button saves every region.
    const offNote = $("#offNote");
    const offStamp = () => {
      const t = savedAt(area.id);
      offNote.textContent = t ? `${area.name} is saved for offline (${stampText(t)}). This happens automatically.` : `${area.name} is saved automatically when you have a signal.`;
    };
    offStamp();
    addEventListener("stans-saved", offStamp);
    $("#offBtn").addEventListener("click", async () => {
      if (!navigator.onLine) { offNote.textContent = "You're offline right now. Try again with a signal."; return; }
      const btn = $("#offBtn"); btn.disabled = true; offNote.textContent = "Saving…";
      const failed = [];
      for (const id of ResortData.ORDER) if (!(await saveRegion(id))) failed.push(ResortData.get(id).name);
      btn.disabled = false;
      offNote.textContent = failed.length ? `Couldn't save everything for ${failed.join(", ")}. Try again with a better signal.` : `All regions saved for offline (${stampText(Date.now())}).`;
    });
    $("#clearBtn").addEventListener("click", async () => {
      if (!confirm("Clear saved data? Your region, your display choices and which games you have played without logging in are kept. Your nickname is cleared from this phone, so Stan will ask for it again."
        + (Stan.nick() ? "\n\nThis doesn't delete your account: your nickname and results stay on the server, and you'll need your PIN to get it back, with your backup if you had chosen a PIN. Ticks that aren't backed up are lost. To remove them, cancel and tap Delete my account first." : "")
        + (() => { try { const c = JSON.parse(localStorage.getItem("stans-costs") || "{}"), n = Object.keys({ ...c.q, ...c.f }).length; return n ? `\n\n${n === 1 ? "One change" : n + " changes"} in Costs ${n === 1 ? "hasn't" : "haven't"} been sent yet and would be lost.` : ""; } catch (_) { return ""; } })()
        + (goneNick() ? `\n\n${Stan.titleCase(goneNick().nick)} is deleted but can still be brought back until ${dayText(goneNick().until)}. ${goneNick().pin ? "After this you need its PIN for that." : "It has no PIN, so after this it can't be brought back."}` : ""))) return;
      const KEEP = ["stans-area", "stans-area-geo", "stans-lang", "stans-theme-mode", "stans-snow-mode", "stans-voice", "stans-guest"];
      try { Object.keys(localStorage).filter((k) => k.indexOf("stans-") === 0 && KEEP.indexOf(k) < 0).forEach((k) => localStorage.removeItem(k)); } catch (_) {}
      dropReceipts();
      try { if (window.caches) await Promise.all((await caches.keys()).map((k) => caches.delete(k))); } catch (_) {}
      // Remove the offline worker too, so the reload installs it again and the pages are saved again.
      try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.unregister(); } catch (_) {}
      Stan.toast("Cleared. Reloading…");
      setTimeout(() => { location.reload(); }, 600);
    });
    $("#themeBtn").addEventListener("click", () => {
      Stan.buzz(10);
      const next = THEME_MODES[(THEME_MODES.indexOf(StanTheme.mode()) + 1) % THEME_MODES.length];
      try { localStorage.setItem("stans-theme-mode", next); } catch (_) {}
      applyTheme();
    });
  }
  // ---------- Offline mode ----------
  // With no internet: a banner at the top, and whatever can't work is greyed out and says why when tapped. The phone says so itself in flight mode; on Wi-Fi without internet
  // sw.js notices that nothing arrives and `probe` makes sure. SOS and everything that works from saved data stays as it is. A new button that needs a signal goes in NET.
  // "Weak signal" only gets the small label, because then most things still work.
  {
    const ob = document.createElement("div");
    ob.id = "offlineBar"; ob.setAttribute("role", "status"); ob.hidden = true; ob.textContent = "Weak signal: showing saved data";
    ob.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 6px);z-index:60;max-width:92vw;padding:6px 14px;border-radius:999px;background:#ffb454;color:#2a1700;font-weight:800;font-size:.82rem;box-shadow:0 4px 12px rgba(0,0,0,.3);text-align:center;white-space:nowrap;pointer-events:none";
    document.body.append(ob);
    const banner = document.createElement("div");
    banner.className = "offline-banner"; banner.setAttribute("role", "status"); banner.hidden = true;
    if (app) app.prepend(banner);

    const NEEDS = "This needs a signal", CAMS = "Webcams need a signal", UNSAVED = "Not saved on this phone yet. Open the app once with a signal.";
    const NET = [
      ['a[href^="webcam.html"], a[href="livemap.html?cams=1"], #cbtn, [data-menu="cams"], .cam-media:not([data-loaded])', CAMS],
      ["[data-online]", NEEDS],      // costs.html
      ['a[href="fun.html?s=res"]', "Results need a signal. Your own best is on each game's page."],
      ["#clearBtn", "Not while you're offline: the app needs a signal to load again."],
      ['a[href="admin.html"], #offBtn, #bakBtn, #pinBtn, #delBtn, #backBtn, #getBackup, #srvRemove, #resRefresh, #planPw, #pin, #reload, #mail, #tbtn, body[data-page="cams"] #refreshBtn, body[data-page="snow"] #refreshBtn', NEEDS],
      ['a[href^="http"]:not(#meetWa)', NEEDS]      // other sites and apps. WhatsApp keeps a message until there is a signal
    ];
    // Pages that work from saved files: greyed out only while those files aren't on this phone
    const map = area.map || {}, need = [
      ['a[href^="route.html"]', ["route.html", "lifts.json", `pistes-lines-${area.id}.json`]], ['a[href="lifts.html"]', ["lifts.json"]], ['a[href="pistes.html"]', ["pistes.html", `pistes-lines-${area.id}.json`]],
      ['a[href="eat.html"], a[href="drink.html"]', ["places.json"]], ['a[href="map.html"]', [map.data || "lifts.json"]], ['a[href="livemap.html"]', ["livemap.html", "lifts.json"]]];
    let off = false, down = false, weak = false, missing = [], queued = 0;
    const has = (f) => caches.match(f, { ignoreSearch: true }).then(Boolean, () => false);
    const findMissing = async () => {
      if (!window.caches) return;
      const list = [];
      for (const [sel, files] of need) if (!(await Promise.all(files.map(has))).every(Boolean)) list.push([sel, UNSAVED]);
      for (const id of ResortData.ORDER) if (id !== area.id && !(await has(`weather-${id}.json`))) list.push([`#regionOv .resort-card[data-id="${id}"]`, "This region isn't saved on this phone. Pick it when you have a signal."]);
      missing = list; mark();
    };
    const mark = () => {
      queued = 0;
      const want = new Map();
      if (off) for (const [sel, why] of [...missing, ...NET]) document.querySelectorAll(sel).forEach((el) => { if (!want.has(el) && !el.closest(".confirm-overlay")) want.set(el, why); });
      document.querySelectorAll("[data-net]").forEach((el) => { if (!want.has(el)) { delete el.dataset.net; el.removeAttribute("aria-disabled"); } });
      want.forEach((why, el) => { if (el.dataset.net !== why) { el.dataset.net = why; el.setAttribute("aria-disabled", "true"); } });
    };
    const queue = () => { if (off && !queued) queued = requestAnimationFrame(mark); };
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "data-loaded"] });
    document.addEventListener("click", (e) => {
      const el = off && e.target.closest && e.target.closest("[data-net]"); if (!el) return;
      e.preventDefault(); e.stopPropagation(); Stan.buzz(10); Stan.toast(el.dataset.net);
    }, true);

    const upd = () => {
      const was = off; off = !navigator.onLine || down;
      ob.hidden = off || !weak;
      if (off === was) return;
      banner.innerHTML = off ? "<b>📴 Offline mode</b><span>Greyed-out buttons need a signal</span>" : ""; banner.hidden = !off;
      root.classList.toggle("is-offline", off); mark(); if (off) findMissing();
      dispatchEvent(new Event("stans-net"));
    };
    Stan.isOffline = () => off;
    // Asks the server for a tiny file, past every saved copy. Only its answer ends an outage that the phone itself didn't notice.
    let probing = false;
    const probe = async () => {
      if (probing || !navigator.onLine) return; probing = true;
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 8000);
      try { const r = await fetch("manifest.webmanifest", { cache: "no-store", headers: { "x-stan-save": "1" }, signal: ctrl.signal }); down = !(r.ok && (await r.json()).name); }      // a Wi-Fi sign-in page answers too, but not with this
      catch (_) { down = true; } finally { clearTimeout(timer); probing = false; }
      if (!down) weak = false;
      upd();
    };
    setInterval(() => { if (down && !document.hidden) probe(); }, 15000);
    document.addEventListener("visibilitychange", () => { if (down && !document.hidden) probe(); });
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", (e) => { const m = e.data && e.data.stan; if (m !== "weak" && m !== "down") return; if (m === "weak") weak = true; upd(); probe(); });
      if (navigator.serviceWorker.startMessages) navigator.serviceWorker.startMessages();
      if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ stan: "weak?" });
    }
    addEventListener("online", () => { down = false; upd(); }); addEventListener("offline", upd); addEventListener("stans-saved", () => { if (off) findMissing(); });
    upd();
  }

  // ---------- Map pages: one-off "experimental" notice from Stan ----------
  // Shown once per phone, on the first of the Map / Live map / Route pages that is opened.
  if (page === "map") {
    let hidden = false;
    try { hidden = localStorage.getItem("stans-map-note-off") === "1"; } catch (_) {}
    if (!hidden) {
      const nov = document.createElement("div");
      nov.id = "mapNote"; nov.className = "modal-backdrop open"; nov.setAttribute("role", "dialog"); nov.setAttribute("aria-modal", "true"); nov.setAttribute("aria-labelledby", "mapNoteText");
      nov.innerHTML = `<div class="modal" style="max-height:92vh;overflow:auto;text-align:center">
        <img class="stan-pic" src="stan.svg" alt="Stan, in green ski goggles" width="84" height="84" style="margin:0 auto 14px;cursor:default" />
        <div id="mapNoteText" class="bubble" style="text-align:left;font-weight:700;font-size:.95rem;margin:0 0 6px">I\u2019m testing out something groundbreaking here which relies on official and crowd-sourced data and as such it may be completely inaccurate. Think of it as your travel planner on skis. Use it with caution and feel free to report issues or suggest changes.<br><span style="display:block;text-align:right;margin-top:6px">Stan</span></div>
        <button id="mapNoteOk" class="btn btn-primary btn-block" type="button" style="margin-top:14px">Got it</button></div>`;
      document.body.append(nov);
      const done = () => {
        try { localStorage.setItem("stans-map-note-off", "1"); } catch (_) {}
        nov.remove(); greetNewcomer();      // one box at a time
      };
      nov.querySelector("#mapNoteOk").addEventListener("click", done);
      nov.addEventListener("click", (e) => { if (e.target === nov) done(); });
      addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.contains(nov)) done(); });
      nov.querySelector("#mapNoteOk").focus({ preventScroll: true });
    }
  }

  const tabbar = document.createElement("div");
  tabbar.className = "tabbar";
  const here = location.pathname.split("/").pop() || "index.html";
  const tabIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  tabbar.innerHTML = `<nav aria-label="Main">${TABS.map((t) => t.items
    ? `<button type="button" class="tab" data-menu="${t.id}" aria-haspopup="true" aria-expanded="false" aria-controls="tabmenu-${t.id}" ${t.pages.includes(page) ? 'aria-current="page"' : ""}>${tabIcon(t.icon)}<span>${t.label}</span></button>`
    : `<a class="tab" href="${t.href}" ${t.id === page ? 'aria-current="page"' : ""}>${tabIcon(t.icon)}<span>${t.label}</span></a>`).join("")}</nav>`;
  document.body.append(tabbar);
  // The Admin tab comes and goes with the nickname, without a reload
  const paintAdmin = () => {
    const nav = tabbar.querySelector("nav"), t = nav.querySelector('[href="admin.html"]'), on = Stan.isAdmin();
    if (on && !t) nav.insertAdjacentHTML("beforeend", `<a class="tab" href="admin.html" ${page === "admin" ? 'aria-current="page"' : ""}>${tabIcon("M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6zM9 12l2.2 2.2L15.5 10")}<span>Admin</span></a>`);
    else if (!on && t) t.remove();
    // Costs is only for people whose nickname the server knows, so nobody else gets the tab. Who may see which trip is up to the server.
    const c = nav.querySelector('[href="costs.html"]'), its = page === "costs" || (!!Stan.nick() && typeof Stan.nickId().pinned === "boolean");
    if (its && !c) nav.querySelector('[data-menu="snow"]').insertAdjacentHTML("beforebegin", `<a class="tab" href="costs.html" ${page === "costs" ? 'aria-current="page"' : ""}>${tabIcon("M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6")}<span>Costs</span></a>`);
    else if (!its && c) c.remove();
    nav.classList.toggle("tabs-many", nav.children.length > 8);
  };
  paintAdmin(); addEventListener("stans-nick", paintAdmin);
  // The little menu above the bar for Plan, Snow, Maps, Fuel, Cams and Fun
  const menu = document.createElement("div");
  menu.className = "tabmenu"; menu.hidden = true;
  // An item with items of its own (Fun > Games) opens a second box in the same place, with a way back
  const menuBox = (t, up) => `<div class="tabmenu-box" id="tabmenu-${t.id}" data-for="${t.id}" role="group" aria-label="${t.menuLabel || t.label}" hidden>${up ? `<button type="button" class="tabmenu-item tabmenu-back" data-sub="${up.id}">${tabIcon("M15 5l-7 7 7 7")}<span>${up.label}</span></button>` : ""}${t.items.map((it) => it.items
    ? `<button type="button" class="tabmenu-item" data-sub="${it.id}" aria-haspopup="true">${tabIcon(it.icon)}<span>${it.label}</span><svg class="more" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`
    : `<a class="tabmenu-item" href="${it.href}"${it.href === here || (it.also || []).includes(here) ? ' aria-current="page"' : ""}>${tabIcon(it.icon)}<span>${it.label}</span></a>`).join("")}</div>${t.items.filter((it) => it.items).map((it) => menuBox(it, t)).join("")}`;
  menu.innerHTML = TABS.filter((t) => t.items).map((t) => menuBox(t)).join("");
  document.body.append(menu);
  let openId = null;
  const closeMenu = (refocus) => {
    if (!openId) return;
    const b = tabbar.querySelector(`[data-menu="${openId}"]`); if (b) { b.setAttribute("aria-expanded", "false"); if (refocus) b.focus(); }
    menu.hidden = true; menu.querySelectorAll(".tabmenu-box").forEach((x) => (x.hidden = true)); openId = null;
  };
  tabbar.addEventListener("click", (e) => {
    const b = e.target.closest(".tab"); if (!b) return;
    Stan.buzz(8);
    if (!b.dataset.menu) { closeMenu(); return; }
    const id = b.dataset.menu, was = openId === id; closeMenu();
    if (was) return;
    openId = id; b.setAttribute("aria-expanded", "true");
    menu.hidden = false; openBox(id, b);
  });
  const openBox = (id, b, from) => {
    menu.querySelectorAll(".tabmenu-box").forEach((x) => (x.hidden = x.dataset.for !== id)); const box = menu.querySelector(`[data-for="${id}"]`);
    const r = b.getBoundingClientRect(); box.style.setProperty("--cx", Math.round(r.left + r.width / 2) + "px"); box.style.setProperty("--w", box.offsetWidth + "px");
    const first = (from && box.querySelector(`[data-sub="${from}"]:not(.tabmenu-back)`)) || box.querySelector('[aria-current="page"]') || box.querySelector(".tabmenu-item:not(.tabmenu-back)"); if (first) { first.focus({ preventScroll: true }); box.scrollTop = Math.max(0, first.offsetTop + first.offsetHeight + 8 - box.clientHeight); }      // a long list on a low screen
  };
  menu.addEventListener("click", (e) => { const it = e.target.closest(".tabmenu-item"); if (!it) { closeMenu(true); return; }
    Stan.buzz(8);
    if (it.dataset.sub) { openBox(it.dataset.sub, tabbar.querySelector(`[data-menu="${openId}"]`), it.closest(".tabmenu-box").dataset.for); return; }
    if (it.getAttribute("href") === "fun.html?s=pic") { e.preventDefault(); closeMenu(true); Stan.openPic(); return; }      // a box, so it opens over whatever page this is
    if (Stan.openSection && Stan.openSection(it.getAttribute("href"))) { e.preventDefault(); closeMenu(true); }      // a section of the page that is already open (fun.html, itinerary.html, snow.html, webcam.html)
  });
  Stan.markMenu = (href) => {
    menu.querySelectorAll('[data-for="plan"] .tabmenu-item, [data-for="snow"] .tabmenu-item, [data-for="cams"] .tabmenu-item, [data-for="kids"] .tabmenu-item, [data-for="games"] .tabmenu-item, [data-for="nav"] [href^="fun.html"]').forEach((a) => {
    if (a.getAttribute("href") === href || (a.dataset.sub === "games" && (href === "fun.html?s=games" || Stan.GAMES.some((g) => gameHref(g) === href)))) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    // The Passport is a section of the Fun page but sits in the Maps menu (Marcus asked), so there the Maps tab is the lit one
    if (page === "kids") for (const [id, on] of [["nav", href === "fun.html?s=pass"], ["kids", href !== "fun.html?s=pass"]]) {
      const b = tabbar.querySelector(`[data-menu="${id}"]`); if (b) { if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
    }
  };
  addEventListener("keydown", (e) => { if (e.key === "Escape" && openId) closeMenu(true); });
  addEventListener("pageshow", () => closeMenu());
  applyTheme();
  setInterval(() => { if (StanTheme.mode() === "auto") applyTheme(); }, 60000);   // flips at sunrise/sunset while the app is open

  // ---------- Snowfall (optional: toggle in the top bar; off by default for reduced-motion users) ----------
  Stan.setSnow = () => {};
  // Modes: "auto" (on while it is snowing at your resort), "on", "off". Default auto.
  const SNOW_MODES = ["auto", "on", "off"];
  const snowMode = () => { try { const m = localStorage.getItem("stans-snow-mode"); return SNOW_MODES.includes(m) ? m : "auto"; } catch (_) { return "auto"; } };
  const WEATHER_MAX_AGE = 3 * 36e5;
  const savedSnowing = () => {   // last known weather, saved by snow-data.js
    try { const c = JSON.parse(localStorage.getItem("stans-snow-v5:" + (area ? area.villages[0].id : "")) || "null"); return !!(c && Date.now() - c.t < WEATHER_MAX_AGE && c.data && c.data.now && c.data.now.snowing); } catch (_) { return false; }
  };
  let weatherSnowing = savedSnowing();
  const wantSnow = () => { const m = snowMode(); return m === "on" || (m === "auto" && weatherSnowing && !reduceMotion); };
  let snowOn = wantSnow();
  Stan.setSnowEnabled = () => {};
  {
    const c = document.createElement("canvas");
    c.className = "snow-canvas";
    c.setAttribute("aria-hidden", "true");
    document.body.prepend(c);
    const ctx = c.getContext("2d");
    let w = 0, h = 0, flakes = [], target = 34, raf = 0, last = 0, wind = 0;
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = innerWidth; h = innerHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const make = (top) => ({ x: Math.random() * w, y: top ? -6 : Math.random() * h, r: .9 + Math.random() * 2.6, s: 18 + Math.random() * 36, p: Math.random() * 6.28, a: .35 + Math.random() * .55 });
    const frame = (t) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((t - last) / 1000 || 0, .05);
      last = t;
      ctx.clearRect(0, 0, w, h);
      while (flakes.length < target) flakes.push(make(true));
      if (flakes.length > target) flakes.length = target;
      const light = root.dataset.theme === "light";
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "rgba(70,130,185,.45)";
      ctx.lineWidth = 1;
      for (const f of flakes) {
        f.y += f.s * dt;
        f.p += dt;
        f.x += Math.sin(f.p) * 14 * dt + wind * dt;
        if (f.y > h + 6) Object.assign(f, make(true));
        if (f.x > w + 6) f.x = -6; else if (f.x < -6) f.x = w + 6;
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.2832);
        ctx.fill();
        if (light) ctx.stroke();
      }
    };
    const start = () => { if (snowOn && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    Stan.setSnowEnabled = (on) => {
      snowOn = on;
      c.style.display = on ? "" : "none";
      if (on) start(); else { stop(); ctx.clearRect(0, 0, w, h); }
    };
    Stan.setSnow = (n, windPush = 0) => { target = Math.max(0, Math.min(140, n)); wind = windPush; };
    resize();
    addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
    Stan.setSnowEnabled(snowOn);
  }
  // Called by snow-data.js whenever fresh weather arrives: in Auto mode the snow follows the sky.
  Stan.setWeatherSnowing = (b) => { weatherSnowing = !!b; if (wantSnow() !== snowOn) { Stan.setSnowEnabled(wantSnow()); paintSnowBtn(); } };
  let paintSnowBtn = () => {};
  // Its row in the cog's menu
  const snowBtn = $("#snowBtn");
  if (snowBtn) {
    const LABEL = { auto: "Auto", on: "On", off: "Off" };      // Auto = on while it is snowing at the resort
    paintSnowBtn = () => {
      const m = snowMode();
      snowBtn.querySelector(".val").textContent = LABEL[m] + (m === "auto" ? (snowOn ? " (on now)" : " (off now)") : "");
    };
    paintSnowBtn();
    snowBtn.addEventListener("click", () => {
      Stan.buzz(10);
      const next = SNOW_MODES[(SNOW_MODES.indexOf(snowMode()) + 1) % SNOW_MODES.length];
      try { localStorage.setItem("stans-snow-mode", next); } catch (_) {}
      Stan.setSnowEnabled(wantSnow());
      paintSnowBtn();
    });
  }

  // ---------- Confetti ----------
  Stan.confetti = (x = innerWidth / 2, y = innerHeight / 3, n = 70) => {
    if (reduceMotion) return;
    const c = document.createElement("canvas");
    c.className = "confetti-canvas";
    const dpr = Math.min(devicePixelRatio || 1, 2);
    c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    document.body.append(c);
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    const colors = ["#5ee7ff", "#ffb454", "#ff8fb1", "#5df2b0", "#ffffff", "#ffe066"];
    const ps = Array.from({ length: n }, () => {
      const a = Math.random() * 6.28, v = 180 + Math.random() * 360;
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, w: 6 + Math.random() * 6, h: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * 14, c: colors[(Math.random() * colors.length) | 0] };
    });
    let prev = performance.now(), t0 = prev;
    const tick = (now) => {
      const dt = Math.min((now - prev) / 1000, .05);
      prev = now;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of ps) {
        p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.vx *= .99;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        ctx.globalAlpha = Math.max(0, 1 - (now - t0) / 1800);
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      if (now - t0 < 1800) requestAnimationFrame(tick); else c.remove();
    };
    requestAnimationFrame(tick);
  };

  // ---------- Trip helpers for the Plan page (the trip's dates are inside the locked plan, not here) ----------
  // "24/12" style date for a trip day, and "Thu 24/12" labels
  Stan.dm = (d) => `${String(d.day).padStart(2, "0")}/${String(d.month + 1).padStart(2, "0")}`;
  Stan.dayLabel = (d) => `${d.label.split(" ")[0]} ${Stan.dm(d)}`;
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  Stan.tripDate = (d) => {
    const now = new Date();
    const startYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    return new Date(d.month === 11 ? startYear : startYear + 1, d.month, d.day);
  };
  Stan.dayState = (d) => {
    const today = dayStart(new Date()), t = dayStart(Stan.tripDate(d));
    return t < today ? "past" : t === today ? "today" : "future";
  };
  // Is this part of the day happening right now?
  Stan.isNow = (time) => {
    const h = new Date().getHours(), t = time.toLowerCase();
    if (t.includes("all day") || t.includes("daytime")) return h >= 7 && h < 18;
    if (t.includes("morning")) return h < 12;
    if (t.includes("afternoon")) return h >= 12 && h < 18;
    if (t.includes("evening")) return h >= 18;
    return false;
  };

  // ---------- Speech (voices load late on Android Chrome, so wait for them instead of failing the first tap) ----------
  Stan.voices = () => new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve([]);
    const have = speechSynthesis.getVoices();
    if (have && have.length) return resolve(have);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      speechSynthesis.removeEventListener("voiceschanged", finish);
      resolve(speechSynthesis.getVoices() || []);
    };
    speechSynthesis.addEventListener("voiceschanged", finish);
    setTimeout(finish, 2000);
  });
  // The chosen voice for each language (set in Settings), remembered on this phone.
  const VOICE_KEY = "stans-voice";
  Stan.voicePrefs = () => { try { return JSON.parse(localStorage.getItem(VOICE_KEY)) || {}; } catch (_) { return {}; } };
  Stan.setVoicePref = (prefix, v) => {
    const p = Stan.voicePrefs();
    if (v) p[prefix] = { uri: v.voiceURI, name: v.name }; else delete p[prefix];
    try { localStorage.setItem(VOICE_KEY, JSON.stringify(p)); } catch (_) {}
  };
  Stan.voicesFor = (voices, prefix) => (voices || []).filter((v) => v.lang && v.lang.toLowerCase().replace("_", "-").startsWith(prefix));
  Stan.pickVoice = (voices, prefix) => {
    const ofLang = Stan.voicesFor(voices, prefix), want = Stan.voicePrefs()[prefix];
    if (want) { const hit = ofLang.find((v) => v.voiceURI === want.uri) || ofLang.find((v) => v.name === want.name); if (hit) return hit; }
    return ofLang[0] || null;
  };
  // Phones don't say whether a voice is male or female. Only well-known voice names are marked, and only as a best guess.
  const FEMALE = "alice federica paola elsa isabella amelie audrey aurelie marie julie hortense denise eloise anna petra marlene vicki helena hedda katja ingrid amala louisa".split(" ");
  const MALE = "luca cosimo diego giuseppe thomas daniel nicolas jacques paul henri claude maurice stefan markus yannick viktor conrad killian jonas hans".split(" ");
  Stan.guessGender = (v) => {
    const n = String((v && v.name) || "").toLowerCase();
    if (/\b(female|woman|donna|femme|weiblich)\b/.test(n)) return "female";
    if (/\b(male|man|uomo|homme|männlich)\b/.test(n)) return "male";
    const first = n.replace(/^(microsoft|google)\s+/, "").split(/[\s\-(–]/)[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return FEMALE.indexOf(first) >= 0 ? "female" : MALE.indexOf(first) >= 0 ? "male" : "";
  };
  Stan.say = async (text, prefix, fallbackLang, voiceOverride) => {
    if (!text || !("speechSynthesis" in window)) return false;
    const voice = voiceOverride || Stan.pickVoice(await Stan.voices(), prefix);
    if (!voice) return false;
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang || fallbackLang;
    speechSynthesis.speak(u);
    return true;
  };
  Stan.voices(); // start loading voices as soon as any page opens

  // ---------- Copyright footer on every page, linking to About ----------
  (() => {
    const main = document.querySelector("main.app");
    if (!main) return;
    if (!main.querySelector(".copyright")) {
      const p = document.createElement("p");
      p.className = "fine copyright";
      p.innerHTML = '<a href="about.html">© 2026 Marcus Giles</a>';
      main.append(p);
    }
    main.querySelectorAll(".copyright").forEach((p) => {
      const v = document.createElement("span");
      v.className = "app-version";
      (p.querySelector("a") || p).append(v);
    });
    showVersion();
  })();

  // ---------- Chevrons on sideways-scrolling rows (dates, filters, forecast) ----------
  // Each arrow shows only while there is more to see in that direction.
  (() => {
    const ROWS = ".chips, .daychips";
    const wire = (row) => {
      if (row.parentElement.classList.contains("scrollrow")) return;
      const wrap = document.createElement("div");
      wrap.className = "scrollrow";
      row.before(wrap);
      const arrow = (dir) => {
        const b = document.createElement("button");
        b.type = "button"; b.hidden = true;
        b.className = "scrollrow-btn " + (dir < 0 ? "prev" : "next");
        b.setAttribute("aria-label", dir < 0 ? "Scroll back" : "Scroll for more");
        b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="${dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        b.addEventListener("click", () => {
          Stan.buzz(10);
          row.scrollBy({ left: dir * Math.max(120, row.clientWidth - 130), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        });
        return b;
      };
      const prev = arrow(-1), next = arrow(1);
      wrap.append(prev, row, next);
      const update = () => {
        const max = row.scrollWidth - row.clientWidth, had = document.activeElement;
        prev.hidden = row.scrollLeft <= 4;
        next.hidden = row.scrollLeft >= max - 4;
        row.classList.toggle("more-left", !prev.hidden);
        row.classList.toggle("more-right", !next.hidden);
        // Keep keyboard focus when the arrow just used disappears at the end of the row.
        if (had === prev && prev.hidden && !next.hidden) next.focus({ preventScroll: true });
        else if (had === next && next.hidden && !prev.hidden) prev.focus({ preventScroll: true });
      };
      row.addEventListener("scroll", update, { passive: true });
      new MutationObserver(update).observe(row, { childList: true, subtree: true, characterData: true });
      if ("ResizeObserver" in window) new ResizeObserver(update).observe(row); else addEventListener("resize", update);
      if (document.fonts) document.fonts.ready.then(update);
      update();
    };
    const scan = () => document.querySelectorAll(ROWS).forEach(wire);
    scan();
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  })();

  if (!$("#mapNote")) greetNewcomer();

  // ---------- Offline ----------
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
    // An installed app is often opened from the background without loading anything, and would then keep running an old version for days: look for a new one on every return
    let looked = Date.now();
    document.addEventListener("visibilitychange", async () => {
      if (document.hidden || Date.now() - looked < 60000) return; looked = Date.now();
      try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (_) {}
    });
    // A new version has just been installed while this page still runs the old one: offer a refresh (never forced, so nothing typed is lost).
    // It says what has changed since the version this phone last knew about (`stans-version`), from whats-new.json. An update that
    // arrived without the message being seen (app closed, or in the background) stays on the list for the next time.
    const SEEN = "stans-version", FIRST = 3;
    const seen = () => { try { return +localStorage.getItem(SEEN) || 0; } catch (_) { return 0; } };
    const setSeen = (n) => { try { localStorage.setItem(SEEN, String(n)); } catch (_) {} };
    const started = appVersion().then((n) => { if (n && !seen()) setSeen(n); return n; });     // asked while the old version is still in charge
    let from = 0;                                                                              // kept for this page, so a second update adds to the list
    async function tellUpdated() {
      const running = await started;
      from = from || seen() || running;
      const [to, all] = await Promise.all([appVersion(), fetch("whats-new.json").then((r) => (r.ok ? r.json() : [])).catch(() => [])]);
      const known = typeof Stan.nickId().pinned === "boolean";
      const news = !from || !Array.isArray(all) ? [] : all.filter((n) => n.v > from && n.v <= to && (!n.area || (Stan.area && n.area === Stan.area.id)) && (!n.nick || known));
      let bar = $("#updBar");
      if (!bar) {
        bar = document.createElement("section");
        bar.id = "updBar"; bar.className = "upd"; bar.setAttribute("role", "status");
        document.body.append(bar);
      }
      bar.innerHTML = `<button class="upd-go" type="button">Ski with Stan has been updated. Tap to refresh</button><button class="upd-x" type="button" aria-label="Later">✕</button>${news.length ? `<p>New since ${versionText(from)}:</p><ul></ul>` : ""}`;
      const ul = bar.querySelector("ul");
      const add = (n) => { const li = document.createElement("li"); li.textContent = n.t + (n.by ? ` Requested by ${n.by}.` : ""); ul.append(li); };
      if (ul) {
        const some = news.length > FIRST + 1 ? FIRST : news.length;      // never a button for just one more
        news.slice(0, some).forEach(add);
        if (some < news.length) {
          const more = document.createElement("button");
          more.type = "button"; more.className = "upd-more"; more.textContent = `Show ${news.length - some} more`;
          more.addEventListener("click", () => { more.remove(); news.slice(some).forEach(add); ul.tabIndex = 0; ul.focus(); });
          ul.after(more);
        }
      }
      // A tap anywhere on it refreshes, except on the cross and "Show more"
      bar.onclick = (e) => {
        if (e.target.closest(".upd-x")) { bar.remove(); from = 0; }
        else if (!e.target.closest(".upd-more")) location.reload();
      };
      const told = () => { if (document.hidden || !to) return; setSeen(to); document.removeEventListener("visibilitychange", told); };
      document.addEventListener("visibilitychange", told); told();
    }
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!had) { had = true; return; }      // first install, nothing old to replace
      tellUpdated();
    });
  }
})();
