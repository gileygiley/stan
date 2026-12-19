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
  .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&")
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
    const m = t.match(new RegExp(label + "\\s+snow depth:?\\s*(\\d+)\\s*(cm|in)\\b", "i"));
    if (!m) return null;
    return m[2].toLowerCase() === "cm" ? +m[1] : Math.round(+m[1] * 2.54);
  };
  const lower = depth("Lower"), mid = depth("Mid"), upper = depth("Upper");
  if (lower == null && upper == null) return null;
  return { lower, mid, upper, reported: findDate(t) };
}

// SkiWeather.eu: "Lower snow 60 cm", "Upper snow 90 cm", and a "Snow depth" block with three values at three elevations.
// Written from the page's rendered text; if the layout differs the parser returns null and the fallback takes over.
export function parseSkiWeather(html) {
  const t = textOf(html);
  const one = (label) => { const m = t.match(new RegExp(label + "\\s+snow\\s*:?\\s*(\\d{1,3})\\s*cm", "i")); return m ? +m[1] : null; };
  let lower = one("Lower"), mid = one("(?:Middle|Mid)"), upper = one("Upper");
  let elev = null;
  // "60 cm 78 cm 90 cm ... 2034m 2344m 2654m"  or  "60 cm 2034m 78 cm 2344m 90 cm 2654m" (low to high)
  const grouped = t.match(/(\d{1,3})\s*cm\s+(\d{1,3})\s*cm\s+(\d{1,3})\s*cm[^0-9]{0,40}(\d{3,4})\s*m\b[^0-9]{0,10}(\d{3,4})\s*m\b[^0-9]{0,10}(\d{3,4})\s*m\b/i);
  const inter = t.match(/(\d{1,3})\s*cm\s*(?:at\s*)?(\d{3,4})\s*m\b[^0-9]{0,20}(\d{1,3})\s*cm\s*(?:at\s*)?(\d{3,4})\s*m\b[^0-9]{0,20}(\d{1,3})\s*cm\s*(?:at\s*)?(\d{3,4})\s*m\b/i);
  const trio = grouped ? [+grouped[1], +grouped[2], +grouped[3], +grouped[4], +grouped[5], +grouped[6]] : inter ? [+inter[1], +inter[3], +inter[5], +inter[2], +inter[4], +inter[6]] : null;
  if (trio) {
    if (lower == null) lower = trio[0];
    if (mid == null) mid = trio[1];
    if (upper == null) upper = trio[2];
    elev = [trio[3], trio[4], trio[5]];
  }
  if (lower == null && upper == null) return null;
  return { lower, mid, upper, elev, reported: findDate(t) };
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
        if (!r) throw new Error(`no depths found on page (${body.length} bytes, starts: ${body.slice(0, 80).replace(/\s+/g, " ")})`);
        // If the page shows no readable date, keep the old one rather than invent one.
        out.resorts[id] = { ...r, reported: r.reported || (prev.source === src.name ? prev.reported : null) || null, checked: new Date().toISOString(), source: src.name, url: src.url };
        console.log(`${id}: ${src.name}: lower ${r.lower} / mid ${r.mid ?? "-"} / upper ${r.upper} cm (source date: ${r.reported || "NOT FOUND"})`);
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
