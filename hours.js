// Reads OpenStreetMap "opening_hours" text and says whether a place is open, and when it next opens.
// Deliberately conservative: anything it doesn't fully understand returns state "unknown" instead of guessing.
// Supports: 24/7, day lists/ranges (Mo-Fr, Sa,Su), several time ranges, past-midnight hours (18:00-02:00),
// "off"/"closed", month seasons (Dec-Apr: ...), and later rules overriding earlier ones. Public-holiday rules are ignored.
(function (root) {
  "use strict";
  const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  const DAY_LONG = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MON = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)";
  const DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su)";
  const range = (x) => `${x}(?:\\s*-\\s*${x})?`;
  const list = (x) => `${range(x)}(?:\\s*,\\s*${range(x)})*`;
  const MONTH_RULE = new RegExp(`^(${list(MON)})\\s*:?\\s*(.*)$`);
  const DAY_RULE = new RegExp(`^(${list(DAY)})\\s*(.*)$`);
  const TIME = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;

  function parseSet(str, names) {
    const set = new Set();
    for (const part of str.split(",")) {
      const m = part.trim().match(/^([A-Za-z]{2,3})(?:\s*-\s*([A-Za-z]{2,3}))?$/);
      if (!m) return null;
      const a = names.indexOf(m[1]), b = m[2] ? names.indexOf(m[2]) : a;
      if (a < 0 || b < 0) return null;
      let i = a;
      set.add(i);
      while (i !== b) { i = (i + 1) % names.length; set.add(i); }
    }
    return set;
  }

  // -> rule object, {skip:true}, or null when not understood
  function parseRule(text) {
    let s = text.trim();
    if (!s) return { skip: true };
    if (/^24\/7$/.test(s)) return { months: null, days: null, off: false, ranges: [[0, 1440]] };
    if (/["\[\]()+<>]|sunrise|sunset|dawn|dusk|week|easter|SH\b/i.test(s)) return null;
    if (/\bPH\b/.test(s)) return /^PH\b/.test(s) ? { skip: true } : null;
    let months = null, days = null;
    let m = s.match(MONTH_RULE);
    if (m) { months = parseSet(m[1], MONTHS); if (!months) return null; s = m[2].trim(); }
    m = s.match(DAY_RULE);
    if (m) { days = parseSet(m[1], DAYS); if (!days) return null; s = m[2].trim(); }
    if (/^(off|closed)$/i.test(s)) return { months, days, off: true, ranges: [] };
    if (!s) return null;
    const ranges = [];
    for (const part of s.split(",")) {
      const t = part.trim().match(TIME);
      if (!t) return null;
      const h1 = +t[1], m1 = +t[2], h2 = +t[3], m2 = +t[4];
      if (h1 > 24 || h2 > 24 || m1 > 59 || m2 > 59) return null;
      const a = h1 * 60 + m1;
      let b = h2 * 60 + m2;
      if (b <= a) b += 1440; // runs past midnight
      ranges.push([a, b]);
    }
    return { months, days, off: false, ranges };
  }

  function parse(raw) {
    const rules = [];
    for (const piece of String(raw || "").split(";")) {
      const r = parseRule(piece);
      if (r === null) return null;
      if (!r.skip) rules.push(r);
    }
    return rules.length ? rules : null;
  }

  function rangesFor(rules, month, wd) {
    let out = [];
    for (const r of rules) {
      if (r.months && !r.months.has(month)) continue;
      if (r.days && !r.days.has(wd)) continue;
      out = r.off ? [] : r.ranges; // later matching rules override earlier ones
    }
    return out;
  }

  const hhmm = (mins) => { const m = ((mins % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

  // now = { y, m (1-12), d, h, mi } in the place's local time
  function status(raw, now) {
    const rules = parse(raw);
    if (!rules) return { state: "unknown" };
    if (/^\s*24\/7\s*$/.test(raw)) return { state: "open", text: "Open 24/7", soon: false };

    const spans = [];
    for (let k = -1; k <= 8; k++) {
      const dt = new Date(Date.UTC(now.y, now.m - 1, now.d + k));
      const wd = (dt.getUTCDay() + 6) % 7, month = dt.getUTCMonth();
      for (const [a, b] of rangesFor(rules, month, wd)) spans.push([k * 1440 + a, k * 1440 + b]);
    }
    spans.sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const s of spans) {
      const last = merged[merged.length - 1];
      if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else merged.push([...s]);
    }

    const t = now.h * 60 + now.mi;
    const cur = merged.find(([a, b]) => a <= t && t < b);
    if (cur) {
      const left = cur[1] - t;
      if (cur[1] >= 8 * 1440) return { state: "open", text: "open 24 hours", soon: false };
      return { state: "open", text: `closes ${hhmm(cur[1])}`, soon: left <= 60 };
    }
    const next = merged.find(([a]) => a > t);
    if (!next) return { state: "closed", text: "no opening times in the next week" };
    const dayOff = Math.floor(next[0] / 1440);
    const at = hhmm(next[0]);
    if (dayOff === 0) return { state: "closed", text: `opens today ${at}` };
    if (dayOff === 1) return { state: "closed", text: `opens tomorrow ${at}` };
    const dt = new Date(Date.UTC(now.y, now.m - 1, now.d + dayOff));
    return { state: "closed", text: `opens ${DAY_LONG[(dt.getUTCDay() + 6) % 7]} ${at}` };
  }

  // Current time in Italy (where the places are), whatever timezone the phone is in
  function italyNow() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" })
      .formatToParts(new Date()).filter((x) => x.type !== "literal").map((x) => [x.type, +x.value]));
    return { y: p.year, m: p.month, d: p.day, h: p.hour, mi: p.minute };
  }

  const api = { status, parse, italyNow };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Hours = api;
})(typeof window !== "undefined" ? window : globalThis);
