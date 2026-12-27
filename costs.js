// Shared trip costs: the sums, and this phone's copy of them. Used by costs.html, by app.js (sends what is still waiting, from any page) and by node for testing.
// Money is always in whole pence, cents or rappen, never in fractions of a pound. A cost is
//   { i: id, k: "e" cost | "p" payment between two groups, d: day, n: what it was, a: amount, c: currency, g: the same in pence, x: true = pence typed by hand,
//     f: group that paid, w: { group: shares }, m: [people included], b: person who added it, u: time saved by the server, del: true = deleted, h: [[person, time, what, pence before]] }.
// `w` is kept with every cost, so moving somebody to another family later never changes what was already split.
(function (root, make) { const x = make(); if (typeof module === "object" && module.exports) module.exports = x; else root.Costs = x; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const CUR = { GBP: "£", EUR: "€", CHF: "CHF " }, MAX = 10000000;      // 100,000.00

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

  // { group: { paid, share, sent, got, net } }. net above 0 = is owed money. All nets together are always 0.
  const balances = (groups, list) => {
    const b = Object.fromEntries(groups.map((g) => [g.i, { paid: 0, share: 0, sent: 0, got: 0, net: 0 }]));
    const of = (k) => (b[k] = b[k] || { paid: 0, share: 0, sent: 0, got: 0, net: 0 });
    for (const e of list) {
      if (e.del) continue;
      const pay = e.k === "p", s = split(e.g, e.w, e.i);
      of(e.f)[pay ? "sent" : "paid"] += e.g; of(e.f).net += e.g;
      for (const k in s) { of(k)[pay ? "got" : "share"] += s[k]; of(k).net -= s[k]; }
    }
    return b;
  };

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

  const api = { CUR, MAX, money, parse, rateOn, toPence, split, balances, settle, sharesOf };
  if (typeof document === "undefined" || typeof Stan === "undefined") return api;

  // ---------- This phone's copy ----------
  // `stans-costs` = { as: nickname in lower case, at: when the list of trips was last asked for, cur: open trip, trips: { id: { i, n, g, own, t, until, k, me, boss, m, e: { cost id: cost }, at, joined } }, q: { cost id: { t: trip, e: cost, base, bad } } }.
  // `q` = saved here but not on the server yet. `base` = the server's time stamp of the version that was changed, 0 = new. `bad` = refused, with the reason.
  // Only the server decides who is in a trip; this copy is there for reading and adding without a signal.
  const KEY = "stans-costs", EV = "stans-costs";
  const read = () => { let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (_) {} return { trips: {}, q: {}, ...(s && typeof s === "object" ? s : {}) }; };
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
  const why = ({ status, j }) => (status === 200 && j.ok ? "" : status === 404 && j.error !== "trip" ? "old" : status === 0 ? "net" : j.error || "net");

  const refresh = async (id) => {
    const nick = Stan.nick(), r = await ask("get", { trip: id }), w = why(r); if (Stan.nick() !== nick) return "net";
    if (!w) { change((s) => keep(s, r.j)); return ""; }
    if (w === "member" || w === "trip") {      // taken out of the trip, or it is gone. Just after joining the server may not know yet.
      const t = read().trips[id]; if (t && t.joined && Date.now() - t.joined < 180000) return "net";
      change((s) => { delete s.trips[id]; if (s.cur === id) delete s.cur; });
    }
    return w;
  };
  // Which trips this nickname is in: for a new phone, and now and then
  const mine = async (force) => {
    settleAs(); if (!force && Date.now() - (read().at || 0) < 12 * 36e5) return "";
    const nick = Stan.nick(), r = await ask("mine"), w = why(r); if (w || Stan.nick() !== nick) return w || "net";
    change((s) => { s.at = Date.now(); for (const t of r.j.trips) s.trips[t.i] = s.trips[t.i] || { i: t.i, n: t.n, g: [], m: [], e: {}, at: 0 }; });
    return "";
  };

  // Sends what is waiting, one at a time. Answers how many went.
  let busy = false;
  const flush = async () => {
    if (busy || !ready() || !navigator.onLine) return 0; busy = true; settleAs(); let n = 0;
    try {
      const tried = new Set();
      for (;;) {
        const next = Object.entries(read().q).find(([k, q]) => !q.bad && !tried.has(k)); if (!next) break;
        const [k, q] = next, sent = JSON.stringify(q.e), nick = Stan.nick(); tried.add(k);
        const { wait, bad, ...e } = q.e, r = await ask("put", { trip: q.t, e, base: q.base }), w = why(r); if (Stan.nick() !== nick) break;
        if (w === "net" || w === "old" || w === "busy" || w === "inactive" || w === "nick" || w === "pin needed") break;      // nothing wrong with the cost itself: later
        const got = r.j.e;
        change((s) => {
          const t = s.trips[q.t], now = s.q[k];
          if (w === "settling" || (w === "member" && t && t.joined && Date.now() - t.joined < 180000)) return;
          if (got && t) t.e[k] = got;
          if (!now) return;
          if (w) { now.bad = w; return; }      // "changed", "not yours", "member", "trip", "cost", "full"
          // Changed again while it was on its way, or the server already had an earlier version of it: once more, on top of that one
          if (JSON.stringify(now.e) !== sent || (r.j.had && !same(got, e))) { now.base = got.u; tried.delete(k); return; }
          delete s.q[k]; n++;
        });
      }
    } finally { busy = false; }
    return n;
  };
  const same = (a, b) => ["k", "d", "n", "a", "c", "g", "f"].every((k) => a[k] === b[k]) && !!a.del === !!b.del && !!a.x === !!b.x && JSON.stringify(Object.entries(a.w).sort()) === JSON.stringify(Object.entries(b.w).sort());
  // Saves a cost on this phone and sends it as soon as it can. False = the phone has no room left.
  const save = (trip, e) => {
    const { wait, bad, ...x } = e, ok = change((s) => {
      const q = s.q[x.i], t = s.trips[trip], old = t && t.e[x.i];
      s.q[x.i] = { t: trip, e: x, base: q && !q.bad ? q.base : old ? old.u : 0 };
    });
    if (ok) flush(); return ok;
  };
  const waiting = () => Object.values(read().q).length;
  addEventListener("online", () => setTimeout(flush, 1500));
  addEventListener("stans-net", () => { if (!Stan.isOffline()) setTimeout(flush, 1500); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) flush(); });
  return { ...api, EV, read, change, ready, ask, newId, listOf, keep, why, refresh, mine, flush, save, waiting, settleAs };
});
