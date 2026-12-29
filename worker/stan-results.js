// Stan results server: a tiny Cloudflare Worker + KV store. No secrets in this file.
// Bindings needed: KV namespace "RESULTS". Optional variable ALLOW_ORIGIN (default below).
// Optional secrets RESEND_KEY and MAIL_TO: email MAIL_TO about each new nickname or request for one, each deleted account and, with an hourly Cron Trigger, data that stops updating (see README.md). Never write their values here.
const AREAS = ["sestriere", "lech", "montafon", "solden", "ischgl", "meribel", "sierranevada"];
const NICK_RE = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,22}[\p{L}\p{N}]$/u;   // 2 to 24 characters (16 before v199); same rule as app.js
const MAX_NICKS = 1000;
const ADMIN = "stan";         // the nickname that gets the Admin tab, in lower case

const num = (v, max) => { v = Math.floor(Number(v)); return Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0; };
async function sha(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }

const PIN_RE = /^\d{4}$/, EASY_RE = /^(\d)\1{3}$|^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)$/;
const PATHS = ["/save", "/reserve", "/pin", "/claim", "/backup", "/restore", "/slalom", "/scores", "/pic"];      // /costs, /receipt, /plan and /admin have their own place
// Stan's nickname opens the Admin tab, so it moves to another phone with a password instead of a 4-digit PIN (`lp` in its record: it has one).
const passOk = (s) => s.length >= 10 && s.length <= 64;
const MAX_BODY = 200000;      // characters; a full passport for every region is well under half of this

// ---------- Limits, so one script can't fill the server or use up the free plan ----------
// Counted for each internet connection in this server's memory only, never stored. Cloudflare runs several copies of the server, so these are a brake, not a wall;
// what matters most (new nicknames, emails) is also counted for everybody together, under "day" = { d: date, n: new nicknames and requests for one, m: emails, f: receipts }.
// The numbers leave room for a chalet full of people on one Wi-Fi. A phone that is told "busy" keeps everything and tries again later.
const MAX = { minute: 120, writes: 600, reads: 3000, fresh: 15, day: 60, mails: 40, lists: 300 };
const hits = new Map();
function tooMany(src, kind, max, ms) {
  const k = kind + "|" + src, now = Date.now(); let h = hits.get(k);
  if (hits.size > 5000) { for (const [x, o] of hits) if (o.end <= now) hits.delete(x); if (hits.size > 5000) hits.clear(); }
  if (!h || h.end <= now) hits.set(k, h = { n: 0, end: now + ms });
  return ++h.n > max;
}
// The connection a request comes from. An IPv6 connection has a whole block of addresses (/64), so only the first half counts.
function sourceOf(req) {
  const ip = req.headers.get("CF-Connecting-IP") || "?"; if (!ip.includes(":")) return ip;
  const [a, b] = ip.toLowerCase().split("::"), x = a ? a.split(":") : [], y = b ? b.split(":") : [];
  return (b === undefined ? x : [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill("0"), ...y]).slice(0, 4).map((s) => s.replace(/^0+(?=.)/, "")).join(":");
}
let today = { d: "", n: 0, m: 0, f: 0 };
// Counts one more of `what` today. False = that was enough for today.
async function tally(env, what, max) {
  const kv = await env.RESULTS.get("day", "json"), d = isoDay(Date.now());
  if (today.d !== d) today = { d, n: 0, m: 0, f: 0 };
  if (kv && kv.d === d) for (const k of ["n", "m", "f"]) today[k] = Math.max(today[k], kv[k] || 0);
  if (today[what] >= max) return false;
  today[what]++;
  try { await env.RESULTS.put("day", JSON.stringify(today), { expirationTtl: 2 * 86400 }); } catch (e) { /* one write a second for each key: this copy remembers it anyway */ }
  return true;
}
// KV's free plan allows 1,000 lists a day. After MAX.lists of them here, an earlier list is used again for five minutes.
let listed = { d: "", n: 0 }, table = null;
const freshFor = (ms) => (listed.d === isoDay(Date.now()) && listed.n > MAX.lists ? Math.max(ms, 300000) : ms);
const countList = () => { const d = isoDay(Date.now()); if (listed.d !== d) listed = { d, n: 0 }; listed.n++; };

// ---------- Names that look like Stan ----------
// Stan's nickname is the app's own voice, so nobody else gets one that only looks like it: other alphabets, accents, digits for letters, invisible letters.
const ALIKE = { s: "\u0455\ua731\u01bd\uabaa\u13da5$", t: "\u0442\u03c4\u1d1b\u0167\u01ad\uab72\u13a27", a: "\u0430\u03b1\u0251\u1d00\uab7a\u13aa4", n: "\u0578\u057c\u0274\u03b7\u03bd\u043f\u014b\u0272" };
const plain = (s) => [...s.normalize("NFKC").toLowerCase().normalize("NFD").replace(/[\p{M}\u115f\u1160\u3164\uffa0]/gu, "")].map((c) => Object.keys(ALIKE).find((k) => ALIKE[k].includes(c)) || c).join("").replace(/^[ _-]+|[ _-]+$/g, "");
const looksLikeStan = (name) => name !== ADMIN && plain(name) === ADMIN;

// ---------- Records ----------
// "u:<nickname in lower case>" = { nick, th: hash of the owning phone's code, ph/ps: PIN hash and salt, pic: see Profile pictures, tag/bak: see Private backups, areas: {results}, u: time changed, off/until: see Deleted accounts }.
// KV can hand back an old copy for up to a minute, so this server also remembers what it wrote itself in the last two minutes.
const recent = new Map();
async function load(env, key) {
  const kv = await env.RESULTS.get(key, "json"), m = recent.get(key);
  const x = m && Date.now() - m.u < 120000 && m.u >= ((kv && kv.u) || 0) ? (m.rec ? JSON.parse(m.rec) : null) : kv;
  return x && x.until && x.until <= Date.now() ? null : x;                   // a deleted account whose time is up
}
const remember = (key, rec, u) => { if (key.startsWith("u:")) table = null; if (recent.size > 500) recent.clear(); recent.set(key, { rec: rec && JSON.stringify(rec), u }); };
async function store(env, key, rec) {
  rec.u = Date.now();
  const metadata = { ...(Object.keys(rec.areas).length ? {} : { empty: true }), ...(rec.off ? { until: rec.until } : rec.pic ? { p: rec.pic } : {}) };      // "empty": reserved, no results yet
  await env.RESULTS.put(key, JSON.stringify(rec), { ...(Object.keys(metadata).length ? { metadata } : {}), ...(rec.off ? lasts(rec.until) : {}) });
  remember(key, rec, rec.u);
}
const lasts = (until) => ({ expiration: Math.max(Math.ceil(until / 1000), Math.ceil(Date.now() / 1000) + 90) });      // KV erases the key by itself then (it refuses less than a minute ahead)
async function drop(env, key) { await env.RESULTS.delete(key); remember(key, null, Date.now()); }
const pinHash = (salt, pin) => sha(salt + ":" + pin);

// ---------- Profile pictures ----------
// A picture is only a short code for a skier made of ready-made parts (avatar.js in the app draws it). Never a drawing, a photo or a link, because everybody's phone shows it.
// Kept in the nickname's record and in its key's metadata, so one list call reads everybody's. That list is used again for five minutes (KV's free plan allows 1,000 a day).
const PIC_RE = /^1[0-9a-z]{5,23}$/, PIC_CACHE = 300000;
let pics = { at: 0, by: new Map() };
// { nickname in lower case: code } for the nicknames in these days of scores, and no others: who else is registered is only for the Admin tab.
async function picsFor(env, days) {
  if (Date.now() - pics.at > PIC_CACHE) pics = { at: Date.now(), by: new Map((await env.RESULTS.list({ prefix: "u:", limit: MAX_NICKS })).keys.filter((k) => k.metadata && k.metadata.p).map((k) => [k.name.slice(2), k.metadata.p])) };
  const out = {};
  for (const n of new Set(Object.values(days).flat().map((r) => String(r[0]).toLowerCase()))) {
    const m = recent.get("u:" + n), p = m && Date.now() - m.u < PIC_CACHE ? m.rec && JSON.parse(m.rec).pic : pics.by.get(n);      // what this server wrote itself is newer than the list
    if (p) out[n] = p;
  }
  return out;
}

// ---------- Private backups: piste passport and settings ----------
// "b:<nickname in lower case>" = { tag, t, pass: {region: {piste: time ticked}}, prefs: {setting: text} }. Never part of /results; only the owning phone gets it back.
// Kept only for a nickname with its own PIN, so there is always a PIN to bring it back with. `tag` ties a backup to the PIN the owner chose:
// when a nickname changes hands without that PIN, its tag changes, so the new phone can never read the old backup, even from an old copy in KV.
// A phone sends back the `rev` it last had. If the backup is newer than that, or the phone never had it, it must merge first ("merge"), so a new phone can't wipe it.
const PREFS = ["stans-area", "stans-resort", "stans-lang", "stans-voice", "stans-theme-mode", "stans-snow-mode", "stans-snow-order", "stans-route-opts", "stans-route-colours",
  "stans-terrain", "stans-pistes2", "stans-map-note-off", "stans-carv", ...AREAS.map((a) => "stans-last-lift:" + a)];      // same list as app.js; anything else is dropped
const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);
const cleanPass = (o) => Object.fromEntries(AREAS.filter((a) => isObj(o) && isObj(o[a])).map((a) =>
  [a, Object.fromEntries(Object.entries(o[a]).filter(([k, t]) => k.length <= 120 && Number.isFinite(t) && t > 0).slice(0, 2000).map(([k, t]) => [k, Math.floor(t)]))]));
const cleanPrefs = (o) => Object.fromEntries(PREFS.filter((k) => isObj(o) && typeof o[k] === "string" && o[k].length <= 1000).map((k) => [k, o[k]]));
const tagOf = async (rec) => (rec && rec.ph ? (await sha("tag:" + (rec.tag || rec.ps))).slice(0, 16) : "");
async function loadBackup(env, name, tag) { const x = await load(env, "b:" + name); return x && tag && x.tag === tag ? x : null; }
// Someone got this nickname without its owner's PIN: cut it off from any earlier backup.
async function cutBackup(env, name, rec) { rec.tag = crypto.randomUUID(); delete rec.bak; await drop(env, "b:" + name); await dropPlaces(env, name); }
// Notes on the nickname that a first backup exists (`bak`), so a KV copy from before it isn't mistaken for "no backup". Waits because KV takes one write a second for each key.
async function noteBackup(env, key, th) {
  await new Promise((r) => setTimeout(r, 1200));
  try { const r = await load(env, key); if (awake(r, th) && !r.bak) { r.bak = Date.now(); await store(env, key, r); } } catch (e) { console.log("Backup note not written: " + (e && e.message)); }
}

// ---------- Days and lists ----------
const DAY = 86400000;
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);
const dayT = (s) => { const t = /^\d{4}-\d\d-\d\d$/.test(s) ? Date.parse(s + "T00:00:00Z") : NaN; return Number.isFinite(t) && isoDay(t) === s ? t : NaN; };
// Every record whose key starts with `pre`. A list can be up to a minute behind, so what this server wrote itself goes on top.
// `fresh`: how long (ms) an earlier list may be used again. KV's free plan allows 1,000 lists a day, and the games ask after every go.
const lists = new Map();
async function everyOne(env, pre, fresh = 0) {
  const all = new Map(), old = lists.get(pre);
  let keys = old && Date.now() - old.at < (fresh && freshFor(fresh)) ? old.keys : null;
  if (!keys) { countList(); keys = (await env.RESULTS.list({ prefix: pre, limit: 1000 })).keys; if (fresh) { if (lists.size > 50) lists.clear(); lists.set(pre, { at: Date.now(), keys }); } }
  for (const k of keys) if (k.metadata) all.set(k.name, k.metadata);
  for (const [k, m] of recent) if (k.startsWith(pre) && Date.now() - m.u < 120000) { if (!m.rec) all.delete(k); else if (!all.has(k) || all.get(k).u <= m.u) all.set(k, JSON.parse(m.rec)); }
  return all;
}
// Team challenges were removed in Dec 2026 (v177). Their records ("t:<code>", "m:<code>:<nickname>") expire by themselves; until then, deleting an account still takes its own out.
async function dropTeamRecords(env, names, th) {
  for (const k of (await env.RESULTS.list({ prefix: "m:", limit: 1000 })).keys) if (names.includes(k.name.slice(9)) || (k.metadata && k.metadata.h === th.slice(0, 12))) await drop(env, k.name);
}

// ---------- Scores of the games on the Fun tab ----------
// "x:<game>:<nickname in lower case>" = { n: nickname, d: { "2026-12-24": [score, extra] }, u }: the best score of each day, for SCORES.keep days. The slalom came first and keeps its own "s:<nickname>".
// The same is in the key's metadata (short enough for its 1024 bytes), so one list call reads everybody. Separate scores: never part of points or levels.
// A score is a whole number in the game's smallest step (hundredths of a second, tenths of a metre, points); `extra` is one more whole number to show with it (missed gates, drinks).
// The phone keeps the score, so it runs on trust. What can be checked is: the nickname's own phone, a real day that isn't in the future or long past, and a score that is possible.
const SCORES = { keep: 40, late: 14, cache: 20000 };
// low: the lowest score wins. min, max: possible scores. extra: the highest second number. ok: a further check.
const GAMES = {
  slalom: { key: "s:", low: true, min: 3400, max: 60000, extra: 30, ok: (v, x) => v - x * 200 >= 3400 },      // hundredths of a second and missed gates (2 s each). min: straight down at top speed takes longer
  jump: { min: 100, max: 2000, extra: 0 },                 // tenths of a metre
  yeti: { min: 1, max: 9999, extra: 0 },                   // metres
  freestyle: { min: 10, max: 40000, extra: 10 },           // points and crashes
  snowball: { min: 1, max: 5000, extra: 70 },              // points and snowmen hit
  stacker: { min: 5, max: 20000, extra: 2000 }             // points and drinks
};
// A game that isn't in the list works too, within these limits, so a new game needs no new server file. Its lowest score wins if its id ends in "low".
const ANY_GAME = { min: 1, max: 999999, extra: 999 }, GAME_ID = /^[a-z][a-z0-9]{2,15}$/, MAX_NEW_GAMES = 20;
const gameOf = (id) => { id = String(id || ""); return GAME_ID.test(id) ? { key: "x:" + id + ":", id, known: Object.hasOwn(GAMES, id), ...(Object.hasOwn(GAMES, id) ? GAMES[id] : { ...ANY_GAME, low: id.endsWith("low") }) } : null; };
const alpsToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const recentDays = (d, from) => Object.fromEntries(Object.entries(isObj(d) ? d : {}).filter(([k]) => k >= from));
const firstDay = () => isoDay(dayT(alpsToday()) - (SCORES.keep - 1) * DAY);
async function putScores(env, key, n, d, until) {
  const x = { n, d: recentDays(d, firstDay()), u: Date.now(), ...(until ? { until } : {}) };      // `until`: of a deleted account, so nobody sees them
  await env.RESULTS.put(key, JSON.stringify(x), { ...(until ? lasts(until) : { expirationTtl: (SCORES.keep + 1) * 86400 }), metadata: { ...x, d: packDays(x.d) } });
  remember(key, x, x.u);
}
// Metadata form: "20446,3920,0;..." (day number, score, extra)
const packDays = (d) => Object.entries(d).map(([k, [v, x]]) => [dayT(k) / DAY, v, x].join()).join(";");
const unpackDays = (s) => (typeof s === "string" ? Object.fromEntries(s.split(";").filter(Boolean).map((x) => x.split(",").map(Number)).map(([k, v, x]) => [isoDay(k * DAY), [v, x]])) : s || {});
const betterDays = (g, a, b) => { const d = { ...a }; for (const k in b) if (!d[k] || (g.low ? b[k][0] < d[k][0] : b[k][0] > d[k][0])) d[k] = b[k]; return d; };
// Checks what a phone sent: { day: [score, extra] }
function cleanScores(g, o) {
  const today = alpsToday(), from = isoDay(dayT(today) - SCORES.late * DAY), d = {};
  for (const [k, a] of Object.entries(isObj(o) ? o : {}).slice(0, 40)) {
    if (!dayT(k) || k > today || k < from || !Array.isArray(a)) continue;
    const [v, x = 0] = a;
    if (Number.isInteger(v) && Number.isInteger(x) && v >= g.min && v <= g.max && x >= 0 && x <= g.extra && (!g.ok || g.ok(v, x))) d[k] = [v, x];
  }
  return d;
}
let games = { at: 0, ids: new Set() };
// { "2026-12-24": [[nickname, score, extra], ...best first] }
async function board(env, g) {
  if (!g.known) {      // a made-up game costs nothing: one look at which games exist serves them all
    if (Date.now() - games.at > freshFor(60000)) { countList(); games = { at: Date.now(), ids: new Set([...(await scoreKeys(env))].map(idOf)) }; }
    if (!games.ids.has(g.id) && ![...recent].some(([k, m]) => k.startsWith(g.key) && m.rec)) return {};
  }
  const from = firstDay(), days = {};
  for (const x of (await everyOne(env, g.key, SCORES.cache)).values()) if (!x.until) for (const [k, [v, e]] of Object.entries(recentDays(unpackDays(x.d), from))) (days[k] = days[k] || []).push([x.n, v, e]);
  for (const k in days) days[k] = days[k].sort((a, b) => (g.low ? a[1] - b[1] : b[1] - a[1]) || a[0].localeCompare(b[0])).slice(0, 100);
  return days;
}
// The phone changed its nickname: its scores in this game go along. Only called when the same phone owns both. Answers whether there were any.
async function moveScores(env, g, from, to, n) {
  const a = await load(env, g.key + from); if (!a) return false;
  const b = await load(env, g.key + to);
  await putScores(env, g.key + to, n, betterDays(g, (b && b.d) || {}, a.d)); await drop(env, g.key + from);
  return true;
}
// Every "x:" key there is, for the few things that must look at all games at once
async function scoreKeys(env) {
  const all = new Set();
  for (let cursor, more = true; more;) {
    const l = await env.RESULTS.list({ prefix: "x:", limit: 1000, cursor });
    for (const k of l.keys) all.add(k.name);
    more = !l.list_complete && !!l.cursor; cursor = l.cursor;
  }
  for (const [k, m] of recent) if (k.startsWith("x:") && m.rec) all.add(k);
  return all;
}
const idOf = (key) => key.split(":")[1];
// The games these nicknames (lower case) may have scores in: the listed ones, plus any other that turns up in the store
async function gamesOf(env, names) {
  const ids = new Set(Object.keys(GAMES));
  for (const k of await scoreKeys(env)) if (names.includes(k.slice(k.indexOf(":", 2) + 1))) ids.add(idOf(k));
  return [...ids].map(gameOf).filter(Boolean);
}

// ---------- Vetting new users ----------
// Switched on and off in the Admin tab ("vet" = { on, u }). While it is on, a phone that is new here gets no nickname: its choice waits until Marcus lets it in or turns it away.
// "w:<nickname in lower case>" = { n: nickname, th: hash of the phone's code, h: its first 12, t: time asked, a: ski region, st: "wait" | "yes" | "no", u }, for VET.days days.
// The nickname itself ("u:...") is only made when the phone comes back after a yes, so nobody else can take it in between.
// Phones that already have a nickname here carry on, also when they change it.
const VET = { days: 180, max: 100 };      // max: waiting for an answer at the same time
const roomToday = async (env, src) => !tooMany(src, "new", MAX.fresh, DAY) && tally(env, "n", MAX.day);      // for one more new nickname, or request for one
const awake = (o, th) => !!o && !!o.th && !o.off && (th === undefined || o.th === th);      // the nickname is in use (by this phone), not deleted
async function putAsk(env, key, x) {
  x.u = Date.now(); const { th, ...metadata } = x;
  await env.RESULTS.put(key, JSON.stringify(x), { expirationTtl: VET.days * 86400, metadata }); remember(key, x, x.u);
}
// Only counts while somebody has the nickname Stan: without that nobody could answer, or even take the nickname back.
const vetOn = async (env) => !!((await load(env, "vet")) || {}).on && awake(await load(env, "u:" + ADMIN));
// Runs before a nickname that isn't in use yet is made. Answers { status, no: answer } to stop it, or { asked, clean }: `clean` = this phone's requests, to drop once the nickname exists;
// `asked` = Marcus let this one in, so there's no need for another email. Only choosing a nickname (`asking`) makes a request.
// `known`: this phone is changing the nickname it already has here, so it isn't new.
async function vetNew(env, ctx, { name, nick, th, area, asking, known, src }) {
  const key = "w:" + name, x = await load(env, key), h = th.slice(0, 12), stop = (st, status = 403) => ({ status, no: status === 409 ? { error: "taken", pin: true, st } : { error: "vetting", st } });
  if (x && x.th !== th) return stop("held", 409);                            // another phone asked for it, or was turned away with it
  if (x && x.st === "no") return known ? stop("held", 409) : stop("no");    // someone let in later under another nickname can't go back to a refused one
  const ours = [...(await everyOne(env, "w:"))].filter(([k, o]) => o.h === h && k !== key), mine = (st) => ours.filter(([, o]) => o.st === st).map(([k]) => k);
  const pass = (asked) => ({ asked, clean: [...(x ? [key] : []), ...mine("wait"), ...mine("yes")] });
  if (x && x.st === "yes") return pass(true);
  if (known || !(await vetOn(env)) || mine("yes").length) return pass(false);
  if (x) return stop("wait");
  const users = (await env.RESULTS.list({ prefix: "u:", limit: MAX_NICKS })).keys;
  for (const k of users) { const o = await load(env, k.name); if (awake(o, th)) return pass(false); }
  if (!asking) return stop("none");
  if ([...(await everyOne(env, "w:")).values()].filter((o) => o.st === "wait").length >= VET.max) return { status: 507, no: { error: "full" } };
  if (!(await roomToday(env, src))) return { status: 429, no: { error: "busy" } };
  const no = mine("no").map((k) => k.slice(2)), t = Date.now();
  await putAsk(env, key, { n: nick, th, h, t, a: AREAS.includes(area) ? area : "", st: "wait" });
  for (const k of mine("wait")) await drop(env, k);                          // one request for each phone: the last one counts
  ctx.waitUntil(mailAsk(env, nick, area, no, t));
  return stop("wait");
}

// ---------- Trip plan without the password ----------
// The plan in the app is a locked file. Admin > "Plan needs password" can be switched off: Marcus's phone then hands over the file's key, and POST /plan gives it to any phone that owns a nickname here.
// "plan" = { k: { salt, iter, key } or null, u }. The password itself never comes here. Switched on again, the key is wiped.
// Like vetting, it only counts while somebody has the nickname Stan: otherwise nobody could switch it back.
const planKey = (o) => (isObj(o) && /^[A-Za-z0-9+/]{16,64}={0,2}$/.test(o.salt) && Number.isInteger(o.iter) && o.iter >= 1e5 && o.iter <= 1e7 && /^[A-Za-z0-9+/]{43}=$/.test(o.key) ? { salt: o.salt, iter: o.iter, key: o.key } : null);
const planOpen = async (env) => { const x = await load(env, "plan"); return x && x.k && awake(await load(env, "u:" + ADMIN)) ? x.k : null; };

// ---------- Shared trip costs (the Costs tab, v287) ----------
// Private to the people in a trip: every request needs the nickname's own phone, a PIN of its own and a place in that trip. Never part of /results or /admin.
// The one exception is the nickname Stan, who can list the names of all trips (`trips`) and is the only one who can delete a trip (`drop`).
// "c:<trip>" = the trip { i, n: name, k: secret part of the join link, own: person who made it, g: [{ i, n, p: [[person id, name], ...], x: taken off }], gone: [[person id, name]] taken off, t, until, u }.
// "c:<trip>:m:<nickname>" = { n: nickname, p: the person they are, h: ties it to the nickname's PIN (see tagOf), u }. "y:<nickname>:<trip>" = { n: name of the trip }, to find someone's trips again.
// "c:<trip>:e:<cost>" = one cost, with who added and changed it (fields: costs.js in the app). One key each, so people adding costs at the same time never overwrite each other.
// Costs and people are also in their key's metadata, so one list call reads a whole trip. Metadata holds at most 1024 bytes.
// "r:<trip>:<cost>:<receipt>" = a receipt (v293): the photo or PDF itself, see Receipts below. The cost names its receipts in `r`: [[id, "j" photo | "p" PDF, size in KB]].
// Everything of a trip is erased `COSTS.days` after it was made.
const COSTS = { days: 365, trips: 20, items: 700, groups: 20, people: 40, max: 10000000 };
const TRIP_ID = /^[a-f0-9]{16}$/, PART_ID = /^[a-z]\d{1,3}$/;
const words = (s, n) => (typeof s === "string" ? s.replace(/[\p{Cc}\s\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, " ").trim().slice(0, n).trim() : "").toWellFormed();
const wholeIn = (v, max) => Number.isInteger(v) && v > 0 && v <= max;
async function putKept(env, key, x, until, meta = true) {
  x.u = Math.max(Date.now(), (x.u || 0) + 1);
  await env.RESULTS.put(key, JSON.stringify(x), { ...lasts(until), ...(meta ? { metadata: x } : {}) }); remember(key, x, x.u); return x;
}
// Families and people as sent by the phone that manages the trip. Somebody left out is only marked `x`, because costs may still name them. Null = not valid.
function cleanGroups(list, old = []) {
  if (!Array.isArray(list) || !list.length || list.length > COSTS.groups) return null;
  const seen = new Set(), out = [];
  for (const g of list) {
    if (!isObj(g) || !PART_ID.test(g.i) || seen.has(g.i) || !Array.isArray(g.p) || !g.p.length) return null;
    seen.add(g.i); const p = [];
    for (const a of g.p) { const n = Array.isArray(a) ? words(a[1], 24) : ""; if (!n || !PART_ID.test(a[0]) || seen.has(a[0])) return null; seen.add(a[0]); p.push([a[0], n]); }
    out.push({ i: g.i, n: words(g.n, 24) || p[0][1], p });
  }
  if (out.reduce((s, g) => s + g.p.length, 0) > COSTS.people) return null;
  for (const g of old) if (!seen.has(g.i)) out.push({ ...g, p: g.p.filter(([i]) => !seen.has(i)), x: true });
  return out.length <= 60 ? out : null;
}
// A cost or payment as sent by a phone, or null when something about it can't be right
// Amounts typed for single people, { group: { person: amount } }. undefined = none, null = can't be right. Everybody in it is counted in the shares of the group too.
function ownParts(e, w, all) {
  if (e.o === undefined || e.k !== "e") return undefined;
  if (!isObj(e.o)) return null;
  const o = {}, seen = new Set(), n = Object.fromEntries(w); let sum = 0, people = 0;
  if (w.some(([, v]) => !Number.isInteger(v))) return null;
  for (const [g, x] of Object.entries(e.o)) {
    const l = isObj(x) ? Object.entries(x) : []; if (!l.length || !Object.hasOwn(n, g) || l.length > n[g]) return null;
    for (const [i, v] of l) { if (!all.has(i) || seen.has(i) || (v !== 0 && !wholeIn(v, COSTS.max))) return null; seen.add(i); sum += v; people++; }
    o[g] = Object.fromEntries(l);
  }
  if (!people) return undefined;
  return sum > e.a || (sum < e.a && people >= w.reduce((s, [, v]) => s + v, 0)) ? null : o;
}
function cleanCost(t, e) {
  if (!isObj(e) || !TRIP_ID.test(e.i) || !["e", "p"].includes(e.k) || !(dayT(e.d) > Date.now() - 800 * DAY && dayT(e.d) < Date.now() + 400 * DAY)) return null;
  if (!wholeIn(e.a, COSTS.max) || !wholeIn(e.g, COSTS.max) || !["GBP", "EUR", "CHF"].includes(e.c) || (e.c === "GBP" && e.a !== e.g)) return null;
  const has = (i) => t.g.some((g) => g.i === i), w = isObj(e.w) ? Object.entries(e.w) : [], n = words(e.n, 60);
  if (!has(e.f) || !w.length || w.some(([i, v]) => !has(i) || typeof v !== "number" || !wholeIn(v * 2, 198)) || (e.k === "e" ? !n : w.length > 1 || w[0][0] === e.f)) return null;
  const all = new Set([...t.g.flatMap((g) => g.p), ...(t.gone || [])].map(([i]) => i));
  const o = ownParts(e, w, all); if (o === null) return null;
  return { i: e.i, k: e.k, d: e.d, n, a: e.a, c: e.c, g: e.g, ...(e.x === true && e.c !== "GBP" ? { x: true } : {}), f: e.f, w: Object.fromEntries(w), m: [...new Set(Array.isArray(e.m) ? e.m : [])].filter((i) => all.has(i)), ...(o ? { o } : {}), ...(e.del === true ? { del: true } : {}), ...(e.k === "e" && /^[a-z]{2,8}$/.test(e.s) ? { s: e.s } : {}),
    ...(Array.isArray(e.r) ? { r: e.r.filter((x) => Array.isArray(x) && FILE_ID.test(x[0]) && ["j", "p"].includes(x[1]) && wholeIn(x[2], FILES.kb)).slice(0, FILES.each).map((x) => x.slice(0, 3)) } : {}) };
}
const bytes = (o) => new TextEncoder().encode(JSON.stringify(o)).length;

// ---------- Receipts: photos and PDFs with a cost ----------
// Only for people in the trip, like the costs. The cost is saved first and names its receipts, so who may add or remove one is settled by who may change the cost.
// They share KV's free 1 GB with everything else on this server, so there is a limit for each trip, for a day and for all of them together.
const FILES = { kb: 2048, each: 3, trip: 300, all: 700 * 1024, day: 300 }, FILE_ID = /^[a-f0-9]{12}$/;
let stock = { at: 0, kb: 0, n: {} };
async function filesOf(env, pre) {
  const all = []; let cursor;
  do { countList(); const l = await env.RESULTS.list({ prefix: pre, limit: 1000, ...(cursor ? { cursor } : {}) }); all.push(...l.keys); cursor = l.list_complete ? "" : l.cursor; } while (cursor);
  return all;
}
async function roomFor(env, trip, kb) {
  if (Date.now() - stock.at > freshFor(600000)) {
    const s = { at: Date.now(), kb: 0, n: {} };
    for (const k of await filesOf(env, "r:")) { const t = k.name.split(":")[1]; s.kb += (k.metadata || {}).kb || 0; s.n[t] = (s.n[t] || 0) + 1; }
    stock = s;
  }
  if (stock.kb + kb > FILES.all || (stock.n[trip] || 0) >= FILES.trip) return false;
  stock.kb += kb; stock.n[trip] = (stock.n[trip] || 0) + 1; return true;
}
// b = { act: "put" | "get", trip, cost, id }, file = its bytes. Answers [answer, status], or { file, type } for "get".
async function receipt(env, b, name, rec, file) {
  const no = (error, status = 403) => [{ error }, status], tag = await tagOf(rec); if (!tag) return no("pin needed");
  const trip = String(b.trip || ""), cost = String(b.cost || ""), id = String(b.id || ""); if (!TRIP_ID.test(trip) || !TRIP_ID.test(cost) || !FILE_ID.test(id)) return no("trip", 404);
  const t = await load(env, "c:" + trip); if (!t) return no("trip", 404);
  const me = await load(env, `c:${trip}:m:${name}`); if (!me || me.h !== tag) return no("member");
  const key = `r:${trip}:${cost}:${id}`;
  if (b.act === "get") {
    const x = await env.RESULTS.get(key, "arrayBuffer"); if (!x) return no("file", 404);
    return { file: x, type: new Uint8Array(x)[0] === 0x25 ? "application/pdf" : "image/jpeg" };
  }
  if (b.act !== "put") return no("act", 400);
  const e = await load(env, `c:${trip}:e:${cost}`), r = e && (e.r || []).find((x) => x[0] === id);
  if (!r) return no("settling", 503);                                          // the cost that names it hasn't reached this copy of the server yet
  const people = [...(await everyOne(env, "c:" + trip + ":", 600000))].filter(([k]) => k.startsWith(`c:${trip}:m:`)).map(([, m]) => m);
  if (e.b !== me.p && !runs(t, me, people)) return no("not yours");
  const is = (s) => [...s].every((c, i) => file[i] === c.charCodeAt(0)), kb = Math.ceil(file.length / 1024);
  if (kb !== r[2] || !is(r[1] === "p" ? "%PDF-" : "\xff\xd8\xff")) return no("file", 400);      // only what the app makes itself, never a web page or a program
  if (!(await roomFor(env, trip, kb))) return no("full", 507);
  if (!(await tally(env, "f", FILES.day))) return no("busy", 429);
  await env.RESULTS.put(key, file, { ...lasts(t.until), metadata: { kb } });
  return [{ ok: true }];
}
// The person who made the trip runs it. If their account is gone, everybody in the trip can, or nobody could add people any more. Not in the first minutes, when a list can be behind.
function runs(t, me, people) {
  const owner = people.find((m) => m.p === t.own);
  return !!me && (me.p === t.own || (Date.now() - t.t > 600000 && (!owner || !!owner.off)));
}
// The nickname's places in trips: [[trip id, its place]]. Places that belong to an earlier owner of the nickname don't count.
async function placesOf(env, name, rec) {
  const out = [], tag = await tagOf(rec);
  for (const k of (await everyOne(env, "y:" + name + ":")).keys()) { const id = k.slice(k.lastIndexOf(":") + 1), m = await load(env, `c:${id}:m:${name}`); if (m && (m.h ? m.h === tag : m.th === rec.th)) out.push([id, m]); }
  return out;
}
// A change of nickname. Without a PIN yet, the place is tied to the phone until one is chosen (`tiePlaces`).
async function moveCosts(env, from, old, to, rec) {
  const tag = await tagOf(rec);
  for (const [id, m] of await placesOf(env, from, old)) {
    const t = await load(env, "c:" + id); if (!t) continue;
    const mine = await load(env, `c:${id}:m:${to}`);
    if (!mine || (mine.h ? mine.h !== tag : mine.th !== rec.th) || m.p === t.own) {
      await putKept(env, `c:${id}:m:${to}`, { n: rec.nick, p: m.p, ...(tag ? { h: tag } : { h: "", th: rec.th }) }, t.until);
      await putKept(env, `y:${to}:${id}`, { n: t.n }, t.until);
    }
  }
}
async function tiePlaces(env, name, rec) {
  for (const [id, m] of await placesOf(env, name, rec)) { const t = await load(env, "c:" + id); if (t && !m.h) await putKept(env, `c:${id}:m:${name}`, { n: rec.nick, p: m.p, h: await tagOf(rec) }, t.until); }
}
async function dropPlaces(env, name) {
  for (const k of (await everyOne(env, "y:" + name + ":")).keys()) { await drop(env, `c:${k.slice(k.lastIndexOf(":") + 1)}:m:${name}`); await drop(env, k); }
}
// A deleted account keeps its places until it is erased (`until`), or gets them back for as long as the trip lasts. The costs stay: they belong to everybody in the trip.
async function restPlaces(env, name, rec, until) {
  for (const [id, m] of await placesOf(env, name, rec)) {
    const t = await load(env, "c:" + id); if (!t) continue;
    const end = until ? Math.min(until, t.until) : t.until, { off, ...x } = m;
    await putKept(env, `c:${id}:m:${name}`, until ? { ...x, off: true } : x, end); await putKept(env, `y:${name}:${id}`, { n: t.n }, end);
  }
}
// b = { act, ... } from the phone that owns `rec`. Answers [answer, status].
async function costs(env, b, name, rec, src) {
  const no = (error, status = 403, more = {}) => [{ error, ...more }, status], tag = await tagOf(rec), yKey = (id) => `y:${name}:${id}`;
  if (!tag) return no("pin needed");
  if (b.act === "mine") return [{ ok: true, trips: await Promise.all((await placesOf(env, name, rec)).map(async ([i]) => ({ i, n: ((await load(env, "c:" + i)) || {}).n || "" }))) }];
  // For the Admin tab: every trip somebody is in, by name only. Never the people or the costs.
  if (b.act === "trips") {
    if (name !== ADMIN) return no("stan");
    const joined = {}; for (const k of (await everyOne(env, "y:")).keys()) { const i = k.slice(k.lastIndexOf(":") + 1); joined[i] = (joined[i] || 0) + 1; }
    const list = await Promise.all(Object.keys(joined).map(async (i) => { const t = await load(env, "c:" + i); return t && { i, n: t.n, t: t.t, joined: joined[i] }; }));
    return [{ ok: true, all: list.filter(Boolean).sort((x, y) => y.t - x.t) }];
  }
  const id = String(b.trip || ""), key = "c:" + id; if (!TRIP_ID.test(id)) return no("trip", 404);
  let t = await load(env, key), all = new Map(), people = [], me = null;
  if (b.act === "new") {
    people = [{ at: name, n: rec.nick, p: b.me }];
    if (t) return t.own === b.me && (await load(env, `${key}:m:${name}`)) ? whole(true) : no("taken", 409);      // the answer had got lost
    const g = cleanGroups(b.g), n = words(b.n, 40);
    if (!g || !n || !g.some((x) => x.p.some(([i]) => i === b.me))) return no("groups", 400);
    if ((await everyOne(env, "y:" + name + ":")).size >= COSTS.trips) return no("full", 507);
    if (tooMany(src, "trip", 10, DAY)) return no("busy", 429);
    const now = Date.now(), until = now + COSTS.days * DAY;
    await putKept(env, `${key}:m:${name}`, { n: rec.nick, p: b.me, h: tag }, until); await putKept(env, yKey(id), { n }, until);
    t = await putKept(env, key, { i: id, n, k: linkKey(), own: b.me, g, t: now, until }, until, false);
    return whole(true);
  }
  if (!t) return no("trip", 404);
  if (b.act === "drop") {      // only Stan, and any trip: Stan needn't be in it. The trip itself goes last, so if anything fails on the way it can be asked again.
    if (name !== ADMIN) return no("stan");
    const keys = [...(await everyOne(env, key + ":")).keys()], pre = key + ":m:";
    for (const k of await filesOf(env, `r:${id}:`)) await env.RESULTS.delete(k.name);
    stock.at = 0;
    for (const k of [...keys, ...keys.filter((k) => k.startsWith(pre)).map((k) => `y:${k.slice(pre.length)}:${id}`), key]) await drop(env, k);
    return [{ ok: true }];
  }
  // Saving a cost only needs the list to see who runs the trip and how many there are, so an older one will do. The rest shows what is in it.
  all = await everyOne(env, key + ":", b.act === "put" ? 600000 : 4000); people = [...all].filter(([k]) => k.startsWith(key + ":m:")).map(([k, m]) => ({ at: k.slice(key.length + 3), ...m }));
  const place = await load(env, `${key}:m:${name}`), live = t.g.filter((g) => !g.x);
  me = place && place.h === tag ? place : null;
  const owner = people.find((m) => m.p === t.own), old = Date.now() - t.t > 600000, boss = runs(t, me, people);
  const ownFree = (!!place && place.p === t.own) || (old && !owner);            // after their nickname was freed by hand, whoever made the trip joins as themselves again
  const taken = () => people.filter((m) => m.at !== name).map((m) => m.p);
  function whole(run) {
    const { k, u, ...pub } = t, mem = people.map((m) => ({ n: m.n, p: m.p, ...(m.off ? { off: true } : {}) }));
    return [{ ok: true, trip: { ...pub, ...(run ? { k } : {}) }, me: me ? me.p : b.me, boss: run, m: mem, e: [...all].filter(([x]) => x.startsWith(key + ":e:")).map(([, x]) => x) }];
  }
  if (b.act === "peek" || b.act === "join") {
    if (typeof b.key !== "string" || b.key !== t.k) return me ? whole(boss) : no("link");
    if (b.act === "peek") return me ? [{ ok: true, in: true }] : [{ ok: true, n: t.n, g: live, taken: [...new Set([...taken(), ...(ownFree ? [] : [t.own])])] }];
    if (me) return whole(boss);
    if (!live.some((g) => g.p.some(([i]) => i === b.me))) return no("person", 400);
    const own = b.me === t.own && ownFree;
    if (!own && (b.me === t.own || taken().includes(b.me))) return no("person taken", 409);
    if ((await everyOne(env, "y:" + name + ":")).size >= COSTS.trips) return no("full", 507);
    const m = await putKept(env, `${key}:m:${name}`, { n: rec.nick, p: b.me, h: tag }, t.until); await putKept(env, yKey(id), { n: t.n }, t.until);
    const i = people.findIndex((x) => x.at === name); if (i >= 0) people.splice(i, 1); people.push({ at: name, ...m });
    return whole(own);
  }
  if (!me) return no("member");
  if (b.act === "get") return whole(boss);
  if (b.act === "put") {
    const e = cleanCost(t, b.e); if (!e) return no("cost", 400);
    const eKey = `${key}:e:${e.i}`, cur = await load(env, eKey), base = Number(b.base) || 0;
    if (!cur && base) return no("settling", 503);
    if (cur && !base) return cur.b === me.p ? [{ ok: true, had: true, e: cur }] : no("changed", 409, { e: cur });      // sent before, and the answer got lost
    if (cur && cur.b !== me.p && !boss) return no("not yours", 403, { e: cur });
    if (cur && cur.u > base) return no("changed", 409, { e: cur });
    if (cur && cur.u < base) return no("settling", 503);
    if (!cur && [...all.keys()].filter((k) => k.startsWith(key + ":e:")).length >= COSTS.items) return no("full", 507);
    const x = { ...e, b: cur ? cur.b : me.p, t: cur ? cur.t : Date.now(), u: cur ? cur.u : 0 };
    if (cur && cur.r && !e.r) x.r = cur.r;                                        // an app copy from before receipts leaves them out
    if (cur) x.h = [...(cur.h || []), [me.p, Math.floor(Date.now() / 1000), !!cur.del === !!e.del ? "e" : e.del ? "d" : "r", cur.g]].slice(-6);
    while (x.h && x.h.length > 1 && bytes(x) > 1000) x.h.shift();
    if (bytes(x) > 1000) return no("cost", 400);
    const kept = await putKept(env, eKey, x, t.until);
    for (const [i] of (cur && cur.r) || []) if (!(x.r || []).some((y) => y[0] === i)) await env.RESULTS.delete(`r:${id}:${e.i}:${i}`);
    return [{ ok: true, e: kept }];
  }
  if (b.act === "leave") {
    if (me.p === t.own) return no("owner");
    await drop(env, `${key}:m:${name}`); await drop(env, yKey(id)); return [{ ok: true }];
  }
  if (!boss) return no("owner");
  if (b.act === "edit") {
    const g = cleanGroups(b.g, t.g), n = words(b.n, 40);
    if (!g || !n || !g.some((x) => !x.x && x.p.some(([i]) => i === me.p))) return no("groups", 400);
    const here = new Set(g.flatMap((x) => (x.x ? [] : x.p.map(([i]) => i)))), kept = new Set(g.flatMap((x) => x.p.map(([i]) => i)));
    const gone = [...new Map([...(t.gone || []), ...t.g.flatMap((x) => x.p)].filter(([i]) => !kept.has(i)))].slice(-100);      // costs may still name them
    const out = people.filter((m) => !here.has(m.p) && m.p !== t.own && m.at !== name);      // whoever is taken off can't look any more, nor come back with the old link
    t = await putKept(env, key, { ...t, n, g, gone, ...(out.length ? { k: linkKey() } : {}) }, t.until, false);
    for (const m of out) { await drop(env, `${key}:m:${m.at}`); await drop(env, `y:${m.at}:${id}`); people.splice(people.indexOf(m), 1); }
    return whole(true);
  }
  if (b.act === "link") { t = await putKept(env, key, { ...t, k: linkKey() }, t.until, false); return whole(true); }      // the old link stops working
  if (b.act === "kick") {
    const out = people.filter((x) => x.p === b.who && x.p !== t.own && x.at !== name);
    if (out.length) t = await putKept(env, key, { ...t, k: linkKey() }, t.until, false);      // or they could walk back in with the old link
    for (const m of out) { await drop(env, `${key}:m:${m.at}`); await drop(env, `y:${m.at}:${id}`); people.splice(people.indexOf(m), 1); }
    return whole(true);
  }
  return no("act", 400);
}
const linkKey = () => (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "").slice(0, 32);

// ---------- Changing nickname ----------
// Everything goes along: results, game scores, PIN, private backup. The old nickname is then free. `was` in the request names the phone's earlier nicknames
// (`release` does the same for app copies from before v193); only ones the same phone owns count, so nobody can move somebody else's.
// Where both nicknames already hold something, a region keeps the entry with the most points, a game its best score of each day, and the backups are added together.
// `join`: the new nickname was already in use by this phone, so it keeps its own PIN. Otherwise the PIN of the nickname they had until now comes along.
const SETTLE = 180000;        // KV can hand back an old copy, or "not there", for a minute or so after a move
const settling = (t) => !!t && Date.now() - t < SETTLE;
const earlier = (b, name) => [...new Set([b.release, ...(Array.isArray(b.was) ? b.was : [b.was])].map((x) => String(x || "").trim().replace(/\s+/g, " ").toLowerCase()))].filter((x) => x && x !== name && NICK_RE.test(x)).slice(0, 8);
const betterArea = (a, b) => (!a ? b : !b ? a : a.points !== b.points ? (a.points > b.points ? a : b) : (a.t || 0) > (b.t || 0) ? a : b);
// Changes `rec`, but leaves storing it to the caller; then `letGo` drops the old records. In that order, so if anything fails on the way the phone can simply ask again.
async function takeAlong(env, name, rec, olds, join) {
  const moved = new Set(rec.mv && settling(rec.mv.t) ? rec.mv.g : []);
  for (const [from, o] of olds) {
    const a = await loadBackup(env, from, await tagOf(o)), c = await loadBackup(env, name, await tagOf(rec));
    if (!((join || rec.lp) && rec.ph) && o.ph && !o.lp) {      // Stan's password isn't a PIN, so it never goes to another nickname
      rec.ph = o.ph; rec.ps = o.ps; if (o.tag) rec.tag = o.tag; else delete rec.tag; }
    const tag = await tagOf(rec), u = Date.now();
    if (tag && (a || c)) {
      const pass = Object.fromEntries(AREAS.map((r) => [r, { ...(((c || {}).pass || {})[r] || {}), ...(((a || {}).pass || {})[r] || {}) }]).filter(([, p]) => Object.keys(p).length));
      const y = { tag, t: a && c ? u : (a || c).t, pass, prefs: ((join ? c || a : a || c).prefs) || {}, u };      // the same `t` if it only moved: the phone has seen it already
      await env.RESULTS.put("b:" + name, JSON.stringify(y)); remember("b:" + name, y, u);
      rec.bak = u;
    }
    if (!rec.pic && o.pic) rec.pic = o.pic;
    await moveCosts(env, from, o, name, rec);
    for (const id of new Set([...Object.keys(rec.areas), ...Object.keys(o.areas || {})])) rec.areas[id] = betterArea(rec.areas[id], (o.areas || {})[id]);
    await Promise.all((await gamesOf(env, [from])).map(async (g) => { if (await moveScores(env, g, from, name, rec.nick)) moved.add(g.id); }));
  }
  if (moved.size) rec.mv = { t: Date.now(), g: [...moved] }; else delete rec.mv;
}
async function letGo(env, olds) {
  for (const [from, o] of olds) {
    await drop(env, "b:" + from); await dropPlaces(env, from);
    // The Admin nickname is never let go: anyone could take it, and vetting and the plan switch only count while somebody has it. It stays with this phone, empty, with its PIN.
    if (from === ADMIN) { const k = { ...o, areas: {} }; delete k.bak; delete k.mv; delete k.pic; await store(env, "u:" + from, k); }
    else { await drop(env, "u:" + from); await clearTries(env, from); }
  }
}

// ---------- Deleted accounts: inactive for 30 days, then erased ----------
// Deleting keeps everything, but hides it: `off` = when, `until` = when it is erased. Nobody sees it, nobody else can take the nickname, and it can do nothing until its owner brings it back.
// Every key gets the same end date in KV itself, so it is erased without anybody opening the app and without the Cron Trigger. `load` treats it as gone from that moment too.
// The nicknames deleted together have the same `off`. The one asked for goes first: if anything fails on the way, asking again finishes it with the same dates.
const REST = 30;              // days
async function putAway(env, name, until) {
  const b = await load(env, "b:" + name);
  if (b) { const y = { ...b, until, u: Date.now() }; await env.RESULTS.put("b:" + name, JSON.stringify(y), lasts(until)); remember("b:" + name, y, y.u); }
  for (const g of await gamesOf(env, [name])) { const x = await load(env, g.key + name); if (x) await putScores(env, g.key + name, x.n, x.d, until); }
  await restPlaces(env, name, (await load(env, "u:" + name)) || {}, until);
}
async function bringBack(env, name, rec, th) {
  const b = await load(env, "b:" + name);
  if (b) { const { until, ...y } = b; y.u = Date.now(); await env.RESULTS.put("b:" + name, JSON.stringify(y)); remember("b:" + name, y, y.u); }
  for (const g of await gamesOf(env, [name])) { const x = await load(env, g.key + name); if (x) await putScores(env, g.key + name, x.n, x.d); }
  await restPlaces(env, name, rec);
  delete rec.off; delete rec.until; rec.th = th;
  await store(env, "u:" + name, rec); await clearTries(env, name);           // last: until then it can simply be asked again
}
// The other nicknames that were deleted together with this one. `pin`: another phone is asking, so only those with the same PIN come along; the rest wait for their own.
async function together(env, name, rec, pin) {
  const out = [];
  for (const k of (await env.RESULTS.list({ prefix: "u:", limit: MAX_NICKS })).keys) {
    if (k.name === "u:" + name) continue;
    const o = await load(env, k.name);
    if (o && o.off && o.off === rec.off && o.th === rec.th && (pin === undefined || (o.ph && (await pinHash(o.ps, pin)) === o.ph))) out.push([k.name.slice(2), o]);
  }
  return out;
}

// ---------- Wrong PINs ----------
// Five wrong tries in a row lock moving this nickname for the connection they came from, for 15 minutes, the next five for an hour, and every five after that for a day.
// So a stranger who guesses doesn't lock out the owner. Against guessing from many connections, twenty wrong tries together lock it for everybody for a day;
// the owner ends that at once by saving a PIN on the phone that has the nickname. "g:<nickname>:<scrambled connection>" and "g:<nickname>", forgotten after 7 days.
// The try is written down BEFORE the PIN is checked, so tries can't be hidden by sending many at once. Only moving a nickname to a new phone is locked;
// the phone that owns it carries on as normal.
const LOCKS = [15 * 60e3, 60 * 60e3, 24 * 60 * 60e3], TRIES = 5, ALL_TRIES = 20, guesses = new Map();
const triesKey = async (name, src) => "g:" + name + ":" + (await sha("tries:" + name + ":" + src)).slice(0, 16);
async function countTry(env, name, src) {
  const one = await oneTry(env, await triesKey(name, src), TRIES, LOCKS); if (one.wait) return one;
  const all = await oneTry(env, "g:" + name, ALL_TRIES, [LOCKS[2]]); if (all.wait) return all;
  return { left: Math.min(one.left, all.left), next: Math.max(one.next, all.next) };
}
async function oneTry(env, key, TRIES, LOCKS) {
  const kv = await env.RESULTS.get(key, "json"), mem = guesses.get(key), now = Date.now();
  const g = { ...[kv, mem, { n: 0, r: 0, until: 0, t: 0 }].filter(Boolean).sort((a, b) => b.t - a.t)[0] };
  if (g.until > now) return { wait: g.until - now };
  g.t++; g.n++;
  if (g.n >= TRIES) { g.n = 0; g.until = now + LOCKS[Math.min(g.r, LOCKS.length - 1)]; g.r++; }
  if (guesses.size > 500) guesses.clear();
  guesses.set(key, g);
  try { await env.RESULTS.put(key, JSON.stringify(g), { expirationTtl: 7 * 86400 }); } catch (e) { return { wait: 5000 }; }   // KV takes one write a second for each key
  return { left: g.until > now ? 0 : TRIES - g.n, next: Math.max(0, g.until - now) };
}
async function clearTries(env, name) {
  const pre = "g:" + name + ":", keys = new Set(["g:" + name, ...(await env.RESULTS.list({ prefix: pre, limit: 1000 })).keys.map((k) => k.name), ...[...guesses.keys()].filter((k) => k.startsWith(pre))]);
  for (const k of keys) { guesses.delete(k); await env.RESULTS.delete(k); }
}

// ---------- Emails about new nicknames and deleted accounts ----------
// Sent through resend.com after the phone has had its answer, so a slow or failed email can't hold up or stop a nickname or a deletion.
// The Idempotency-Key makes each email go out once. It must differ for every event: Resend refuses (409) a key it has seen in the last 24 hours when the text has changed,
// and the text holds the time. So it includes when the record was written, or a nickname that is dropped and chosen again the same day would send nothing.
const mailNew = async (env, nick, u) => tell(env, "nick-" + (await sha(nick.toLowerCase() + ":" + u)), "New nickname: " + nick, `Someone just chose the nickname "${nick}" in Ski with Stan.`);
const mailMoved = async (env, nick, olds, u) => tell(env, "move-" + (await sha([nick.toLowerCase(), ...olds, u].join(":"))), `Nickname changed: ${olds.join(", ")} is now ${nick}`,
  `Someone who already uses Ski with Stan changed their nickname from "${olds.join('", "')}" to "${nick}". Their results, game scores and PIN moved with them, so this isn't a new person.`);
const mailAsk = async (env, nick, area, no, t) => tell(env, "ask-" + (await sha(nick.toLowerCase() + ":" + t)), "New user to vet: " + nick,
  `Someone new wants to use Ski with Stan.\n\nNickname: ${nick}\nSki region: ${REGION[area] || "not known"}` + (no.length ? `\nTurned away before from the same phone: ${no.join(", ")}` : "") +
  `\n\nThey have been told to come back tomorrow. Let them in or turn them away here, on the phone that has the nickname Stan:\n${SITE}admin.html`);
const mailGone = async (env, nick, others, off, until) => tell(env, "gone-" + (await sha(nick.toLowerCase() + ":" + off)), "Account deleted: " + nick,
  `"${nick}" just deleted their account in Ski with Stan. It is inactive now: nobody sees its results or scores, and nobody else can take the nickname.` + (others.length ? ` The same goes for earlier nicknames from the same phone: ${others.join(", ")}.` : "") +
  `\n\nThey can come back until ${new Date(until).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "long", year: "numeric" })}. After that the nickname, PIN, picture, results, game scores and private backup are erased by themselves. You don't have to do anything, and you won't get another email. The Admin tab shows who is inactive.`);
// Emails about people stop at MAX.mails a day, so a flood can't use up the emails the data watch needs. The last one says so.
const tell = async (env, id, subject, text) => (await tally(env, "m", MAX.mails)) && mail(env, id, subject, text + (today.m >= MAX.mails ? `\n\nThat was email number ${MAX.mails} about people today, which is unusual. You get no more until tomorrow. The Admin tab shows everybody:\n${SITE}admin.html` : ""));
const mail = async (env, id, subject, text) => (await trySend(env, id, subject, text)).ok;
// Answers { ok } or { ok: false, status, why }. `why` is shown in the Admin tab, so the key and any email address are taken out of it.
async function trySend(env, id, subject, text, wait = 10000) {
  const missing = ["RESEND_KEY", "MAIL_TO"].filter((k) => !String(env[k] || "").trim());
  if (missing.length) return { ok: false, status: 0, why: "missing", missing };
  const clean = (s) => String(s).split(env.RESEND_KEY.trim()).join("[key]").split(env.MAIL_TO.trim()).join("[address]").replace(/[^\s"'<>()]+@[^\s"'<>()]+/g, "[address]").slice(0, 300);
  try {
    const when = new Date().toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" });
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(wait),
      headers: { "Authorization": "Bearer " + env.RESEND_KEY.trim(), "Content-Type": "application/json", "User-Agent": "stan-results", "Idempotency-Key": id },
      body: JSON.stringify({ from: "Ski with Stan <onboarding@resend.dev>", to: [env.MAIL_TO.trim()], subject, text: `${text}\n\n${when} (UK time)` })
    });
    if (r.ok) return { ok: true };
    const t = await r.text(); let why = t; try { why = JSON.parse(t).message || t; } catch (e) { /* not JSON */ }
    why = clean(why); console.log("Email not sent: " + r.status + " " + why);
    return { ok: false, status: r.status, why };
  } catch (e) { const why = clean((e && e.message) || e); console.log("Email not sent: " + why); return { ok: false, status: 0, why }; }
}

// ---------- Data watch: an email when the app's data stops updating ----------
// Runs every hour from a Cron Trigger (see README.md). It reads the dates inside the data files on the live site, not GitHub's job results, so it also notices
// a job that stops running, one that "succeeds" without reading anything, and a site that no longer publishes.
// One email when something goes out of date and one when it is back. "watch" in KV remembers what has been emailed: { bad: {source: {level}}, unread: {file: since} }.
// `all` = hours after which a source counts as stopped (its newest region is that old); `one` = hours after which a single region counts as stuck.
// `one` is the longer, so a job that stops gives one email and not one per region. `winter`: these sources close for the summer.
const SITE = "https://gileygiley.github.io/stan/", JOBS = "https://github.com/gileygiley/stan/actions/workflows/", HOUR = 36e5;
const REGION = { sestriere: "Via Lattea", lech: "Arlberg", montafon: "Silvretta Montafon", solden: "Ötztal", ischgl: "Silvretta Arena", meribel: "Les 3 Vallées", sierranevada: "Sierra Nevada" };
const firstDate = (s, key) => { const m = new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`).exec(s); return m ? m[1] : ""; };
const perRegion = (file, key) => AREAS.map((a) => ({ file: file(a), read: (s) => ({ [a]: firstDate(s, key) }) }));
const seenIn = (s) => { const m = /"seen"\s*:\s*(\{[^}]*\})/.exec(s); return m ? JSON.parse(m[1]) : { "": firstDate(s, "updated") }; };       // no `seen` = saved before Dec 2026
const each = (list, get) => (s) => Object.fromEntries(Object.entries(JSON.parse(s)[list]).map(([k, v]) => [k, get(v)]));
const SOURCES = [
  { id: "weather", name: "Weather forecast", job: "weather.yml", all: 20, one: 32, files: perRegion((a) => `weather-${a}.json`, "updated") },
  { id: "snow", name: "Snow depths", job: "snow.yml", all: 20, one: 48, winter: true, files: [{ file: "snow-depths.json", whole: true, read: each("resorts", (v) => v.checked) }] },
  { id: "avalanche", name: "Avalanche danger", job: "avalanche.yml", all: 14, one: 26, winter: true, after: "ran out", files: [{ file: "avalanche.json", whole: true, read: each("areas", (v) => v.to) }] },   // hours after the bulletin's own end
  { id: "status", name: "Arlberg open and closed lifts", job: "lift-status.yml", all: 36, one: 36, winter: true, files: [{ file: "lift-status.json", read: (s) => ({ lech: firstDate(s, "updated") }) }] },
  { id: "lifts", name: "Lift list", job: "lifts.yml", all: 9 * 24, one: 16 * 24, files: [{ file: "lifts.json", read: seenIn }] },
  { id: "pistes", name: "Pistes", job: "pistes.yml", all: 9 * 24, one: 16 * 24, files: perRegion((a) => `pistes-${a}.json`, "checked") },
  { id: "places", name: "Restaurants and bars", job: "places.yml", all: 9 * 24, one: 16 * 24, files: [{ file: "places.json", read: seenIn }] },
  { id: "rates", name: "Exchange rates for Costs", job: "rates.yml", all: 72, one: 72, files: [{ file: "rates.json", read: (s) => ({ all: firstDate(s, "updated") }) }] }
];
const UNREAD = 3 * HOUR;        // a file that can't be read is only reported after this long, so a short hiccup sends nothing
const isWinter = (now) => { const d = new Date(now).toISOString().slice(5, 10); return d >= "12-05" || d <= "04-15"; };

// The dates are at the start of the big files, so only the first piece is read: the free plan allows very little computing time.
async function readFileOf(f, now) {
  const r = await fetch(SITE + f.file + "?watch=" + now, { signal: AbortSignal.timeout(15000), headers: { "User-Agent": "stan-results" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  if (f.whole) return r.text();
  const rd = r.body.getReader(), dec = new TextDecoder(); let s = "";
  while (s.length < 1500) { const { done, value } = await rd.read(); if (done) break; s += dec.decode(value, { stream: true }); }
  rd.cancel().catch(() => {});
  return s.slice(0, 4000);
}

// dates = { region: ISO date }. -> null (fine) or { level: 2 stopped | 1 partly, regions, last }
function judge(src, dates, now) {
  const rows = Object.entries(dates).map(([k, d]) => [k, Date.parse(d) || 0]);
  const newest = Math.max(0, ...rows.map((r) => r[1]));
  if (now - newest > src.all * HOUR) return { level: 2, regions: [], last: newest };
  const old = rows.filter((r) => now - r[1] > src.one * HOUR);
  return old.length ? { level: 1, regions: old.map((r) => r[0]), last: Math.max(...old.map((r) => r[1])) } : null;
}

const ukTime = (t) => new Date(t).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const regionName = (k) => REGION[k] || k.charAt(0).toUpperCase() + k.slice(1);
async function watchData(env, now = Date.now()) {
  const was = await env.RESULTS.get("watch", "json"), st = { bad: {}, unread: {} }, bad = {};
  const prev = (was && was.bad) || {}, unreadWas = (was && was.unread) || {};
  await Promise.all(SOURCES.map(async (src) => {
    if (src.winter && !isWinter(now)) return;
    const dates = {}, lost = []; let waiting = false;
    await Promise.all(src.files.map(async (f) => {
      try {
        const d = f.read(await readFileOf(f, now));
        if (!Object.keys(d).length) throw new Error("no dates in it");
        Object.assign(dates, d);
      } catch (e) {
        console.log(`${f.file} can't be read: ${e && e.message}`);
        const since = st.unread[f.file] = unreadWas[f.file] || now;
        if (now - since >= UNREAD) lost.push(f.file); else waiting = true;
      }
    }));
    const j = lost.length ? { level: 2, lost: lost.sort(), regions: [], last: 0 } : Object.keys(dates).length ? judge(src, dates, now) : null;
    if (j) bad[src.id] = j;
    else if (waiting && prev[src.id]) st.bad[src.id] = prev[src.id];         // can't tell yet: neither a new problem nor a recovery
  }));
  for (const [id, j] of Object.entries(bad)) st.bad[id] = { level: j.level };

  const names = (ids) => ids.map((id) => SOURCES.find((s) => s.id === id).name);
  const level = (o, id) => (o[id] ? o[id].level : 0), ids = SOURCES.map((s) => s.id);
  // Two or more already stopped means GitHub itself has probably stopped: the rest follow over the next days, and that isn't news. They are listed in the next email.
  const known = ids.filter((id) => level(prev, id) === 2).length >= 2;
  const worse = known ? [] : ids.filter((id) => level(st.bad, id) > level(prev, id)), closed = (id) => SOURCES.find((s) => s.id === id).winter && !isWinter(now);
  const better = ids.filter((id) => level(st.bad, id) < level(prev, id) && !closed(id));
  const line = (id) => {
    const src = SOURCES.find((s) => s.id === id), j = bad[id];
    if (!j) return `${src.name}: still out of date.`;
    const what = j.lost ? `the app's data can't be read from the website (${j.lost.join(", ")}).`
      : (j.level === 2 ? "not updating" : `not updating for ${j.regions.map(regionName).sort().join(", ")}`) + (j.last ? `. The last data ${src.after || "is from"} ${ukTime(j.last)} (UK time).` : ". No date found in the data.");
    return `${src.name}: ${what}\n${JOBS}${src.job}`;
  };
  let subject = "", text = "";
  if (!was) {
    subject = "The data watch of Ski with Stan is on";
    text = "This is a one-time test. From now on you get an email when the app's weather, snow, avalanche, lift, piste or restaurant data stops updating, and one more when it is back.\n\n" +
      (Object.keys(bad).length ? "Out of date right now:\n\n" + ids.filter((id) => bad[id]).map(line).join("\n\n") : "Everything is up to date right now.");
  } else if (worse.length) {
    const many = worse.length > 1 && worse.every((id) => bad[id].level === 2), site = many && worse.every((id) => bad[id].lost);
    subject = site ? "Ski with Stan's website can't be read" : "Ski with Stan's data has stopped updating: " + names(worse).join(", ");
    const rest = ids.filter((id) => st.bad[id] && !worse.includes(id));
    text = site ? `The app's data files can't be read from ${SITE} since about ${ukTime(Math.min(...Object.values(st.unread)))} (UK time). Open the app to see whether it still loads, and check githubstatus.com.\n\nYou get one more email when it is back.`
      : worse.map(line).join("\n\n") + "\n\nThe app keeps showing the last data it has. To try again, open the link, press Run workflow, and wait a few minutes. If it still fails, show Claude this email." + (many ? "\n\nSeveral stopped together, so GitHub may have paused all updates. If so, the others will stop too, and you won't get an email for each." : "") + "\n\nYou get one more email when it is working again." +
      (better.length ? "\n\nWorking again: " + names(better).join(", ") + "." : "") + (rest.length ? "\n\nAlso still out of date: " + names(rest).join(", ") + "." : "");
  } else if (better.length) {
    const left = ids.filter((id) => st.bad[id]);
    subject = "Ski with Stan's data is updating again: " + names(better).join(", ");
    text = "Updating again: " + names(better).join(", ") + "." + (left.length ? "\n\nStill out of date:\n\n" + left.map(line).join("\n\n") : "\n\nEverything is up to date.");
  }
  // Not remembered unless the email went out, so a failed one is tried again an hour later.
  if (subject && !(await mail(env, "watch-" + now, subject, text))) return;
  if (!was || JSON.stringify(sorted(was)) !== JSON.stringify(sorted(st))) await env.RESULTS.put("watch", JSON.stringify(st));
}
const sorted = (o) => (isObj(o) ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sorted(o[k])])) : o);

const H = {
  async fetch(req, env, ctx) {
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOW_ORIGIN || "https://gileygiley.github.io").split(",").map((s) => s.trim());
    const cors = { "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0], "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin", "Cache-Control": "no-store" };
    const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (origin && !allowed.includes(origin)) return out({ error: "origin" }, 403);
    const path = new URL(req.url).pathname.replace(/\/+$/, ""), src = sourceOf(req), reads = req.method === "GET";
    if (tooMany(src, "minute", MAX.minute, 60000) || tooMany(src, reads ? "reads" : "writes", reads ? MAX.reads : MAX.writes, DAY)) return out({ error: "busy" }, 429);
    const body = async () => { const t = await req.text(); if (t.length > MAX_BODY) throw new Error("too big"); return JSON.parse(t); };

    if (req.method === "GET" && path === "/results") {
      if (table && Date.now() - table.at < freshFor(15000)) return out({ rows: table.rows });
      countList(); const at = Date.now(), list = await env.RESULTS.list({ prefix: "u:", limit: MAX_NICKS });
      const rows = [];
      for (const k of list.keys) {
        if (k.metadata && (k.metadata.empty || k.metadata.until)) continue;   // reserved without results, or deleted
        const r = await load(env, k.name);                                  // knows about a deletion made a moment ago
        if (!r || r.off) continue;
        for (const id of Object.keys(r.areas || {})) rows.push({ nick: r.nick, area: id, ...r.areas[id], ...(r.pic ? { pic: r.pic } : {}) });
      }
      rows.sort((a, b) => b.points - a.points || b.pistes - a.pistes);
      table = { at, rows: rows.slice(0, 500) };
      return out({ rows: table.rows });
    }

    // { nick, token }: the trip plan's key while the password is switched off, or null. Only for a phone that owns its nickname, so never for someone still waiting to be let in.
    if (req.method === "POST" && path === "/plan") {
      let b; try { b = await body(); } catch (e) { return out({ error: "bad json" }, 400); }
      const key = await planOpen(env); if (!key) return out({ ok: true, key: null });
      const nick = String((b && b.nick) || "").trim().replace(/\s+/g, " "), token = String((b && b.token) || "");
      const rec = NICK_RE.test(nick) && token.length >= 16 && token.length <= 80 ? await load(env, "u:" + nick.toLowerCase()) : null;
      return awake(rec, await sha(token)) ? out({ ok: true, key }) : out({ error: "nick" }, 403);
    }

    // Shared trip costs, only for a phone that owns its nickname and has a PIN. `at`: see notYet below.
    // /receipt has a line of JSON and then the file itself, so that the server needn't unpack it. It answers "get" with the file.
    if (req.method === "POST" && (path === "/costs" || path === "/receipt")) {
      let b, file; try {
        if (path === "/costs") b = await body();
        else {
          if (Number(req.headers.get("Content-Length")) > FILES.kb * 1024 + 2000) return out({ error: "too big" }, 413);
          const all = new Uint8Array(await req.arrayBuffer()), n = all.indexOf(10); if (n < 0 || n > 2000 || all.length - n - 1 > FILES.kb * 1024) return out({ error: "too big" }, 413);
          b = JSON.parse(new TextDecoder().decode(all.subarray(0, n))); file = all.slice(n + 1);
        }
        if (!isObj(b)) throw 0;
      } catch (e) { return out({ error: "bad json" }, 400); }
      const nick = String(b.nick || "").trim().replace(/\s+/g, " "), token = String(b.token || ""), name = nick.toLowerCase();
      const rec = NICK_RE.test(nick) && token.length >= 16 && token.length <= 80 ? await load(env, "u:" + name) : null, at = Number(b.at) || 0;
      if (at && settling(at) && (!rec || (rec.u || 0) < at)) return out({ error: "settling" }, 503);
      const th = await sha(token); if (rec && rec.off && rec.th === th) return out({ error: "inactive", until: rec.until, pin: !!rec.ph }, 409);
      if (!awake(rec, th)) return out({ error: "nick" }, 403);
      if (path === "/costs") return out(...(await costs(env, b, name, rec, src)));
      const r = await receipt(env, b, name, rec, file);
      return Array.isArray(r) ? out(...r) : new Response(r.file, { headers: { ...cors, "Content-Type": r.type, "X-Content-Type-Options": "nosniff", "Content-Disposition": "attachment" } });
    }

    // Everybody's scores in one game: /scores?game=jump. The slalom also answers at /slalom, where it was before there were more games.
    if (req.method === "GET" && (path === "/slalom" || path === "/scores")) {
      const g = gameOf(path === "/slalom" ? "slalom" : new URL(req.url).searchParams.get("game"));
      if (!g) return out({ error: "game" }, 400);
      const days = await board(env, g); return out({ ok: true, today: alpsToday(), days, pics: await picsFor(env, days) });
    }

    // Every registered nickname, for the app's Admin tab. Only for the phone that owns "stan", and only once it has a PIN of its own.
    // Answers names and whether results are saved: never PINs, hashes or phone codes.
    if (req.method === "POST" && path === "/admin") {
      let b; try { b = await body(); } catch (e) { return out({ error: "bad json" }, 400); }
      const token = String((b && b.token) || "");
      if (String((b && b.nick) || "").trim().toLowerCase() !== ADMIN || token.length < 16 || token.length > 80) return out({ error: "not admin" }, 403);
      const me = await load(env, "u:" + ADMIN);
      if (!awake(me, await sha(token))) return out({ error: "not admin" }, 403);
      if (!me.ph) return out({ error: "pin needed" }, 403);
      if (b.mail) return out({ mail: await trySend(env, "test-" + crypto.randomUUID(), "Test email from Ski with Stan", "You asked for this test in the Admin tab. Emails from the results server are working.", 4500) });
      if (typeof b.vet === "boolean") { const v = { on: b.vet, u: Date.now() }; await env.RESULTS.put("vet", JSON.stringify(v)); remember("vet", v, v.u); }
      if (b.plan !== undefined) {                                            // the plan's key = no password needed, false = needed again
        const k = planKey(b.plan); if (!k && b.plan !== false) return out({ error: "plan" }, 400);
        const x = { k, u: Date.now() }; await env.RESULTS.put("plan", JSON.stringify(x)); remember("plan", x, x.u);
      }
      if (isObj(b.decide)) {                                                 // { nick, st: "yes" | "no" }
        const k = "w:" + String(b.decide.nick || "").trim().toLowerCase(), x = await load(env, k);
        if (!["yes", "no"].includes(b.decide.st)) return out({ error: "decide" }, 400);
        if (x) await putAsk(env, k, { ...x, st: b.decide.st });
      }
      const asks = [...(await everyOne(env, "w:"))].map(([k, x]) => ({ nick: k.slice(2), t: x.t, area: x.a, st: x.st })).sort((x, y) => y.t - x.t);
      const list = await env.RESULTS.list({ prefix: "u:", limit: MAX_NICKS });
      const open = await planOpen(env);
      // KV's list can be a minute behind what this server wrote itself. `until`: deleted, and erased then
      const now = (k) => { const m = recent.get(k.name), r = m && Date.now() - m.u < 120000 ? (m.rec ? JSON.parse(m.rec) : null) : undefined; return r === undefined ? (k.metadata || {}) : r && { until: r.until, empty: !Object.keys(r.areas || {}).length }; };
      return out({ nicks: list.keys.map((k) => [k, now(k)]).filter(([, x]) => x && !(x.until <= Date.now())).map(([k, x]) => ({ nick: k.name.slice(2), saved: !x.empty, ...(x.until ? { until: x.until } : {}) })), long: !!me.lp, vet: { on: await vetOn(env), asks }, plan: { open: !!open, salt: open ? open.salt : "" } });
    }

    if ((req.method === "POST" && PATHS.includes(path)) || (req.method === "DELETE" && path === "/me")) {
      let b; try { const t = await req.text(); if (t.length > MAX_BODY) return out({ error: "too big" }, 413); b = JSON.parse(t); if (!isObj(b)) throw 0; } catch (e) { return out({ error: "bad json" }, 400); }
      const nick = String(b.nick || "").trim().replace(/\s+/g, " "), token = String(b.token || ""), pin = String(b.pin || ""), stan = nick.toLowerCase() === ADMIN;
      if (!NICK_RE.test(nick)) return out({ error: "nick" }, 400);
      if (token.length < 16 || token.length > 80) return out({ error: "token" }, 400);
      if (path === "/save" && !AREAS.includes(b.area)) return out({ error: "area" }, 400);
      if (path === "/pic" && b.pic !== "" && !(typeof b.pic === "string" && PIC_RE.test(b.pic))) return out({ error: "pic" }, 400);
      if (path === "/claim" && !(stan ? passOk(pin) : PIN_RE.test(pin))) return out({ error: "pin format" }, 400);
      if (path === "/pin" && stan && !passOk(pin)) return out({ error: "long" }, 400);
      if (path === "/pin" && !stan && (!PIN_RE.test(pin) || EASY_RE.test(pin))) return out({ error: PIN_RE.test(pin) ? "easy" : "pin format" }, 400);
      const g = path === "/slalom" ? gameOf("slalom") : path === "/scores" ? gameOf(b.game) : null;
      if (path === "/scores" && !g) return out({ error: "game" }, 400);
      const name = nick.toLowerCase(), key = "u:" + name, th = await sha(token);
      let rec = await load(env, key);
      let moved = [], back = false;
      // carv: this server keeps the Carv score. moved: the earlier nicknames that came along; a server without it can't move them. at: what the phone sends back as `at`
      const done = () => out({ ok: true, saved: Object.keys(rec.areas).length > 0, pin: !!rec.ph, carv: true, pic: rec.pic || "", moved, ...(moved.length || back ? { at: rec.u } : {}) });
      // Just after a change of nickname the phone sends when it was written. An older copy than that, or none, must not be built on: it would wipe what moved.
      const notYet = () => out({ error: "settling" }, 503), at = Number(b.at) || 0;
      if (at && settling(at) && path !== "/claim" && (!rec || (rec.u || 0) < at)) return notYet();

      // Another phone owns this nickname (no `th` = Marcus has freed it by hand, so the next phone to ask gets it)
      if (rec && rec.th && rec.th !== th) {
        // Without a PIN of its own a nickname stays with its phone, in use or deleted: there is nothing another phone could prove it with
        const can = !!rec.ph && (!stan || !!rec.lp);
        if (path !== "/claim" || !can) return out({ error: "taken", pin: can, ...(rec.off ? { until: rec.until } : {}) }, 409);
        const g = await countTry(env, name, src);
        if (g.wait) return out({ error: "locked", wait: Math.ceil(g.wait / 1000) }, 429);
        if ((await pinHash(rec.ps, pin)) !== rec.ph) return g.left ? out({ error: "pin", left: g.left }, 403) : out({ error: "locked", wait: Math.ceil(g.next / 1000) }, 429);
        if (rec.off) {
          for (const [x, o] of await together(env, name, rec, pin)) await bringBack(env, x, o, th);
          await bringBack(env, name, rec, th); back = true;
          return done();
        }
        rec.th = th;
        await store(env, key, rec); await clearTries(env, name);
        return done();
      }

      // Delete the account: this nickname and any earlier ones the same phone still owns become inactive, and are erased 30 days later (see Deleted accounts)
      if (req.method === "DELETE") {
        const off = (rec && rec.off) || Date.now(), until = (rec && rec.until) || off + REST * DAY, gone = [];      // asked again much later: a nickname chosen since then is left alone
        if (rec && !rec.off) { rec.off = off; rec.until = until; await store(env, key, rec); }
        for (const k of (await env.RESULTS.list({ prefix: "u:", limit: MAX_NICKS })).keys) {
          if (k.name === key) continue;
          const o = await load(env, k.name);
          if (awake(o, th) && Date.now() - off < 600000) { o.off = off; o.until = until; await store(env, k.name, o); }
          if (o && o.th === th && o.off === off) gone.push([k.name.slice(2), o]);
        }
        for (const x of [...gone.map(([n]) => n), ...(rec ? [name] : [])]) { await putAway(env, x, until); await clearTries(env, x); }
        await dropTeamRecords(env, [name, ...gone.map(([x]) => x)], th);
        for (const [k, x] of await everyOne(env, "w:")) if (x.h === th.slice(0, 12)) await drop(env, k);      // requests for a nickname, answered or not
        const others = gone.map(([, o]) => o.nick);
        if (rec) ctx.waitUntil(mailGone(env, rec.nick, others, off, until));
        return out({ ok: true, others, ...(rec || gone.length ? { until } : {}) });
      }
      // Deleted by this phone. It does nothing until the owner says they want it back: { back: true }
      if (rec && rec.off) {
        if (path !== "/claim" && !(path === "/reserve" && b.back === true)) return out({ error: "inactive", until: rec.until, pin: !!rec.ph }, 409);
        for (const [x, o] of await together(env, name, rec)) await bringBack(env, x, o, th);
        await bringBack(env, name, rec, th); back = true;
        return done();
      }
      if (b.back === true) return rec ? done() : out({ error: "gone" }, 410);      // back already (the answer got lost), or erased
      if (path === "/restore") {
        const tag = rec && rec.th ? await tagOf(rec) : "", x = await loadBackup(env, name, tag);
        if (!x) return out({ ok: true, st: tag && rec.bak && Date.now() - rec.bak < 180000 ? "wait" : "none" });
        return out({ ok: true, st: "ok", pass: x.pass, prefs: x.prefs, rev: tag + "." + x.t });
      }
      // { find: true }: the other nicknames this phone still owns here, left from before nicknames took everything along. Changes nothing.
      if (path === "/reserve" && b.find === true) {
        const keys = rec ? (await env.RESULTS.list({ prefix: "u:", limit: MAX_NICKS })).keys.map((k) => k.name).filter((k) => k !== key && k !== "u:" + ADMIN) : [];
        const all = await Promise.all(keys.map((k) => load(env, k)));
        return out({ ok: true, others: all.filter((o) => awake(o, th)).map((o) => o.nick), rest: REST });
      }
      const isNew = !rec; let vet = null;
      // The nicknames this phone had until now. A game that sends scores only takes everything along when the new nickname isn't registered yet; otherwise just its own scores, below.
      const olds = [];
      if (path !== "/claim" && (!g || isNew)) for (const x of earlier(b, name)) { const o = await load(env, "u:" + x); if (awake(o, th)) olds.push([x, o]); }
      for (const [x, o] of olds) if (settling(o.bak) && !(await loadBackup(env, x, await tagOf(o)))) return notYet();      // its backup was only just made and can't be read yet
      if (isNew) {
        if (looksLikeStan(name)) return out({ error: "taken", pin: true, st: "held" }, 409);
        vet = await vetNew(env, ctx, { name, nick, th, area: b.area, asking: path === "/reserve", known: olds.length > 0, src });
        if (vet.no) return out(vet.no, vet.status);
        if (!olds.length && (await env.RESULTS.list({ prefix: "u:", limit: MAX_NICKS })).keys.length >= MAX_NICKS) return out({ error: "full" }, 507);
        if (!olds.length && !vet.asked && !(await roomToday(env, src))) return out({ error: "busy" }, 429);
        rec = { nick, th, areas: {} };
      }
      const welcome = () => ctx.waitUntil((async () => { for (const k of vet.clean) await drop(env, k); if (!vet.asked && !olds.length) await mailNew(env, nick, rec.u); })());      // once a new nickname is stored
      if (!isNew && !rec.th) await cutBackup(env, name, rec);                  // freed by hand: whoever asks first gets it, so no PIN was checked
      const wasFreed = !rec.th;
      rec.th = th; rec.nick = nick; rec.areas = rec.areas || {};
      if (olds.length) {
        await takeAlong(env, name, rec, olds, b.join === true);
        moved = olds.map(([, o]) => o.nick);
      }
      const finish = async () => {                                             // once `rec` is stored
        if (olds.length) { await letGo(env, olds); if (b.join !== true) ctx.waitUntil(mailMoved(env, nick, moved, rec.u)); }
        if (isNew) welcome();
      };
      if (path === "/backup") {
        if (isNew || wasFreed || olds.length) { await store(env, key, rec); await finish(); }
        const tag = await tagOf(rec);
        if (!tag) return out({ ok: true, st: "pin" });
        const x = await loadBackup(env, name, tag), [rt, rv] = String(b.rev || "").split("."), seen = rt === tag ? Number(rv) || 0 : 0;
        if (x && seen < x.t) return out({ ok: true, st: "merge", pass: x.pass, prefs: x.prefs, rev: tag + "." + x.t });
        if (!x && !seen && rec.bak && Date.now() - rec.bak < 180000) return out({ ok: true, st: "wait" });
        const u = Math.max(Date.now(), seen + 1), y = { tag, t: u, pass: cleanPass(b.pass), prefs: cleanPrefs(b.prefs), u };
        await env.RESULTS.put("b:" + name, JSON.stringify(y)); remember("b:" + name, y, u);
        if (!rec.bak) ctx.waitUntil(noteBackup(env, key, th));
        return out({ ok: true, st: "ok", rev: tag + "." + u });
      }
      // Game scores: { game, scores: {day: [score, extra]}, was: the nickname these were last sent under, if it has changed }. Only a better score replaces one.
      // /slalom is the same for the slalom, with `times` for `scores`.
      if (g) {
        const sent = cleanScores(g, path === "/slalom" ? b.times : b.scores), was = String(b.was || "").trim().replace(/\s+/g, " ").toLowerCase(), any = Object.keys(sent).length > 0;
        if (any && !g.known) { const ids = new Set([...(await scoreKeys(env))].map(idOf).filter((id) => !Object.hasOwn(GAMES, id))); if (!ids.has(g.id) && ids.size >= MAX_NEW_GAMES) return out({ error: "full" }, 507); }
        if (isNew || wasFreed) { await store(env, key, rec); await finish(); }
        if (was && was !== name) { const o = await load(env, "u:" + was); if (awake(o, th)) await moveScores(env, g, was, name, nick); }
        const x = await load(env, g.key + name);
        if (!x && rec.mv && settling(rec.mv.t) && rec.mv.g.includes(g.id)) return notYet();
        const had = (x && x.d) || {}, d = betterDays(g, had, sent);
        if (!x ? any : x.n !== nick || JSON.stringify(had) !== JSON.stringify(d)) await putScores(env, g.key + name, nick, d);
        const days = await board(env, g); return out({ ok: true, mine: d, days, pics: await picsFor(env, days), today: alpsToday() });
      }
      if (path === "/pic") { if (b.pic) rec.pic = b.pic; else delete rec.pic; }      // "" = no picture, just the first letter
      if (path === "/pin") {                                                  // the owning phone may set a new PIN without the old one (forgotten PIN)
        const salt = crypto.randomUUID();
        const first = !rec.ph;
        rec.tag = rec.tag || (rec.ph ? rec.ps : salt);                        // stays the same when the owner changes their PIN, so the backup stays theirs
        rec.ps = salt; rec.ph = await pinHash(rec.ps, pin); if (stan) rec.lp = true;
        if (first) await tiePlaces(env, name, rec);
        await clearTries(env, name);
      }
      if (path === "/save") rec.areas[b.area] = {
        points: num(b.points, 100000), level: String(b.level || "").slice(0, 24), pistes: num(b.pistes, 5000),
        badges: num(b.badges, 50), carv: num(b.carv === undefined ? (rec.areas[b.area] || {}).carv : b.carv, 100000), streak: num(b.streak, 1000), t: Date.now()
      };
      await store(env, key, rec); await finish();
      return done();
    }
    return out({ error: "not found" }, 404);
  }
};

export default {
  async scheduled(event, env, ctx) { await watchData(env); },                  // hourly, from the Cron Trigger
  async fetch(req, env, ctx) {
    try {
      if (!env || !env.RESULTS) return new Response("Setup problem: the KV binding named RESULTS is missing on this Worker.", { status: 500 });
      return await H.fetch(req, env, ctx);
    } catch (e) {
      return new Response("Worker error: " + (e && e.message ? e.message : String(e)), { status: 500, headers: { "Access-Control-Allow-Origin": "*" } });
    }
  }
};
