// Reads snow depths and saves them to snow-depths.json. Run by .github/workflows/snow.yml.
// Primary source: SkiWeather.eu. Fallback: Snow-Forecast.com. If neither can be read, the previous values are kept.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const BASE = "https://www.snow-forecast.com/resorts/";
const SKIWEATHER = "https://skiweather.eu/snowcondition/";
// Every village of every ski area in resorts.js (one list for the app and this job).
// SkiWeather ids and Snow-Forecast page names that don't exist are simply skipped when the page 404s.
import { createRequire } from "node:module";
const { AREAS, ORDER } = createRequire(import.meta.url)("../resorts.js");
const VILLAGES = ORDER.flatMap((k) => AREAS[k].villages);
export const SKIWEATHER_IDS = Object.fromEntries(VILLAGES.filter((v) => v.skiweather).map((v) => [v.id, v.skiweather]));
export const RESORTS = Object.fromEntries(VILLAGES.filter((v) => v.snowForecast).map((v) => [v.id, v.snowForecast]));
for (const v of VILLAGES) if (!(v.id in RESORTS) && !(v.id in SKIWEATHER_IDS)) console.log(`note: ${v.id} has no snow source configured`);
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const textOf = (html) => html
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&(?:nbsp|thinsp|ensp|emsp|#160|#8201|#x2009);/gi, " ").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ");

// Finds the report date near "snow depths: updated ..." or "snow report ... was updated on ...".
// Accepts "16 December 2026", "16 Dec 2026", "December 16, 2026" and "2026-12-16".
export function findDate(t) {
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(+d).padStart(2, "0")}`;
  const mon = (name) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  const patterns = [
    /data generated\s*(?:\([^)]*\))?\s*:?\s*(.{0,40})/i,
    /snow depths?:?\s*updated(?:\s+on)?\s+(.{0,40})/i,
    /snow report[^.]{0,80}?updated(?:\s+on)?\s+(.{0,40})/i,
    /updated(?:\s+on)?\s+(.{0,40})/i
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (!m) continue;
    const x = m[1];
    let a;
    if ((a = x.match(/^(\d{4})-(\d{2})-(\d{2})/))) return iso(a[1], a[2], a[3]);
    if ((a = x.match(/^(?:[A-Za-z]+,?\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,})\.?,?\s+(\d{4})/)) && mon(a[2]) > 0) return iso(a[3], mon(a[2]), a[1]);
    if ((a = x.match(/^(?:[A-Za-z]+,?\s+)?([A-Za-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/)) && mon(a[1]) > 0) return iso(a[3], mon(a[1]), a[2]);
  }
  return null;
}

// Pure function so it can be tested without the network.
export function parseReport(html) {
  const t = textOf(html);
  const depth = (label) => {
    const m = t.match(new RegExp(label + "\\s+snow\\s+depth\\s*:?\\s*(\\d+)\\s*(cm|in)\\b", "i"));
    if (!m) return null;
    return m[2].toLowerCase() === "cm" ? +m[1] : Math.round(+m[1] * 2.54);
  };
  const lower = depth("Lower"), mid = depth("Mid"), upper = depth("Upper");
  if (lower == null && upper == null) return null;
  return { lower, mid, upper, reported: findDate(t) };
}

// SkiWeather.eu. The page has several places that show "snow" in cm (fresh snow, forecasts, snow condition summary),
// so we only read the "Snow depth" section ("Measured lower, middle and upper-slope snow depth ... Data generated ...").
// Anything outside that section is ignored. Each level is a number of cm, or n/a (returned as null and listed in `na`).
// If the section can't be found, or has nothing readable in it, the parser returns null so the fallback source takes over.
const TOKEN = "(n\\/a|n\\.a\\.?|not available|—|–|\\d{1,3}(?:\\.\\d)?\\s*cm)";
const tokenValue = (x) => (/cm/i.test(x) ? Math.round(parseFloat(x)) : null);
export function skiWeatherSection(t) {
  let m = t.match(/Measured\s+lower,?\s+middle,?\s+(?:and\s+)?upper[- ]slope\s+snow\s+depth/i)
       || t.match(/Snow depth\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\b/i);   // the heading is followed by the weekday
  if (!m) return null;
  const from = m.index, rest = t.slice(from);
  const end = rest.slice(20).search(/Open slopes|Open kilometres|Open lifts|Today in /i);
  return end < 0 ? rest.slice(0, 700) : rest.slice(0, end + 20);
}
export function parseSkiWeather(html) {
  const t = textOf(html), sec = skiWeatherSection(t);
  if (!sec) return null;
  const lab = (label) => { const m = sec.match(new RegExp("\\b" + label + "(?:\\s+(?:slope|snow|depth))*\\s*:?\\s*" + TOKEN, "i")); return m ? { v: tokenValue(m[1]) } : null; };
  let got = { lower: lab("Lower"), mid: lab("(?:Middle|Mid)"), upper: lab("Upper") };
  if (!got.lower && !got.mid && !got.upper) {
    // Unlabelled layout: three values in a row, lowest first.
    const trio = sec.match(new RegExp(TOKEN + "\\s+" + TOKEN + "\\s+" + TOKEN, "i"));
    if (trio) got = { lower: { v: tokenValue(trio[1]) }, mid: { v: tokenValue(trio[2]) }, upper: { v: tokenValue(trio[3]) } };
  }
  if (!got.lower && !got.mid && !got.upper) return null;
  const val = (g) => (g ? g.v : null);
  const e = sec.match(/(\d{3,4})\s*m\b\D{0,12}(\d{3,4})\s*m\b\D{0,12}(\d{3,4})\s*m\b/);
  const na = ["lower", "mid", "upper"].filter((k) => got[k] && got[k].v == null);
  return { lower: val(got.lower), mid: val(got.mid), upper: val(got.upper), elev: e ? [+e[1], +e[2], +e[3]] : null, na, reported: findDate(sec) || findDate(t) };
}

// ---- Keeping, ageing and sanity-checking what we have ----
// Rule 1: a level that reads n/a keeps its last real value and is marked stale.
// Rule 2: a level that moves 40% or more from the value we had (and at least 5 cm) keeps BOTH values and is marked unreliable,
//         until a later report agrees with it (or it goes back to the old value).
export const DIFF = 0.4, DIFF_MIN_CM = 5, CONFIRM_MS = 24 * 36e5;
export function differs(oldV, newV) {
  if (oldV == null || newV == null) return false;
  const d = Math.abs(newV - oldV);
  if (d < DIFF_MIN_CM) return false;
  return oldV === 0 ? true : d / oldV >= DIFF;
}
export function mergeReport(prev, r, meta, now = new Date()) {
  prev = prev || {};
  const out = { elev: r.elev || prev.elev || null, asOf: {}, via: {}, stale: {}, unreliable: {} };
  for (const L of ["lower", "mid", "upper"]) {
    const nv = r[L], ov = prev[L] ?? null;
    if (nv == null) {                                   // n/a (or not on the page): keep what we had
      out[L] = ov;
      if (ov != null) {
        out.stale[L] = true;
        out.asOf[L] = (prev.asOf && prev.asOf[L]) || prev.reported || null;
        out.via[L] = (prev.via && prev.via[L]) || prev.source || null;
        if (prev.unreliable && prev.unreliable[L]) out.unreliable[L] = prev.unreliable[L];
      }
      continue;
    }
    out[L] = nv;
    out.asOf[L] = r.reported || now.toISOString().slice(0, 10);
    out.via[L] = meta.source;
    const pend = prev.unreliable && prev.unreliable[L];
    const base = pend ? pend.old : ov;
    if (pend) {
      const backToOld = !differs(pend.old, nv);
      const agreesWithNew = !differs(pend.new, nv);
      const later = (r.reported && pend.since && r.reported > pend.since) || now - new Date(pend.flaggedAt) >= CONFIRM_MS;
      if (backToOld || (agreesWithNew && later)) continue;          // settled, no flag
      out.unreliable[L] = { old: pend.old, oldAsOf: pend.oldAsOf, new: nv, since: agreesWithNew ? pend.since : r.reported || pend.since, flaggedAt: agreesWithNew ? pend.flaggedAt : now.toISOString() };
    } else if (differs(base, nv)) {
      out.unreliable[L] = { old: base, oldAsOf: (prev.asOf && prev.asOf[L]) || prev.reported || null, new: nv, since: r.reported || null, flaggedAt: now.toISOString() };
    }
  }
  if (!Object.keys(out.stale).length) delete out.stale;
  if (!Object.keys(out.unreliable).length) delete out.unreliable;
  return out;
}

async function getPage(url) {
  const res = await fetch(url, { headers: { "User-Agent": "StansToursBot/1.0 (private trip app; contact via GitHub repo)", "Accept-Language": "en" } });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.headers.get("server") || ""} ${body.slice(0, 80).replace(/\s+/g, " ")}`);
  return body;
}

async function main() {
  const file = new URL("../snow-depths.json", import.meta.url);
  let out = { updated: null, resorts: {} };
  try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
  out.resorts ||= {};
  for (const k of Object.keys(out.resorts)) if (!(k in RESORTS) && !(k in SKIWEATHER_IDS)) delete out.resorts[k];   // villages removed from the app
  let ok = 0;

  const IDS = [...new Set([...Object.keys(SKIWEATHER_IDS), ...Object.keys(RESORTS)])];
  for (const id of IDS) {
    const slug = RESORTS[id];
    const prev = out.resorts[id] || {};
    const tries = [];
    if (SKIWEATHER_IDS[id]) tries.push({ name: "SkiWeather.eu", url: `${SKIWEATHER}${SKIWEATHER_IDS[id]}`, parse: parseSkiWeather });
    if (slug) tries.push({ name: "Snow-Forecast.com", url: `${BASE}${slug}/snow-report`, parse: parseReport });
    let got = false;
    for (const src of tries) {
      try {
        const body = await getPage(src.url);
        const r = src.parse(body);
        if (!r) { const t = textOf(body), i = t.search(/(?:upper|lower)\s+snow/i); throw new Error(`no depths found on page (${body.length} bytes, ${i < 0 ? "starts: " + body.slice(0, 80).replace(/\s+/g, " ") : "reads: " + t.slice(i, i + 120)})`); }
        const sameSource = prev.source === src.name;
        const m = mergeReport(prev, r, { source: src.name });
        // If the page shows no readable date, keep the old one rather than invent one.
        out.resorts[id] = { lower: m.lower, mid: m.mid, upper: m.upper, elev: m.elev, reported: r.reported || (sameSource ? prev.reported : null) || null,
          asOf: m.asOf, via: m.via, ...(m.stale ? { stale: m.stale } : {}), ...(m.unreliable ? { unreliable: m.unreliable } : {}),
          checked: new Date().toISOString(), source: src.name, url: src.url };
        const f = (k) => (r[k] == null ? "n/a" : r[k]);
        console.log(`${id}: ${src.name}: lower ${f("lower")} / mid ${f("mid")} / upper ${f("upper")} cm (source date: ${r.reported || "NOT FOUND"})`);
        if (m.stale) console.log(`${id}:   STALE (n/a on the page, keeping last value): ${Object.keys(m.stale).map((k) => `${k} ${m[k]} cm from ${m.asOf[k] || "?"}`).join(", ")}`);
        if (m.unreliable) console.log(`${id}:   UNRELIABLE (moved 40%+): ${Object.entries(m.unreliable).map(([k, u]) => `${k} ${u.old} -> ${u.new} cm`).join(", ")}`);
        got = true; ok++;
        break;
      } catch (e) {
        console.warn(`${id}: ${src.name} failed (${e.message})`);
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (!got) console.warn(`${id}: no source worked; keeping previous values`);
    await new Promise((r) => setTimeout(r, 1500)); // be polite
  }

  if (!ok) { console.error("No resort could be read, so snow-depths.json is unchanged. See the messages above."); process.exitCode = 1; return; }
  const before = JSON.stringify({ ...JSON.parse(await readFile(file, "utf8").catch(() => "{}")), updated: 0 });
  const stamp = out.updated;
  out.updated = 0;
  const changed = JSON.stringify(out) !== before;
  out.updated = changed ? new Date().toISOString() : stamp;
  if (changed) { await writeFile(file, JSON.stringify(out, null, 2) + "\n"); console.log("snow-depths.json updated"); }
  else console.log("No changes");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
