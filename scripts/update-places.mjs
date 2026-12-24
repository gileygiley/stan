// Saves restaurants, cafés, huts and bars around every ski area to places.json, so the app doesn't depend on busy public map servers.
// Run by .github/workflows/places.yml. Tries several OpenStreetMap (Overpass) servers with retries and keeps the old data on failure.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { AREAS, ORDER } = createRequire(import.meta.url)("../resorts.js");

const SERVERS = [
  "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter"
];
const RADIUS = 3000;   // metres around the centre and every village (the app searches up to 3 miles)
const EAT = new Set(["restaurant", "cafe", "fast_food"]), DRINK = new Set(["bar", "pub", "biergarten", "nightclub"]);
const KNOWN = new Set([...EAT, ...DRINK]);
const HUT_NAME = /rifug|baita|chalet|h[uü]tte|refuge|ristor|osteria|trattoria|malga|bar\b|snack|capanna/i;


const HINTS = [[/pizz/i, "pizza"], [/gelat/i, "ice cream"], [/pasticc|konditor|bakery|panetter/i, "bakery"], [/cr[eê]per/i, "crêpes"], [/trattor|osteria|ristor/i, "italian"], [/brasserie|bistro/i, "bistro"], [/burger/i, "burgers"], [/sushi/i, "sushi"], [/kebab/i, "kebab"], [/steak|grill/i, "grill"], [/fondue|raclette/i, "fondue"]];
const yes = (v) => v === "yes" || v === "only";
export function extra(t, name) {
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

export function normalise(el) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
  if (!t.name || lat == null || lon == null) return null;
  let type = t.amenity;
  if (!type && t.tourism === "alpine_hut") {
    if (t.access === "private" || t.shelter_type === "basic_hut") return null;
    if (!(HUT_NAME.test(t.name) || t.opening_hours || t.phone || t["contact:phone"] || t.website || t["contact:website"])) return null;
    type = "alpine_hut";
  }
  if (type !== "alpine_hut" && !KNOWN.has(type)) return null;
  return {
    id: `${el.type}/${el.id}`, name: t.name, lat: +lat.toFixed(5), lon: +lon.toFixed(5), type,
    kind: DRINK.has(type) ? "drink" : "eat",
    ...extra(t, t.name),
    hours: t.opening_hours || "", phone: t.phone || t["contact:phone"] || "", web: t.website || t["contact:website"] || ""
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(query) {
  const errors = [];
  for (let round = 0; round < 3; round++) {
    for (const url of SERVERS) {
      try {
        const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query), headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "ski-with-stan-places/1.0 (github actions)" }, signal: AbortSignal.timeout(60000) });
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

// Look up the hand-picked après venues (apres.json) once and save their coordinates, so phones don't have to.
async function geocodeApres() {
  const file = new URL("../apres-geo.json", import.meta.url);
  let out = {};
  try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
  for (const id of ORDER) {
    const a = AREAS[id];
    if (!a.apres) continue;
    let venues = [];
    try { venues = JSON.parse(await readFile(new URL("../" + a.apres, import.meta.url), "utf8")).venues || []; } catch (e) { console.log(`${id}: couldn't read ${a.apres}: ${e.message}`); continue; }
    out[id] ||= {};
    for (const n of Object.keys(out[id])) if (!venues.some((v) => v.name === n)) delete out[id][n];   // venues taken off the list
    for (const v of venues) {
      if (v.lat != null || !v.q) continue;
      await sleep(1200);   // Nominatim allows one request per second
      try {
        const box = `${a.centre.lon - 0.04},${a.centre.lat + 0.03},${a.centre.lon + 0.04},${a.centre.lat - 0.03}`;
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(v.q)}&viewbox=${box}&bounded=1&limit=1`, { headers: { "User-Agent": "ski-with-stan-places/1.0 (github actions)" }, signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const j = await res.json();
        if (j[0]) { out[id][v.name] = { lat: +(+j[0].lat).toFixed(5), lon: +(+j[0].lon).toFixed(5) }; console.log(`apres ${v.name}: found`); }
        else { if (!out[id][v.name]) out[id][v.name] = null; console.log(`apres ${v.name}: not found`); }
      } catch (e) { console.log(`apres ${v.name}: lookup failed (${e.message}), keeping previous`); }
    }
  }
  const text = JSON.stringify(out, null, 1) + "\n";
  const before = await readFile(file, "utf8").catch(() => "");
  if (before !== text) { await writeFile(file, text); console.log("apres-geo.json updated"); } else console.log("apres-geo.json unchanged");
}

async function main() {
  const file = new URL("../places.json", import.meta.url);
  let out = { updated: null, areas: {} };
  try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
  out.areas ||= {};
  for (const k of Object.keys(out.areas)) if (!ORDER.includes(k)) delete out.areas[k];   // resorts removed from the app
  let ok = 0;
  for (const id of ORDER) {
    const a = AREAS[id];
    const points = [...new Map([a.centre, ...a.villages, ...(a.mountain || [])].map((p) => [`${p.lat},${p.lon}`, p])).values()];
    const parts = points.map((p) => {
      const ar = `(around:${RADIUS},${p.lat},${p.lon})`;
      return `node["amenity"~"^(bar|pub|biergarten|nightclub|restaurant|cafe|fast_food)$"]${ar};way["amenity"~"^(bar|pub|biergarten|nightclub|restaurant|cafe|fast_food)$"]${ar};node["tourism"="alpine_hut"]${ar};way["tourism"="alpine_hut"]${ar};`;
    });
    const q = `[out:json][timeout:90];(${parts.join("")});out center tags;`;
    try {
      const items = [...new Map((await ask(q)).map(normalise).filter(Boolean).map((p) => [p.id, p])).values()];
      if (!items.length) throw new Error("server answered but returned no places");
      out.areas[id] = { checked: new Date().toISOString(), items };
      console.log(`${id}: ${items.length} places (${items.filter((p) => p.kind === "eat").length} eat, ${items.filter((p) => p.kind === "drink").length} drink, ${items.filter((p) => p.hours).length} with hours)`);
      ok++;
    } catch (e) { console.log(`${id}: FAILED, keeping previous (${out.areas[id] ? out.areas[id].items.length : 0} places). ${e.message}`); }
    await sleep(3000);
  }
  // Saved after every run that read something, even if nothing changed: the results server emails Marcus when these dates get too old (worker/stan-results.js, "Data watch").
  // It reads only the start of the file, so `seen` (when each region was last read) must stay in front of `areas`.
  if (ok) {
    const { areas } = out, seen = Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, v.checked]));
    await writeFile(file, JSON.stringify({ updated: new Date().toISOString(), seen, areas }) + "\n");
    console.log("places.json saved");
  }
  await geocodeApres();
  if (!ok) { console.error("No area could be read."); process.exit(1); }
}
import { fileURLToPath } from "node:url";
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
