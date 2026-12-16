// Reads resort-reported snow depths from Snow-Forecast.com and saves them to snow-depths.json.
// Run by .github/workflows/snow.yml. If a resort can't be read, its previous values are kept.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SOURCE = "Snow-Forecast.com";
const BASE = "https://www.snow-forecast.com/resorts/";
// app resort id -> Snow-Forecast page name. Unverified names simply get skipped if the page 404s.
export const RESORTS = {
  sestriere: "Sestriere",
  sauze: "Sauze-d-Oulx",
  sansicario: "San-Sicario",
  pragelato: "Pragelato",
  claviere: "Claviere",
  cesana: "Cesana",
  montgenevre: "Montgenevre"
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const textOf = (html) => html
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ");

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
  let reported = null;
  const d = t.match(/snow depths?:?\s*updated\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i);
  if (d) {
    const mi = MONTHS.indexOf(d[2].slice(0, 3).toLowerCase());
    if (mi >= 0) reported = `${d[3]}-${String(mi + 1).padStart(2, "0")}-${String(+d[1]).padStart(2, "0")}`;
  }
  return { lower, mid, upper, reported };
}

async function main() {
  const file = new URL("../snow-depths.json", import.meta.url);
  let out = { updated: null, source: SOURCE, resorts: {} };
  try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
  out.source = SOURCE;
  out.resorts ||= {};
  let ok = 0;

  for (const [id, slug] of Object.entries(RESORTS)) {
    const url = `${BASE}${slug}/snow-report`;
    try {
      const res = await fetch(url, { headers: { "User-Agent": "StansToursBot/1.0 (private trip app; contact via GitHub repo)", "Accept-Language": "en" } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const r = parseReport(await res.text());
      if (!r) throw new Error("no depths found on page");
      out.resorts[id] = { ...r, url };
      ok++;
      console.log(`${id}: lower ${r.lower} / upper ${r.upper} cm (reported ${r.reported})`);
    } catch (e) {
      console.warn(`${id}: skipped (${e.message}); keeping previous values`);
    }
    await new Promise((r) => setTimeout(r, 1500)); // be polite
  }

  if (!ok) { console.error("No resort could be read — leaving snow-depths.json unchanged."); return; }
  const before = JSON.stringify({ ...JSON.parse(await readFile(file, "utf8").catch(() => "{}")), updated: 0 });
  const stamp = out.updated;
  out.updated = 0;
  const changed = JSON.stringify(out) !== before;
  out.updated = changed ? new Date().toISOString() : stamp;
  if (changed) { await writeFile(file, JSON.stringify(out, null, 2) + "\n"); console.log("snow-depths.json updated"); }
  else console.log("No changes");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
