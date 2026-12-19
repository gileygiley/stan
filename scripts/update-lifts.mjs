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

export function normalise(el) {
  const t = el.tags || {}, type = t.aerialway;
  if (!TYPES.includes(type)) return null;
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
  return { id: el.id, name, type, lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5), hours: t.opening_hours || t["aerialway:opening_hours"] || "", bits };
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
    const q = `[out:json][timeout:60];(${points.map((p) => `way${filter}(around:${RADIUS},${p.lat},${p.lon});`).join("")});out center tags;`;
    try {
      const items = dedupe((await ask(q)).map(normalise).filter(Boolean));
      if (!items.length) throw new Error("server answered but returned no lifts");
      out.areas[id] = { checked: new Date().toISOString(), items };
      console.log(`${id}: ${items.length} lifts (${items.filter((l) => l.hours).length} with opening hours)`);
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
