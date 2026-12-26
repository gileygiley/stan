// Shared logic for the Eat and Drink pages. The page says which one it is with <body data-mode="eat|drink">.
(() => {
  "use strict";
  const { $, esc } = Stan;
  const MODE = document.body.dataset.mode === "drink" ? "drink" : "eat";

  const AREA = Stan.area;
  const CENTRE = { lat: AREA.centre.lat, lon: AREA.centre.lon, label: AREA.centre.label, real: false };
  const MILE = 1609, WIDE = 4828; // 1 mile and 3 miles, in metres
  const WANT = 10;
  const ENDPOINTS = ["https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter"];
  const CACHE_KEY = "stans-places-v1:" + AREA.id;

  const DRINK_TYPES = new Set(["bar", "pub", "biergarten", "nightclub"]);
  const TYPE_LABEL = { bar: "Bar", pub: "Pub", biergarten: "Beer garden", nightclub: "Nightclub", restaurant: "Restaurant", cafe: "Café", fast_food: "Fast food", alpine_hut: "Mountain hut (rifugio)" };
  const HUT_NAME = /rifug|baita|chalet|h[uü]tte|refuge|ristor|osteria|trattoria|malga|bar\b|snack|capanna/i;

  let keepNote = "";    // explanation that stays visible, e.g. why the resort centre is being used
  let me = null;        // where we're searching from
  let radius = MILE;
  if (Stan.units.now.dist === "km") $("#within").textContent = "Within " + Stan.units.dist(MILE);
  let seq = 0;          // each search gets a number; a newer search cancels older ones
  let gpsToken = 0;     // same idea for pending GPS requests

  // ---------- geometry ----------
  const rad = (d) => (d * Math.PI) / 180;
  function distance(a, b) {
    const R = 6371000, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function bearing(a, b) {
    const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
    const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const compass = (deg) => COMPASS[Math.round(deg / 45) % 8];
  const fmtDist = (m) => Stan.units.dist(m);
  const walkMin = (m) => Math.max(1, Math.round(m / 70)); // ~4.2 km/h, allowing for snow and slopes
  const radiusLabel = () => Stan.units.dist(radius);

  // ---------- data ----------
  function query(lat, lon, r) {
    const around = `(around:${r},${lat},${lon})`;
    const a = '["amenity"~"^(bar|pub|biergarten|nightclub|restaurant|cafe|fast_food)$"]', h = '["tourism"="alpine_hut"]';
    return `[out:json][timeout:25];(node${a}${around};way${a}${around};node${h}${around};way${h}${around};);out center;`;
  }

  // Public Overpass servers are often overloaded, so ask all of them at once and use the first good answer.
  async function overpass(lat, lon, r) {
    const body = "data=" + encodeURIComponent(query(lat, lon, r));
    const ctrls = [];
    const attempt = async (base) => {
      const ctrl = new AbortController();
      ctrls.push(ctrl);
      const timer = setTimeout(() => ctrl.abort(), 25000);
      const host = new URL(base).hostname;
      try {
        const res = await fetch(base, { method: "POST", body, signal: ctrl.signal, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
        if (!res.ok) throw new Error(`${host}: HTTP ${res.status}`);
        const txt = await res.text();
        let json;
        try { json = JSON.parse(txt); } catch (_) {
          const flat = txt.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          const found = (txt.match(/<remark>([\s\S]*?)<\/remark>/i) || [])[1] || (flat.match(/(runtime error|parse error|rate_limited|too busy|Dispatcher_Client)[^]*/i) || [])[0] || flat.replace(/.*?ODbL\.?/i, "");
          throw new Error(`${host}: ${found.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160) || "unreadable reply"}`);
        }
        if (!json || !Array.isArray(json.elements)) throw new Error(`${host}: bad reply`);
        if (json.remark && /error|timed out|out of memory/i.test(json.remark) && !json.elements.length) throw new Error(`${host}: ${json.remark.slice(0, 100)}`);
        return json.elements;
      } catch (e) {
        throw new Error(e.name === "AbortError" ? `${host}: timed out` : (e.message.startsWith(host) ? e.message : `${host}: ${e.message}`));
      } finally { clearTimeout(timer); }
    };
    try {
      const out = await Promise.any(ENDPOINTS.map(attempt));
      ctrls.forEach((c) => c.abort());
      return out;
    } catch (agg) {
      throw new Error((agg.errors || [agg]).map((x) => x.message).join(" · "));
    }
  }


  const HINTS = [[/pizz/i, "pizza"], [/gelat/i, "ice cream"], [/pasticc|konditor|bakery|panetter/i, "bakery"], [/cr[eê]per/i, "crêpes"], [/trattor|osteria|ristor/i, "italian"], [/brasserie|bistro/i, "bistro"], [/burger/i, "burgers"], [/sushi/i, "sushi"], [/kebab/i, "kebab"], [/steak|grill/i, "grill"], [/fondue|raclette/i, "fondue"]];
  const yes = (v) => v === "yes" || v === "only";
function extra(t, name) {
  const raw = (t.cuisine || "").split(";").map((c) => c.trim().replace(/_/g, " ")).filter(Boolean);
  let cuisines = [...new Set(raw)].slice(0, 4), guess = false;
  if (!cuisines.length) { const h = HINTS.find(([re]) => re.test(name)); if (h) { cuisines = [h[1]]; guess = true; } }
  const out = {};
  if (cuisines.length) { out.cuisines = cuisines; if (guess) out.guess = true; }
  if (yes(t["diet:vegetarian"]) || yes(t["diet:vegan"])) out.veg = t["diet:vegetarian"] === "only" || t["diet:vegan"] === "only" ? 2 : 1;
  if (yes(t["diet:vegan"])) out.vegan = t["diet:vegan"] === "only" ? 2 : 1;
  if (yes(t["diet:gluten_free"])) out.gf = 1;
  if (yes(t.takeaway)) out.takeaway = 1;
  if (t.outdoor_seating === "yes") out.outdoor = 1;
  return out;
}

  function normalise(el) {
    const t = el.tags || {};
    const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    if (!t.name || lat == null || lon == null) return null;
    let type = t.amenity;
    if (!type && t.tourism === "alpine_hut") {
      // keep staffed huts / rifugi that look like they serve food; skip unmanned bivouacs
      if (t.access === "private" || t.shelter_type === "basic_hut") return null;
      if (!(HUT_NAME.test(t.name) || t.opening_hours || t.phone || t["contact:phone"] || t.website || t["contact:website"])) return null;
      type = "alpine_hut";
    }
    if (!TYPE_LABEL[type]) return null;
    return {
      id: `${el.type}/${el.id}`, name: t.name, lat, lon, type,
      kind: DRINK_TYPES.has(type) ? "drink" : "eat",
      ...extra(t, t.name),
      hours: t.opening_hours || "", phone: t.phone || t["contact:phone"] || "", web: t.website || t["contact:website"] || ""
    };
  }

  // Backup source if the Overpass servers are down: OpenStreetMap's own search service (Nominatim).
  // It runs on different servers but gives fewer details. Only searches for this page's kind of place.
  async function nominatim(centre, r, my) {
    const dLat = r / 111320, dLon = r / (111320 * Math.cos(rad(centre.lat)));
    const box = `${centre.lon - dLon},${centre.lat + dLat},${centre.lon + dLon},${centre.lat - dLat}`;
    const terms = MODE === "drink" ? ["bar", "pub", "nightclub"] : ["restaurant", "cafe", "alpine hut", "rifugio"];
    const out = new Map();
    for (let i = 0; i < terms.length; i++) {
      if (i) await new Promise((res) => setTimeout(res, 1100)); // their usage policy: one request per second
      if (my !== seq) throw new Error("cancelled");
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(terms[i])}&viewbox=${box}&bounded=1&limit=40&extratags=1&accept-language=en`;
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) throw new Error("HTTP " + res.status);
        for (const x of await res.json()) {
          const type = x.type, name = x.name || "";
          if (!name || !TYPE_LABEL[type]) continue;
          const t = x.extratags || {};
          out.set(`${x.osm_type}/${x.osm_id}`, {
            id: `${x.osm_type}/${x.osm_id}`, name, lat: +x.lat, lon: +x.lon, type,
            kind: DRINK_TYPES.has(type) ? "drink" : "eat",
            ...extra(t, name),
            hours: t.opening_hours || "", phone: t.phone || t["contact:phone"] || "", web: t.website || t["contact:website"] || ""
          });
        }
      } catch (e) {
        throw new Error(`nominatim: ${e.name === "AbortError" ? "timed out" : e.message}`);
      } finally { clearTimeout(timer); }
    }
    return [...out.values()];
  }

  const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch (_) { return null; } };
  const saveCache = (places, pos, r) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), pos: { lat: pos.lat, lon: pos.lon, real: !!pos.real, label: pos.label }, r, places })); } catch (_) {} };
  const FRESH_MS = 10 * 60 * 1000;   // within 10 minutes and ~200 m, reuse the saved list without asking the servers
  function age(t) {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    const h = Math.round(m / 60);
    return h < 24 ? h + " h ago" : Math.round(h / 24) + " d ago";
  }

  // ---------- rendering ----------
  const safeUrl = (u) => { try { const x = new URL(/^https?:/i.test(u) ? u : "https://" + u); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch (_) { return ""; } };
  const safeTel = (p) => p.replace(/[^\d+]/g, "");

  function hoursLine(p) {
    if (!p.hours) return '<div class="fine" style="margin-top:6px">🕒 Hours not listed</div>';
    const st = Hours.status(p.hours, Hours.italyNow());
    if (st.state === "open") return `<div class="hrs"><span class="pill ${st.soon ? "warn" : "ok"}">Open</span> <span>${esc(st.text)}</span></div>`;
    if (st.state === "closed") return `<div class="hrs"><span class="pill closed">Closed</span> <span>${esc(st.text)}</span></div>`;
    return `<div class="fine" style="margin-top:6px">🕒 ${esc(p.hours.length > 80 ? p.hours.slice(0, 77) + "…" : p.hours)}</div>`;
  }

  function card(p) {
    const b = bearing(me, p);
    const cu = (p.cuisines && p.cuisines.length ? p.cuisines : p.cuisine ? [p.cuisine] : []).slice(0, 3).map((c) => c.charAt(0).toUpperCase() + c.slice(1));
    const sub = [TYPE_LABEL[p.type] || p.type, cu.length ? (p.guess ? "probably " : "") + cu.join(" · ") : ""].filter(Boolean).join(" · ");
    const tags = [p.veg ? "🌱 Vegetarian options" : "", p.vegan ? "🌿 Vegan options" : "", p.gf ? "🌾 Gluten-free" : "", p.takeaway ? "🥡 Takeaway" : "", p.outdoor ? "☀️ Terrace" : ""].filter(Boolean);
    const apres = p.apres ? '<span class="badge" style="margin-left:6px">🍻 Après</span>' : "";
    const dir = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=walking`;
    const tel = p.phone ? safeTel(p.phone) : "", web = p.web ? safeUrl(p.web) : "";
    const rating = p.rating != null ? `<span class="stars" title="Rating">★ ${esc(p.rating)}/5${p.ratingCount ? ` (${esc(p.ratingCount)})` : ""}</span>` : "";
    return `<article class="place">
      <div class="place-top">
        <div style="min-width:0">
          <b class="place-name">${esc(p.name)}</b>
          <div class="muted" style="font-weight:700;font-size:.88rem">${esc(sub)} ${rating}${apres}</div>
          ${tags.length ? `<div class="tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}
          ${p.note || p.tip ? `<div class="fine" style="margin-top:4px">${esc(p.note || p.tip)}</div>` : ""}
        </div>
        <div class="place-dist" title="Straight-line distance">
          <span class="arrow" style="transform:rotate(${Math.round(b)}deg)" aria-hidden="true">↑</span>
          <b>${fmtDist(p.d)}</b>
          <small>${compass(b)} · ~${walkMin(p.d)} min</small>
        </div>
      </div>
      ${hoursLine(p)}
      <div class="row" style="margin-top:10px;flex-wrap:wrap">
        <a class="btn btn-primary btn-sm" href="${dir}" target="_blank" rel="noopener noreferrer">🧭 Directions</a>
        ${tel ? `<a class="btn btn-sm" href="tel:${esc(tel)}">📞 Call</a>` : ""}
        ${web ? `<a class="btn btn-sm" href="${esc(web)}" target="_blank" rel="noopener noreferrer">🌐 Website</a>` : ""}
        <button class="btn btn-sm" type="button" data-meet="${esc(p.id)}">🤝 Meet here</button>
      </div>
    </article>`;
  }

  // ---------- Hand-picked après-ski venues (Drink page only) ----------
  const GEO_KEY = "stans-apres-geo-v1";
  let apres = [], lastPlaces = [], lastInfo = "", rendered = false;
  const geoCache = () => { try { return JSON.parse(localStorage.getItem(GEO_KEY) || "{}"); } catch (_) { return {}; } };
  const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function withApres(places) {
    if (MODE !== "drink") return places;
    const geo = geoCache(), out = places.map((p) => ({ ...p, apres: p.apres || /apres|igloo|i\.gloo/.test(norm(p.name)) || undefined })), used = new Set();
    for (const v of apres) {
      const hit = out.find((p) => !used.has(p) && v.match.some((m) => norm(p.name).includes(norm(m))));
      if (hit) { used.add(hit); hit.apres = true; hit.note = v.note; hit.kind = "drink"; continue; }
      const g = v.lat != null ? { lat: v.lat, lon: v.lon } : geo[v.name];
      if (g && g.lat != null) out.push({ id: "apres/" + v.name, name: v.name, lat: g.lat, lon: g.lon, type: "bar", kind: "drink", apres: true, note: v.note, hours: "", phone: "", web: "", cuisine: "" });
    }
    return out;
  }
  async function loadApres() {
    if (MODE !== "drink") return;
    if (!AREA.apres) return;   // hand-picked après venues exist only for some resorts
    try { apres = (await (await fetch(AREA.apres)).json()).venues || []; } catch (_) { return; }
    const serverMiss = new Set();   // venues the server already tried and couldn't find
    // Coordinates saved by the "Update places" job (apres-geo.json): no lookups needed on the phone
    try {
      const g = (await (await fetch("apres-geo.json")).json())[AREA.id] || {};
      const geo0 = geoCache();
      for (const [n, c] of Object.entries(g)) { if (c && c.lat != null) geo0[n] = { lat: c.lat, lon: c.lon, t: Date.now() }; else if (c === null) serverMiss.add(n); }
      try { localStorage.setItem(GEO_KEY, JSON.stringify(geo0)); } catch (_) {}
    } catch (_) {}
    if (rendered) render(lastPlaces, lastInfo);
    // Look up venues OpenStreetMap search can find, once each, and remember the answer (one request per second).
    const geo = geoCache();
    for (const v of apres) {
      if (v.lat != null || !v.q || serverMiss.has(v.name)) continue;
      const old = geo[v.name];
      if (old && Date.now() - old.t < (old.lat != null ? 90 : 7) * 864e5) continue;   // known for 90 days; misses retried after a week
      await new Promise((r) => setTimeout(r, 1100));
      try {
        const box = `${CENTRE.lon - 0.04},${CENTRE.lat + 0.03},${CENTRE.lon + 0.04},${CENTRE.lat - 0.03}`;
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(v.q)}&viewbox=${box}&bounded=1&limit=1`);
        if (!res.ok) continue;
        const j = await res.json();
        geo[v.name] = j[0] ? { lat: +j[0].lat, lon: +j[0].lon, t: Date.now() } : { lat: null, t: Date.now() };
        try { localStorage.setItem(GEO_KEY, JSON.stringify(geo)); } catch (_) {}
        if (j[0] && rendered) render(lastPlaces, lastInfo);
      } catch (_) { /* offline: try again next visit */ }
    }
  }

  // Hand-picked one-line notes (eat-notes.json), matched on the venue name
  let notes = [];
  const fold = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  async function loadNotes() {
    if (MODE !== "eat") return;
    try { notes = ((await (await fetch("eat-notes.json")).json())[AREA.id] || []).map((n) => ({ ...n, k: fold(n.m) })); } catch (_) {}
    if (rendered) render(lastPlaces, lastInfo);
  }
  const tipFor = (name) => { const f = fold(name); const n = notes.find((x) => (x.x ? f === x.k : f.includes(x.k))); return n ? n.t : ""; };

  // Filter chips (Eat page only), built from what is actually nearby
  let filter = "all";
  const cuOf = (p) => (p.cuisines && p.cuisines.length ? p.cuisines : p.cuisine ? [p.cuisine] : []).map((c) => c.toLowerCase());
  function filterDefs(all) {
    const defs = [["all", "All", () => true]];
    const n = (fn) => all.filter(fn).length;
    if (n((p) => p.type === "alpine_hut")) defs.push(["hut", "Mountain huts", (p) => p.type === "alpine_hut"]);
    if (n((p) => p.veg)) defs.push(["veg", "🌱 Vegetarian", (p) => !!p.veg]);
    if (n((p) => p.vegan)) defs.push(["vegan", "🌿 Vegan", (p) => !!p.vegan]);
    if (n((p) => p.takeaway)) defs.push(["take", "🥡 Takeaway", (p) => !!p.takeaway]);
    const counts = {};
    for (const p of all) for (const c of new Set(cuOf(p))) counts[c] = (counts[c] || 0) + 1;
    Object.entries(counts).filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5)
      .forEach(([c]) => defs.push(["c:" + c, c.charAt(0).toUpperCase() + c.slice(1), (p) => cuOf(p).includes(c)]));
    return defs;
  }

  function render(places, info) {
    lastPlaces = places; lastInfo = info; rendered = true;
    places = withApres(places);
    const base = places.filter((p) => p.kind === MODE).map((p) => ({ ...p, d: distance(me, p), tip: MODE === "eat" ? tipFor(p.name) : "" })).filter((p) => p.d <= radius).sort((a, b) => a.d - b.d);
    let all = base;
    if (MODE === "eat" && $("#filters")) {
      const defs = filterDefs(base);
      if (!defs.some((d) => d[0] === filter)) filter = "all";
      all = base.filter(defs.find((d) => d[0] === filter)[2]);
      $("#filters").hidden = defs.length < 3;
      $("#filters").replaceChildren(...defs.map(([id, label]) => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = label; b.setAttribute("aria-pressed", id === filter);
        b.addEventListener("click", () => { Stan.buzz(8); filter = id; render(lastPlaces, lastInfo); });
        return b;
      }));
    }
    const list = all.slice(0, WANT);
    const noun = MODE === "drink" ? "bars and pubs" : "places to eat";
    let html = "";
    if (list.length) {
      html += `<div class="fine" style="margin:0 0 10px">Showing ${list.length} of ${all.length} ${noun} within ${radiusLabel()}, nearest first.</div>` + list.map(card).join("");
    } else {
      html += `<div class="card muted">No ${noun} found within ${radiusLabel()}.</div>`;
    }
    if (all.length < WANT && radius === MILE) html += `<button id="widerBtn" class="btn btn-block" type="button" style="margin-top:4px">Search wider (${fmtDist(WIDE)})</button>`;
    if (radius === WIDE) html += `<button id="narrowBtn" class="btn btn-block" type="button" style="margin-top:4px">Back to ${fmtDist(MILE)}</button>`;
    $("#results").innerHTML = html;
    $("#note").textContent = [keepNote, info].filter(Boolean).join(" ");
    $("#widerBtn")?.addEventListener("click", () => { Stan.buzz(10); radius = WIDE; search(); });
    $("#narrowBtn")?.addEventListener("click", () => { Stan.buzz(10); radius = MILE; search(); });
  }

  $("#results").addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-meet]"), p = b && withApres(lastPlaces).find((x) => String(x.id) === b.dataset.meet);
    if (p) { Stan.buzz(10); Meet.open({ name: p.name, lat: p.lat, lon: p.lon }); }
  });

  function mark(which) {   // highlight whichever position source is in use
    $("#locBtn").classList.toggle("btn-primary", which === "gps");
    $("#centreBtn").classList.toggle("btn-primary", which === "centre");
    $("#locBtn").setAttribute("aria-pressed", which === "gps");
    $("#centreBtn").setAttribute("aria-pressed", which === "centre");
  }
  const skeleton = () => { $("#results").innerHTML = '<div class="skel" style="height:120px;margin-bottom:12px"></div>'.repeat(3); };

  // ---------- flow ----------
  // Saved places written by the "Update places" job (places.json): no dependence on busy public map servers.
  let bundled;   // undefined = not tried yet, null = unavailable
  async function loadBundled() {
    if (bundled !== undefined) return bundled;
    try {
      const res = await fetch("places.json", { cache: "no-cache" });
      if (!res.ok) throw 0;
      const j = await res.json();
      const x = j.areas && j.areas[AREA.id];
      bundled = x && x.items && x.items.length ? { items: x.items, checked: x.checked || j.updated } : null;
    } catch (_) { bundled = null; }
    return bundled;
  }
  const dd = (iso) => { try { return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit" }); } catch (_) { return ""; } };

  async function search(force) {
    if (!me) return;
    const my = ++seq;          // starting a new search cancels any earlier one
    const here = { ...me };    // the position this search is about
    $("#where").textContent = here.real ? "📍 Using your location" : `🏨 Using ${here.label}`;
    mark(here.real ? "gps" : "centre");
    const saved = await loadBundled();
    if (my !== seq) return;
    // Saved map data covers the resort: use it (and only go to the live servers if nothing of it is near this spot)
    if (saved && saved.items.some((x) => distance(here, x) <= WIDE)) {
      render(saved.items, `Places from saved map data${saved.checked ? ` (${dd(saved.checked)})` : ""}; opening hours may have changed.`);
      return;
    }
    const cached = readCache();
    // Fresh enough and from about the same spot: just use it, no network needed
    if (!force && cached && cached.pos && cached.r >= radius && Date.now() - cached.t < FRESH_MS && distance(cached.pos, here) < 200) {
      render(cached.places, `Updated ${age(cached.t)}. Tap “My location” to refresh.`);
      return;
    }
    if (cached) render(cached.places, `Showing places saved ${age(cached.t)} while we fetch fresh ones…`); else skeleton();
    try {
      let places, via = "";
      try {
        places = (await overpass(here.lat, here.lon, radius)).map(normalise).filter(Boolean);
      } catch (e1) {
        if (my !== seq) return;
        $("#note").textContent = "Main map servers are busy. Trying a backup service…";
        try { places = await nominatim(here, radius, my); via = "Used a backup map service, so opening hours and phone numbers may be missing."; }
        catch (e2) { throw new Error(`${e1.message} · ${e2.message}`); }
      }
      if (my !== seq) return;
      const merged = new Map((cached?.places || []).map((p) => [p.id, p]));
      places.forEach((p) => merged.set(p.id, p));
      saveCache([...merged.values()].map((p) => ({ ...p, d: distance(here, p) })).sort((a, b) => a.d - b.d).slice(0, 400).map(({ d, ...p }) => p), here, radius);
      render(places, via || "Updated just now.");
    } catch (err) {
      if (my !== seq || err.message.includes("cancelled")) return;
      if (cached && cached.places.length) render(cached.places, `⚠️ Couldn't refresh. Showing places saved ${age(cached.t)}, with distances from where you are now.`);
      else {
        $("#results").innerHTML = `<div class="card"><h2>Can't load places</h2><p class="muted">No signal, or the free map servers are busy. They're often overloaded, so a retry usually works.</p><button id="retryBtn" class="btn btn-primary" type="button">↻ Try again</button><p class="fine" style="margin:10px 0 0;font-family:monospace">${esc(err.message || "")}</p></div>`;
        $("#retryBtn").addEventListener("click", () => { Stan.buzz(10); search(); });
      }
    }
  }

  function useCentre(note, manual) {
    gpsToken++;               // ignore any GPS answer that arrives later
    me = { ...CENTRE };
    keepNote = note || "";
    $("#note").textContent = keepNote;
    search(manual);
  }

  const NEAR = (lat, lon) => distance({ lat, lon }, CENTRE) < 300000;
  const NOT_HERE = `You're not near ${AREA.name}, so this shows places near ${CENTRE.label}. Tap “My location” to search from where you are.`;
  // "Here" = within about 300 km of the resort (no lookup service needed)
  const inCountry = async (p) => distance(p, CENTRE) < 300000;

  function useGps(manual) {
    if (!("geolocation" in navigator)) { useCentre(`This browser can't share a location. Using ${CENTRE.label}.`); return; }
    const token = ++gpsToken;
    $("#where").textContent = "📍 Finding you…";
    mark("gps");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (token !== gpsToken) return;   // you've since picked the resort centre (or asked again)
        const spot = { lat: pos.coords.latitude, lon: pos.coords.longitude, label: "your location", real: true };
        if (manual) { me = spot; keepNote = ""; $("#note").textContent = ""; search(true); return; }
        // Automatic start: only use your position if you're in the resort's country, otherwise plan from the resort centre
        inCountry(spot).then((yes) => {
          if (token !== gpsToken) return;
          if (yes) { me = spot; keepNote = ""; $("#note").textContent = ""; search(false); }
          else useCentre(NOT_HERE);
        });
      },
      (err) => {
        if (token !== gpsToken) return;
        useCentre(err.code === 1
          ? `Location is blocked for this site. Allow it in Chrome's site settings (the padlock by the address) to see what's nearest you. Meanwhile here's what is near ${CENTRE.label}.`
          : `Couldn't get a GPS fix. Showing places near ${CENTRE.label}; try again outdoors.`);
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  }

  $("#locBtn").addEventListener("click", () => { Stan.buzz(10); useGps(true); });
  $("#centreBtn").addEventListener("click", () => { Stan.buzz(10); useCentre("", true); });

  $("#centreBtn").textContent = "🏨 " + CENTRE.label;
  loadApres();
  loadNotes();

  // Show the saved list instantly, before the phone has even found its location
  (function showSavedAtOnce() {
    const c = readCache();
    if (!c || !c.places || !c.places.length) return;
    me = c.pos && c.pos.real && NEAR(c.pos.lat, c.pos.lon) ? { ...c.pos } : { ...CENTRE };   // never reuse an old saved label
    $("#where").textContent = me.real ? "📍 Last known position" : `🏨 Using ${me.label}`;
    mark(me.real ? "gps" : "centre");
    render(c.places, `Showing places saved ${age(c.t)}.`);
  })();

  // Start-up: in the resort's country (or already allowed to see your position) -> use your location. Elsewhere -> plan from the resort centre.
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) { return ""; } })();
  const looksItalian = tz === AREA.tz || (AREA.alsoTz || []).includes(tz) || (AREA.cc === "it" && /^Europe\/(Rome|Vatican|San_Marino)$/.test(tz));
  const startAway = () => useCentre(NOT_HERE);
  if (navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: "geolocation" }).then((s) => {
      if (s.state === "granted" || looksItalian) useGps(false);   // granted: we can check where you are. Italian clock: ask for permission
      else startAway();
    }).catch(() => { looksItalian ? useGps(false) : startAway(); });
  } else { looksItalian ? useGps(false) : startAway(); }
})();
