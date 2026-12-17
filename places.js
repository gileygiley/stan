// Shared logic for the Eat and Drink pages. The page says which one it is with <body data-mode="eat|drink">.
(() => {
  "use strict";
  const { $, esc } = Stan;
  const MODE = document.body.dataset.mode === "drink" ? "drink" : "eat";

  const CENTRE = { lat: 44.9597573, lon: 6.8831028, label: "Hotel du Col", real: false };
  const MILE = 1609, WIDE = 4828; // 1 mile and 3 miles, in metres
  const WANT = 10;
  const ENDPOINTS = ["https://overpass.private.coffee/api/interpreter", "https://overpass-api.de/api/interpreter"];
  const CACHE_KEY = "stans-places-v1";

  const DRINK_TYPES = new Set(["bar", "pub", "biergarten"]);
  const TYPE_LABEL = { bar: "Bar", pub: "Pub", biergarten: "Beer garden", restaurant: "Restaurant", cafe: "Café", fast_food: "Fast food", alpine_hut: "Mountain hut (rifugio)" };
  const HUT_NAME = /rifug|baita|chalet|h[uü]tte|refuge|ristor|osteria|trattoria|malga|bar\b|snack|capanna/i;

  let me = null;        // where we're searching from
  let radius = MILE;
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
  const fmtDist = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
  const walkMin = (m) => Math.max(1, Math.round(m / 70)); // ~4.2 km/h, allowing for snow and slopes
  const radiusLabel = () => (radius === MILE ? "1 mile" : "3 miles");

  // ---------- data ----------
  function query(lat, lon, r) {
    const around = `(around:${r},${lat},${lon})`;
    const a = '["amenity"~"^(bar|pub|biergarten|restaurant|cafe|fast_food)$"]', h = '["tourism"="alpine_hut"]';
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
      cuisine: t.cuisine ? t.cuisine.split(";")[0].replace(/_/g, " ") : "",
      hours: t.opening_hours || "", phone: t.phone || t["contact:phone"] || "", web: t.website || t["contact:website"] || ""
    };
  }

  // Backup source if the Overpass servers are down: OpenStreetMap's own search service (Nominatim).
  // It runs on different servers but gives fewer details. Only searches for this page's kind of place.
  async function nominatim(centre, r, my) {
    const dLat = r / 111320, dLon = r / (111320 * Math.cos(rad(centre.lat)));
    const box = `${centre.lon - dLon},${centre.lat + dLat},${centre.lon + dLon},${centre.lat - dLat}`;
    const terms = MODE === "drink" ? ["bar", "pub"] : ["restaurant", "cafe", "alpine hut", "rifugio"];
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
            cuisine: t.cuisine ? t.cuisine.split(";")[0].replace(/_/g, " ") : "",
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
    const sub = [TYPE_LABEL[p.type] || p.type, p.cuisine].filter(Boolean).join(" · ");
    const dir = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=walking`;
    const tel = p.phone ? safeTel(p.phone) : "", web = p.web ? safeUrl(p.web) : "";
    const rating = p.rating != null ? `<span class="stars" title="Rating">★ ${esc(p.rating)}/5${p.ratingCount ? ` (${esc(p.ratingCount)})` : ""}</span>` : "";
    return `<article class="place">
      <div class="place-top">
        <div style="min-width:0">
          <b class="place-name">${esc(p.name)}</b>
          <div class="muted" style="font-weight:700;font-size:.88rem">${esc(sub)} ${rating}</div>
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
      </div>
    </article>`;
  }

  function render(places, info) {
    const all = places.filter((p) => p.kind === MODE).map((p) => ({ ...p, d: distance(me, p) })).filter((p) => p.d <= radius).sort((a, b) => a.d - b.d);
    const list = all.slice(0, WANT);
    const noun = MODE === "drink" ? "bars and pubs" : "places to eat";
    let html = "";
    if (list.length) {
      html += `<div class="fine" style="margin:0 2px 10px">Showing ${list.length} of ${all.length} ${noun} within ${radiusLabel()}, nearest first.</div>` + list.map(card).join("");
    } else {
      html += `<div class="card muted">No ${noun} found within ${radiusLabel()}.</div>`;
    }
    if (all.length < WANT && radius === MILE) html += '<button id="widerBtn" class="btn btn-block" type="button" style="margin-top:4px">Search wider (3 miles)</button>';
    if (radius === WIDE) html += '<button id="narrowBtn" class="btn btn-block" type="button" style="margin-top:4px">Back to 1 mile</button>';
    $("#results").innerHTML = html;
    $("#note").textContent = info || "";
    $("#widerBtn")?.addEventListener("click", () => { Stan.buzz(10); radius = WIDE; search(); });
    $("#narrowBtn")?.addEventListener("click", () => { Stan.buzz(10); radius = MILE; search(); });
  }

  function mark(which) {   // highlight whichever position source is in use
    $("#locBtn").classList.toggle("btn-primary", which === "gps");
    $("#centreBtn").classList.toggle("btn-primary", which === "centre");
    $("#locBtn").setAttribute("aria-pressed", which === "gps");
    $("#centreBtn").setAttribute("aria-pressed", which === "centre");
  }
  const skeleton = () => { $("#results").innerHTML = '<div class="skel" style="height:120px;margin-bottom:12px"></div>'.repeat(3); };

  // ---------- flow ----------
  async function search(force) {
    if (!me) return;
    const my = ++seq;          // starting a new search cancels any earlier one
    const here = { ...me };    // the position this search is about
    $("#where").textContent = here.real ? "📍 Using your location" : `🏨 Using ${here.label}`;
    mark(here.real ? "gps" : "centre");
    const cached = readCache();
    // Fresh enough and from about the same spot: just use it, no network needed
    if (!force && cached && cached.pos && cached.r >= radius && Date.now() - cached.t < FRESH_MS && distance(cached.pos, here) < 200) {
      render(cached.places, `Updated ${age(cached.t)}. Tap “Use my location” to refresh.`);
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
        $("#results").innerHTML = `<div class="card"><h2>Can't load places 📡</h2><p class="muted">No signal, or the free map servers are busy. They're often overloaded, so a retry usually works.</p><button id="retryBtn" class="btn btn-primary" type="button">↻ Try again</button><p class="fine" style="margin:10px 0 0;font-family:monospace">${esc(err.message || "")}</p></div>`;
        $("#retryBtn").addEventListener("click", () => { Stan.buzz(10); search(); });
      }
    }
  }

  function useCentre(note, manual) {
    gpsToken++;               // ignore any GPS answer that arrives later
    me = { ...CENTRE };
    $("#note").textContent = note || "";
    search(manual);
  }

  function useGps(manual) {
    if (!("geolocation" in navigator)) { useCentre("This browser can't share a location. Using Hotel du Col."); return; }
    const token = ++gpsToken;
    $("#where").textContent = "📍 Finding you…";
    mark("gps");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (token !== gpsToken) return;   // you've since picked Hotel du Col (or asked again)
        me = { lat: pos.coords.latitude, lon: pos.coords.longitude, label: "your location", real: true };
        $("#note").textContent = "";
        search(manual);
      },
      (err) => {
        if (token !== gpsToken) return;
        useCentre(err.code === 1
          ? "Location is blocked for this site. Allow it in Chrome's site settings (the padlock by the address) to see what's nearest you. Meanwhile here's what is near Hotel du Col."
          : "Couldn't get a GPS fix. Showing places near Hotel du Col; try again outdoors.");
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  }

  $("#locBtn").addEventListener("click", () => { Stan.buzz(10); useGps(true); });
  $("#centreBtn").addEventListener("click", () => { Stan.buzz(10); useCentre("", true); });

  // If location permission was already granted, go straight to results
  // Show the saved list instantly, before the phone has even found its location
  (function showSavedAtOnce() {
    const c = readCache();
    if (!c || !c.places || !c.places.length) return;
    me = c.pos && c.pos.real ? { ...c.pos } : { ...CENTRE };   // never reuse an old saved label
    $("#where").textContent = me.real ? "📍 Last known position" : `🏨 Using ${me.label}`;
    mark(me.real ? "gps" : "centre");
    render(c.places, `Showing places saved ${age(c.t)}.`);
  })();

  if (navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: "geolocation" }).then((s) => {
      if (s.state === "granted") useGps();
      else if (me && me.real && $("#where").textContent.includes("Last known")) $("#note").textContent += " Tap “Use my location” to refresh.";
    }).catch(() => {});
  }
})();
