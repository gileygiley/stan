// Lifts page: nearby lifts from OpenStreetMap, nearest first, with type, details and opening hours where mapped.
(() => {
  "use strict";
  const { $, esc } = Stan;
  const AREA = Stan.area;
  const CENTRE = { lat: AREA.centre.lat, lon: AREA.centre.lon, label: AREA.centre.label };
  const NEAR_KM = 50;                          // further than this from the resort: plan from the centre instead
  const R_DEFAULT = 4000, R_WIDE = 12000;      // metres
  const ENDPOINTS = ["https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter"];
  const CACHE_KEY = "stans-lifts-v1:" + AREA.id;
  const PAGE = 20;

  const TYPES = {
    cable_car: { label: "Cable car", group: "gondola", icon: "🚠" },
    gondola: { label: "Gondola", group: "gondola", icon: "🚡" },
    mixed_lift: { label: "Gondola + chair", group: "gondola", icon: "🚡" },
    chair_lift: { label: "Chairlift", group: "chair", icon: "🚠" },
    drag_lift: { label: "Drag lift", group: "drag", icon: "⛷️" },
    "t-bar": { label: "T-bar", group: "drag", icon: "⛷️" },
    "j-bar": { label: "J-bar", group: "drag", icon: "⛷️" },
    platter: { label: "Button lift", group: "drag", icon: "⛷️" },
    rope_tow: { label: "Rope tow", group: "drag", icon: "⛷️" },
    magic_carpet: { label: "Magic carpet", group: "carpet", icon: "🧸" }
  };
  const FILTERS = [["all", "All"], ["gondola", "Gondolas"], ["chair", "Chairlifts"], ["drag", "Drags"], ["carpet", "Carpets"]];

  let me = null, radius = R_DEFAULT, filter = "all", shown = PAGE, lifts = [], lastInfo = "";
  let seq = 0, gpsToken = 0, keepNote = "";

  const rad = (d) => (d * Math.PI) / 180;
  function distance(a, b) {
    const R = 6371000, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  const fmtDist = (m) => Stan.units.dist(m);

  // ---------- data ----------
  function query(lat, lon, r) {
    const t = Object.keys(TYPES).join("|");
    return `[out:json][timeout:25];(way["aerialway"~"^(${t})$"](around:${r},${lat},${lon}););out center tags;`;
  }
  async function overpass(lat, lon, r) {
    const body = "data=" + encodeURIComponent(query(lat, lon, r));
    const ctrls = [];
    const attempt = async (base) => {
      const ctrl = new AbortController(); ctrls.push(ctrl);
      const timer = setTimeout(() => ctrl.abort(), 25000);
      const host = new URL(base).hostname;
      try {
        const res = await fetch(base, { method: "POST", body, signal: ctrl.signal, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
        if (!res.ok) throw new Error(`${host}: HTTP ${res.status}`);
        const text = await res.text();
        let j; try { j = JSON.parse(text); } catch (_) { throw new Error(`${host}: ${text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120)}`); }
        if (!Array.isArray(j.elements)) throw new Error(`${host}: unexpected reply`);
        return j.elements;
      } catch (e) {
        throw new Error(e.name === "AbortError" ? `${host}: timed out` : (e.message || `${host}: failed`));
      } finally { clearTimeout(timer); }
    };
    try {
      const out = await Promise.any(ENDPOINTS.map(attempt));
      ctrls.forEach((c) => c.abort());
      return out;
    } catch (agg) {
      throw new Error((agg.errors || [agg]).map((e) => e.message).join(" · "));
    }
  }

  function normalise(el) {
    const t = el.tags || {}, type = t.aerialway;
    if (!TYPES[type]) return null;
    const c = el.center || (el.lat != null ? { lat: el.lat, lon: el.lon } : null);
    if (!c) return null;
    const name = t.name || t["name:en"] || (t.ref ? `Lift ${t.ref}` : "");
    const bits = [];
    if (t["aerialway:occupancy"]) bits.push(`${t["aerialway:occupancy"]}-${type === "gondola" || type === "cable_car" ? "person" : "seater"}`);
    if (t["aerialway:detachable"] === "yes") bits.push("detachable");
    if (t["aerialway:bubble"] === "yes") bits.push("bubble");
    if (t["aerialway:heating"] === "yes") bits.push("heated seats");
    if (t["aerialway:duration"]) bits.push(`${t["aerialway:duration"]} min ride`);
    if (t["aerialway:capacity"]) bits.push(`${t["aerialway:capacity"]}/hr`);
    return { id: el.id, name, type, lat: c.lat, lon: c.lon, hours: t.opening_hours || t["aerialway:opening_hours"] || "", bits, ref: t.ref || "" };
  }
  function dedupe(list) {   // many lifts are mapped twice (two ways of the same name side by side)
    const seen = new Map();
    for (const l of list) {
      const k = l.name ? l.name.toLowerCase() + "|" + l.type : "id" + l.id;
      const prev = seen.get(k);
      if (!prev || (!prev.hours && l.hours)) seen.set(k, l);
    }
    return [...seen.values()];
  }

  const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch (_) { return null; } };
  const saveCache = (items, pos, r) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), pos: { lat: pos.lat, lon: pos.lon }, r, items })); } catch (_) {} };
  function age(t) {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
  }

  // ---------- display ----------
  // The resort's own times for this lift (route-checks.js), or null when it publishes none.
  let report = null;
  const todayIso = (n) => `${n.y}-${String(n.m).padStart(2, "0")}-${String(n.d).padStart(2, "0")}`;
  function resortTimes(l) {
    const T = RouteChecks.liftTimes(AREA.id, l, report, { day: todayIso(Hours.italyNow()) });
    return T.kind === "assumed" || T.open == null ? null : T;
  }
  fetch("lift-status.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((j) => { report = (j && j.areas && j.areas[AREA.id]) || null; if (report && lifts.length) render(); }).catch(() => {});
  function status(l) {
    const T = resortTimes(l);
    if (T) {
      const day = RouteChecks.dShort(T.date), hrs = `${RouteChecks.hhmm(T.open)} to ${RouteChecks.hhmm(T.close)}${T.down != null && T.down !== T.close ? `, last ride down ${RouteChecks.hhmm(T.down)}` : ""}`;
      if (T.status) {                                             // a pill only for today's report; an older one is just quoted
        const n = Hours.italyNow(), m = n.h * 60 + n.mi, today = T.date === todayIso(n), on = today && T.status === "open" && m >= T.open && m < T.close;
        return { kind: on ? "open" : "none", html: `<div class="hrs">${today ? `<span class="pill ${on ? "ok" : "closed"}">${on ? "Open" : "Closed"}</span> ` : ""}<span>${hrs}</span></div><div class="fine">Listed as ${T.status} in the resort's report for ${day}</div>` };
      }
      return { kind: "none", html: `<div class="hrs"><span>🕒 ${hrs}</span></div><div class="fine">Published by the resort, read ${day}${T.maybe ? ". It may not be running yet" : ""}</div>` };
    }
    if (!l.hours) return { kind: "none", html: '<div class="fine" style="margin-top:6px">🕒 Opening times not listed</div>' };
    const st = Hours.status(l.hours, Hours.italyNow());
    if (st.state === "open") return { kind: "open", html: `<div class="hrs"><span class="pill ${st.soon ? "warn" : "ok"}">Open</span> <span>${esc(st.text)}</span></div>` };
    if (st.state === "closed") return { kind: "closed", html: `<div class="hrs"><span class="pill closed">Closed</span> <span>${esc(st.text)}</span></div>` };
    return { kind: "none", html: `<div class="fine" style="margin-top:6px">🕒 ${esc(l.hours.length > 80 ? l.hours.slice(0, 77) + "…" : l.hours)}</div>` };
  }
  const fmtEle = (e) => (e != null ? Stan.units.height(Number(e)) : "");
  function endLabel(end, fallback) {
    if (!end) return esc(fallback);
    const name = end.n ? esc(end.n) : esc(fallback);
    return end.e != null ? `${name} <span class="muted">(${fmtEle(end.e)})</span>` : name;
  }
  function route(l) {
    if (!(l.from || l.to)) return "";
    const climb = l.from && l.to && l.from.e != null && l.to.e != null ? l.to.e - l.from.e : null;
    const guess = [l.from, l.to].some((x) => x && x.s === 2);
    return `<div style="margin-top:6px;font-weight:700;font-size:.92rem">⬆ ${endLabel(l.from, "Lower station")} → ${endLabel(l.to, "Upper station")}</div>` +
      (climb && climb > 0 ? `<div class="fine">${Stan.units.height(climb)} climb${guess ? " · names are nearby places" : ""}</div>` : guess ? '<div class="fine">Names are nearby places, not official station names</div>' : "");
  }
  function card(l) {
    const T = TYPES[l.type], st = status(l), note = RouteChecks.liftNote(AREA.id, l.name);
    const dir = `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}&travelmode=walking`;
    return `<article class="place">
      <div class="place-top">
        <div style="min-width:0">
          <b class="place-name">${esc(l.name || "Unnamed lift")}</b>
          <div class="muted" style="font-weight:700;font-size:.88rem">${T.icon} ${esc(T.label)}</div>
          ${l.bits.length ? `<div class="fine" style="margin-top:3px">${esc(l.bits.join(" · "))}</div>` : ""}
          ${route(l)}
        </div>
        <div class="place-dist" title="Straight-line distance"><b>${fmtDist(l.d)}</b><small>from ${me.real ? "you" : esc(CENTRE.label)}</small></div>
      </div>
      ${st.html}
      ${note ? `<p style="margin:8px 0 0;font-weight:700">🎫 ${esc(note)}</p>` : ""}
      <div class="row" style="margin-top:10px;flex-wrap:wrap"><a class="btn btn-primary btn-sm" href="${dir}" target="_blank" rel="noopener noreferrer">🧭 Directions</a><button class="btn btn-sm" type="button" data-meet="${esc(l.id)}">🤝 Meet here</button></div>
    </article>`;
  }
  function drawFilters() {
    $("#filters").replaceChildren(...FILTERS.map(([id, label]) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label; b.setAttribute("aria-pressed", id === filter);
      b.addEventListener("click", () => { Stan.buzz(8); filter = id; shown = PAGE; drawFilters(); render(); });
      return b;
    }));
  }
  function render() {
    if (!me) return;
    const all = lifts.map((l) => ({ ...l, d: distance(me, l) })).filter((l) => l.d <= radius).sort((a, b) => a.d - b.d);
    const sel = filter === "all" ? all : all.filter((l) => TYPES[l.type].group === filter);
    const withHours = all.filter((l) => l.hours || resortTimes(l)).length;
    const openNow = all.filter((l) => status(l).kind === "open").length;
    let html = "";
    if (sel.length) {
      html += `<div class="fine" style="margin:0 0 10px">${sel.length} lift${sel.length === 1 ? "" : "s"} within ${fmtDist(radius)}, nearest first.${all.length ? ` ${withHours} of ${all.length} have opening times${openNow ? `; ${openNow} open now` : ""}.` : ""}</div>`;
      html += sel.slice(0, shown).map(card).join("");
      if (sel.length > shown) html += `<button id="moreBtn" class="btn btn-block" type="button" style="margin-top:4px">Show more (${sel.length - shown} left)</button>`;
    } else {
      html += `<div class="card muted">No ${filter === "all" ? "lifts" : "lifts of this type"} found within ${fmtDist(radius)}.</div>`;
    }
    if (radius === R_DEFAULT) html += `<button id="widerBtn" class="btn btn-block" type="button" style="margin-top:4px">Search wider (${fmtDist(R_WIDE)})</button>`;
    else html += `<button id="narrowBtn" class="btn btn-block" type="button" style="margin-top:4px">Back to ${fmtDist(R_DEFAULT)}</button>`;
    $("#results").innerHTML = html;
    $("#note").textContent = [keepNote, lastInfo].filter(Boolean).join(" ");
    $("#moreBtn")?.addEventListener("click", () => { shown += PAGE; render(); });
    $("#widerBtn")?.addEventListener("click", () => { Stan.buzz(10); radius = R_WIDE; shown = PAGE; search(true); });
    $("#narrowBtn")?.addEventListener("click", () => { Stan.buzz(10); radius = R_DEFAULT; shown = PAGE; search(); });
  }
  $("#results").addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-meet]"), l = b && lifts.find((x) => String(x.id) === b.dataset.meet);
    if (l) { Stan.buzz(10); Meet.open(Meet.liftPlace(l)); }
  });
  const skeleton = () => { $("#results").innerHTML = '<div class="skel" style="height:110px;margin-bottom:12px"></div>'.repeat(3); };
  function mark(which) {
    $("#locBtn").classList.toggle("btn-primary", which === "gps");
    $("#centreBtn").classList.toggle("btn-primary", which === "centre");
    $("#locBtn").setAttribute("aria-pressed", which === "gps");
    $("#centreBtn").setAttribute("aria-pressed", which === "centre");
  }

  // ---------- flow ----------
  // Saved lift data written by the "Update lifts" job (lifts.json). No dependence on busy public map servers.
  let bundled;   // undefined = not tried yet, null = unavailable
  async function loadBundled() {
    if (bundled !== undefined) return bundled;
    try {
      const res = await fetch("lifts.json", { cache: "no-cache" });
      if (!res.ok) throw 0;
      const j = await res.json();
      const a = j.areas && j.areas[AREA.id];
      bundled = a && a.items && a.items.length ? { items: a.items, checked: a.checked || j.updated } : null;
    } catch (_) { bundled = null; }
    return bundled;
  }
  const dateOf = (iso) => { try { return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit" }); } catch (_) { return ""; } };

  async function search(force) {
    const my = ++seq;
    const b = await loadBundled();
    if (my !== seq) return;
    if (b) {
      lifts = dedupe(b.items);
      lastInfo = `Lift list from saved map data${b.checked ? ` (${dateOf(b.checked)})` : ""}.`;
      render();
      return;
    }
    const c = readCache();
    const near = c && c.pos && distance(c.pos, me) < 1500 && c.r >= radius;
    if (near) { lifts = c.items; lastInfo = `Lift list saved ${age(c.t)}.`; render(); }
    else skeleton();
    if (near && !force && Date.now() - c.t < 6 * 3600e3) return;
    if (near) { lastInfo = `Showing the lift list saved ${age(c.t)} while we check for updates…`; render(); }
    try {
      const els = await overpass(me.lat, me.lon, radius);
      if (my !== seq) return;
      lifts = dedupe(els.map(normalise).filter(Boolean));
      saveCache(lifts, me, radius);
      lastInfo = "Updated just now.";
      render();
    } catch (e) {
      if (my !== seq) return;
      if (near) { lastInfo = `Couldn't refresh (${e.message}). Showing the list saved ${age(c.t)}.`; render(); return; }
      $("#results").innerHTML = `<div class="card"><b>Can't load lifts</b><p class="muted" style="margin:6px 0 10px">The map servers are busy or there's no signal. Try again in a minute.</p><button id="retryBtn" class="btn btn-primary" type="button">Try again</button><p class="fine" style="margin:10px 0 0;word-break:break-word">${esc(e.message)}</p></div>`;
      $("#retryBtn").addEventListener("click", () => search(true));
    }
  }
  function useCentre(note) {
    gpsToken++;
    me = { lat: CENTRE.lat, lon: CENTRE.lon, real: false };
    keepNote = note || "";
    $("#where").textContent = `🏨 Using ${CENTRE.label}`;
    mark("centre"); search(true);
  }
  function useGps(manual) {
    const tok = ++gpsToken;
    if (!navigator.geolocation) { useCentre(`This browser can't share a location. Using ${CENTRE.label}.`); return; }
    $("#where").textContent = "📍 Finding you…"; mark("gps");
    navigator.geolocation.getCurrentPosition((pos) => {
      if (tok !== gpsToken) return;
      const p = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      if (distance(p, CENTRE) > NEAR_KM * 1000) { useCentre(`You're not near ${AREA.name}, so this shows lifts around ${CENTRE.label}.`); return; }
      me = { ...p, real: true }; keepNote = "";
      $("#where").textContent = "📍 Using your location"; mark("gps"); search(manual);
    }, (err) => {
      if (tok !== gpsToken) return;
      useCentre(err && err.code === 1 ? `Location is blocked for this site, so this shows lifts around ${CENTRE.label}.` : `Couldn't get a GPS fix. Showing lifts around ${CENTRE.label}.`);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }

  $("#locBtn").addEventListener("click", () => { Stan.buzz(10); useGps(true); });
  $("#centreBtn").addEventListener("click", () => { Stan.buzz(10); useCentre(""); });
  $("#centreBtn").textContent = "🏨 " + CENTRE.label;
  const live = (AREA.links && AREA.links[0] && AREA.links[0].url) || "";
  if (live) { $("#liveLink").href = live; $("#liveLink").textContent = (AREA.links[0].title || "Official lift status") + " ↗"; } else $("#liveCard").hidden = true;
  drawFilters();

  // Start: show saved lifts at once, then work out where we are
  const c0 = readCache();
  me = { lat: CENTRE.lat, lon: CENTRE.lon, real: false };
  if (c0 && c0.items) { lifts = c0.items; lastInfo = `Lift list saved ${age(c0.t)}.`; render(); }
  (async () => {
    let granted = false;
    try { granted = (await navigator.permissions.query({ name: "geolocation" })).state === "granted"; } catch (_) {}
    if (granted) useGps(false); else useCentre("Tap “My location” to sort lifts by distance from where you are.");
  })();
})();
