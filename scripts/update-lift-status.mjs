// Reads the resorts' own daily lift reports (open or closed, first and last ride) and saves them to lift-status.json. Run by .github/workflows/lift-status.yml.
// Only Ski Arlberg so far. Via Lattea's site refuses automated requests, so its times are typed into route-checks.js from the official leaflet, and the app links to the live report instead.
// If a page can't be read, that region keeps its previous report (the app ignores "closed" once a report is more than two days old).
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const FILE = fileURLToPath(new URL("../lift-status.json", import.meta.url));
const SOURCES = { lech: { url: "https://www.skiarlberg.at/en/_affiliates-en/affiliate-cable-cars-lifts-skiarlberg-stanton", tz: "Europe/Vienna", least: 40, parse: parseSkiArlberg } };

const text = (h) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;|&#160;/g, " ").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();
const dayIn = (tz, d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Pure function, so it can be tested without the network. -> { date, lifts: [{ n, s: "open" | "closed", o, c }] }
export function parseSkiArlberg(html, today) {
  const lifts = [];
  const cell = (row, name) => { const m = row.match(new RegExp(`<td[^>]*headers="liveInfoTable-${name}"[^>]*>([\\s\\S]*?)</td>`)); return m ? text(m[1]) : ""; };
  for (const row of html.split(/<tbody\b/).slice(1)) {
    const n = cell(row, "name"), st = cell(row, "state").toLowerCase(), t = /(\d\d:\d\d)\s*-\s*(\d\d:\d\d)/.exec(cell(row, "uptime"));
    if (!n || !/^(open|closed)$/.test(st)) continue;             // any other wording: leave the lift out rather than guess
    lifts.push({ n, s: st, ...(t ? { o: t[1], c: t[2] } : {}) });
  }
  const d = /(?:status quo|as of|updated)[^0-9]{0,40}(\d\d)\.(\d\d)\.(\d{4})/i.exec(text(html));
  return { date: d ? `${d[3]}-${d[2]}-${d[1]}` : today, lifts };
}

async function main() {
  let prev = {}; try { prev = JSON.parse(await readFile(FILE, "utf8")); } catch {}
  const areas = { ...(prev.areas || {}) };
  for (const [id, src] of Object.entries(SOURCES)) {
    try {
      const res = await fetch(src.url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "ski-with-stan-lifts/1.0 (github actions)", "Accept-Language": "en" } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const r = src.parse(await res.text(), dayIn(src.tz));
      if (r.lifts.length < src.least) throw new Error(`only ${r.lifts.length} lifts found: has the page changed?`);
      const was = areas[id]; areas[id] = { url: src.url, ...r };
      console.log(`${id}: ${r.lifts.length} lifts, ${r.lifts.filter((l) => l.s === "closed").length} closed, report for ${r.date}${was ? ` (before: ${was.date})` : ""}`);
    } catch (e) { console.log(`::warning::${id}: ${e.message}. Keeping the previous report.`); }
  }
  if (JSON.stringify(areas) === JSON.stringify(prev.areas || {})) { console.log("Nothing new."); return; }
  await writeFile(FILE, JSON.stringify({ updated: new Date().toISOString(), areas }, null, 1) + "\n");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
