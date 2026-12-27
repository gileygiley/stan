// Saves the European Central Bank's euro reference rates for pounds and Swiss francs to rates.json, for the Costs tab.
// They come out around 16:00 Central European time on working days. Run by .github/workflows/rates.yml.
import { readFile, writeFile } from "node:fs/promises";
const URL_ = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml", FILE = new URL("../rates.json", import.meta.url);

const res = await fetch(URL_, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "ski-with-stan-rates/1.0 (github actions)" } });
if (!res.ok) throw new Error(`ECB: HTTP ${res.status}`);
const xml = await res.text(), days = {};
for (const [, day, rows] of xml.matchAll(/<Cube time=["'](\d{4}-\d\d-\d\d)["']>([\s\S]*?)<\/Cube>/g)) {
  const rate = (c) => Number((new RegExp(`currency=["']${c}["'] rate=["']([\\d.]+)["']`).exec(rows) || [])[1]), gbp = rate("GBP"), chf = rate("CHF");
  if (gbp > 0.3 && gbp < 3 && chf > 0.3 && chf < 3) days[day] = [gbp, chf];
}
if (Object.keys(days).length < 20) throw new Error(`Only ${Object.keys(days).length} days read: has the file changed?`);

// The bank's file covers 90 days. Earlier ones are kept, so a cost can still be entered late.
let old = {}; try { old = JSON.parse(await readFile(FILE, "utf8")).days || {}; } catch { /* the first run */ }
const all = Object.entries({ ...old, ...days }).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 270);
await writeFile(FILE, `{"updated":"${new Date().toISOString()}","source":"European Central Bank euro reference rates","unit":"[GBP, CHF] for 1 EUR","days":{\n${all.map(([d, r]) => `"${d}":${JSON.stringify(r)}`).join(",\n")}\n}}\n`);
console.log(`${all.length} days, newest ${all[0][0]}: 1 EUR = ${all[0][1][0]} GBP = ${all[0][1][1]} CHF`);
