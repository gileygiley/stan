// Shared trip costs: the sums, and this phone's copy of them. Used by costs.html, by app.js (sends what is still waiting, from any page) and by node for testing.
// Money is always in whole pence, cents or rappen, never in fractions of a pound. A cost is
//   { i: id, k: "e" cost | "p" payment between two groups, d: day, n: what it was, a: amount, c: currency, g: the same in pence, x: true = pence typed by hand,
//     s: its emoticon, a word from ICONS, r: receipts [[id, "j" photo | "p" PDF, size in KB]], f: group that paid, w: { group: shares }, m: [people included], o: { group: { person: amount } } = amounts typed for single people, in currency c, b: person who added it, u: time saved by the server, del: true = deleted, h: [[person, time, what, pence before]] }.
// `w` is kept with every cost, so moving somebody to another family later never changes what was already split.
(function (root, make) { const x = make(); if (typeof module === "object" && module.exports) module.exports = x; else root.Costs = x; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const CUR = { GBP: "£", EUR: "€", CHF: "CHF " }, MAX = 10000000;      // 100,000.00
  // Emoticons for an expense: the word is what is saved, so never change one. New ones can be added without a server update; an app copy that doesn't know one shows nothing.
  const ICONS = {
    beer: ["🍺", "Beer"], beers: ["🍻", "Two beers"], pub: ["🍺🍔", "Beers and food"], shots: ["🥃", "Shots"], wine: ["🍷", "Wine"], fizz: ["🥂", "Sparkling wine"], cocktail: ["🍹", "Cocktails"], soft: ["🥤", "Soft drinks"], coffee: ["☕", "Hot drinks"],
    brekkie: ["🥐", "Breakfast"], sandwich: ["🥪", "Sandwich"], salad: ["🥗", "Salad"], soup: ["🍲", "Soup or stew"], pasta: ["🍝", "Pasta"], pizza: ["🍕", "Pizza"], burger: ["🍔", "Burger"], hotdog: ["🌭", "Hot dog"], fries: ["🍟", "Fries"], steak: ["🥩", "Steak"], cheese: ["🧀", "Cheese"], meal: ["🍽️", "Meal"],
    choc: ["🍫", "Chocolate bar"], cake: ["🍰", "Cake"], icecream: ["🍦", "Ice cream"], pretzel: ["🥨", "Snacks"], shop: ["🛒", "Groceries"],
    skis: ["🎿", "Skis"], mountain: ["🏔️", "Mountain"], pass: ["🎟️", "Lift pass"], clothes: ["🧥", "Clothing"], taxi: ["🚕", "Taxi"], fuel: ["⛽", "Fuel"], hotel: ["🏨", "Hotel"] };
  // The family of each emoticon: what an expense is called when nothing was typed (Marcus)
  const KINDS = { Drinks: "beer beers shots wine fizz cocktail soft coffee", "Food and drinks": "pub", Food: "brekkie sandwich salad soup pasta pizza burger hotdog fries steak cheese meal", Snacks: "choc cake icecream pretzel", Groceries: "shop",
    Skiing: "skis mountain pass", Clothing: "clothes", Travel: "taxi fuel", Accommodation: "hotel" };
  const kind = (s) => (icon(s) ? Object.keys(KINDS).find((k) => KINDS[k].split(" ").includes(s)) || ICONS[s][1] : "");
  const icon = (s) => (Object.hasOwn(ICONS, s || "") ? ICONS[s][0] : "");

  // All emoticons, those used on most expenses first. Between equal ones a mixed handful comes first, so the row isn't all drinks before anything has been used.
  const START = ["meal", "beer", "coffee", "taxi", "shop", "pass", "pizza"];
  const favourites = (list) => {
    const n = {}; for (const e of list) if (!e.del && icon(e.s)) n[e.s] = (n[e.s] || 0) + 1;
    return [...new Set([...START, ...Object.keys(ICONS)])].sort((a, b) => (n[b] || 0) - (n[a] || 0));
  };

  // ---------- Money ----------
  const money = (n, c = "GBP") => (n < 0 ? "−" : "") + CUR[c] + (Math.abs(n) / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ",");
  // "12", "12.5", "12,50" and "1,234.50" -> whole pence. null when it isn't an amount, so nothing is ever guessed.
  const parse = (s) => {
    s = String(s).replace(/[\s£€]|CHF/gi, "");
    if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, "");
    else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(",", ".");
    if (!/^(\d{1,6}(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;
    const n = Math.round(parseFloat(s) * 100);
    return n > 0 && n <= MAX ? n : null;
  };

  // ---------- Exchange rates ----------
  // rates.json: { days: { "2026-12-24": [pounds for a euro, francs for a euro] } }. No rates come out at weekends and on bank holidays, so the last one before counts.
  // Answers { r: pounds for one unit, day }, or null without a rate from the ten days up to that day.
  const rateOn = (rates, day, c) => {
    if (c === "GBP") return { r: 1, day };
    const days = (rates && rates.days) || {}, k = Object.keys(days).filter((x) => x <= day).sort().pop();
    if (!k || Date.parse(day) - Date.parse(k) > 10 * 864e5) return null;
    const [gbp, chf] = days[k], r = c === "EUR" ? gbp : gbp / chf;
    return r > 0 && Number.isFinite(r) ? { r, day: k } : null;
  };
  const toPence = (a, rate) => Math.max(1, Math.round(a * rate.r));

  // ---------- Splitting ----------
  // Pence for each group, always adding up to exactly `g`. The odd pennies go to the largest remainders; between equal ones the id of the cost decides,
  // so it isn't always the same family that pays them, and every phone works out the same.
  const mix = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return (h ^ (h >>> 15)) >>> 0; };
  const split = (g, w, id = "") => {
    const ks = Object.keys(w).filter((k) => w[k] > 0), sum = ks.reduce((s, k) => s + w[k] * 2, 0); if (!sum) return {};
    const rows = ks.map((k) => { const top = g * w[k] * 2; return { k, n: Math.floor(top / sum), left: top % sum, h: mix(id + "|" + k) }; });
    let over = g - rows.reduce((s, r) => s + r.n, 0);
    for (const r of [...rows].sort((a, b) => b.left - a.left || a.h - b.h || (a.k < b.k ? -1 : 1))) if (over-- > 0) r.n++;
    return Object.fromEntries(rows.map((r) => [r.k, r.n]));
  };

  // What each group's part of a cost is, in pence. Without `o` it goes by shares. With it, `w` is how many people of a group take part: those in `o` pay
  // their own amount and what is left is split equally between the others. Worked out in the cost's own currency first, then its pounds are divided the same way.
  const parts = (e) => {
    if (!e.o) return split(e.g, e.w, e.i);
    const own = {}, free = {}; let left = e.a;
    for (const k in e.w) { const v = Object.values(e.o[k] || {}); own[k] = v.reduce((s, x) => s + x, 0); left -= own[k]; free[k] = Math.max(0, e.w[k] - v.length); }
    const rest = left > 0 ? split(left, free, e.i) : {};
    return split(e.g, Object.fromEntries(Object.keys(e.w).map((k) => [k, own[k] + (rest[k] || 0)])), e.i);
  };

  // What a cost is for each person of one group, in pence, always adding up to the group's part. Typed amounts count as typed, the rest is equal between the others ticked.
  // `m` is everybody ticked. A cost doesn't say which family somebody who has left the trip was in, so people of no group now are taken as this one's only as far as its shares go.
  const personParts = (e, groups, k) => {
    const sum = parts(e)[k] || 0, g = groups.find((x) => x.i === k); if (!sum || !g) return {};
    const own = (e.o || {})[k] || {}, now = new Set(groups.flatMap((x) => x.p.map(([i]) => i))), set = Object.keys(own), typed = new Set(Object.values(e.o || {}).flatMap((x) => Object.keys(x)));
    let free = g.p.map(([i]) => i).filter((i) => (e.m || []).includes(i) && !(i in own));
    const gone = (e.m || []).filter((i) => !now.has(i) && !typed.has(i)); free.push(...gone.slice(0, Math.max(0, Math.floor(e.w[k]) - set.length - free.length)));
    if (!free.length && !set.length) free = g.p.map(([i]) => i);      // shares without anybody ticked
    if (!set.length) return split(sum, Object.fromEntries(free.map((i) => [i, 1])), e.i);
    const typedSum = set.reduce((s, i) => s + own[i], 0), inCur = parts({ ...e, g: e.a })[k] || 0, rest = free.length ? split(Math.max(0, inCur - typedSum), Object.fromEntries(free.map((i) => [i, 1])), e.i) : {};
    return split(sum, { ...own, ...rest }, e.i);
  };

  // Spending by family of emoticon: [{ k: "Food", n: pence, l: [[cost, pence], ...] }], most first and "Other" (no emoticon) last. `of` = { person }, { group } or {} for everybody.
  const spending = (groups, list, of = {}) => {
    const by = {}, home = of.person && (groups.find((g) => g.p.some(([i]) => i === of.person)) || {}).i;
    for (const e of list) {
      if (e.del || e.k !== "e") continue;
      const n = of.person ? personParts(e, groups, home)[of.person] : of.group ? parts(e)[of.group] : e.g; if (!n) continue;
      const k = kind(e.s) || "Other", x = (by[k] = by[k] || { k, n: 0, l: [] }); x.n += n; x.l.push([e, n]);
    }
    return Object.values(by).sort((a, b) => (a.k === "Other") - (b.k === "Other") || b.n - a.n || (a.k < b.k ? -1 : 1));
  };

  // { group: { paid, share, sent, got, net } }. net above 0 = is owed money. All nets together are always 0.
  const balances = (groups, list) => {
    const b = Object.fromEntries(groups.map((g) => [g.i, { paid: 0, share: 0, sent: 0, got: 0, net: 0 }]));
    const of = (k) => (b[k] = b[k] || { paid: 0, share: 0, sent: 0, got: 0, net: 0 });
    for (const e of list) {
      if (e.del) continue;
      const pay = e.k === "p", s = parts(e);
      of(e.f)[pay ? "sent" : "paid"] += e.g; of(e.f).net += e.g;
      for (const k in s) { of(k)[pay ? "got" : "share"] += s[k]; of(k).net -= s[k]; }
    }
    return b;
  };

  // The groups that owe the most right now: usually one, more when they owe the same, none when nobody owes anything
  const nextToPay = (groups, b) => { const most = Math.min(0, ...groups.map((g) => (b[g.i] ? b[g.i].net : 0))); return most ? groups.filter((g) => b[g.i] && b[g.i].net === most).map((g) => g.i) : []; };

  // The fewest payments that bring everybody to 0: [{ f: from, t: to, g: pence }].
  // Groups whose balances cancel out among themselves need one payment less each, so it looks for as many of those as possible. Beyond 14 groups that takes too long,
  // and the plain way is used: largest debt to largest credit, never more than one payment fewer than there are groups.
  const settle = (nets) => {
    const all = Object.entries(nets).filter(([, n]) => n).sort((a, b) => (a[0] < b[0] ? -1 : 1)), n = all.length, sets = [];
    if (n && n <= 14) {
      const full = (1 << n) - 1, sum = new Int32Array(full + 1), best = new Int8Array(full + 1), from = new Int8Array(full + 1);
      for (let m = 1; m <= full; m++) {
        const low = 31 - Math.clz32(m & -m); sum[m] = sum[m & (m - 1)] + all[low][1]; best[m] = -1;
        for (let i = 0; i < n; i++) if (m >> i & 1 && best[m ^ (1 << i)] > best[m]) { best[m] = best[m ^ (1 << i)]; from[m] = i; }
        if (!sum[m]) best[m]++;
      }
      let m = full, cur = [];
      while (m) { if (!sum[m] && cur.length) { sets.push(cur); cur = []; } cur.push(all[from[m]]); m ^= 1 << from[m]; }
      if (cur.length) sets.push(cur);
    } else if (n) sets.push(all);
    const out = [];
    for (const s of sets) {
      const owe = s.filter((x) => x[1] < 0).map(([k, v]) => [k, -v]), due = s.filter((x) => x[1] > 0).map((x) => [...x]), big = (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1);
      while (owe.length && due.length) {
        owe.sort(big); due.sort(big);
        const g = Math.min(owe[0][1], due[0][1]); out.push({ f: owe[0][0], t: due[0][0], g });
        if (!(owe[0][1] -= g)) owe.shift(); if (!(due[0][1] -= g)) due.shift();
      }
    }
    return out.sort((a, b) => b.g - a.g);
  };

  // Shares for the people ticked: one for each, counted for their family
  const sharesOf = (groups, people) => { const w = {}; for (const g of groups) for (const [i] of g.p) if (people.includes(i)) w[g.i] = (w[g.i] || 0) + 1; return w; };

  const api = { CUR, MAX, ICONS, icon, kind, favourites, money, parse, rateOn, toPence, split, parts, personParts, spending, balances, nextToPay, settle, sharesOf };
  if (typeof document === "undefined" || typeof Stan === "undefined") return api;

  // ---------- This phone's copy ----------
  // `stans-costs` = { as: nickname in lower case, at: when the list of trips was last asked for, cur: open trip, trips: { id: { i, n, g, own, t, until, k, me, boss, m, e: { cost id: cost }, at, joined } }, q: { cost id: { t: trip, e: cost, base, bad } } }.
  // `q` = saved here but not on the server yet. `base` = the server's time stamp of the version that was changed, 0 = new. `bad` = refused, with the reason.
  // `f` = { receipt id: { t: trip, c: cost, bad } }: receipts still to be sent. `kept` = [[receipt id, trip]], the receipts this phone holds, newest last. The files themselves are in IndexedDB.
  // Only the server decides who is in a trip; this copy is there for reading and adding without a signal.
  const KEY = "stans-costs", EV = "stans-costs";
  const read = () => { let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (_) {} return { trips: {}, q: {}, f: {}, kept: [], ...(s && typeof s === "object" ? s : {}) }; };
  // Always read again just before writing: another window or an answer may have changed it meanwhile
  const change = (f) => { const s = read(), r = f(s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { return false; } dispatchEvent(new Event(EV)); return r === undefined ? true : r; };
  const ready = () => !!Stan.nick() && Stan.nickId().pinned === true;
  const ask = (act, more = {}) => Stan.server("/costs", { nick: Stan.nick(), act, ...more }, "POST", 12000);
  const newId = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return [...a].map((x) => x.toString(16).padStart(2, "0")).join(""); };

  // The costs of a trip as they stand on this phone, with what is still waiting on top
  const listOf = (s, id) => {
    const t = s.trips[id], out = { ...((t && t.e) || {}) };
    for (const [k, q] of Object.entries(s.q)) if (q.t === id) out[k] = { ...q.e, wait: true, bad: q.bad };
    return Object.values(out);
  };
  const keep = (s, j) => {
    const old = s.trips[j.trip.i] || {}, e = {};
    for (const x of j.e) e[x.i] = x;
    // The server's list can be a minute behind, so what this phone knows to be newer stays
    for (const [k, x] of Object.entries(old.e || {})) if ((!e[k] || e[k].u < x.u) && (e[k] || Date.now() - x.u < 180000)) e[k] = x;
    s.trips[j.trip.i] = { ...j.trip, me: j.me, boss: j.boss, m: j.m, e, at: Date.now(), joined: old.joined };
  };
  // The nickname on this phone changed: the trips are asked for again under the new one. What is waiting stays.
  const settleAs = () => { const n = Stan.nick().toLowerCase(), s = read(); if (n && s.as !== n) change((x) => { if (x.as) { x.trips = {}; } x.as = n; x.at = 0; }); };
  // Answers a word for what went wrong, "" when all is well
  const why = ({ status, j }) => (status === 200 && j.ok ? "" : status === 404 && j.error !== "trip" && j.error !== "file" ? "old" : status === 0 ? "net" : j.error || "net");

  const refresh = async (id) => {
    const nick = Stan.nick(), r = await ask("get", { trip: id }), w = why(r); if (Stan.nick() !== nick) return "net";
    if (!w) { change((s) => keep(s, r.j)); return ""; }
    if (w === "member" || w === "trip") {      // taken out of the trip, or it is gone. Just after joining the server may not know yet.
      const t = read().trips[id]; if (t && t.joined && Date.now() - t.joined < 180000) return "net";
      change((s) => { forget(s, id); }); tidy();
    }
    return w;
  };
  const forget = (s, id) => { delete s.trips[id]; for (const k in s.f) if (s.f[k].t === id) delete s.f[k]; if (s.cur === id) delete s.cur; };

  // ---------- Receipts on this phone ----------
  // Photos and PDFs are too big for localStorage, so they are in IndexedDB: { id, trip, type, buf }. Those that wait to be sent, and the last KEPT others, to see them without a signal.
  const KEPT = 60; let dbp = null;
  const db = () => (dbp = dbp || new Promise((ok, no) => {
    const r = indexedDB.open("stans-receipts", 1); r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "id" }); r.onerror = () => no(r.error);
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); dbp = null; }; d.onclose = () => { dbp = null; }; ok(d); };
  }).catch((e) => { dbp = null; throw e; }));
  const inDb = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction("files", mode), r = f(t.objectStore("files")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const fileHere = (id) => inDb("readonly", (s) => s.get(id)).catch(() => null);
  const keepFile = async (x) => { await inDb("readwrite", (s) => s.put(x)); change((s) => { s.kept = [...s.kept.filter(([i]) => i !== x.id), [x.id, x.trip]]; }); };
  const tidy = () => {
    const gone = []; change((s) => {
      const stay = s.kept.filter(([i, t]) => s.f[i] || s.trips[t]), spare = stay.filter(([i]) => !s.f[i]).slice(0, -KEPT).map(([i]) => i);
      gone.push(...s.kept.map(([i]) => i).filter((i) => spare.includes(i) || !stay.some(([j]) => j === i))); if (gone.length) s.kept = s.kept.filter(([i]) => !gone.includes(i));
    });
    if (gone.length) inDb("readwrite", (s) => { let r; for (const i of gone) r = s.delete(i); return r; }).catch(() => {});
  };
  // The receipt, from this phone or else from the server: { type, buf }, or { w: what went wrong } ("file" = whoever added it hasn't sent it yet)
  const file = async (trip, cost, id, type) => {
    const x = await fileHere(id); if (x) return x;
    const r = await Stan.serverFile({ act: "get", trip, cost, id }); if (!r.file) return { w: why(r) };
    const y = { id, trip, type, buf: r.file }; try { await keepFile(y); tidy(); } catch (_) {} return y;
  };

  // Which trips this nickname is in: for a new phone, and now and then
  const mine = async (force) => {
    settleAs(); if (!force && Date.now() - (read().at || 0) < 12 * 36e5) return "";
    const nick = Stan.nick(), r = await ask("mine"), w = why(r); if (w || Stan.nick() !== nick) return w || "net";
    change((s) => { s.at = Date.now(); for (const t of r.j.trips) s.trips[t.i] = s.trips[t.i] || { i: t.i, n: t.n, g: [], m: [], e: {}, at: 0 }; });
    return "";
  };

  // Sends what is waiting, one at a time: the costs, then their receipts. Answers how many costs went.
  let busy = false, again = 0;
  const later = () => { if (!again) again = setTimeout(() => { again = 0; flush(); }, 30000); };
  const flush = async () => {
    if (busy || !ready() || !navigator.onLine) return 0; busy = true; settleAs(); let n = 0;
    try {
      const tried = new Set();
      for (;;) {
        const next = Object.entries(read().q).find(([k, q]) => !q.bad && !tried.has(k));
        if (!next) { if (await sendFile(tried)) continue; break; }      // after each receipt it looks again for costs added meanwhile
        const [k, q] = next, sent = JSON.stringify(q.e), nick = Stan.nick(); tried.add(k);
        const { wait, bad, ...e } = q.e, r = await ask("put", { trip: q.t, e, base: q.base }), w = why(r); if (Stan.nick() !== nick) break;
        if (w === "net" || w === "old" || w === "busy" || w === "inactive" || w === "nick" || w === "pin needed") break;      // nothing wrong with the cost itself: later
        const got = r.j.e; if (w === "settling") later();
        change((s) => {
          const t = s.trips[q.t], now = s.q[k];
          if (w === "settling" || (w === "member" && t && t.joined && Date.now() - t.joined < 180000)) return;
          if (got && t) t.e[k] = got;
          if (!now) return;
          if (w) { now.bad = w; return; }      // "changed", "not yours", "member", "trip", "cost", "full"
          // Changed again while it was on its way, or the server already had an earlier version of it: once more, on top of that one
          if (JSON.stringify(now.e) !== sent || (r.j.had && !same(got, e))) { now.base = got.u; tried.delete(k); return; }
          delete s.q[k]; tried.delete(k); n++;
        });
      }
    } finally { busy = false; }
    return n;
  };
  // Sends one receipt. False = none left that can go now.
  const sendFile = async (tried) => {
    const s = read(), next = Object.entries(s.f).find(([k, x]) => !x.bad && !tried.has(k) && !s.q[x.c] && s.trips[x.t] && s.trips[x.t].e && s.trips[x.t].e[x.c]); if (!next) return false;
    const [k, x] = next, nick = Stan.nick(), r = (s.trips[x.t].e[x.c].r || []).find(([i]) => i === k), done = () => change((y) => { delete y.f[k]; }); tried.add(k);
    const f = r && (await fileHere(k)); if (!f) { done(); return true; }      // taken off the cost again, or no longer on this phone
    const w = why(await Stan.serverFile({ act: "put", trip: x.t, cost: x.c, id: k }, f.buf)); if (Stan.nick() !== nick) return false;
    if (!w) { done(); tidy(); return true; }
    if (w === "settling" || w === "member") { if (w === "settling") later(); return true; }
    if (["net", "old", "busy", "inactive", "nick", "pin needed"].includes(w)) return false;
    change((y) => { if (y.f[k]) y.f[k].bad = w; }); return true;
  };
  const same = (a, b) => JSON.stringify(a.r || []) === JSON.stringify(b.r || []) && ["k", "d", "n", "a", "c", "g", "f", "s"].every((k) => a[k] === b[k]) && !!a.del === !!b.del && !!a.x === !!b.x && JSON.stringify(Object.entries(a.w).sort()) === JSON.stringify(Object.entries(b.w).sort()) && JSON.stringify(a.o || 0) === JSON.stringify(b.o || 0);
  // Saves a cost on this phone and sends it as soon as it can. False = the phone has no room left.
  const save = (trip, e, files = []) => {
    const { wait, bad, ...x } = e, ok = change((s) => {
      for (const i of files) s.f[i] = { t: trip, c: x.i };
      const q = s.q[x.i], t = s.trips[trip], old = t && t.e[x.i];
      s.q[x.i] = { t: trip, e: x, base: q && !q.bad ? q.base : old ? old.u : 0 };
    });
    if (ok) flush(); return ok;
  };
  // The same with new receipts [{ id, type, buf }]. They are put on the phone first, so a cost never names one that isn't there.
  const saveWith = async (trip, e, files) => {
    try { for (const { id, type, buf } of files) await keepFile({ id, trip, type, buf }); } catch (_) { return false; }
    return save(trip, e, files.map((x) => x.id));
  };
  const waiting = () => Object.values(read().q).length;
  addEventListener("online", () => setTimeout(flush, 1500));
  addEventListener("stans-net", () => { if (!Stan.isOffline()) setTimeout(flush, 1500); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) flush(); });
  return { ...api, EV, read, change, ready, ask, newId, listOf, keep, why, refresh, mine, flush, save, saveWith, file, forget, tidy, waiting, settleAs };
});
