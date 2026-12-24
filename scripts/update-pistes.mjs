// Saves the downhill runs of every ski area, with the compass direction each one faces, to pistes-<area>.json, and the drawn line of each run to pistes-lines-<area>.json for the live map.
// The Snow page uses it to say which runs, lifts and mountains are in the sun. Run by .github/workflows/pistes.yml.
// Runs and lifts come from OpenStreetMap (Overpass servers); heights come from the free Open-Meteo elevation service, with OpenTopoData as a backup.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { AREAS, ORDER: ALL, inRegion } = createRequire(import.meta.url)("../resorts.js");
const ONLY = (process.env.ONLY_AREAS || "").split(/[\s,]+/).filter(Boolean);      // e.g. "solden,ischgl" when run by hand; empty = every region
const ORDER = ONLY.length ? ALL.filter((id) => ONLY.includes(id)) : ALL;

const SERVERS = [
  "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter"
];
const ELEVATION = "https://api.open-meteo.com/v1/elevation";
const LIFT_TYPES = "cable_car|gondola|mixed_lift|chair_lift|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet";
const AREA_BUDGET = 25 * 60 * 1000;   // an area gets 25 minutes of map searching, then the rest of its villages count as failed
const RADIUS = 10000;         // metres around every village of the area
const MIN_DROP = 25;          // metres: flatter bits are links or cat-tracks, not runs
const MIN_RUN = 150;          // metres: shorter bits are fragments
const LIFT_NEAR = 350;        // a lift "reaches" a run if its top station is this close to the run's top
const PEAK_NEAR = 1500;       // a peak is named for a run if it is this close to the run's top

const rad = (d) => (d * Math.PI) / 180;
export function dist(a, b) {   // metres
  const R = 6371000, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
// Compass bearing from a to b, 0 = north, clockwise.
export function bearing(a, b) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
const COLOURS = { novice: "g", easy: "b", intermediate: "r", advanced: "k", expert: "k", freeride: "i", extreme: "i", freeride_extreme: "i" };

// What kind of run a map way is. Ski routes ("Skirouten", "itinéraires", "itinerari") are usually tagged piste:difficulty=freeride,
// and some mappers use piste:grooming=backcountry (ungroomed) with an ordinary difficulty instead, so either one makes it an itinerary ("i").
export function classOf(t) {
  const d = String(t["piste:difficulty"] || "").trim().toLowerCase(), g = String(t["piste:grooming"] || "").trim().toLowerCase();
  if (COLOURS[d] === "i" || g === "backcountry") return "i";
  return COLOURS[d] || "";
}

// Five points along a way: start, quarter, middle, three quarters, end.
export function samplePoints(geom) {
  if (!geom || geom.length < 2) return [];
  const idx = [...new Set([0, 0.5, 1].map((q) => Math.round(q * (geom.length - 1))))];
  return idx.map((i) => ({ lat: geom[i].lat, lon: geom[i].lon }));
}

// The drawn line of a run for the live map: at most `max` points, always keeping both ends, as [lat, lon] to 5 decimals.
export function thinLine(geom, max = 12) {
  if (!geom || geom.length < 2) return [];
  const n = Math.min(max, geom.length);
  const idx = [...new Set(Array.from({ length: n }, (_, k) => Math.round((k * (geom.length - 1)) / (n - 1))))];
  return idx.map((i) => [+geom[i].lat.toFixed(5), +geom[i].lon.toFixed(5)]);
}
// The slope faces the way it runs downhill: from its highest sample to its lowest.
export function aspect(points, eles) {
  let hi = -1, lo = -1;
  points.forEach((p, i) => {
    if (eles[i] == null) return;
    if (hi < 0 || eles[i] > eles[hi]) hi = i;
    if (lo < 0 || eles[i] < eles[lo]) lo = i;
  });
  if (hi < 0 || hi === lo) return null;
  const drop = eles[hi] - eles[lo], run = dist(points[hi], points[lo]);
  if (drop < MIN_DROP || run < MIN_RUN) return null;
  return { a: Math.round(bearing(points[hi], points[lo])), top: points[hi], bottom: points[lo], eTop: Math.round(eles[hi]), eBottom: Math.round(eles[lo]) };
}

export function buildRuns(ways, lifts, peaks, elevOf) {
  const liftTops = lifts.map((l) => {
    const e = (l.points || []).map((p) => elevOf(p));
    if (e.length < 2 || e[0] == null || e[e.length - 1] == null) return null;
    const top = e[0] > e[e.length - 1] ? l.points[0] : l.points[l.points.length - 1];
    return { name: l.name, top };
  }).filter(Boolean);
  const runs = [];
  for (const w of ways) {
    const pts = w.points, eles = pts.map(elevOf), asp = aspect(pts, eles);
    if (!asp) continue;
    const near = liftTops.map((l) => ({ n: l.name, d: dist(l.top, asp.top) })).filter((x) => x.d <= LIFT_NEAR).sort((p, q) => p.d - q.d);
    const lifts2 = [...new Set(near.map((x) => x.n))].slice(0, 2);
    const peak = peaks.map((p) => ({ n: p.name, d: dist(p, asp.top) })).filter((x) => x.d <= PEAK_NEAR).sort((p, q) => p.d - q.d)[0];
    const r = { n: w.name, c: w.colour, a: asp.a, t: [+asp.top.lat.toFixed(4), +asp.top.lon.toFixed(4)], e: [asp.eTop, asp.eBottom] };
    if (w.line) {                                   // the drawn line, oriented top -> bottom; moved to the separate lines file before saving
      const L = w.line, d = (p) => Math.hypot(p[0] - asp.top.lat, (p[1] - asp.top.lon) * Math.cos((asp.top.lat * Math.PI) / 180));
      r.p = L.length > 1 && d(L[0]) > d(L[L.length - 1]) ? [...L].reverse() : L;
    }
    if (w.ref) r.f = w.ref;                          // the piste number, which the app prefers to show
    if (lifts2.length) r.l = lifts2;
    if (peak) r.m = peak.n;
    runs.push(r);
  }
  return runs;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(query, rounds = 3) {
  const errors = [];
  for (let round = 0; round < rounds; round++) {
    for (const url of SERVERS) {
      try {
        const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query), headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "ski-with-stan-pistes/1.0 (github actions)" }, signal: AbortSignal.timeout(75000) });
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
// Heights. A point's height never changes, so every height we get is saved in pistes-elevation.json and only points we have not
// seen before are looked up. That keeps us well inside the free services' limits, and a run that only gets part-way still keeps
// its progress for the next run. Source 1: OpenTopoData's 25 m European model (100 points per request, about one request a
// second). Source 2: Open-Meteo, which counts every point against its hourly and daily limits, so it is used slowly and only as
// a backup.
const CACHE_FILE = new URL("../pistes-elevation.json", import.meta.url);
export const ckey = (p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
export async function loadCache() { try { return JSON.parse(await readFile(CACHE_FILE, "utf8")); } catch (_) { return {}; } }
export async function saveCache(c) {
  const before = await readFile(CACHE_FILE, "utf8").catch(() => "");
  const text = JSON.stringify(c) + "\n";
  if (text !== before) await writeFile(CACHE_FILE, text);
}
const errText = (e) => `${e.message}${e.cause ? ` (${e.cause.code || e.cause.message || e.cause})` : ""}`;
async function tryHeights(url, pick, expected) {
  let err = "";
  for (let t = 0; t < 3; t++) {
    let wait = 2000 * (t + 1);
    try {
      const res = await fetch(url, { headers: { "User-Agent": "ski-with-stan-pistes/1.0 (github actions)" }, signal: AbortSignal.timeout(30000) });
      if (res.status === 429) { wait = 20000 * (t + 1); throw new Error("HTTP 429 (rate limited)"); }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const got = pick(await res.json());
      if (!Array.isArray(got) || got.length !== expected) throw new Error("unexpected reply");
      return { got };
    } catch (e) { err = errText(e); if (t < 2) await sleep(wait); }
  }
  return { err };
}
export async function fillHeights(points, cache, save) {
  const need = [...new Map(points.filter((p) => cache[ckey(p)] == null).map((p) => [ckey(p), p])).values()];
  const problems = [];
  let fetched = 0;
  for (let i = 0; i < need.length; i += 100) {
    const part = need.slice(i, i + 100);
    const ot = `https://api.opentopodata.org/v1/eudem25m?locations=${part.map((p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join("|")}`;
    let r = await tryHeights(ot, (j) => (j.results || []).map((x) => x.elevation), part.length);
    await sleep(1100);
    if (!r.got) {
      let got = [], why = "";
      for (let k = 0; k < part.length; k += 50) {
        const sub = part.slice(k, k + 50);
        const om = `${ELEVATION}?latitude=${sub.map((p) => p.lat.toFixed(4)).join(",")}&longitude=${sub.map((p) => p.lon.toFixed(4)).join(",")}`;
        const rr = await tryHeights(om, (j) => j.elevation, sub.length);
        if (!rr.got) { why = rr.err; got = null; break; }
        got.push(...rr.got);
        await sleep(6000);
      }
      if (got) r = { got }; else problems.push(`OpenTopoData: ${r.err}; Open-Meteo: ${why}`);
    }
    if (r.got) { r.got.forEach((v, k) => { if (Number.isFinite(v)) cache[ckey(part[k])] = Math.round(v); }); fetched += part.length; if (save) await save(); }
    if ((i / 100) % 5 === 4 || i + 100 >= need.length) console.log(`  heights: ${Math.min(i + 100, need.length)} of ${need.length} tried`);
  }
  return { problems, fetched, looked: need.length, missing: points.filter((p) => cache[ckey(p)] == null).length };
}

// One small query per village instead of one huge one, because big areas can overload the free servers.
async function askEach(points, build, deadline = Infinity) {
  const seen = new Map(), failed = [];
  for (const p of points) {
    if (Date.now() > deadline) { failed.push({ p, why: "time budget for this area used up" }); continue; }
    try { for (const el of await ask(build(`(around:${RADIUS},${p.lat},${p.lon})`), 2)) seen.set(el.type + el.id, el); }
    catch (e) { failed.push({ p, why: e.message }); }
    await sleep(1500);
  }
  return { els: [...seen.values()], failed };
}
const pointsOf = (el) => (el.geometry || []).map((g) => ({ lat: g.lat, lon: g.lon }));
async function main() {
  let ok = 0;
  const cache = await loadCache();
  const t0 = Date.now(), mins = () => `${((Date.now() - t0) / 60000).toFixed(1)} min`;
  for (const id of ORDER) {
    const a = AREAS[id];
    const file = new URL(`../pistes-${id}.json`, import.meta.url);
    const centres = [...new Map([a.centre, ...a.villages].map((p) => [`${p.lat},${p.lon}`, p])).values()];
    try {
      const deadline = Date.now() + AREA_BUDGET;
      console.log(`${id}: searching ${centres.length} villages for runs, lifts and peaks (${mins()} into the job)`);
      const w = await askEach(centres, (ar) => `[out:json][timeout:60];way["piste:type"="downhill"]${ar};out geom tags;`, deadline);
      if (w.failed.length > centres.length / 2) throw new Error(`${w.failed.length} of ${centres.length} village searches failed. ${w.failed[0].why}`);
      if (w.failed.length) console.log(`${id}: runs missing around ${w.failed.length} of ${centres.length} villages this run`);
      const inside = (el) => { const g = el.geometry || [], m = g[Math.floor((g.length - 1) / 2)]; return !m || inRegion(a, m.lat, m.lon); };   // see `zones` in resorts.js
      const wayEls = w.els.filter(inside);
      const l = await askEach(centres, (ar) => `[out:json][timeout:60];way["aerialway"~"^(${LIFT_TYPES})$"]${ar};out geom tags;`, deadline);
      if (l.failed.length) console.log(`${id}: lifts unavailable around ${l.failed.length} villages this run`);
      const liftEls = l.els;
      const pk = await askEach(centres, (ar) => `[out:json][timeout:60];node["natural"="peak"]["name"]${ar};out body;`, deadline);
      if (pk.failed.length) console.log(`${id}: peak names unavailable around ${pk.failed.length} villages this run`);
      const peakEls = pk.els;
      console.log(`${id}: found ${wayEls.length} run ways, ${liftEls.length} lift ways, ${peakEls.length} named peaks (${mins()} into the job)`);
      const ways = wayEls.map((el) => {
        const t = el.tags || {}, ref = String(t["piste:ref"] || t.ref || "").trim().slice(0, 12), colour = classOf(t);
        // an unnamed ski route is still worth keeping, because the map often has no name for it
        const name = (t.name || t["piste:name"] || (ref ? `Piste ${ref}` : colour === "i" ? "Ski route" : "")).trim();
        return name ? { name, ref, colour, points: samplePoints(el.geometry), line: thinLine(el.geometry) } : null;
      }).filter((w) => w && w.points.length >= 2);
      const lifts = liftEls.map((el) => { const g = pointsOf(el), name = ((el.tags || {}).name || "").trim(); return name && g.length >= 2 ? { name, points: [g[0], g[g.length - 1]] } : null; }).filter(Boolean);
      const peaks = peakEls.filter((el) => el.lat != null && el.tags && el.tags.name).map((el) => ({ lat: el.lat, lon: el.lon, name: el.tags.name }));
      // heights for every point we need, from the saved cache plus a lookup of anything new
      const all = [...new Map([...ways.flatMap((w) => w.points), ...lifts.flatMap((l) => l.points)].map((p) => [ckey(p), p])).values()];
      const hs = await fillHeights(all, cache, () => saveCache(cache));
      await saveCache(cache);                        // keep progress even if this area then fails
      if (hs.problems.length) console.log(`${id}: height lookups failed for ${hs.problems.length} batch(es): ${hs.problems[0]}`);
      console.log(`${id}: ${all.length} points, ${all.length - hs.looked} already known, ${hs.fetched} looked up, ${hs.missing} still without a height`);
      if (hs.missing > all.length * 0.3) throw new Error(`heights still missing for ${hs.missing} of ${all.length} points. Progress is saved, so run again to continue`);
      const elevOf = (p) => cache[ckey(p)] ?? null;
      const runs = buildRuns(ways, lifts, peaks, elevOf);
      if (!runs.length) throw new Error(`no usable runs (${ways.length} named runs found)`);
      // The drawn lines go in their own file, so the Snow page (which only needs the lean list) stays small.
      const lineRuns = runs.map((r) => ({ n: r.n, ...(r.f ? { f: r.f } : {}), c: r.c, e: r.e, p: r.p })).filter((r) => r.p && r.p.length >= 2);
      for (const r of runs) delete r.p;
      const out = { checked: new Date().toISOString(), area: id, runs };
      {
        const lfile = new URL(`../pistes-lines-${id}.json`, import.meta.url);
        const lout = { checked: out.checked, area: id, v: 2, runs: lineRuns };   // v 2 = lines run top -> bottom
        await writeFile(lfile, JSON.stringify(lout) + "\n");
        console.log(`${id}: ${lineRuns.length} drawn lines, ${(JSON.stringify(lout).length / 1024).toFixed(0)} KB`);
      }
      // Saved even if nothing changed: the results server emails Marcus when `checked` gets too old (worker/stan-results.js, "Data watch"). Keep it first.
      await writeFile(file, JSON.stringify(out) + "\n");
      console.log(`${id}: ${runs.length} runs from ${wayEls.length} map ways (${runs.filter((r) => r.l).length} with a lift, ${runs.filter((r) => r.m).length} with a mountain name)`);
      ok++;
    } catch (e) { console.log(`${id}: FAILED, keeping previous. ${e.message}`); }
    await sleep(3000);
  }
  if (!ok) { console.error("No area could be read."); process.exit(1); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
