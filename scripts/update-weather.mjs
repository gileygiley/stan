// Saves the Open-Meteo forecast for every village of every ski area to weather-<area>.json, so phones can start from it.
// Run by .github/workflows/weather.yml. Keeps the previous data for any village that can't be fetched.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { AREAS, ORDER } = createRequire(import.meta.url)("../resorts.js");

// Must match buildUrl() in snow-data.js
function buildUrl(r) {
  const lat = r.elev.map(() => r.lat).join(","), lon = r.elev.map(() => r.lon).join(",");
  return "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${lat}&longitude=${lon}&elevation=${r.elev.join(",")}` +
    "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,snowfall,is_day" +
    "&hourly=snowfall,freezing_level_height,temperature_2m,wind_speed_10m,wind_gusts_10m,weather_code" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_speed_10m_max" +
    "&timezone=Europe%2FRome&forecast_days=7&past_days=2&wind_speed_unit=kmh";
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "ski-with-stan-weather/1.0 (github actions)" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) { last = e; await sleep(4000 * (i + 1)); }
  }
  throw last;
}

async function main() {
  let ok = 0, fail = 0;
  for (const id of ORDER) {
    const file = new URL(`../weather-${id}.json`, import.meta.url);
    let out = { updated: null, villages: {} };
    try { out = JSON.parse(await readFile(file, "utf8")); } catch (_) {}
    out.villages ||= {};
    let got = 0;
    for (const v of AREAS[id].villages) {
      try {
        const raw = await getJson(buildUrl(v));
        out.villages[v.id] = { t: Date.now(), raw };
        got++; ok++;
      } catch (e) { fail++; console.log(`${id}/${v.id}: FAILED, keeping previous (${e.message})`); }
      await sleep(1200);
    }
    if (got) { out.updated = new Date().toISOString(); await writeFile(file, JSON.stringify(out) + "\n"); }
    console.log(`${id}: ${got}/${AREAS[id].villages.length} villages saved`);
  }
  console.log(`done: ${ok} ok, ${fail} failed`);
  if (!ok) { console.error("No forecast could be fetched."); process.exit(1); }
}
main();
