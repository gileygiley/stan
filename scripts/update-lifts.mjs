// Saves the lifts of every ski area to lifts.json, so the app doesn't depend on busy public map servers.
// Run by .github/workflows/lifts.yml. Tries several OpenStreetMap (Overpass) servers with retries and keeps the old data on failure.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { AREAS, ORDER } = createRequire(import.meta.url)("../resorts.js");

const SERVERS = [
  "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter"
];
const TYPES = ["cable_car", "gondola", "mixed_lift", "chair_lift", "drag_lift", "t-bar", "j-bar", "platter", "rope_tow", "magic_carpet"];
const RADIUS = 6000;   // metres around every village of the area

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
  if (!g || g.length < 2) return {};
  let from = nameEnd(g[0], feats), to = nameEnd(g[g.length - 1], feats);
  // Lifts are mapped bottom to top; if heights say otherwise, swap
  if (from?.e != null && to?.e != null && from.e > to.e) [from, to] = [to, from];
  const out = {};
  if (from) out.from = from;
  if (to) out.to = to;
  return out;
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
  return { id: el.id, name, type, lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5), hours: t.opening_hours || t["aerialway:opening_hours"] || "", bits, ...ends(el, feats) };
}

export function dedupe(list) {
  const seen = new Map();
  for (const l of list) {
    const k = l.name ? l.name.toLowerCase() + "|" + l.type : "id" + l.id;
    const prev = seen.get(k);
    if (!prev || (!prev.hours && l.hours)) seen.set(k, l);
  }
  return [...seen.values()];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(query) {
  const errors = [];
  for (let round = 0; round < 3; round++) {
    for (const url of SERVERS) {
      try {
        const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query), headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "ski-with-stan-lifts/1.0 (github actions)" }, signal: AbortSignal.timeout(60000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        let j; try { j = JSON.parse(text); } catch (_) { throw new Error("not JSON: " + text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 100)); }
        if (!Array.isArray(j.elements)) throw new Error("unexpected reply");
        return j.elements;
      } catch (e) { errors.push(`${new URL(url).hostname}: ${e.message}`); }
    }
    await sleep(5000 * (round + 1));
  }
  throw new Error(errors.slice(-5).join(" · "));
}

async function main() {
  const file = new URL("../lifts.json", import.meta.url);
  let out = { updated: null, areas: {} };
  try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
  out.areas ||= {};
  let ok = 0;
  const filter = `["aerialway"~"^(${TYPES.join("|")})$"]`;
  for (const id of ORDER) {
    const a = AREAS[id];
    const points = [...new Map([a.centre, ...a.villages].map((p) => [`${p.lat},${p.lon}`, p])).values()];
    const near = points.map((p) => `(around:${RADIUS},${p.lat},${p.lon})`);
    const qLifts = `[out:json][timeout:90];(${near.map((ar) => `way${filter}${ar};`).join("")});out geom tags;`;
    const qFeats = `[out:json][timeout:90];(${near.map((ar) => `node["aerialway"="station"]${ar};node["name"]["tourism"="alpine_hut"]${ar};node["name"]["amenity"~"^(restaurant|cafe|bar|pub)$"]${ar};node["name"]["place"~"^(village|hamlet|suburb|locality)$"]${ar};node["name"]["natural"="peak"]${ar};`).join("")});out body;`;
    try {
      const els = await ask(qLifts);
      let feats = [];
      try { feats = (await ask(qFeats)).map(feature).filter(Boolean); } catch (e) { console.log(`${id}: station names unavailable this run (${e.message.slice(0, 120)})`); }
      const items = dedupe(els.map((el) => normalise(el, feats)).filter(Boolean));
      if (!items.length) throw new Error("server answered but returned no lifts");
      out.areas[id] = { checked: new Date().toISOString(), items };
      console.log(`${id}: ${items.length} lifts (${items.filter((l) => l.hours).length} with opening hours, ${items.filter((l) => l.from?.n && l.to?.n).length} with both ends named, ${items.filter((l) => l.from || l.to).length} with some end info)`);
      ok++;
    } catch (e) { console.log(`${id}: FAILED, keeping previous (${out.areas[id] ? out.areas[id].items.length : 0} lifts). ${e.message}`); }
    await sleep(3000);
  }
  const before = await readFile(file, "utf8").catch(() => "");
  out.updated = new Date().toISOString();
  const strip = (o) => JSON.stringify({ ...o, updated: 0, areas: Object.fromEntries(Object.entries(o.areas).map(([k, v]) => [k, { ...v, checked: 0 }])) });
  let prevObj = {}; try { prevObj = JSON.parse(before); } catch (_) {}
  if (!before || strip(prevObj) !== strip(out)) { await writeFile(file, JSON.stringify(out) + "\n"); console.log("lifts.json updated"); } else console.log("lifts.json unchanged");
  if (!ok) { console.error("No area could be read."); process.exit(1); }
}
import { fileURLToPath } from "node:url";
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
