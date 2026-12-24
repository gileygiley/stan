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

const placeOf = (part) => part.regions.map((r) => part.names?.[r] || r).join(" / ");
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

// ---------- France: Météo-France BRA (needs a free API login, see README text in the workflow) ----------
const BRA_URL = (id) => `https://public-api.meteofrance.fr/public/DPBRA/v1/massif/BRA?id-massif=${id}&format=xml`;
const xmlAttrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], m[2].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&")]));
// BRA times are Paris local time with no zone: add the right offset so phones read them correctly.
const parisIso = (s) => {
  if (!s) return undefined;
  const guess = Date.parse(s.length > 19 ? s : s + "Z");
  if (isNaN(guess)) return undefined;
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    const off = Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - guess) / 60000);
    const sign = off < 0 ? "-" : "+", h = String(Math.floor(Math.abs(off) / 60)).padStart(2, "0"), m = String(Math.abs(off) % 60).padStart(2, "0");
    return s.slice(0, 19) + `${sign}${h}:${m}`;
  } catch (_) { return s.slice(0, 19) + "+01:00"; }
};
// RISQUE1 applies at LOC1 (for example "<2100"), RISQUE2 at LOC2 (">2100"). No second value means one level for the whole massif.
export function summariseBra(xml) {
  const root = /<BULLETINS_NEIGE_AVALANCHE\b[^>]*>/.exec(xml), risk = /<RISQUE\b[^>]*>/.exec(xml);
  if (!root || !risk) return null;
  const R = xmlAttrs(risk[0]), H = xmlAttrs(root[0]);
  const lvl = (v) => { const n = parseInt(v, 10); return n >= 1 && n <= 5 ? n : 0; };
  const alt = parseInt(R.ALTITUDE, 10), l1 = lvl(R.RISQUE1), l2 = lvl(R.RISQUE2);
  const bound = (loc) => { const m = /^\s*([<>])\s*=?\s*(\d{3,4})/.exec(loc || ""); return m ? { dir: m[1], v: +m[2] } : null; };
  const maxi = lvl(R.RISQUEMAXI) || Math.max(l1, l2);
  let ratings = [];
  if (l1 && l2 && l1 !== l2) {
    const b1 = bound(R.LOC1), b2 = bound(R.LOC2);
    if (b1 || b2 || alt) {
      const mk = (level, b, below) => ({ level, ...(b ? (b.dir === "<" ? { upper: b.v } : { lower: b.v }) : alt ? (below ? { upper: alt } : { lower: alt }) : {}) });
      ratings = [mk(l1, b1, true), mk(l2, b2, false)];
    }
  }
  // geographic splits (north/south) have no altitude to show, so give the highest level for the massif
  if (!ratings.length) ratings = [{ level: maxi || l1 || l2 }];
  if (!ratings[0].level) return null;
  return { max: Math.max(maxi, ...ratings.map((r) => r.level)), ratings, id: H.ID, massif: H.MASSIF, from: parisIso(H.DATEBULLETIN), to: parisIso(H.DATEVALIDITE), published: parisIso(H.DATEDIFFUSION) };
}
async function braHeaders() {
  const { METEOFRANCE_TOKEN: tok, METEOFRANCE_CLIENT_ID: id, METEOFRANCE_CLIENT_SECRET: secret } = process.env;
  const out = [];
  if (id && secret) {
    try {
      const res = await fetch("https://portail-api.meteofrance.fr/oauth2/token", { method: "POST", signal: AbortSignal.timeout(30000),
        headers: { Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
      if (res.ok) out.push({ Authorization: "Bearer " + (await res.json()).access_token });
      else console.log(`Météo-France token request: HTTP ${res.status}`);
    } catch (e) { console.log(`Météo-France token request: ${e.message}`); }
  }
  if (tok) out.push({ Authorization: "Bearer " + tok }, { apikey: tok });
  return out;
}
async function fetchBra(massifId, headerSets) {
  for (const h of headerSets) {
    try {
      const res = await fetch(BRA_URL(massifId), { signal: AbortSignal.timeout(30000), headers: { ...h, Accept: "application/xml", "User-Agent": "ski-with-stan-avalanche/1.0 (github actions)" } });
      if (res.status === 401 || res.status === 403) { console.log(`massif ${massifId}: HTTP ${res.status} with ${Object.keys(h)[0]}`); continue; }
      if (!res.ok) { console.log(`massif ${massifId}: HTTP ${res.status}`); return null; }
      return summariseBra(await res.text());
    } catch (e) { console.log(`massif ${massifId}: ${e.message}`); }
  }
  return null;
}

async function main() {
  const file = new URL("../avalanche.json", import.meta.url);
  let out = { updated: null, areas: {}, regions: {} };
  try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
  out.areas ||= {}; out.regions ||= {};
  for (const k of Object.keys(out.areas)) if (!ORDER.includes(k)) delete out.areas[k];   // resorts removed from the app
  const cache = {};
  let headerSets = null;
  let ok = 0;
  for (const id of ORDER) {
    const av = AREAS[id].avalanche;
    if (!av || !av.file) continue;
    if (av.file === "FR-BRA") {
      headerSets ||= await braHeaders();
      if (!headerSets.length) {
        const have = [process.env.METEOFRANCE_TOKEN && "METEOFRANCE_TOKEN", process.env.METEOFRANCE_CLIENT_ID && "METEOFRANCE_CLIENT_ID", process.env.METEOFRANCE_CLIENT_SECRET && "METEOFRANCE_CLIENT_SECRET"].filter(Boolean);
        console.log(have.length
          ? `${id}: Météo-France refused the login (secrets found: ${have.join(", ")}). Client ID and secret must be an application's credentials, not your username. If the portal gave you a token, store it as METEOFRANCE_TOKEN. Keeping previous.`
          : `${id}: no Météo-France secrets found (METEOFRANCE_TOKEN, or METEOFRANCE_CLIENT_ID and METEOFRANCE_CLIENT_SECRET), keeping previous`);
        continue;
      }
      let best = null;
      for (const mid of av.regions) {
        const b = await fetchBra(mid, headerSets);
        if (b && (!best || b.max > best.max)) best = { ...b, region: av.names?.[mid] || b.massif || mid, regionId: mid };
      }
      if (!best) { console.log(`${id}: no usable Météo-France bulletin for massif ${av.regions.join(",")}, keeping previous`); continue; }
      out.areas[id] = { max: best.max, ratings: best.ratings, region: best.region, regionId: best.regionId, from: best.from, to: best.to, published: best.published, source: av.provider, file: av.file, date: (best.from || "").slice(0, 10) };
      console.log(`${id}: ${best.region}, danger ${best.max} (${best.ratings.map((r) => `${r.level}${r.lower ? ">" + r.lower : ""}${r.upper ? "<" + r.upper : ""}`).join(" ")}) valid to ${best.to}`);
      ok++;
      continue;
    }
    // A region can need more than one country's bulletin (`more` in resorts.js). The highest danger is shown, with the name of the place it is for.
    let best = null, read = 0;
    const missing = [];       // places whose bulletin couldn't be read: the app says so, because the danger there could be higher
    const parts = [av, ...(av.more || [])];
    for (const part of parts) {
      cache[part.file] ||= await fetchFile(part.file);
      const f = cache[part.file];
      if (!f) { console.log(`${id}: no bulletin file found for ${part.file}`); missing.push(placeOf(part)); continue; }
      read++;
      // list every region in the main file, so the right ones for each resort can be chosen in resorts.js
      if (part === av) {
        const seen = new Map();
        for (const b of f.bulletins) for (const r of b.regions || []) seen.set(r.regionID, r.name && r.name !== r.regionID ? r.name : "");
        out.regions[av.file] = { date: f.date, list: [...seen].map(([regionID, name]) => ({ regionID, name })) };
        if (!av.regions.length) { console.log(`${id}: no regions chosen yet. Regions in ${av.file}: ${[...seen].map(([k, v]) => k + (v ? ` ${v}` : "")).join(", ")}`); continue; }
      }
      let hits = 0;
      for (const b of f.bulletins) {
        const hit = (b.regions || []).filter((r) => part.regions.includes(r.regionID));
        if (!hit.length) continue;
        hits++;
        const ratings = summarise(b), max = Math.max(0, ...ratings.map((x) => x.level));
        if (parts.length > 1) console.log(`${id}: ${part.file} ${hit.map((h) => h.regionID).join(",")} danger ${max}`);
        if (!best || max > best.max) best = { max, ratings, region: hit.map((h) => (h.name && h.name !== h.regionID ? h.name : part.names?.[h.regionID] || h.regionID)).join(" / "), regionId: hit.map((h) => h.regionID).join(","), from: b.validTime?.startTime, to: b.validTime?.endTime, published: b.publicationTime, tendency: b.tendency?.[0]?.tendencyType, source: part.provider, file: part.file, date: f.date };
      }
      if (!hits) { console.log(`${id}: configured regions ${part.regions.join(",")} not found in ${f.date} ${part.file} bulletin`); missing.push(placeOf(part)); }
    }
    if (!read) { console.log(`${id}: keeping previous`); continue; }
    if (!av.regions.length) continue;
    if (!best || !best.max) { console.log(`${id}: no danger rating found for its regions`); continue; }
    out.areas[id] = missing.length ? { ...best, missing } : best;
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
