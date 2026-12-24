// Open or lock the trip plan from a computer. Keep the unlocked copy OUTSIDE the repo.
//   PLAN_PASSWORD="…" node scripts/plan-lock.mjs open /tmp/plan.json     writes the readable plan there
//   PLAN_PASSWORD="…" node scripts/plan-lock.mjs seal /tmp/plan.json     locks it into itinerary.enc.json
// Sealing with the current password keeps everyone's phone unlocked; a different one asks everybody again.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const L = createRequire(import.meta.url)("../plan-lock.js");
const enc = fileURLToPath(new URL("../" + L.FILE, import.meta.url));
const [cmd, path] = process.argv.slice(2), pw = process.env.PLAN_PASSWORD || "";
if (!["open", "seal"].includes(cmd) || !path || !pw) { console.error('Usage: PLAN_PASSWORD="…" node scripts/plan-lock.mjs open|seal <file outside the repo>'); process.exit(1); }
const file = existsSync(enc) ? JSON.parse(readFileSync(enc, "utf8")) : null;
const current = file && await L.keyFor(pw, file);
if (cmd === "open") writeFileSync(path, JSON.stringify(await L.open(file, current), null, 1) + "\n");
else {
  if (L.tidy(pw).length < L.MIN) { console.error(`Use at least ${L.MIN} characters: anyone can download the locked file and guess at it.`); process.exit(1); }
  const plan = JSON.parse(readFileSync(path, "utf8"));
  if (!plan.days) { console.error("That file has no days in it."); process.exit(1); }
  const same = current && await L.open(file, current).then(() => true, () => false);
  writeFileSync(enc, JSON.stringify(await L.seal(plan, same ? current : await L.newKey(pw))) + "\n");
  console.log(same ? "Locked with the same password." : "Locked with a new password.");
}
