// Après Stacker: Stan carries a wobbling tower of hot chocolates through a busy mountain hut. Drawn and sounded here in code: nothing to download, so it works with no signal.
// Stacker.play({ day, best, others, sound, onSound, onFinish, onSos, onResults, onClose }) opens it. Stacker.TARGET is Stan's score, Stacker.poster(canvas, day) a still picture.
// Everyone gets the same drinks and the same bumps on the same day: they are worked out from the date alone. Hot chocolate only: the Fun tab is for all ages.
(() => {
  "use strict";
  // Changing the rounds, the balancing or the points changes everyone's scores: check the limits in the results server too, and expect old and new app copies to differ for a day.
  const DT = 1 / 120, LIVES = 3, LIM = .62, REACH = 1, CATCH = .5, PERFECT = .13, FALL = 1.15, TRAY = 2.34, MUG = .3, GAL = 6.15, TARGET = 400, PTS = { drink: 10, perfect: 5, full: 20 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
  const rng = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- The day's rounds: r = 0, 1, 2… each ends at a table ----------
  const round = (day, r) => {
    const q = rng("stan-stacker-" + day + "-" + r), n = Math.min(3 + r, 10), gap = Math.max(1.7, 2.7 - r * .12), wide = Math.min(.66, .12 + r * .08), mugs = [], bumps = []; let t = 2.1;
    for (let i = 0; i < n; i++) {
      mugs.push({ t, d: (q() * 2 - 1) * wide, c: Math.floor(q() * 5), who: q() }); const more = q(), kind = q(), dir = q() < .5 ? -1 : 1, c = q();
      if (i && i < n - 1 && more < Math.min(.8, .3 + r * .09)) { bumps.push({ t: t + gap * .55, dir, k: kind < .36 ? "dog" : kind < .72 ? "dance" : "gust", f: Math.min(1, .5 + r * .06), c }); t += .45; }
      t += gap;
    }
    return { r, n, mugs, bumps, end: t - gap + 1.5, v: Math.min(2.1, 1.35 + r * .08), a: [q() * TAU, q() * TAU] };
  };

  // ---------- Balancing: fixed small steps, so it is the same on a slow and a fast phone ----------
  // p = the tray, x = the weight of the tower, both in metres from Stan's middle. The tower tips away from the tray, so the tray has to go after it.
  const fresh = (day) => ({ day, p: 0, x: 0, v: 0, t: 0, tower: [], broken: 0, score: 0, drinks: 0, tables: 0, perfect: 0, im: 0, ib: 0, lost: 0, calm: 0, serve: 0, base: 0, dist: 0, clock: 0, over: false, R: round(day, 0) });
  const reach = (n) => .4 + .6 * Math.min(1, n / 5);                                // a tall tower leans further out than a single mug
  const top = (s) => s.p + (s.tower.length ? (s.x - s.p) * reach(s.tower.length) : 0);
  const pace = (s) => Math.min(3.1, 1.4 + s.R.r * .11) * (.72 + .28 * Math.min(1, s.tower.length / 6));
  const drop = (s, m, how, ev) => { s.broken++; s.lost++; if (ev) ev(how, m); if (s.broken >= LIVES) { s.over = true; if (ev) ev("over"); } };
  const step = (s, want, ev) => {
    if (s.over) return; s.clock += DT; const R = s.R;
    s.p = clamp(s.p + clamp((clamp(want, -REACH, REACH) - s.p) * (1 - Math.exp(-18 * DT)), -5 * DT, 5 * DT), -REACH, REACH);
    if (s.serve) {      // at the table: the drinks go off one by one, then the next round starts
      s.serve += DT; s.x += (s.p - s.x) * .06; s.v = 0;
      if (s.tower.length && s.serve > .35 + s.out * .14) { const m = s.tower.pop(); s.out++; s.drinks++; s.score += PTS.drink; if (ev) ev("serve", m); if (!s.tower.length && !s.lost) { s.score += PTS.full; if (ev) ev("full"); } }
      if (!s.tower.length && s.serve > 1.5 + s.out * .14) { s.tables++; s.base = s.dist; s.R = round(s.day, R.r + 1); s.t = s.im = s.ib = s.lost = s.serve = 0; if (ev) ev("round"); }
      return;
    }
    s.t += DT; s.dist = s.base + R.v * s.t; const n = s.tower.length;
    if (n) {
      const w = pace(s), g = .1 + Math.min(.3, R.r * .025); let f = g * (Math.sin(s.t * 2.1 + R.a[0]) + Math.sin(s.t * 3.7 + R.a[1]));
      for (const b of R.bumps) if (b.k === "gust" && s.t > b.t && s.t < b.t + 1.1) f += b.dir * b.f * 1.15;
      if (s.calm > 0) { s.calm -= DT; s.v *= .97; f *= .2; }
      s.v += (w * w * (s.x - s.p) + f - .7 * s.v) * DT; s.x += s.v * DT;
      const lean = s.x - s.p;
      if (Math.abs(lean) > LIM) { const m = s.tower.pop(), k = Math.sign(lean); s.x = s.p + k * .22; s.v = -k * .1; s.calm = .8; drop(s, { ...m, x: s.p + lean * reach(n), h: TRAY + n * MUG, dir: k }, "spill", ev); if (s.over) return; }
    }
    if (!s.tower.length) { s.x = s.p; s.v = 0; }
    const b = R.bumps[s.ib]; if (b && s.t >= b.t) { s.ib++; if (b.k !== "gust" && s.tower.length) s.v += b.dir * b.f * .8; if (ev) ev("bump", b); }
    const m = R.mugs[s.im];
    if (m && s.t >= m.t) {
      s.im++; const off = m.d - top(s);
      if (Math.abs(off) > CATCH) { drop(s, { ...m, x: m.d, h: TRAY + s.tower.length * MUG, dir: Math.sign(off) }, "miss", ev); if (s.over) return; }
      else { if (!s.tower.length) s.x = s.p + off * .4; else s.v += off * .5; s.tower.push({ c: m.c, o: clamp(off, -.12, .12) * .5, at: s.clock }); const good = Math.abs(off) <= PERFECT; if (good) { s.perfect++; s.score += PTS.perfect; } if (ev) ev("catch", { good, d: m.d }); }
    }
    if (s.t >= R.end) { s.serve = DT; s.out = 0; if (ev) ev("table"); if (!s.tower.length) s.serve = 1; }
  };
  // A tidy player, for the picture and for testing how hard it is
  const autopilot = (s) => { const w = pace(s), m = s.R.mugs[s.im], soon = m && m.t - s.t < 1.1 ? m.d : 0; if (!s.tower.length) return soon; const e = s.x + s.v / w; return e + (e - soon * .8) * .9; };
  const starsFor = (n, p = TARGET) => n >= p ? 3 : n >= p / 2 ? 2 : 1;

  // ---------- Pictures: metres, feet at 0,0 and up is minus ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }, dot = (g, x, y, a, b = a) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); g.fill(); };
  const type = (g, text, x, y, size, col) => { g.save(); g.translate(x, y); g.scale(.01, .01); g.fillStyle = col; g.font = `900 ${size * 100}px Nunito, system-ui, sans-serif`; g.textAlign = "center"; g.fillText(text, 0, 0); g.restore(); };
  const CUPS = [["#e5383b", "#b3262b"], ["#1f86d6", "#1665a8"], ["#f4b942", "#cc9324"], ["#2f9e7e", "#22775f"], ["#f3ede2", "#cfc4b0"]];
  const mug = (g, c, cream) => {      // stands on 0,0
    const [a, b] = CUPS[c]; g.strokeStyle = b; g.lineWidth = .055; g.beginPath(); g.ellipse(.2, -.15, .085, .085, 0, -1.6, 1.6); g.stroke();
    if (cream) { g.fillStyle = "#5a3321"; dot(g, 0, -.29, .165, .045); g.fillStyle = "#fffaf0"; dot(g, -.07, -.32, .085, .06); dot(g, .07, -.32, .085, .06); dot(g, 0, -.38, .08, .065); g.fillStyle = "#f7b7c5"; rr(g, .015, -.45, .075, .065, .02); g.fill(); g.fillStyle = "#6b3c26"; dot(g, -.06, -.355, .014); dot(g, -.01, -.4, .014); }
    g.fillStyle = a; g.beginPath(); g.moveTo(-.19, -.3); g.lineTo(.19, -.3); g.lineTo(.165, -.05); g.quadraticCurveTo(.16, 0, .11, 0); g.lineTo(-.11, 0); g.quadraticCurveTo(-.16, 0, -.165, -.05); g.closePath(); g.fill();
    g.fillStyle = b; g.beginPath(); g.moveTo(.09, -.3); g.lineTo(.19, -.3); g.lineTo(.165, -.05); g.quadraticCurveTo(.16, 0, .11, 0); g.lineTo(.07, 0); g.closePath(); g.fill();
    g.fillStyle = c === 4 ? "#e5383b" : "#fff"; g.save(); g.translate(-.03, -.15); for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.fillRect(-.075, -.011, .15, .022); } g.restore();
    g.fillStyle = "rgba(255,255,255,.4)"; g.fillRect(-.145, -.265, .03, .18);
  };
  const SKIN = ["#f1c2a5", "#c98e68", "#8d5a3b", "#ffd9bf"], COAT = ["#e5383b", "#1769d6", "#f4a93a", "#2f9e7e", "#8e5bd0", "#e2648d"], HAT = ["#ffd35c", "#5ee7ff", "#ff8fb1", "#f8fafc", "#5df2b0", "#ff8f5a"];
  // q = 0 to 1 decides the clothes, up = arms in the air (0 to 1), bob = the music
  const person = (g, q, bob, up, legs = true) => {
    const i = Math.floor(q * 997), skin = SKIN[i % 4], coat = COAT[i % 6], hat = HAT[(i >> 2) % 6], y = -bob * .06; g.lineCap = "round";
    if (legs) { g.fillStyle = "#26324a"; rr(g, -.22, -.72, .19, .7, .06); g.fill(); rr(g, .03, -.72, .19, .7, .06); g.fill(); g.fillStyle = "#e8eef4"; rr(g, -.25, -.16, .24, .16, .05); g.fill(); rr(g, .02, -.16, .24, .16, .05); g.fill(); }
    g.strokeStyle = coat; g.lineWidth = .16; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * .24, -1.24 + y); g.quadraticCurveTo(k * .46, -1.1 + y - up * .25, k * (.36 + up * .08), -.84 + y - up * 1.02); g.stroke(); g.fillStyle = skin; dot(g, k * (.36 + up * .08), -.82 + y - up * 1.06, .08); }
    g.fillStyle = coat; rr(g, -.31, -1.38 + y, .62, .78, .19); g.fill(); g.fillStyle = "rgba(0,0,0,.16)"; rr(g, .08, -1.38 + y, .23, .78, .17); g.fill(); g.fillStyle = hat; rr(g, -.2, -1.45 + y, .4, .13, .06); g.fill();
    g.fillStyle = skin; dot(g, 0, -1.63 + y, .23, .24); g.fillStyle = "#2a1a14"; dot(g, -.08, -1.63 + y, .025, .032); dot(g, .08, -1.63 + y, .025, .032); g.strokeStyle = "#2a1a14"; g.lineWidth = .025; g.beginPath(); g.arc(0, -1.58 + y, .085, .3, Math.PI - .3); g.stroke(); g.fillStyle = "rgba(229,80,80,.3)"; dot(g, -.14, -1.56 + y, .045); dot(g, .14, -1.56 + y, .045);
    g.fillStyle = hat; g.beginPath(); g.moveTo(-.245, -1.7 + y); g.bezierCurveTo(-.25, -2.02 + y, .25, -2.02 + y, .245, -1.7 + y); g.closePath(); g.fill(); g.fillStyle = "rgba(0,0,0,.14)"; rr(g, -.26, -1.76 + y, .52, .1, .04); g.fill(); g.fillStyle = "#fff"; dot(g, 0, -1.97 + y, .075);
  };
  const dog = (g, t) => {      // runs to the right
    const s = Math.sin(t * 17), leg = (x, k) => { g.strokeStyle = "#f6efe4"; g.lineWidth = .13; g.beginPath(); g.moveTo(x, -.36); g.lineTo(x + k * .17, -.05); g.stroke(); }; g.lineCap = "round"; g.translate(0, -Math.abs(s) * .05); leg(-.4, s); leg(-.3, -s); leg(.3, s); leg(.4, -s);
    g.strokeStyle = "#a5642f"; g.lineWidth = .11; g.beginPath(); g.moveTo(-.5, -.6); g.quadraticCurveTo(-.78, -.7, -.74, -.92 + s * .06); g.stroke(); g.fillStyle = "#f6efe4"; rr(g, -.56, -.76, 1.1, .46, .22); g.fill(); g.fillStyle = "#a5642f"; g.beginPath(); g.ellipse(-.14, -.66, .34, .17, 0, 0, TAU); g.fill();
    g.fillStyle = "#f6efe4"; dot(g, .6, -.84, .24, .23); g.fillStyle = "#a5642f"; g.beginPath(); g.ellipse(.52, -.92, .19, .17, -.3, 0, TAU); g.fill(); g.fillStyle = "#6f3f1c"; g.beginPath(); g.ellipse(.42, -.8 + s * .02, .09, .18, .25, 0, TAU); g.fill(); g.fillStyle = "#f6efe4"; dot(g, .76, -.77, .15, .11); g.fillStyle = "#1d1412"; dot(g, .88, -.81, .05, .04); dot(g, .66, -.9, .028); g.fillStyle = "#ff7d8c"; g.beginPath(); g.ellipse(.78, -.65, .05, .08, 0, 0, TAU); g.fill();
    g.strokeStyle = "#e5383b"; g.lineWidth = .06; g.beginPath(); g.moveTo(.42, -.68); g.quadraticCurveTo(.5, -.56, .62, -.62); g.stroke(); g.fillStyle = "#8a5228"; rr(g, .42, -.6, .22, .16, .05); g.fill(); g.fillStyle = "#fff"; g.fillRect(.515, -.58, .03, .12); g.fillRect(.47, -.535, .12, .03);
  };
  // Stan from the side, the same face as stan.svg. p = where the tray is, walk = his steps, sad = the last drink has gone
  let FACE = null;
  const face = () => FACE || (FACE = [["M54 44C54 25 76 18 92 26c10 5 14 16 14 24l8 8-8 4c1 7-2 15-10 19-9 5-26 5-35-3-7-7-7-22-7-34Z", "#f1c2a5"], ["M76 62c10 1 22-1 29-4 0 10-4 19-12 23-9 4-22 3-28-4 4-5 8-10 11-15Z", "#6b7280"], ["M46 42C45 18 74 10 100 22c8 4 12 12 12 18Z", "#1e293b", "#38bdf8", 2]].map(([d, f, s, w]) => [new Path2D(d), f, s, w]));
  const drawStan = (g, p, walk, still, sad) => {
    const go = still ? 0 : 1, sw = Math.sin(walk) * go, y = -Math.abs(Math.cos(walk)) * .045 * go, lean = p * .26; g.lineCap = "round"; g.lineJoin = "round";
    const leg = (k, near) => { const fx = lean * .1 + k * .36 * go + (still ? near ? .15 : -.15 : 0), up = Math.max(0, Math.cos(walk + (near ? 0 : Math.PI))) * .13 * go; g.strokeStyle = near ? "#26354d" : "#1a2538"; g.lineWidth = .27; g.beginPath(); g.moveTo(lean * .4, -.86 + y); g.quadraticCurveTo(lean * .3 + fx * .7 + .09, -.5, fx, -.24 - up); g.stroke();
      g.fillStyle = near ? "#e8eef4" : "#b8c6d3"; g.beginPath(); g.moveTo(fx - .15, -.36 - up); g.lineTo(fx + .13, -.36 - up); g.lineTo(fx + .15, -.17 - up); g.lineTo(fx + .27, -.12 - up); g.lineTo(fx + .27, 0 - up); g.lineTo(fx - .16, 0 - up); g.closePath(); g.fill(); g.fillStyle = "#0878bd"; g.fillRect(fx - .13, -.3 - up, .27, .045); g.fillRect(fx - .13, -.21 - up, .28, .045); };
    const arm = (k, col, w) => { const sx = lean + k * .2, sy = -1.42 + y, hx = p + k * .25, hy = -TRAY + .1; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo((sx + hx) / 2 + k * .3, (sy + hy) / 2 + .14, hx, hy); g.stroke(); g.fillStyle = "#1e293b"; dot(g, hx, hy, .105); };
    leg(-sw, false); arm(-1, "#0c6078", .19); leg(sw, true);
    g.fillStyle = "#0e7490"; g.beginPath(); g.moveTo(lean * .4 - .29, -.74 + y); g.quadraticCurveTo(lean - .4, -1.3 + y, lean - .26, -1.5 + y); g.quadraticCurveTo(lean, -1.6 + y, lean + .26, -1.5 + y); g.quadraticCurveTo(lean + .38, -1.2 + y, lean * .4 + .31, -.74 + y); g.quadraticCurveTo(lean * .4, -.66 + y, lean * .4 - .29, -.74 + y); g.fill();
    g.fillStyle = "#fffaf0"; g.beginPath(); g.moveTo(lean * .5 - .2, -1.08 + y); g.lineTo(lean * .5 + .29, -1.08 + y); g.lineTo(lean * .4 + .27, -.64 + y); g.lineTo(lean * .4 - .19, -.64 + y); g.fill(); type(g, "67", lean * .45 + .05, -.78 + y, .25, "#0e7490");
    g.save(); g.translate(lean * 1.25 - .02, -1.52 + y); g.rotate(clamp(p * .16, -.2, .2) + (sad ? .2 : 0)); g.scale(.0105, .0105); g.translate(-80, -78);
    for (const [d, f, s, w] of face()) { g.fillStyle = f; g.fill(d); if (s) { g.strokeStyle = s; g.lineWidth = w; g.stroke(d); } }
    g.strokeStyle = "#0f172a"; g.lineWidth = 2; g.beginPath(); if (sad) { g.moveTo(88, 71); g.quadraticCurveTo(95, 65, 102, 69); } else { g.moveTo(87, 67); g.quadraticCurveTo(95, 72, 103, 65); } g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(52, 44); g.lineTo(83, 45); g.stroke();
    g.fillStyle = "#22c55e"; g.lineWidth = 2.2; rr(g, 83, 38, 29, 17, 6); g.fill(); g.stroke(); g.fillStyle = "#0f172a"; rr(g, 47, 28, 44, 12, 3); g.fill(); g.fillStyle = "#fff"; g.font = "900 9px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("STAN", 69, 37); g.restore();
    arm(1, "#128aa8", .2);
  };

  // ---------- The hut ----------
  const TILE = 10.4, view = (cv) => {
    const g = cv.getContext("2d"); let W = 0, H = 0, S = 1, floor = 0, dpr = 1, wall = null, glow = null;
    const size = (w, h, d) => {
      W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); S = Math.min(w / 4.4, h / 9.3); floor = Math.round(h * .87);
      // The wall never changes, so it is painted once and slides past
      const k = S * d; wall = canvas(TILE * k, cv.height); const b = wall.getContext("2d"), r = rng("hut"), tall = floor / S; b.setTransform(wall.width / TILE, 0, 0, k, 0, floor * d);
      b.fillStyle = "#8a5330"; b.fillRect(0, -tall, TILE, tall); for (let y = 0; y < tall; y += .42) { b.fillStyle = ["#93592f", "#885029", "#9a6035", "#8f552c"][Math.floor(r() * 4)]; b.fillRect(0, -y - .42, TILE, .4); b.fillStyle = "rgba(60,28,12,.42)"; b.fillRect(0, -y - .025, TILE, .025); for (let i = 0; i < 5; i++) { b.fillStyle = "rgba(70,34,14,.2)"; b.fillRect(r() * TILE, -y - .1 - r() * .26, .4 + r() * 1.1, .014); } }
      const win = (x) => { b.fillStyle = "#5b321a"; rr(b, x - .82, -4.75, 1.64, 1.9, .08); b.fill(); b.save(); rr(b, x - .7, -4.63, 1.4, 1.66, .04); b.clip(); const a = b.createLinearGradient(0, -4.7, 0, -2.9); a.addColorStop(0, "#16315c"); a.addColorStop(1, "#5f8fc4"); b.fillStyle = a; b.fillRect(x - .8, -4.8, 1.6, 2); b.fillStyle = "#fff6d5"; dot(b, x + .38, -4.3, .13); b.fillStyle = "#fff"; for (let i = 0; i < 16; i++) dot(b, x - .7 + r() * 1.4, -4.6 + r() * 1.3, .012 + r() * .014);
        for (const [px, h] of [[-.42, .85], [.28, .7]]) { b.fillStyle = "#7da5d0"; b.beginPath(); b.moveTo(x + px - .6, -2.9); b.lineTo(x + px, -2.95 - h); b.lineTo(x + px + .6, -2.9); b.fill(); b.fillStyle = "#fff"; b.beginPath(); b.moveTo(x + px, -2.95 - h); b.lineTo(x + px + .22, -2.93 - h * .62); b.lineTo(x + px + .06, -2.95 - h * .7); b.lineTo(x + px - .05, -2.93 - h * .58); b.lineTo(x + px - .22, -2.93 - h * .62); b.fill(); } b.restore();
        b.fillStyle = "#5b321a"; b.fillRect(x - .03, -4.63, .06, 1.66); b.fillRect(x - .7, -3.86, 1.4, .06); b.fillStyle = "#fff"; b.beginPath(); b.moveTo(x - .7, -2.97); b.quadraticCurveTo(x - .4, -3.2, x, -3.02); b.quadraticCurveTo(x + .4, -3.16, x + .7, -2.97); b.fill(); b.fillStyle = "#6d3d20"; b.fillRect(x - .92, -2.9, 1.84, .13);
        for (const e of [-1, 1]) { b.fillStyle = "#c8343a"; b.beginPath(); b.moveTo(x + e * .86, -4.8); b.lineTo(x + e * .42, -4.8); b.quadraticCurveTo(x + e * .5, -4.1, x + e * .86, -3.7); b.fill(); } b.fillStyle = "#4a2713"; b.fillRect(x - .98, -4.86, 1.96, .08); };
      win(1.5); win(6.6);
      b.save(); b.translate(4.05, -3.7); for (const e of [-1, 1]) { b.save(); b.rotate(e * .42); b.fillStyle = e > 0 ? "#1f86d6" : "#e5383b"; rr(b, -.065, -1.02, .13, 2.04, .065); b.fill(); b.fillStyle = "#fff"; b.fillRect(-.065, -.35, .13, .08); b.fillRect(-.065, .3, .13, .08); b.restore(); } b.restore();      // crossed skis
      b.fillStyle = "#5b321a"; b.fillRect(8.35, -3.35, 1.6, .09); b.fillRect(8.35, -4.25, 1.6, .09); for (let i = 0; i < 4; i++) for (const y of [-3.35, -4.25]) { b.save(); b.translate(8.58 + i * .39, y); b.scale(.9, .9); mug(b, (i * 3 + (y < -4 ? 1 : 0)) % 5, false); b.restore(); }
      b.fillStyle = "#6d3d20"; b.fillRect(0, -1.02, TILE, 1.02); b.fillStyle = "#7d4826"; for (let x = 0; x < TILE - .1; x += 1.04) { rr(b, x + .1, -.86, .84, .68, .04); b.fill(); } b.fillStyle = "#a96a3a"; b.fillRect(0, -1.08, TILE, .1);
      // The gallery, where the drinks come from
      b.fillStyle = "#4d2a15"; b.fillRect(0, -tall, TILE, Math.max(0, tall - GAL)); const up = b.createLinearGradient(0, -GAL - 2.4, 0, -GAL); up.addColorStop(0, "rgba(255,190,90,0)"); up.addColorStop(1, "rgba(255,190,90,.3)"); b.fillStyle = up; b.fillRect(0, -GAL - 2.4, TILE, 2.4);
      for (let x = .6; x < TILE; x += 2.6) { b.fillStyle = "#3b1f0e"; b.fillRect(x - .1, -tall, .2, tall - GAL); }
      const shade = b.createLinearGradient(0, -GAL + .2, 0, -GAL + 1); shade.addColorStop(0, "rgba(30,12,4,.55)"); shade.addColorStop(1, "rgba(30,12,4,0)"); b.fillStyle = shade; b.fillRect(0, -GAL, TILE, 1);
      const planks = b.createLinearGradient(0, 0, 0, (H - floor) / S); planks.addColorStop(0, "#c98d55"); planks.addColorStop(1, "#9c6334"); b.fillStyle = planks; b.fillRect(0, 0, TILE, (H - floor) / S + .1); b.fillStyle = "rgba(80,40,15,.3)"; for (const y of [.12, .32, .62, 1.02, 1.5, 2]) b.fillRect(0, y, TILE, .02 + y * .012); b.fillStyle = "rgba(60,28,10,.35)"; b.fillRect(0, 0, TILE, .05);
      glow = canvas(128, 128); const q = glow.getContext("2d"), l = q.createRadialGradient(64, 64, 0, 64, 64, 64); l.addColorStop(0, "rgba(255,214,130,.75)"); l.addColorStop(.35, "rgba(255,196,100,.26)"); l.addColorStop(1, "rgba(255,190,90,0)"); q.fillStyle = l; q.fillRect(0, 0, 128, 128);
    };
    const at = (x, y, f, k = 1) => { g.save(); g.translate(x, y); if (k !== 1) g.scale(k, k); f(); g.restore(); };
    const rail = (cam) => {      // in front of the people upstairs
      const a = -W / 2 / S - .3, b = W / 2 / S + .3; g.fillStyle = "#7d4826"; for (let x = Math.ceil((a + cam) / .34) * .34; x < b + cam; x += .34) g.fillRect(x - cam - .04, -GAL - .78, .08, .78); g.fillStyle = "#a96a3a"; g.fillRect(a, -GAL - .86, b - a, .12); g.fillStyle = "#5b321a"; g.fillRect(a, -GAL - .04, b - a, .3); g.fillStyle = "#8a5330"; g.fillRect(a, -GAL - .04, b - a, .07);
      const w = 2.6; for (let i = Math.floor((a + cam) / w); i * w < b + cam; i++) { const x = i * w - cam; g.strokeStyle = "#f3e7d0"; g.lineWidth = .025; g.beginPath(); g.moveTo(x, -GAL + .2); g.quadraticCurveTo(x + w / 2, -GAL + .72, x + w, -GAL + .2); g.stroke(); for (let j = 1; j < 8; j++) { const u = j / 8, y = -GAL + .2 + 4 * u * (1 - u) * .26; g.fillStyle = ["#e5383b", "#fffaf0", "#1f86d6", "#ffd35c"][(j + i * 7 + 700) % 4]; g.beginPath(); g.moveTo(x + u * w - .1, y); g.lineTo(x + u * w + .1, y); g.lineTo(x + u * w, y + .22); g.fill(); } }
    };
    // w: { s, t clock, walk, still, flex, bits, flying, words, calm, sad, cheer, jolt }
    const draw = (w) => {
      const { s } = w, R = s.R, cam = s.dist, beat = (o) => Math.abs(Math.sin(w.t * 4.2 + o)); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
      const tw = TILE * S; for (let x = W / 2 - ((cam * S) % tw) - Math.ceil(W / 2 / tw) * tw; x < W; x += tw) g.drawImage(wall, Math.round(x * dpr) / dpr, 0, tw + 1, H);
      g.translate(W / 2, floor); g.scale(S, S); const half = W / 2 / S + .8, on = (x) => x > -half && x < half;
      const start = s.base, X = (t) => start + R.v * t - cam;                       // where something met at time t is now
      // Upstairs
      for (let i = Math.floor((cam - half) / 1.9); i * 1.9 < cam + half; i++) { const q = ((i * 7919) % 97 + 97) % 97 / 97; if (q < .55) at(i * 1.9 + q - cam, -GAL + .1, () => person(g, q * 1.7 % 1, beat(q * 9), 0, false), .8); }
      R.mugs.forEach((m, i) => { const x = X(m.t - FALL) + m.d; if (!on(x)) return; const held = i >= s.im && s.t < m.t - FALL; at(x, -GAL + .06, () => { person(g, m.who, beat(m.who * 9), held ? .62 : .1, false); }, .94); if (held) m.show = x; });
      rail(cam);
      R.mugs.forEach((m, i) => { const x = X(m.t - FALL) + m.d; if (i >= s.im && s.t < m.t - FALL && on(x)) at(x, -GAL - .72, () => mug(g, m.c, true)); });
      // Doors that blow open, then lamps and the people along the wall
      for (const b of R.bumps) if (b.k === "gust") { const x = X(b.t) - .9, open = clamp((s.t - b.t + .35) * 4, 0, 1) * clamp((b.t + 1.5 - s.t) * 3, 0, 1); if (!on(x)) continue; at(x, 0, () => { g.fillStyle = "#4a2713"; rr(g, -.66, -2.42, 1.32, 2.42, .06); g.fill(); g.fillStyle = "#20406f"; g.fillRect(-.56, -2.32, 1.12, 2.32); g.fillStyle = "#e9f4fc"; g.fillRect(-.56, -.4, 1.12, .4); g.fillStyle = "#fff"; for (let i = 0; i < 14; i++) dot(g, -.5 + ((i * .37 + w.t * .8) % 1), -2.2 + ((i * .61 + w.t * .5) % 1) * 1.8, .025);
        const dw = 1.12 * (1 - open * .82); g.fillStyle = "#b5713c"; g.fillRect(-.56, -2.32, dw, 2.32); g.fillStyle = "#9a5d2f"; for (let i = 1; i < 4; i++) g.fillRect(-.56 + dw * i / 4, -2.32, .025, 2.32); g.fillStyle = "#5b321a"; g.fillRect(-.56, -1.9, dw, .12); g.fillRect(-.56, -.6, dw, .12); g.fillStyle = "#ffd35c"; dot(g, -.56 + dw * .85, -1.15, .05); }); }
      for (let i = Math.floor((cam - half) / 5.2); i * 5.2 < cam + half + 5; i++) at(i * 5.2 + 4.0 - cam, -4.95, () => { g.rotate(w.calm ? 0 : Math.sin(w.t * 1.3 + i) * .04); g.drawImage(glow, -1.9, -1.6, 3.8, 3.8); g.strokeStyle = "#2b1609"; g.lineWidth = .03; g.beginPath(); g.moveTo(0, -1); g.lineTo(0, 0); g.stroke(); g.fillStyle = "#c8343a"; g.beginPath(); g.moveTo(-.1, -.02); g.lineTo(.1, -.02); g.lineTo(.34, .28); g.lineTo(-.34, .28); g.fill(); g.fillStyle = "#fff1c2"; dot(g, 0, .3, .13, .09); });
      const doors = R.bumps.filter((b) => b.k === "gust").map((b) => X(b.t) - .9);
      for (let i = Math.floor((cam - half) / 1.55); i * 1.55 < cam + half; i++) { const q = ((i * 104729) % 89 + 89) % 89 / 89, x = i * 1.55 + q * .5 - cam; if (q < .24 || doors.some((d) => Math.abs(d - x) < 1.1)) continue; at(x, -.1, () => { person(g, q * 1.31 % 1, beat(q * 20), w.cheer * (i & 1 ? 1 : .7), true); if (!w.cheer && i % 3 === 0) at(.37, -.8, () => mug(g, Math.abs(i) % 5, true), .8); }, .84); }
      g.fillStyle = "rgba(66,30,12,.3)"; g.fillRect(-half, -5.9, half * 2, 5.9);      // pushes the crowd back, so the tower stands out
      // The table at the end of the round
      const tx = X(R.end) + 1.35; if (on(tx - .8)) { for (const [i, o] of [[0, -.1], [1, .55]]) at(tx + o, -.08, () => person(g, (R.r * .37 + i * .29 + .13) % 1, beat(i), Math.max(w.cheer, s.serve ? .5 : 0)), .92); at(tx + .2, 0, () => { g.fillStyle = "#5b321a"; g.fillRect(-.62, -.8, .12, .8); g.fillRect(.5, -.8, .12, .8); g.fillStyle = "#d79a5c"; rr(g, -.85, -.92, 1.7, .15, .05); g.fill(); g.fillStyle = "#fffaf0"; rr(g, -.24, -1.2, .48, .28, .04); g.fill(); type(g, "Table " + (R.r + 1), 0, -1.02, .12, "#0b2a45"); }); }
      // Dancers and the dog
      for (const b of R.bumps) { const x = X(b.t), near = clamp(1 - Math.abs(s.t - b.t) * 3, 0, 1); if (b.k === "dance" && on(x)) at(x - b.dir * .85 + b.dir * near * .3, -.04, () => { g.rotate(Math.sin(w.t * 8.4) * .09 + b.dir * near * .24); person(g, b.c, beat(0), .85); }, .96); }
      const dogAt = R.bumps.find((b) => b.k === "dog" && Math.abs(s.t - b.t) < 1.3), dogDraw = () => { if (!dogAt) return; const x = (s.t - dogAt.t) * 3.4 * dogAt.dir; if (on(x)) at(x, .12, () => { g.fillStyle = "rgba(40,16,4,.3)"; dot(g, 0, 0, .6, .06); g.scale(dogAt.dir, 1); dog(g, w.t); }, .95); };
      // Stan, the tray and the tower
      g.fillStyle = "rgba(40,16,4,.32)"; dot(g, 0, .03, .55, .07); drawStan(g, s.p, w.walk, w.still, w.sad); dogDraw();
      const n = s.tower.length, lean = s.x - s.p, far = lean * reach(n), tilt = clamp(lean * .1, -.1, .1), warn = clamp((Math.abs(lean) - LIM * .5) / (LIM * .5), 0, 1), spot = (i, k = n) => { const u = (i + 1) / Math.max(1, k); return far * Math.pow(u, 1.45) + w.flex * Math.sin(u * 2.6) * u * .5; };
      at(s.p, -TRAY, () => { g.rotate(tilt); g.fillStyle = "#6f7f8f"; g.beginPath(); g.ellipse(0, .015, .56, .055, 0, 0, Math.PI); g.fill(); g.fillStyle = "#d5dfe8"; dot(g, 0, 0, .56, .042); g.fillStyle = "#f4f8fb"; dot(g, -.05, -.006, .44, .022); });
      s.tower.forEach((m, i) => { const x = s.p + spot(i) + m.o, sl = (spot(i) - (i ? spot(i - 1) : 0)) / MUG, sq = w.calm ? 0 : Math.max(0, 1 - (s.clock - m.at) * 6) * .16; at(x, -TRAY - .03 - i * MUG, () => { g.rotate(clamp(sl * .5, -.5, .5) + tilt); g.scale(1 + sq, 1 - sq); mug(g, m.c, i === n - 1); }); });
      const high = -TRAY - .03 - n * MUG;
      if (warn > .15 && !s.over && !s.serve) { g.globalAlpha = Math.min(1, warn * 1.3); at(s.p + far + Math.sign(lean) * .52, high + .1, () => { g.fillStyle = "#e5383b"; dot(g, 0, 0, .17); type(g, "!", 0, .095, .27, "#fff"); }); g.globalAlpha = 1; }
      // A falling drink, and the place where it will land
      const m = R.mugs[s.im]; if (m && !s.serve && !s.over) { const u = (s.t - m.t + FALL) / FALL; if (u > -.45) { const good = Math.abs(m.d - top(s)) <= CATCH; g.globalAlpha = clamp((u + .45) * 3, 0, 1); g.strokeStyle = good ? "#fff" : "#ffd35c"; g.lineWidth = .045; g.setLineDash([.09, .07]); g.beginPath(); g.moveTo(m.d, Math.min(high - .5, -GAL + .5)); g.lineTo(m.d, high - .1); g.stroke(); g.setLineDash([]); g.fillStyle = good ? "#fff" : "#ffd35c"; g.beginPath(); g.moveTo(m.d - .13, high - .2); g.lineTo(m.d + .13, high - .2); g.lineTo(m.d, high - .03); g.fill(); g.globalAlpha = 1; } if (u > 0) at(m.d, -GAL - .72 + (GAL + .72 + high) * u * u * (.6 + .4 * u), () => { g.rotate(w.calm ? 0 : Math.sin(u * 9) * .16); mug(g, m.c, true); }); }
      // Which way the next bump will push
      const b = R.bumps.find((b) => s.t > b.t - 1 && s.t < b.t + (b.k === "gust" ? 1.1 : .1)); if (b && !s.over && !s.serve) { const side = -b.dir * Math.min(1.6, half - 1.42); at(side, -3.35, () => { const pulse = w.calm ? 1 : 1 + Math.sin(w.t * 12) * .06; g.scale(b.dir * pulse, pulse); g.fillStyle = "#ffd35c"; g.strokeStyle = "#0b2a45"; g.lineWidth = .05; g.lineJoin = "round"; g.beginPath(); g.moveTo(-.34, -.14); g.lineTo(.02, -.14); g.lineTo(.02, -.32); g.lineTo(.4, 0); g.lineTo(.02, .32); g.lineTo(.02, .14); g.lineTo(-.34, .14); g.closePath(); g.fill(); g.stroke(); }); type(g, { dog: "Dog!", dance: "Dancer!", gust: "Gust!" }[b.k], side, -2.82, .22, "#fff"); }
      for (const f of w.flying) { if (f.wait > 0) continue; at(f.x, f.y, () => { g.rotate(f.a); if (f.fade) g.globalAlpha = clamp(f.life * 3, 0, 1); mug(g, f.c, f.cream); }); }
      for (const q of w.bits) { g.globalAlpha = clamp(q.life * 2.4, 0, 1); g.fillStyle = q.c; if (q.sq) at(q.x, q.y, () => { g.rotate(q.a); g.fillRect(-q.r, -q.r * .6, q.r * 2, q.r * 1.2); }); else dot(g, q.x, q.y, q.r); }
      for (const q of w.words) { g.globalAlpha = clamp(q.life * 2.5, 0, 1); g.save(); g.translate(q.x, q.y); g.scale(.01, .01); g.font = `900 ${q.size || 30}px Nunito, system-ui, sans-serif`; g.textAlign = "center"; g.lineJoin = "round"; g.strokeStyle = "#0b2a45"; g.lineWidth = 9; g.strokeText(q.text, 0, 0); g.fillStyle = q.c || "#fff"; g.fillText(q.text, 0, 0); g.restore(); }
      g.globalAlpha = 1;
    };
    return { size, draw, px: () => S, half: () => W / 2 / S };
  };
  const still = (s) => ({ s, t: 1, walk: .9, still: false, flex: 0, bits: [], flying: [], words: [], calm: false, sad: false, cheer: 0 });
  const poster = (cv, day) => {
    const s = fresh(day), r = cv.getBoundingClientRect(), v = view(cv); s.R = { ...round(day, 2), bumps: [] }; while (!(s.tower.length >= 4 && s.R.mugs[s.im].t - s.t < .5) && s.clock < 40 && !s.over) step(s, autopilot(s)); s.x = s.p + .3;
    const w = r.width || 360, h = r.height || 260, d = Math.min(2, devicePixelRatio || 1), full = canvas(1, 1); v.size(w, h, d);
    // The card is wide and low, so it shows the part from Stan's boots to the top of the tower
    const p = view(full), k = 4.7, H = Math.round(h / k * 9.3); p.size(Math.max(w, H / 9.3 * 4.4), H, d); p.draw(still(s)); const g = cv.getContext("2d"), y = H * .87 + .35 * h / k - h; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(full, (full.width - w * d) / 2, y * d, w * d, h * d, 0, 0, w * d, h * d);
  };

  // ---------- The game ----------
  const CSS = `
  .apr { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #4d2a15; color: #0b2a45; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .apr canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
  .apr button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .apr button:active { transform: scale(.97); }
  .apr :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; } .apr:focus { outline: none; }
  .apr .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(10px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 104px 1fr 104px; gap: 6px; align-items: start; pointer-events: none; }
  .apr .top > div { display: flex; gap: 8px; } .apr .top > div:last-child { justify-content: flex-end; }
  .apr .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(9,30,54,.9); color: #fff; padding: 0; display: grid; place-items: center; } .apr .top .sos { background: #d92d20; font-size: .86rem; } .apr .top svg { width: 24px; height: 24px; }
  .apr .top .clock { display: block; text-align: center; background: rgba(9,30,54,.9); color: #fff; border-radius: 16px; padding: 5px 4px 6px; min-width: 0; }
  .apr .clock b { display: block; font-size: 1.5rem; line-height: 1.05; font-weight: 900; font-variant-numeric: tabular-nums; } .apr .clock span { display: flex; justify-content: center; gap: 3px; height: 18px; } .apr .clock i { width: 18px; height: 18px; } .apr .clock i svg { width: 18px; height: 18px; display: block; } .apr .clock i.x { opacity: .28; }
  .apr .shout { position: absolute; z-index: 2; left: 0; right: 0; top: 25%; text-align: center; overflow-wrap: anywhere; font-weight: 900; font-size: 1.7rem; pointer-events: none; opacity: 0; color: #fff; text-shadow: 0 0 8px #0b2a45, 0 0 3px #0b2a45, 0 2px 0 #0b2a45; }
  .apr .shout.on { animation: aprUp .9s ease-out; } .apr .shout.bad { color: #ffd9d4; } .apr .shout.big { font-size: 5.5rem; top: 33%; }
  @keyframes aprUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 18% { opacity: 1; transform: none; } 65% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px); } }
  .apr .hint { position: absolute; z-index: 1; left: 0; right: 0; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); text-align: center; font-weight: 900; color: #fff; text-shadow: 0 1px 3px #3b1f0e, 0 0 6px #3b1f0e; pointer-events: none; transition: opacity .5s; opacity: 0; } .apr .hint svg { display: block; width: 130px; margin: 0 auto 2px; }
  .apr .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(84px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(40,18,6,.5); touch-action: pan-y; } .apr .veil[hidden] { display: none; }
  .apr .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(30,10,0,.5); }
  .apr .box img { width: 84px; height: 84px; border-radius: 24px; border: 3px solid #0878bd; display: block; margin: -40px auto 8px; background: #0b2239; }
  .apr h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; } .apr .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #33536b; }
  .apr .box .beat { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 6px; font-size: 1.15rem; font-weight: 900; color: #0868a3; overflow-wrap: anywhere; } .apr .beat b { font-variant-numeric: tabular-nums; white-space: nowrap; } .apr .box [hidden] { display: none; }
  .apr .time { font-size: 3.4rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .apr .time small { font-size: 1.2rem; letter-spacing: 0; margin-left: 6px; }
  .apr .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .apr .stars svg { width: 40px; height: 40px; fill: #d7e4ee; } .apr .stars .on { fill: #ffb81c; }
  .apr dl { margin: 12px 0 0; display: grid; gap: 6px; } .apr dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #eaf4fb; font-weight: 800; text-align: left; } .apr dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .apr .acts { display: grid; gap: 8px; margin-top: 14px; } .apr .acts button { min-height: 54px; border-radius: 18px; background: #e3eff8; color: #0b2a45; } .apr .acts .go { background: #0878bd; color: #fff; font-size: 1.12rem; } .apr .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-height: 640px) { .apr .box img { display: none; } .apr .box { padding: 14px; } }
  @media (prefers-reduced-motion: reduce) { .apr .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.500 0 7M18.600 5.500q5.400 6.500 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.500 9l5.500 6M22 9l-5.500 6" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>', star: '<path d="M12 1.800l3.100 6.700 7.300.8-5.400 5 1.500 7.200L12 17.900l-6.500 3.600L7 14.300l-5.400-5 7.300-.8z"/>', cup: '<svg viewBox="0 0 18 18"><path d="M12.500 7h1.500a2 2 0 010 5h-1.500" fill="none" stroke="#fff" stroke-width="1.600"/><path d="M3 6h10v7a3 3 0 01-3 3H6a3 3 0 01-3-3z" fill="#ff7a6e"/><path d="M3 6q0-3 3-2.500Q8 1 10 3.500 13 3 13 6z" fill="#fff"/></svg>' };
  // A little oompah tune of our own, in eighths: [note, length]. 0 = a rest
  const TUNE = [[67, 1], [72, 1], [76, 1], [72, 1], [79, 2], [76, 2], [77, 1], [76, 1], [74, 1], [72, 1], [74, 4], [67, 1], [71, 1], [74, 1], [71, 1], [77, 2], [74, 2], [76, 1], [74, 1], [71, 1], [74, 1], [72, 4], [72, 1], [76, 1], [79, 1], [76, 1], [84, 2], [79, 2], [81, 1], [79, 1], [77, 1], [76, 1], [77, 4], [77, 1], [76, 1], [74, 1], [71, 1], [67, 2], [71, 2], [72, 1], [74, 1], [76, 1], [74, 1], [72, 3], [0, 1]];
  const BASS = [[48, 52], [48, 52], [43, 53], [43, 53], [43, 53], [43, 53], [48, 52], [48, 52], [48, 52], [48, 52], [53, 57], [53, 57], [43, 53], [43, 53], [48, 52], [48, 52]], MEL = []; for (const [n, l] of TUNE) { MEL.push([n, l]); for (let i = 1; i < l; i++) MEL.push(null); }
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let best = o.best ? o.best.t : null;      // best: { t } of today
    if (!document.getElementById("aprCss")) { const s = document.createElement("style"); s.id = "aprCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : "");      // the score to beat, asked again before every go
    const el = document.createElement("div"), was = document.activeElement; el.className = "apr game-full"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Après Stacker");
    el.innerHTML = `<canvas aria-label="Stan carrying a tower of hot chocolates through a mountain hut"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="clock"><b>0</b><span role="img"></span></div><div><button class="snd" type="button"></button></div></div>
      <div class="shout" aria-live="off"></div><div class="hint"><svg viewBox="0 0 150 40"><path d="M22 20h106M34 8L20 20l14 12M116 8l14 12-14 12" fill="none" stroke="#ffd35c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="75" cy="20" r="14" fill="#ffd35c"/></svg>Slide to move the tray</div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("game-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), V = view(cv), clock = $(".clock b"), lives = $(".clock span"), flash = $(".shout"), veil = $(".veil"), box = $(".box");
    let s, mode = "card", raf = 0, last = 0, acc = 0, bits, flying, words, count = 0, lastN = 0, ended = 0, want = 0, keys = { l: 0, r: 0 }, kv = 0, slow = 0, dpr = Math.min(2, devicePixelRatio || 1), T = 0, walk = 0, flex = 0, fv = 0, cheer = 0, sent = "", hintT = 0, told = 0;

    // ----- Sound -----
    let ac = null, out, noise, room, sound = o.sound !== false, beatAt = 0, beatN = 0;
    const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = noise; n.loop = true; f.type = "bandpass"; f.frequency.value = 420; f.Q.value = .8; room = ac.createGain(); room.gain.value = 0; n.connect(f); f.connect(room); room.connect(out); n.start(); } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, at = 0, len = .16, vol = .16, kind = "triangle", to) => { if (!ready()) return; const q = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + at; q.type = kind; q.frequency.setValueAtTime(hz, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(v); v.connect(out); q.start(t); q.stop(t + len + .02); };
    const puff = (hz, len, vol, kind = "lowpass", at = 0) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime + at; n.buffer = noise; f.type = kind; f.frequency.value = hz; v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random()); n.stop(t + len); };
    const midi = (n) => 440 * Math.pow(2, (n - 69) / 12), clink = (n = 0) => { const f = 1500 * Math.pow(2, Math.min(n, 12) / 12); note(f, 0, .16, .09, "sine"); note(f * 2.41, 0, .09, .05, "sine"); note(190, 0, .07, .12, "triangle", 110); };
    const smash = () => { puff(2600, .28, .28, "highpass"); [2100, 3170, 2630, 3900].forEach((f, i) => note(f, i * .035, .12, .06, "triangle")); puff(500, .2, .3); }, hooray = () => { puff(900, .9, .13, "bandpass"); [523, 659, 784].forEach((f, i) => note(f, i * .08, .25, .12)); };
    // The band: only ever a moment ahead, so nothing piles up while the sound is off or held back
    const band = () => {
      if (!ac) return; const on = ready() && (mode === "run" || mode === "count"); room.gain.setTargetAtTime(on ? .02 + cheer * .03 : 0, ac.currentTime, .1); if (!on) { beatAt = 0; return; }
      const now = ac.currentTime, len = .25 - Math.min(.05, s.R.r * .006); if (beatAt < now) beatAt = now + .03;
      while (beatAt < now + .12) { const i = beatN % MEL.length, d = beatAt - now, c = BASS[Math.floor(i / 4)], m = MEL[i]; if (i % 4 === 0) note(midi(c[0] - 12), d, .2, .13); else if (i % 4 === 2) { note(midi(c[1]), d, .1, .035, "square"); note(midi(c[1] + 3), d, .1, .025, "square"); } if (m && m[0]) { note(midi(m[0]), d, len * m[1] * .9, .035, "sawtooth"); note(midi(m[0]) * 1.006, d, len * m[1] * .9, .02, "square"); } beatN++; beatAt += len; }
    };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    // ----- What happens in the hut -----
    const say = (text, cls = "") => { flash.textContent = text; flash.className = "shout " + cls; void flash.offsetWidth; flash.classList.add("on"); };
    const word = (text, x, y, c, size) => { words.push({ text, x: clamp(x, -V.half() + .7, V.half() - .7), y, c, size, life: .9 }); };
    const bit = (n, x, y, cols, sp, up, sq) => { for (let i = 0; i < n && bits.length < 160; i++) bits.push({ x: x + (Math.random() - .5) * .3, y, vx: (Math.random() - .5) * sp, vy: -Math.random() * up, r: .02 + Math.random() * .045, c: cols[i % cols.length], life: .5 + Math.random() * .6, a: Math.random() * 6, sq, g: sq ? 3 : 9 }); };
    const fall = (m, wait = 0) => flying.push({ x: m.x, y: -m.h, vx: m.dir * (.9 + Math.random() * .7), vy: -1.1, a: 0, va: m.dir * 6, c: m.c, cream: true, life: 3, wait, smash: true });
    const event = (what, m) => {
      if (what === "catch") { clink(s.tower.length); fv += 1.2 * (m.d > 0 ? 1 : -1); const y = -TRAY - s.tower.length * MUG - .55; if (m.good) { word("Perfect! +" + PTS.perfect, m.d, y, "#ffd35c"); note(1568, .06, .25, .09, "sine"); note(2093, .12, .3, .07, "sine"); bit(calm ? 0 : 10, m.d, y + .4, ["#ffd35c", "#fff"], 3, 2, true); } }
      if (what === "spill" || what === "miss") { fall(m); say(what === "miss" ? "Missed it!" : "Whoops!", "bad"); note(420, 0, .35, .13, "triangle", 130); buzz(60); }
      if (what === "bump") { if (m.k === "dog") { note(330, 0, .09, .16, "sawtooth", 210); note(350, .16, .1, .16, "sawtooth", 200); } else if (m.k === "gust") puff(1100, 1.1, .16, "bandpass"); else puff(260, .16, .4); if (m.k !== "gust") fv += m.dir * 5; }
      if (what === "table") { say(s.tower.length ? "Table " + (s.R.r + 1) + "!" : "Nothing left…"); }
      if (what === "serve") { const n = s.tower.length; flying.push({ x: s.p, y: -TRAY - n * MUG, tx: 1.02 + (s.out % 5) * .23, ty: -.92, t: 0, sx: s.p, sy: -TRAY - n * MUG, a: 0, c: m.c, cream: true, life: 2.4, fly: true }); note(SCALE[Math.min(9, s.out)], 0, .2, .13); word("+" + PTS.drink, 1.2, -2.1 - (s.out % 3) * .25, "#fff", 26); }
      if (what === "full") { cheer = 1; hooray(); word("Full tray! +" + PTS.full, 0, -3.3, "#ffd35c", 38); if (!calm) bit(50, .8, -2.4, ["#e5383b", "#ffd35c", "#1f86d6", "#5df2b0", "#ff8fb1"], 6, 4.5, true); }
      if (what === "round") { want = clamp(s.p, -REACH, REACH); const past = o.others ? o.others().find((q) => q.t < s.score) : null, new1 = past && past.t >= told; told = s.score; say(new1 ? "Past " + past.nick + "!" : s.R.n + " drinks to go"); }
      if (what === "over") { mode = "end"; ended = 0; say("Shift over!", "bad"); s.tower.forEach((q, i) => { const k = Math.sign(s.x - s.p) || 1; fall({ c: q.c, x: s.p + (s.x - s.p) * reach(s.tower.length) * (i + 1) / s.tower.length, h: TRAY + i * MUG, dir: k * (.4 + i * .16) }, .25 + (s.tower.length - i) * .05); }); s.tower = []; [392, 330, 262].forEach((f, i) => note(f, .35 + i * .2, .3, .13)); buzz([60, 50, 120]); }
    };
    const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
    const paint = () => {
      V.draw({ s, t: T, walk, still: !!s.serve || mode === "card" || s.over, flex, bits, flying, words, calm, sad: s.over, cheer });
      if (clock.textContent !== String(s.score)) clock.textContent = s.score; const left = LIVES - s.broken; if (sent !== left) { sent = left; lives.innerHTML = [0, 1, 2].map((i) => `<i class="${i < left ? "" : "x"}">${IC.cup}</i>`).join(""); lives.setAttribute("aria-label", left + (left === 1 ? " spare mug" : " spare mugs") + " left"); }
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      // A phone that can't keep up gets a slightly less sharp picture instead of a jerky one
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; V.size(el.clientWidth, el.clientHeight, dpr); } }
      if (mode === "count") { count -= dt; const n = Math.ceil(count / .7); if (n > 0 && n !== lastN) { lastN = n; say(String(n), "big"); note(440, 0, .18, .16, "sine"); } if (count <= 0) { mode = "run"; say(s.t ? "Go!" : s.R.n + " drinks to go"); note(880, 0, .4, .18, "sine"); acc = 0; } }
      if (mode === "run") {
        const k = keys.r - keys.l; kv += (k * 2.3 - kv) * (1 - Math.exp(-14 * dt)); if (k || Math.abs(kv) > .01) want = clamp(want + kv * dt, -REACH, REACH);
        acc += dt; while (acc >= DT && mode === "run") { acc -= DT; step(s, want, event); if (!s.serve) walk += DT * s.R.v * 4.6; }
        for (const b of s.R.bumps) if (b.k === "gust" && s.t > b.t - .1 && s.t < b.t + 1 && !s.serve && bits.length < 90 && Math.random() < (calm ? .15 : .8)) bits.push({ x: -b.dir * (V.half() + .1), y: -1.2 - Math.random() * 4, vx: b.dir * (4 + Math.random() * 3), vy: .3, r: .02 + Math.random() * .035, c: "#fff", life: 1.1, a: 0, g: .4 });
      }
      if (mode === "end") ended += dt; cheer = Math.max(0, cheer - dt * .6);
      fv += (-160 * flex - 7 * fv) * dt; flex = clamp(flex + fv * dt * (calm ? .3 : 1), -.3, .3);      // the tower's own shiver, for looks only
      for (const b of bits) { b.life -= dt; b.x += b.vx * dt; b.vy += b.g * dt; b.y += b.vy * dt; b.a += dt * 6; if (b.y > .1) { b.y = .1; b.vy = 0; b.vx *= .8; } } bits = bits.filter((b) => b.life > 0);
      for (const q of words) { q.life -= dt; q.y -= dt * .5; } words = words.filter((q) => q.life > 0);
      for (const f of flying) {
        if (f.wait > 0) { f.wait -= dt; continue; } f.life -= dt;
        if (f.fly) { f.t = Math.min(1, f.t + dt * 2.6); f.x = f.sx + (f.tx - f.sx) * f.t; f.y = f.sy + (f.ty - f.sy) * f.t - Math.sin(f.t * Math.PI) * .8; if (s.serve === 0) f.life = Math.min(f.life, 0); }
        else { f.vy += 9.8 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt * (calm ? .3 : 1); if (f.y > .05) { f.life = 0; smash(); bit(12, f.x, 0, [CUPS[f.c][0], CUPS[f.c][1]], 4.5, 3.4, true); bit(14, f.x, 0, ["#6b3c26", "#8a5230", "#fffaf0"], 3.4, 2.6); } }
      } flying = flying.filter((f) => f.life > 0);
      band(); paint();
      if (mode === "end" && ended > 1.9) finish();
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; band(); };
    const reset = () => { askGoal(); s = fresh(day); bits = []; flying = []; words = []; T = walk = flex = fv = cheer = want = kv = beatN = 0; keys = { l: 0, r: 0 }; sent = ""; told = 0; };
    const start = () => { if (o.may && !o.may()) return; wake(); reset(); veil.hidden = true; const h = $(".hint"); h.style.opacity = 1; mode = "count"; count = 2.1; lastN = 0; el.focus({ preventScroll: true }); go(); clearTimeout(hintT); hintT = setTimeout(() => (h.style.opacity = 0), 7000); };
    const card = (inner) => { box.innerHTML = inner; veil.hidden = false; veil.scrollTop = 0; const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); };
    const on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const intro = () => { mode = "card"; reset(); s.tower = [0, 1, 2, 3].map((c) => ({ c, o: 0, at: -9 })); s.x = .12; paint();
      card(`<img src="stan.svg" alt=""><h2>Après Stacker</h2><p>Catch the hot chocolates and carry them to the table. If the tower leans, move the tray the same way to get back under it.</p><p>Slide your thumb left and right. On a computer, use the arrow keys. Three broken mugs and the shift is over.</p><dl>${goalRow()}${best != null ? `<div><dt>Your best today</dt><dd>${best} points</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>`); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run" && mode !== "count") return; mode = "pause"; halt(); keys = { l: 0, r: 0 }; kv = 0; pid = null; card(`<img src="stan.svg" alt=""><h2>Paused</h2><p>Stan has put the tray down for a moment.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); veil.hidden = true; mode = "count"; count = 2.1; lastN = 0; el.focus({ preventScroll: true }); go(); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); const n = s.score, st = starsFor(n, goal ? goal.t : TARGET), old = best, isBest = old == null || n > old; if (isBest) best = n;
      // The page answers { title, beat: [words, score], note } for the top of the card, `later` = a promise of a newer one, `button` + `press` = saving, which answers the same with `saved`
      const after = (o.onFinish && o.onFinish({ score: n, drinks: s.drinks, tables: s.tables, perfect: s.perfect, stars: st, best: isBest })) || {};
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"><span></span><b></b></p><div class="time">${n}<small>points</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl>${!isBest ? `<div><dt>Your best today</dt><dd>${old}</dd></div>` : ""}<div><dt>Drinks delivered</dt><dd>${s.drinks}</dd></div><div><dt>Perfect catches</dt><dd>${s.perfect}</dd></div>${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Play again">${o.again ? o.again("Play again") : "Play again"}</button>${after.button ? '<button class="sav" type="button"></button>' : ""}<div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const ttl = box.querySelector(".ttl"), beat = box.querySelector(".beat"), line = box.querySelector(".rank"), sav = box.querySelector(".sav"); let news = 0;
      const tell = (r) => { if (r.goal && box.querySelector("dl")) { const q = box.querySelector(".goal"); if (q) q.outerHTML = r.goal; else box.querySelector("dl").insertAdjacentHTML("beforeend", r.goal); } ttl.textContent = r.title || (st > 1 ? "Good shift!" : "Shift over!"); beat.firstChild.textContent = r.beat ? r.beat[0] : ""; beat.lastChild.textContent = r.beat && r.beat[1] ? r.beat[1] : ""; beat.hidden = !r.beat; line.textContent = r.note || ""; line.hidden = !r.note; };
      tell(after); if (after.later) after.later.then((r) => { if (r && !news) tell(r); });
      if (sav) { sav.textContent = after.button; sav.addEventListener("click", async () => { sav.disabled = true; const r = await after.press(); news = 1; tell(r); if (r.saved) sav.remove(); else sav.disabled = false; }); } on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults)); };

    // ----- Fingers and keys: the tray moves as far as the thumb does, from wherever the thumb is put down -----
    let pid = null, px = 0;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); if (pid != null) return; pid = e.pointerId; px = e.clientX; try { cv.setPointerCapture(pid); } catch (_) {} });
    cv.addEventListener("pointermove", (e) => { if (e.pointerId !== pid) return; if (mode === "run") want = clamp(want + (e.clientX - px) / V.px() * 1.15, -REACH, REACH); px = e.clientX; }); for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, (e) => { if (e.pointerId === pid) pid = null; });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)");      // the SOS or nickname box is on top
    const key = (e, down) => { if (covered()) return; const k = e.key.toLowerCase(); if (k === "arrowleft" || k === "a") { keys.l = down; if (mode !== "card") e.preventDefault(); } else if (k === "arrowright" || k === "d") { keys.r = down; if (mode !== "card") e.preventDefault(); } else if (!down || e.repeat) return; else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (mode === "run" || mode === "count") pause(); else if (k === "escape" && mode === "card") done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const kd = (e) => key(e, 1), ku = (e) => key(e, 0), onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause();
    const onSize = () => { V.size(el.clientWidth, el.clientHeight, dpr); if (!raf) paint(); };
    const shut = () => { live = null; halt(); clearTimeout(hintT); removeEventListener("popstate", onPop); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("game-on"); el.remove(); };
    // The phone's Back button and Android's swipe from the edge do nothing during play (only the pause button pauses), and close the game when a card is showing
    let gone = false; const onPop = () => { if (veil.hidden) { history.pushState({ stacker: 1 }, ""); } else { gone = true; done(); } };
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); };
    const done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ stacker: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode !== "card" && mode !== "pause") el.focus({ preventScroll: true }); });
    live = shut; reset(); V.size(el.clientWidth, el.clientHeight, dpr); paintSnd(); intro();
    if (o.debug) o.debug({ get s() { return s; }, get mode() { return mode; }, get want() { return want; }, set want(v) { want = v; }, px: () => V.px(), auto: () => autopilot(s), get dpr() { return dpr; }, get audio() { return ac && ac.state; } });
  };
  window.Stacker = { play, poster, starsFor, TARGET, _sim: { round, fresh, step, autopilot, top, pace, DT } };
})();
if (window.StanGames) StanGames.add({
  id: "stacker", name: "Stacker", emoji: "☕", engine: () => window.Stacker, card: "Today's après shift",
  desc: "Catch hot chocolates on a wobbly tray and carry them to the tables. Three broken mugs and it's over.",
  about: "Carry the hot chocolates to the tables without spilling. The same for everyone today, new tomorrow.",
  picture: "Stan carrying a tower of hot chocolates through a mountain hut", unit: "pts", rule: "The highest score wins, not the most drinks: perfect catches and full tables add points.", goes: "Shifts today", first: "First shift today!", top: "highest scores",
  target: () => Stacker.TARGET, result: (r) => (r.score ? { v: Math.min(20000, r.score), x: Math.min(2000, r.drinks) } : null), sub: (n, plural) => plural(n, "drink") + " delivered"
});
