// Saves the lifts of every ski area to lifts.json, so the app doesn't depend on busy public map servers.
// Run by .github/workflows/lifts.yml. Tries several OpenStreetMap (Overpass) servers with retries and keeps the old data on failure.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { AREAS, ORDER, inRegion, zoneOf } = createRequire(import.meta.url)("../resorts.js");
const ONLY = (process.env.ONLY_AREAS || "").split(/[\s,]+/).filter(Boolean);      // e.g. "solden,ischgl" when run by hand; empty = every region

const SERVERS = [
  "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter"
];
const TYPES = ["cable_car", "gondola", "mixed_lift", "chair_lift", "drag_lift", "t-bar", "j-bar", "platter", "rope_tow", "magic_carpet"];
const RADIUS = 10000;  // metres around every village of the area

const rad = (d) => (d * Math.PI) / 180;
export function dist(a, b) {   // metres
  const R = 6371000, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const num = (v) => { const n = parseFloat(String(v || "").replace(",", ".")); return Number.isFinite(n) ? Math.round(n) : null; };

// Name one end of a lift: a named station within 60 m, else the nearest named hut / restaurant / place within 150 m.
const PREFER = { alpine_hut: 0, restaurant: 1, cafe: 1, bar: 1, pub: 1, village: 0, hamlet: 0, suburb: 0, locality: 2, peak: 3 };
export function nameEnd(pt, feats) {
  let st = null, sd = 61, nr = null, nd = 151, ele = null;
  for (const f of feats) {
    const d = dist(pt, f);
    if (f.station) {
      if (d <= 60 && (f.ele != null) && (ele == null || d < sd)) ele = f.ele;
      if (f.name && d < sd) { st = f; sd = d; }
    } else if (f.name && d < nd) { nr = f; nd = d; }
  }
  if (st) return { n: st.name, e: st.ele ?? ele, s: 1 };
  if (nr) return { n: nr.name, e: nr.ele ?? ele, s: 2 };
  return ele != null ? { e: ele } : null;
}
export function ends(el, feats) {
  const g = el.geometry;
  if (!g || g.length < 2) return { out: {}, flip: false };
  let from = nameEnd(g[0], feats), to = nameEnd(g[g.length - 1], feats);
  // Lifts are mapped bottom to top; if heights say otherwise, swap
  let flip = false;
  if (from?.e != null && to?.e != null && from.e > to.e) { [from, to] = [to, from]; flip = true; }
  const out = {};
  if (from) out.from = from;
  if (to) out.to = to;
  return { out, flip };
}

// The line itself, bottom to top, thinned to at most 7 points (5 decimal places is about a metre). Used by the live map.
export function linePath(g, flip, max = 7) {
  if (!g || g.length < 2) return undefined;
  const idx = new Set([0, g.length - 1]);
  for (let i = 1; i < max - 1; i++) idx.add(Math.round((i * (g.length - 1)) / (max - 1)));
  let pts = [...idx].sort((a, b) => a - b).map((i) => [+g[i].lat.toFixed(5), +g[i].lon.toFixed(5)]);
  return flip ? pts.reverse() : pts;
}
export function feature(el) {
  const t = el.tags || {};
  if (el.type !== "node" || el.lat == null) return null;
  const station = t.aerialway === "station";
  const kind = t.amenity || t.tourism || t.place || t.natural || (station ? "station" : "");
  if (!station && !t.name) return null;
  if (!station && !(kind in PREFER)) return null;
  return { lat: el.lat, lon: el.lon, name: t.name || "", ele: num(t.ele), station, rank: PREFER[kind] ?? 9 };
}

export function normalise(el, feats = []) {
  const t = el.tags || {}, type = t.aerialway;
  if (!TYPES.includes(type)) return null;
  const g = el.geometry;
  const c = el.center || (g && g.length ? g[Math.floor(g.length / 2)] : null) || (el.lat != null ? { lat: el.lat, lon: el.lon } : null);
  if (!c) return null;
  const name = t.name || t["name:en"] || (t.ref ? `Lift ${t.ref}` : "");
  const bits = [];
  if (t["aerialway:occupancy"]) bits.push(`${t["aerialway:occupancy"]}-${type === "gondola" || type === "cable_car" ? "person" : "seater"}`);
  if (t["aerialway:detachable"] === "yes") bits.push("detachable");
  if (t["aerialway:bubble"] === "yes") bits.push("bubble");
  if (t["aerialway:heating"] === "yes") bits.push("heated seats");
  if (t["aerialway:duration"]) bits.push(`${t["aerialway:duration"]} min ride`);
  if (t["aerialway:capacity"]) bits.push(`${t["aerialway:capacity"]}/hr`);
  const { out, flip } = ends(el, feats);
  const path = linePath(g, flip);
  return { id: el.id, name, type, lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5), hours: t.opening_hours || t["aerialway:opening_hours"] || "", bits, ...out, ...(path ? { path } : {}) };
}

// Two long gondola lines with one name that meet end to end are sections of one lift (the Olympe gondola to Brides-les-Bains), not the same line mapped twice.
const nextSection = (a, b) => {
  if (!["gondola", "cable_car"].includes(a.type) || !a.path || !b.path) return false;
  const at = (p) => ({ lat: p[0], lon: p[1] }), ends = (l) => [at(l.path[0]), at(l.path[l.path.length - 1])], [a0, a1] = ends(a), [b0, b1] = ends(b);
  return dist(a0, a1) > 500 && dist(b0, b1) > 500 && Math.min(dist(a1, b0), dist(b1, a0)) < 100;
};
export function dedupe(list, area = {}) {
  const seen = new Map();
  for (const l of list) {
    const k = l.name ? l.name.toLowerCase() + "|" + l.type + "|" + (area.zones ? zoneOf(area, l.lat, l.lon) : "") : "id" + l.id;   // separate ski areas can use the same lift name
    const prev = seen.get(k);
    if (prev && nextSection(prev, l)) { seen.set("id" + l.id, l); continue; }
    if (!prev || (!prev.hours && l.hours)) seen.set(k, l);
  }
  return [...seen.values()];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(query, rounds = 3) {
  const errors = [];
  for (let round = 0; round < rounds; round++) {
    for (const url of SERVERS) {
      try {
        const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query), headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "ski-with-stan-lifts/1.0 (github actions)" }, signal: AbortSignal.timeout(105000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        let j; try { j = JSON.parse(text); } catch (_) { const t = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), i = t.search(/error|timed out|too (?:busy|many)/i); throw new Error("not JSON: " + (i >= 0 ? t.slice(i, i + 110) : t.slice(0, 100))); }
        if (!Array.isArray(j.elements)) throw new Error("unexpected reply");
        return j.elements;
      } catch (e) { errors.push(`${new URL(url).hostname}: ${e.message}`); }
    }
    await sleep(5000 * (round + 1));
  }
  throw new Error(errors.slice(-5).join(" · "));
}


// One small query per village instead of one huge one: big areas (like Sestriere, with ten villages) can overload the free servers.
// Returns { els, failed }: elements from the chunks that worked (de-duplicated by id) and the points whose chunk could not be read.
async function askEach(points, build) {
  const seen = new Map(), failed = [];
  for (const p of points) {
    try { for (const el of await ask(build(`(around:${RADIUS},${p.lat},${p.lon})`), 2)) seen.set(el.type + el.id, el); }
    catch (e) { failed.push({ p, why: e.message }); }
    await sleep(1500);
  }
  return { els: [...seen.values()], failed };
}

async function main() {
  const file = new URL("../lifts.json", import.meta.url);
  let out = { updated: null, areas: {} };
  try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
  out.areas ||= {};
  for (const k of Object.keys(out.areas)) if (!ORDER.includes(k)) delete out.areas[k];   // resorts removed from the app
  let ok = 0;
  const filter = `["aerialway"~"^(${TYPES.join("|")})$"]`;
  for (const id of ORDER) {
    if (ONLY.length && !ONLY.includes(id)) continue;
    const a = AREAS[id];
    const points = [...new Map([a.centre, ...a.villages].map((p) => [`${p.lat},${p.lon}`, p])).values()];
    const qLifts = (ar) => `[out:json][timeout:90];way${filter}${ar};out geom tags;`;
    const qFeats = (ar) => `[out:json][timeout:90];(node["aerialway"="station"]${ar};node["name"]["tourism"="alpine_hut"]${ar};node["name"]["amenity"~"^(restaurant|cafe|bar|pub)$"]${ar};node["name"]["place"~"^(village|hamlet|suburb|locality)$"]${ar};node["name"]["natural"="peak"]${ar};);out body;`;
    try {
      const got = await askEach(points, qLifts);
      if (got.failed.length > points.length / 2) throw new Error(`${got.failed.length} of ${points.length} village searches failed. ${got.failed[0].why}`);
      const feats = await askEach(points, qFeats);
      if (feats.failed.length) console.log(`${id}: station names missing around ${feats.failed.length} of ${points.length} villages this run`);
      let items = dedupe(got.els.map((el) => normalise(el, feats.els.map(feature).filter(Boolean))).filter((l) => l && inRegion(a, l.lat, l.lon)), a);
      // Villages whose search failed keep the lifts we already had near them.
      const old = (out.areas[id] && out.areas[id].items) || [], have = new Set(items.map((l) => l.name.toLowerCase() + "|" + l.type));
      let kept = 0;
      for (const l of old) {
        if (!inRegion(a, l.lat, l.lon)) continue;
        if (have.has(l.name.toLowerCase() + "|" + l.type)) continue;
        if (got.failed.some((f) => dist({ lat: l.lat, lon: l.lon }, f.p) <= RADIUS)) { items.push(l); kept++; }
      }
      if (!items.length) throw new Error("server answered but returned no lifts");
      out.areas[id] = { checked: new Date().toISOString(), items };
      console.log(`${id}: ${items.length} lifts (${items.filter((l) => l.hours).length} with opening hours, ${items.filter((l) => l.from?.n && l.to?.n).length} with both ends named, ${items.filter((l) => l.from || l.to).length} with some end info)` + (got.failed.length ? `; ${got.failed.length} village search(es) failed, kept ${kept} earlier lifts near them` : ""));
      ok++;
    } catch (e) { console.log(`${id}: FAILED, keeping previous (${out.areas[id] ? out.areas[id].items.length : 0} lifts). ${e.message}`); }
    await sleep(3000);
  }
  // Saved after every run that read something, even if nothing changed: the results server emails Marcus when these dates get too old (worker/stan-results.js, "Data watch").
  // It reads only the start of the file, so `seen` (when each region was last read) must stay in front of `areas`.
  if (ok) {
    const { areas } = out, seen = Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, v.checked]));
    await writeFile(file, JSON.stringify({ updated: new Date().toISOString(), seen, areas }) + "\n");
    console.log("lifts.json saved");
  }
  if (!ok) { console.error("No area could be read."); process.exit(1); }
}
import { fileURLToPath } from "node:url";
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
