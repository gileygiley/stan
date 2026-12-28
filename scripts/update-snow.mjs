// Reads snow depths and saves them to snow-depths.json. Run by .github/workflows/snow.yml.
// Sources, in this order, until one gives a figure of the last few days: SkiWeather.eu, Snow-Forecast.com, then the ones in MORE below.
// If none does, the village is marked `shut: "assumed"`: the app then takes it to have no snow and to be closed (Marcus, Dec 2026). The old values stay in the file, with their dates.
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
// Further sources. `like`: another village here that belongs to the same resort, whose report counts for both.
// Not used, because their terms forbid it: Meteored (no bots) and OnTheSnow/Skiinfo (personal use only). bergfex refuses bots, and vialattea.it answers them with 403.
const PIEDMONT = "https://meteo.adnkronos.com/meteo/neve-montagna/piemonte", ARLBERG = (page) => `https://www.skiarlberg.at/en/${page}/live-info/snow-avalanche-report`;
const piedmont = (name) => ({ name: "Adnkronos Meteo", url: PIEDMONT, parse: (html) => parsePiedmont(html, name) });
const arlberg = (page) => ({ name: "Ski Arlberg", url: ARLBERG(page), parse: parseSkiArlberg });
export const MORE = {
  sestriere: [piedmont("Sestriere")], sauze: [piedmont("Sauze d'Oulx")], sansicario: [piedmont("Sansicario")], cesana: [piedmont("Cesana Torinese")], claviere: [piedmont("Claviere")], pragelato: [piedmont("Pragelato")],
  lech: [arlberg("lech-zuers")], zurs: [arlberg("lech-zuers")], warth: [arlberg("warth-schroecken")],
  stanton: [arlberg("st-anton")], stchristoph: [arlberg("st-anton")], stuben: [arlberg("st-anton")],      // the official report is one for these three
  schruns: [{ like: "gaschurn" }],         // Hochjoch, above Schruns, is part of Silvretta Montafon, which has one report
  latania: [{ like: "courchevel" }]        // La Tania is one of Courchevel's villages
};
export const RECENT_DAYS = 3;      // the same as DEPTH_DAYS in route-checks.js and RECENT in resort-pick.js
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

// Ski Arlberg's own report: "Snow depth Valley 90 cm Mountain 115 cm". It gives no date, so the figures count for the day they were read (`undated`).
export function parseSkiArlberg(html) {
  const m = textOf(html).match(/Snow depth\s+Valley\s+(\d{1,3})\s*cm\s+Mountain\s+(\d{1,3})\s*cm/i);
  return m ? { lower: +m[1], mid: null, upper: +m[2], reported: null, undated: true } : null;
}

// One table for all of Piedmont, a row for each resort: name, "90cm - 20cm" (top, then bottom), snow quality, open lifts. "0cm - 0cm" with quality "N/D" means that nothing was reported, not that there is no snow.
export function parsePiedmont(html, name) {
  const t = textOf(html).replace(/&#0?39;|&rsquo;|&#8217;|’/g, "'"), IT = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
  const m = t.match(new RegExp("(?:^|\\s)" + name + "\\s+(\\d{1,3})\\s*cm\\s*-\\s*(\\d{1,3})\\s*cm\\s+(\\S+)", "i"));
  const d = t.match(/(?:luned|marted|mercoled|gioved|venerd|sabato|domenica)\S*\s+(\d{1,2})\s+([a-z]{3,})\s+(\d{4})/i), mon = d ? IT.indexOf(d[2].slice(0, 3).toLowerCase()) + 1 : 0;
  if (!m || !mon) return null;
  const none = /^n\/?d$/i.test(m[3]) || (+m[1] === 0 && +m[2] === 0);
  return { lower: none ? null : +m[2], mid: null, upper: none ? null : +m[1], reported: `${d[3]}-${String(mon).padStart(2, "0")}-${d[1].padStart(2, "0")}` };
}

const LEVELS = ["lower", "mid", "upper"];
const dayOf = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const recent = (date, now) => !!date && (Date.parse(dayOf(now)) - Date.parse(date)) / 864e5 <= RECENT_DAYS;
// Does this saved village have a figure of the last few days?
export const isRecent = (e, now = new Date()) => !!e && LEVELS.some((L) => typeof e[L] === "number" && recent((e.asOf && e.asOf[L]) || e.reported, now));
// A page's answer is good enough when it has a figure and isn't old. Without a date it counts as today's, as in mergeReport.
export const isGood = (r, now = new Date()) => LEVELS.some((L) => r[L] != null) && (!r.reported || recent(r.reported, now));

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
  if (isGood(r, now)) {
    // Fresh figures: what is left of an older or another source's report is not something they can have jumped from, and not worth keeping beside them.
    const old = prev; prev = { ...old, unreliable: { ...(old.unreliable || {}) } };
    for (const L of LEVELS) if (((old.via && old.via[L]) || old.source) !== meta.source || !recent((old.asOf && old.asOf[L]) || old.reported, now)) { prev[L] = null; delete prev.unreliable[L]; }
  }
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
    out.asOf[L] = r.reported || dayOf(now);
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
  for (const k of Object.keys(out.resorts)) if (!VILLAGES.some((v) => v.id === k)) delete out.resorts[k];   // villages removed from the app
  let ok = 0;
  const now = new Date(), pages = new Map(), page = (url) => { if (!pages.has(url)) pages.set(url, getPage(url)); return pages.get(url); };      // several villages can share a page
  const pause = () => new Promise((r) => setTimeout(r, 1500));      // be polite
  const f = (r) => LEVELS.map((k) => `${k} ${r[k] == null ? "n/a" : r[k]}`).join(" / ");

  // Those that use another village's report come last, so that report has been read by then.
  const borrows = (id) => (MORE[id] || []).some((x) => x.like), IDS = VILLAGES.map((v) => v.id).sort((a, b) => borrows(a) - borrows(b));
  for (const id of IDS) {
    const prev = out.resorts[id] || {}, tries = [];
    if (SKIWEATHER_IDS[id]) tries.push({ name: "SkiWeather.eu", url: `${SKIWEATHER}${SKIWEATHER_IDS[id]}`, parse: parseSkiWeather });
    if (RESORTS[id]) tries.push({ name: "Snow-Forecast.com", url: `${BASE}${RESORTS[id]}/snow-report`, parse: parseReport });
    tries.push(...(MORE[id] || []));
    let best = null, read = !tries.length;      // read: at least one page could be read, whatever it said
    for (const src of tries) {
      if (src.like) {
        const o = out.resorts[src.like];
        if (isRecent(o, now) && !o.shut) best = { like: src.like, entry: o };
        console.log(`${id}: ${best && best.like ? `uses the report for ${src.like}` : `no recent report for ${src.like} to use`}`);
      } else {
        const first = !pages.has(src.url);
        try {
          const body = await page(src.url), r = src.parse(body);
          if (!r) { const t = textOf(body), i = t.search(/(?:upper|lower)\s+snow/i); throw new Error(`no depths found on page (${body.length} bytes, ${i < 0 ? "starts: " + body.slice(0, 80).replace(/\s+/g, " ") : "reads: " + t.slice(i, i + 120)})`); }
          read = true;
          console.log(`${id}: ${src.name}: ${f(r)} cm (source date: ${r.reported || "NOT FOUND"})${isGood(r, now) ? "" : ", nothing recent"}`);
          if (isGood(r, now)) best = { src, r }; else if (!best) best = { src, r, old: true };
        } catch (e) { console.warn(`${id}: ${src.name} failed (${e.message})`); }
        if (first) await pause();
      }
      if (best && !best.old) break;
    }

    let e;
    const stamp = new Date().toISOString();
    if (best && best.like) {
      const { tried, shut, ...o } = best.entry;
      e = { ...o, shared: best.like, checked: stamp };
    } else if (best) {
      const { src, r } = best, m = mergeReport(prev, r, { source: src.name }, now), same = prev.source === src.name;
      // If the page shows no readable date, keep the old one rather than invent one.
      e = { lower: m.lower, mid: m.mid, upper: m.upper, elev: m.elev, reported: r.reported || (r.undated ? dayOf(now) : same ? prev.reported : null) || null, ...(r.undated ? { undated: true } : {}),
        asOf: m.asOf, via: m.via, ...(m.stale ? { stale: m.stale } : {}), ...(m.unreliable ? { unreliable: m.unreliable } : {}), checked: stamp, source: src.name, url: src.url };
      if (m.stale) console.log(`${id}:   STALE (n/a on the page, keeping last value): ${Object.keys(m.stale).map((k) => `${k} ${m[k]} cm from ${m.asOf[k] || "?"}`).join(", ")}`);
      if (m.unreliable) console.log(`${id}:   UNRELIABLE (moved 40%+): ${Object.entries(m.unreliable).map(([k, u]) => `${k} ${u.old} -> ${u.new} cm`).join(", ")}`);
    } else {
      e = { ...prev, ...(read ? { checked: stamp } : {}) };
      if (!read) console.warn(`${id}: no source worked; keeping previous values`);
    }
    if (read && tries.length) ok++;
    delete e.shut;
    if (!isRecent(e, now)) { e.shut = "assumed"; console.log(`${id}:   NO RECENT DEPTH anywhere: taken to have no snow and to be closed`); }
    e.tried = stamp;      // when all the sources were last asked. The app believes `shut` only while this is recent.
    out.resorts[id] = e;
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
