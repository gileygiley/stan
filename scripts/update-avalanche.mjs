// Saves today's avalanche danger for the regions configured in resorts.js to avalanche.json.
// Bulletins are the European Avalanche Warning Services' published files. Run by .github/workflows/avalanche.yml.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { AREAS, ORDER } = createRequire(import.meta.url)("../resorts.js");

const BASE = "https://static.avalanche.report/eaws_bulletins";
const LEVEL = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

export function summarise(b) {
  const r = b.dangerRatings || [];
  const pick = ["all_day", "later", "earlier"].map((p) => r.filter((x) => (x.validTimePeriod || "all_day") === p)).find((a) => a.length) || [];
  const out = pick.map((x) => ({
    level: LEVEL[x.mainValue] || 0,
    lower: x.elevation?.lowerBound != null ? (isNaN(+x.elevation.lowerBound) ? String(x.elevation.lowerBound) : +x.elevation.lowerBound) : undefined,
    upper: x.elevation?.upperBound != null ? (isNaN(+x.elevation.upperBound) ? String(x.elevation.upperBound) : +x.elevation.upperBound) : undefined
  })).filter((x) => x.level);
  return out;
}

async function fetchFile(code) {
  const found = [];
  for (const off of [1, 0, -1]) {
    const d = day(off), url = `${BASE}/${d}/${d}-${code}.json`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "ski-with-stan-avalanche/1.0 (github actions)" } });
      if (!res.ok) { console.log(`${code} ${d}: HTTP ${res.status}`); continue; }
      const j = await res.json();
      if (Array.isArray(j.bulletins) && j.bulletins.length) found.push({ date: d, url, bulletins: j.bulletins });
    } catch (e) { console.log(`${code} ${d}: ${e.message}`); }
  }
  // the bulletin whose validity covers right now, else the newest one
  const now = Date.now();
  const valid = found.find((f) => f.bulletins.some((b) => Date.parse(b.validTime?.startTime) <= now && now <= Date.parse(b.validTime?.endTime)));
  return valid || found[0] || null;
}

async function main() {
  const file = new URL("../avalanche.json", import.meta.url);
  let out = { updated: null, areas: {}, regions: {} };
  try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
  out.areas ||= {}; out.regions ||= {};
  const cache = {};
  let ok = 0;
  for (const id of ORDER) {
    const av = AREAS[id].avalanche;
    if (!av || !av.file) continue;
    cache[av.file] ||= await fetchFile(av.file);
    const f = cache[av.file];
    if (!f) { console.log(`${id}: no bulletin file found for ${av.file}, keeping previous`); continue; }
    // list every region in the file, so the right ones for each resort can be chosen in resorts.js
    const seen = new Map();
    for (const b of f.bulletins) for (const r of b.regions || []) seen.set(r.regionID, r.name && r.name !== r.regionID ? r.name : "");
    out.regions[av.file] = { date: f.date, list: [...seen].map(([regionID, name]) => ({ regionID, name })) };
    if (!av.regions.length) { console.log(`${id}: no regions chosen yet. Regions in ${av.file}: ${[...seen].map(([k, v]) => k + (v ? ` ${v}` : "")).join(", ")}`); continue; }
    let best = null;
    for (const b of f.bulletins) {
      const hit = (b.regions || []).filter((r) => av.regions.includes(r.regionID));
      if (!hit.length) continue;
      const ratings = summarise(b), max = Math.max(0, ...ratings.map((x) => x.level));
      if (!best || max > best.max) best = { max, ratings, region: hit.map((h) => (h.name && h.name !== h.regionID ? h.name : av.names?.[h.regionID] || h.regionID)).join(" / "), regionId: hit.map((h) => h.regionID).join(","), from: b.validTime?.startTime, to: b.validTime?.endTime, published: b.publicationTime, tendency: b.tendency?.[0]?.tendencyType };
    }
    if (!best || !best.max) { console.log(`${id}: configured regions ${av.regions.join(",")} not found in ${f.date} bulletin`); continue; }
    out.areas[id] = { ...best, source: av.provider, file: av.file, date: f.date };
    console.log(`${id}: ${best.region}, danger ${best.max} (${best.ratings.map((r) => `${r.level}${r.lower ? ">" + r.lower : ""}${r.upper ? "<" + r.upper : ""}`).join(" ")}) valid to ${best.to}`);
    ok++;
  }
  const before = await readFile(file, "utf8").catch(() => "");
  out.updated = new Date().toISOString();
  const text = JSON.stringify(out) + "\n";
  const strip = (s) => s.replace(/"updated":"[^"]*"/, "");
  if (strip(before) !== strip(text)) { await writeFile(file, text); console.log("avalanche.json updated"); } else console.log("avalanche.json unchanged");
}
import { fileURLToPath } from "node:url";
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
