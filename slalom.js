// Stan's Slalom. Everything is drawn and sounded here in code: nothing to download, so it works with no signal.
// Slalom.play({ day, best, sound, onFinish, onSos, onResults, onClose }) opens it. Slalom.par(day) is the target time, Slalom.poster(canvas, day) a still picture.
// Everyone gets the same course on the same day: it is worked out from the date alone.
(() => {
  "use strict";
  // Changing the course, the skiing or the penalty changes everyone's times: also change SLALOM in worker/stan-results.js, and expect old and new app copies to differ for a day.
  const LEN = 640, GATES = 30, HALF = 2.3, MISS = 2, EDGE = 11, D = 6, DT = 1 / 120, FAR = 125;
  const RED = "#e5383b", BLUE = "#1769d6", clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
  const rng = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- The day's course ----------
  const course = (day) => {
    const r = rng("stan-slalom-" + day), gaps = [], gates = [], trees = [], men = [], fans = [];
    for (let i = 0; i < GATES; i++) gaps.push(.85 + r() * .3);
    const k = (LEN - 34 - 30) / gaps.slice(1).reduce((a, b) => a + b, 0); let z = 34, side = r() < .5 ? -1 : 1;
    for (let i = 0; i < GATES; i++) {
      if (i) z += gaps[i] * k;
      const ease = Math.min(1, .45 + i / 14);                                   // the first gates are gentle
      gates.push({ z, x: side * (1.6 + r() * 3.6) * ease, col: i % 2 ? BLUE : RED }); if (r() > .14) side = -side;      // now and again two gates on the same side
    }
    for (let q = -12; q < LEN + 130; q += 3.1) for (const s of [-1, 1]) { if (r() < .86) trees.push({ x: s * (13 + r() * 3), z: q + r() * 2, h: 4.2 + r() * 2.6, v: r() < .5 ? 0 : 1 }); if (r() < .6) trees.push({ x: s * (17 + r() * 9), z: q + r() * 2, h: 5 + r() * 3, v: r() < .5 ? 0 : 1 }); }
    for (let i = 5; i < GATES - 1; i += 3 + Math.floor(r() * 2)) { const a = gates[i], b = gates[i + 1], m = (a.x + b.x) / 2; men.push({ z: (a.z + b.z) / 2, x: m > 0 ? m - 4.6 - r() * 2 : m + 4.6 + r() * 2 }); }
    for (let i = 0; i < 22; i++) fans.push({ x: (i % 2 ? 1 : -1) * (8.2 + r() * 2.6), z: LEN - 16 + r() * 22, c: ["#ff5a4f", "#ffd35c", "#5ee7ff", "#ff8fb1", "#5df2b0", "#b9a2ff"][Math.floor(r() * 6)], p: r() * TAU });
    return { gates, trees, men, fans };
  };

  // ---------- Skiing: fixed small steps, so it is the same on a slow and a fast phone ----------
  const racer = () => ({ x: 0, z: 0, v: 9, a: 0, t: 0, gate: 0, clean: 0, missed: 0, run: 0, bestRun: 0, down: 0, safe: 0, done: false });
  const ski = (s, want, c, ev) => {
    if (!s.done) s.t += DT;
    if (s.down > 0) { s.down -= DT; s.v = Math.max(2.5, s.v - 14 * DT); s.a += (0 - s.a) * .05; s.x -= Math.sign(s.x) * 2.6 * DT; s.z += s.v * .5 * DT; if (s.down <= 0) { s.safe = 1.2; s.v = 5; } }
    else {
      const was = s.a; s.a += (want - s.a) * (1 - Math.exp(-7.5 * DT)); s.safe = Math.max(0, s.safe - DT);
      const push = 5.2 * (1 + .022 * Math.min(10, s.run)), deep = Math.max(0, Math.abs(s.x) - EDGE);
      s.v += (push * Math.cos(s.a) - .0172 * s.v * s.v - Math.abs(s.a - was) / DT * .05 * s.v - deep * 3.2 * Math.min(1, s.v / 6) - (s.done ? s.v * 1.3 : 0)) * DT; s.v = Math.max(s.done ? .3 : 3, s.v);
      s.x += s.v * Math.sin(s.a) * DT; s.z += s.v * Math.cos(s.a) * DT;
      if (!s.safe && !s.done) {
        if (Math.abs(s.x) > 12) for (const t of c.trees) if (Math.abs(t.z - s.z) < .7 && Math.abs(t.x - s.x) < .75) { s.down = 1.1; s.run = 0; if (ev) ev("crash"); break; }
        for (const m of c.men) if (m.hit !== s && Math.abs(m.z - s.z) < .7 && Math.abs(m.x - s.x) < .95) { m.hit = s; s.v *= .35; s.run = 0; if (ev) ev("man", m); }
      }
    }
    s.x = clamp(s.x, -16, 16);
    const g = c.gates[s.gate];
    if (g && s.z >= g.z) {
      const off = s.x - g.x;
      if (Math.abs(off) <= HALF + .25) { s.clean++; s.run++; s.bestRun = Math.max(s.bestRun, s.run); if (ev) ev("clean", g, Math.abs(off) > HALF - .4 ? Math.sign(off) : 0); }
      else { s.missed++; s.run = 0; if (ev) ev("miss", g); }
      s.gate++;
    }
    if (!s.done && s.z >= LEN) { s.done = true; s.t -= (s.z - LEN) / (s.v * Math.max(.2, Math.cos(s.a))); if (ev) ev("finish"); }
  };
  // The target time: the same skiing with a tidy, unhurried line through every gate
  const pars = {};
  const autopilot = (s, c) => { const g = c.gates[s.gate], n = c.gates[s.gate + 1]; if (!g) return 0; const tx = g.x + clamp(((n ? n.x : 0) - g.x) * .15, -.7, .7); return clamp(Math.atan2(tx - s.x, Math.max(2.5, g.z - s.z)) * 1.25, -1, 1); };
  const par = (day) => { if (pars[day]) return pars[day]; const c = course(day), s = racer(); while (!s.done && s.t < 200) ski(s, autopilot(s, c), c); return (pars[day] = Math.round((s.t + s.missed * MISS + 2.5) * 100) / 100); };
  const starsFor = (t, day, p = par(day)) => { return t <= p ? 3 : t <= p + 5 ? 2 : 1; };
  const fmt = (t) => t.toFixed(2);

  // ---------- Pictures ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  let TREES = null;
  const treeSprites = () => TREES || (TREES = [0, 1].map((v) => {
    const c = canvas(150, 220), g = c.getContext("2d"), dark = v ? "#1c5a55" : "#17504f", lit = v ? "#2b7a6d" : "#266d63";
    g.fillStyle = "rgba(40,90,140,.22)"; g.beginPath(); g.ellipse(58, 208, 56, 9, 0, 0, TAU); g.fill();
    g.fillStyle = "#5b4636"; g.fillRect(69, 180, 13, 30);
    [[64, 188, 78], [52, 143, 74], [38, 99, 66], [25, 58, 54]].forEach(([w, y, h], i) => {
      const sag = (x0, x1, yy) => { g.quadraticCurveTo((x0 + x1) / 2, yy + 9, x1, yy); };
      g.fillStyle = dark; g.beginPath(); g.moveTo(75, y - h); g.quadraticCurveTo(75 + w * .35, y - h * .3, 75 + w, y); sag(75 + w, 75 - w, y); g.quadraticCurveTo(75 - w * .35, y - h * .3, 75, y - h); g.fill();
      g.fillStyle = lit; g.beginPath(); g.moveTo(75, y - h); g.quadraticCurveTo(75 + w * .35, y - h * .3, 75 + w, y); g.quadraticCurveTo(75 + w * .5, y + 7, 77, y + 4); g.quadraticCurveTo(88, y - h * .4, 75, y - h); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(75, y - h); g.quadraticCurveTo(75 + w * .35, y - h * .3, 75 + w, y); g.quadraticCurveTo(75 + w * .62, y - 9, 75 + w * .48, y - 15); g.quadraticCurveTo(75 + w * .3, y - 12, 75 + w * .2, y - h * .42); g.quadraticCurveTo(75 - w * .02, y - h * .36, 75 - w * .2, y - h * .42); g.quadraticCurveTo(72, y - h * .7, 75, y - h); g.fill();
    });
    return c;
  }));
  // Stan from behind, in metres, feet at 0,0. a = which way he points
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const drawStan = (g, a, tuck, pole) => {
    const lean = a * .42; g.lineCap = "round"; g.lineJoin = "round";
    for (const s of [-1, 1]) {      // skis
      g.save(); g.translate(s * .21, 0); g.transform(1, 0, Math.tan(clamp(a, -1, 1)) * .75, 1, 0, 0); g.fillStyle = "#0b2a45"; g.beginPath(); g.moveTo(-.085, .28); g.lineTo(.085, .28); g.lineTo(.075, -.42); g.quadraticCurveTo(0, -.6, -.075, -.42); g.closePath(); g.fill(); g.fillStyle = "#5ee7ff"; g.fillRect(-.045, -.1, .09, .3); g.restore();
    }
    g.save(); g.rotate(lean); const dip = tuck * .16;
    g.strokeStyle = "#1e293b"; g.lineWidth = .27; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * .2, -.12); g.quadraticCurveTo(s * .3, -.42 + dip, s * .15, -.78 + dip); g.stroke(); }      // legs
    g.fillStyle = "#e8eef4"; for (const s of [-1, 1]) { rr(g, s * .2 - .14, -.2, .28, .2, .06); g.fill(); }      // boots
    for (const s of [-1, 1]) {      // arms and poles
      const hx = s * (.66 + pole * .06), hy = -.86 + dip - s * a * .12; g.strokeStyle = "#94a3b8"; g.lineWidth = .045; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + s * .2, -.04 + pole * -.1); g.stroke();
      g.strokeStyle = s > 0 ? "#0e7490" : "#0c6078"; g.lineWidth = .23; g.beginPath(); g.moveTo(s * .28, -1.36 + dip); g.quadraticCurveTo(s * .66, -1.24 + dip, hx, hy - .03); g.stroke();
      g.fillStyle = "#1e293b"; g.beginPath(); g.arc(hx, hy, .125, 0, TAU); g.fill();
    }
    g.fillStyle = "#0e7490"; g.beginPath(); g.moveTo(-.35, -.7 + dip); g.quadraticCurveTo(-.47, -1.2 + dip, -.36, -1.46 + dip); g.quadraticCurveTo(0, -1.62 + dip, .36, -1.46 + dip); g.quadraticCurveTo(.47, -1.2 + dip, .35, -.7 + dip); g.quadraticCurveTo(0, -.62 + dip, -.35, -.7 + dip); g.fill();      // jacket
    g.fillStyle = "#164e63"; g.beginPath(); g.moveTo(-.35, -.7 + dip); g.quadraticCurveTo(-.47, -1.2 + dip, -.36, -1.46 + dip); g.quadraticCurveTo(-.3, -1.5 + dip, -.24, -1.52 + dip); g.quadraticCurveTo(-.32, -1.1 + dip, -.2, -.67 + dip); g.closePath(); g.fill();
    g.save(); g.scale(.01, .01); g.fillStyle = "#5ee7ff"; g.font = "900 46px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("67", 3, -92 + dip * 100); g.restore();
    const hy = -1.76 + dip, look = clamp(a * .7, -.6, .6);      // head: his hat, STAN headband and green goggles
    g.fillStyle = "#f1c2a5"; g.beginPath(); g.ellipse(look * .06, hy + .1, .25, .25, 0, 0, TAU); g.fill();
    if (Math.abs(look) > .12) { const s = Math.sign(look); g.fillStyle = "#6b7280"; g.beginPath(); g.ellipse(s * .19, hy + .24, .09, .1, 0, 0, TAU); g.fill(); g.fillStyle = "#22c55e"; g.strokeStyle = "#0f172a"; g.lineWidth = .035; rr(g, s > 0 ? .13 : -.35, hy + .02, .22, .19, .07); g.fill(); g.stroke(); }
    g.fillStyle = "#1e293b"; g.strokeStyle = "#38bdf8"; g.lineWidth = .035; g.beginPath(); g.moveTo(-.3, hy + .02); g.bezierCurveTo(-.33, hy - .4, .33, hy - .4, .3, hy + .02); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#22c55e"; g.fillRect(-.265, hy + .1, .53, .07);
    g.fillStyle = "#0f172a"; rr(g, -.31, hy - .08, .62, .19, .05); g.fill();
    g.save(); g.scale(.01, .01); g.fillStyle = "#fff"; g.font = "900 16px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("STAN", look * 4, hy * 100 + 7); g.restore();
    g.restore();
  };

  // The view: everything is placed by metres across (x), down the hill (z) and up (h)
  const view = (cv) => {
    const g = cv.getContext("2d"); let W = 0, H = 0, f = 1, hor = 0, camH = 1, back = null, ghostPic = null, dpr = 1, cx = 0, cz = 0;
    const size = (w, h, d) => {
      W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); hor = H * .27; f = .66 * Math.min(W, H * .66); camH = (H * .7 - hor) * D / f;
      // Sky and mountains never change, so they are painted once
      const bw = W * 1.5; back = canvas(bw * d, (hor + 40) * d); const b = back.getContext("2d"); b.scale(d, d);
      const sky = b.createLinearGradient(0, 0, 0, hor); sky.addColorStop(0, "#1f86d6"); sky.addColorStop(1, "#bfe6fb"); b.fillStyle = sky; b.fillRect(0, 0, bw, hor + 40);
      const sun = b.createRadialGradient(bw * .68, hor * .42, 0, bw * .68, hor * .42, hor * .7); sun.addColorStop(0, "rgba(255,246,205,1)"); sun.addColorStop(.16, "rgba(255,240,190,.9)"); sun.addColorStop(.2, "rgba(255,240,200,.35)"); sun.addColorStop(1, "rgba(255,240,200,0)"); b.fillStyle = sun; b.fillRect(0, 0, bw, hor + 40);
      const r = rng("peaks"), range = (n, top, base, body, lit, snow) => { for (let i = 0; i <= n; i++) { const x = bw * (i + (r() - .5) * .5) / n, h = (base - top) * (.55 + r() * .45), w = h * (.95 + r() * .4), y = base - h, k = (r() - .5) * w * .2;
        b.fillStyle = body; b.beginPath(); b.moveTo(x - w, base); b.lineTo(x - w * .42, y + h * .5); b.lineTo(x - w * .3, y + h * .42); b.lineTo(x, y); b.lineTo(x + w * .36, y + h * .38); b.lineTo(x + w * .5, y + h * .45); b.lineTo(x + w, base); b.fill();
        b.fillStyle = lit; b.beginPath(); b.moveTo(x, y); b.lineTo(x + w * .36, y + h * .38); b.lineTo(x + w * .5, y + h * .45); b.lineTo(x + w, base); b.lineTo(x + k + w * .1, base); b.lineTo(x + k, y + h * .55); b.closePath(); b.fill();
        b.fillStyle = snow; b.beginPath(); b.moveTo(x, y); b.lineTo(x + w * .3, y + h * .32); b.lineTo(x + w * .15, y + h * .27); b.lineTo(x + w * .06, y + h * .42); b.lineTo(x - w * .05, y + h * .28); b.lineTo(x - w * .14, y + h * .36); b.lineTo(x - w * .22, y + h * .31); b.closePath(); b.fill(); } };
      range(7, hor * .34, hor + 4, "#8fbde0", "#b4d6ee", "#f2faff"); range(5, hor * .52, hor + 8, "#5f97c4", "#8bbadd", "#ffffff");
      b.fillStyle = "#3f7d92"; for (let x = -4; x < bw; x += 5) { const h = 7 + r() * 9; b.beginPath(); b.moveTo(x - 5, hor + 6); b.lineTo(x, hor - h + 4); b.lineTo(x + 5, hor + 6); b.fill(); }
      ghostPic = canvas(120, 120); const q = ghostPic.getContext("2d"); q.translate(60, 112); q.scale(50, 50); drawStan(q, 0, 0, 0);
    };
    const P = (x, z, h = 0) => { const s = f / Math.max(.4, z - cz); return [W / 2 + (x - cx) * s, hor + (camH - h) * s, s]; };
    const quad = (x1, z1, x2, z2) => { const a = P(x1, z1), b = P(x2, z1), c = P(x2, z2), d = P(x1, z2); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.fill(); };
    const pole = (x, z, side, gt, fade) => {
      const [sx, sy, s] = P(x, z); if (sx < -60 || sx > W + 60) return; g.save(); g.translate(sx, sy); g.scale(s, s); g.globalAlpha = fade;
      g.fillStyle = "rgba(40,90,140,.25)"; g.beginPath(); g.ellipse(-.45, .02, .5, .06, 0, 0, TAU); g.fill();
      if (gt.hit === side) g.rotate(side * Math.min(1.2, gt.tilt)); g.fillStyle = gt.col; g.fillRect(-.055, -2, .11, 2); g.fillStyle = "#fff"; g.fillRect(-.055, -.55, .11, .16); g.fillRect(-.055, -.22, .11, .1);
      g.fillStyle = gt.state === "clean" ? "#16a34a" : gt.state === "miss" ? "#94a3b8" : gt.col; g.beginPath(); g.moveTo(0, -2); g.lineTo(side * .95, -1.9); g.lineTo(side * .78, -1.58); g.lineTo(side * .95, -1.26); g.lineTo(0, -1.16); g.fill(); g.fillStyle = "rgba(255,255,255,.3)"; g.fillRect(side > 0 ? 0 : -.8, -1.92, .8, .16);
      g.restore();
    };
    const snowman = (m, fade) => { const [sx, sy, s] = P(m.x, m.z); g.save(); g.translate(sx, sy); g.scale(s, s); g.globalAlpha = fade; g.fillStyle = "rgba(40,90,140,.25)"; g.beginPath(); g.ellipse(-.4, 0, .7, .1, 0, 0, TAU); g.fill();
      if (m.gone) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(0, -.08, .75, .22, 0, 0, TAU); g.fill(); g.restore(); return; }
      for (const [y, r] of [[-.42, .5], [-1.08, .36], [-1.58, .26]]) { g.fillStyle = "#bcd9ee"; g.beginPath(); g.arc(0, y, r, 0, TAU); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(r * .12, y - r * .08, r * .87, 0, TAU); g.fill(); }
      g.strokeStyle = "#5b4636"; g.lineWidth = .05; g.beginPath(); g.moveTo(-.3, -1.15); g.lineTo(-.8, -1.45); g.moveTo(.3, -1.15); g.lineTo(.8, -1.5); g.stroke(); g.fillStyle = "#ff8f1f"; g.beginPath(); g.moveTo(0, -1.62); g.lineTo(.26, -1.54); g.lineTo(0, -1.5); g.fill(); g.fillStyle = "#0f172a"; for (const x of [-.1, .1]) { g.beginPath(); g.arc(x, -1.68, .035, 0, TAU); g.fill(); } g.fillStyle = "#ff5a4f"; rr(g, -.27, -1.4, .54, .12, .05); g.fill(); g.fillRect(.1, -1.35, .12, .36); g.restore(); };
    const fan = (n, t) => { const [sx, sy, s] = P(n.x, n.z, Math.max(0, Math.sin(t * 9 + n.p)) * .22); g.save(); g.translate(sx, sy); g.scale(s, s); g.fillStyle = "#1e293b"; g.fillRect(-.17, -.75, .14, .75); g.fillRect(.03, -.75, .14, .75); g.strokeStyle = n.c; g.lineWidth = .16; g.lineCap = "round"; g.beginPath(); g.moveTo(-.2, -1.3); g.lineTo(-.45, -1.8); g.moveTo(.2, -1.3); g.lineTo(.45, -1.75); g.stroke(); g.fillStyle = n.c; rr(g, -.27, -1.42, .54, .75, .16); g.fill(); g.fillStyle = "#f1c2a5"; g.beginPath(); g.arc(0, -1.62, .2, 0, TAU); g.fill(); g.fillStyle = "#0b2a45"; g.beginPath(); g.arc(0, -1.68, .21, Math.PI, 0); g.fill(); g.restore(); };
    const arch = (z, text, col) => { const [sx, sy, s] = P(0, z); g.save(); g.translate(sx, sy); g.scale(s, s); g.fillStyle = "#0b2a45"; g.fillRect(-7.2, -4.6, .3, 4.6); g.fillRect(6.9, -4.6, .3, 4.6); g.fillStyle = col; g.fillRect(-7.2, -5.2, 14.4, 1.5); for (let i = 0; i < 36; i++) { g.fillStyle = i % 2 ? "#fff" : "#0b2a45"; g.fillRect(-7.2 + i * .4, -3.7, .4, .22); g.fillStyle = i % 2 ? "#0b2a45" : "#fff"; g.fillRect(-7.2 + i * .4, -3.48, .4, .22); } g.scale(.01, .01); g.fillStyle = "#fff"; g.font = "900 115px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText(text, 0, -404); g.restore(); };
    // w: { s racer, c course, ghost, trail, bits, t clock, calm, tuck }
    const draw = (w) => {
      const { s, c } = w; cx = w.cx; cz = s.z - D; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
      g.fillStyle = "#1f86d6"; g.fillRect(0, 0, W, H);
      if (!w.calm) { g.translate(W / 2, hor); g.rotate(-s.a * .045); g.translate(-W / 2, -hor); }
      g.drawImage(back, -W * .25 - cx * 3.2, 0, W * 1.5, hor + 40);
      const sn = g.createLinearGradient(0, hor, 0, H); sn.addColorStop(0, "#dcedf9"); sn.addColorStop(.25, "#f1f8fd"); sn.addColorStop(1, "#ffffff"); g.fillStyle = sn; g.fillRect(-60, hor + 4, W + 120, H);
      // Bands and flecks in the snow, which show how fast he is going
      const near = cz + 1.1; g.fillStyle = "rgba(96,158,208,.10)"; for (let z = Math.floor(near / 8) * 8; z < cz + 90; z += 8) quad(-EDGE, Math.max(near, z), EDGE, Math.max(near, z + 4));
      g.fillStyle = "rgba(80,140,195,.34)"; for (let i = Math.floor(near / 1.7), e = (cz + 48) / 1.7; i < e; i++) { const q = ((i * 7919) % 97) / 97, u = ((i * 104729) % 89) / 89, [sx, sy, k] = P((q - .5) * 26, i * 1.7 + u); g.fillRect(sx, sy, (.25 + u * .5) * k, Math.max(.7, .035 * k)); }
      g.fillStyle = "rgba(23,105,214,.55)"; for (let z = Math.floor(near / 5) * 5; z < cz + 95; z += 5) for (const x of [-EDGE, EDGE]) quad(x - .09, Math.max(near, z), x + .09, Math.max(near, z + 2.6));
      if (LEN < cz + FAR && LEN > near) { for (let i = 0; i < 22; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? "#0b2a45" : "#fff"; quad(-EDGE + i, LEN + j * .7, -EDGE + i + 1, LEN + (j + 1) * .7); } }
      const tr = w.trail; if (tr.length > 1) { g.strokeStyle = "rgba(70,130,185,.4)"; for (const o of [-.21, .21]) { g.beginPath(); let on = 0; for (const p of tr) { if (p[1] < near) continue; const [sx, sy] = P(p[0] + o, p[1]); if (on && !p[2]) g.lineTo(sx, sy); else g.moveTo(sx, sy); on = 1; } g.lineWidth = f / D * .11; g.stroke(); } }
      const nx = c.gates[s.gate]; if (nx && nx.z < cz + FAR) { g.fillStyle = nx.col; g.globalAlpha = .26; quad(nx.x - HALF, nx.z - .35, nx.x + HALF, nx.z + .35); g.globalAlpha = 1; }
      // Everything that stands up, far to near
      const L = [], see = (z) => z > cz + .9 && z < cz + FAR, fade = (z) => clamp((cz + FAR - z) / 28, 0, 1);
      for (const t of c.trees) if (see(t.z)) L.push([t.z, 0, t]); for (const q of c.gates) if (see(q.z)) L.push([q.z, 1, q]); for (const m of c.men) if (see(m.z)) L.push([m.z, 2, m]); for (const n of c.fans) if (see(n.z)) L.push([n.z, 3, n]);
      if (see(LEN)) L.push([LEN + .01, 4]); if (see(-1)) L.push([-1, 5]); L.push([s.z, 6]); if (w.ghost && see(w.ghost[0])) L.push([w.ghost[0], 7]); L.sort((a, b) => b[0] - a[0]);
      const T = treeSprites();
      for (const [z, k, o] of L) {
        g.globalAlpha = 1;
        if (k === 0) { const [sx, sy, q] = P(o.x, z), hh = o.h * q, ww = hh * 150 / 220; if (sx > -ww && sx < W + ww) { g.globalAlpha = fade(z); g.drawImage(T[o.v], sx - ww / 2, sy - hh * .955, ww, hh); } }
        else if (k === 1) { pole(o.x - HALF, z, -1, o, fade(z)); pole(o.x + HALF, z, 1, o, fade(z)); }
        else if (k === 2) snowman(o, fade(z)); else if (k === 3) fan(o, w.t); else if (k === 4) arch(LEN, "FINISH", "#e5383b"); else if (k === 5) arch(-1, "START", "#1769d6");
        else if (k === 7) { const [sx, sy, q] = P(w.ghost[1], z), m = 120 / 50 * q; g.globalAlpha = .32; g.drawImage(ghostPic, sx - m / 2, sy - m * 112 / 120, m, m); }
        else { const [sx, sy, q] = P(s.x, s.z); g.save(); g.translate(sx, sy); g.scale(q * 1.12, q * 1.12); g.fillStyle = "rgba(40,90,140,.3)"; g.beginPath(); g.ellipse(-.35, .06, .75, .14, 0, 0, TAU); g.fill();
          if (s.down > 0) { const u = 1 - s.down / 1.1; g.translate(0, -.9 - Math.sin(u * Math.PI) * .5); g.rotate(w.calm ? 1.4 : u * TAU); g.translate(0, .9); } else if (s.safe && Math.floor(s.safe * 10) % 2) g.globalAlpha = .55;
          drawStan(g, s.a, w.tuck, w.pole); g.restore(); }
      }
      for (const b of w.bits) { const [sx, sy, q] = P(b.x, b.z, b.h); if (b.z < near) continue; g.globalAlpha = clamp(b.life * 2.2, 0, 1) * (b.c ? 1 : .9); g.fillStyle = b.c || (b.r > .1 ? "#ffffff" : "#c4dff2"); if (b.c) g.fillRect(sx, sy, b.r * q, b.r * q * 1.7); else { g.beginPath(); g.arc(sx, sy, b.r * q, 0, TAU); g.fill(); } }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
    };
    return { g, size, draw, P: (x, z) => P(x, z), px: () => f / D, get W() { return W; }, get H() { return H; } };
  };
  const poster = (cv, day) => {      // a still from today's course
    const c = course(day), s = racer(), v = view(cv); while (s.gate < 6 || c.gates[s.gate].z - s.z > 9) ski(s, autopilot(s, c), c);
    c.gates.slice(0, s.gate).forEach((q) => (q.state = "clean")); s.a = Math.sign(c.gates[s.gate].x - s.x || 1) * .55; const bits = [], r = rng("bits"); for (let i = 0; i < 60; i++) bits.push({ x: s.x - Math.sign(s.a) * (r() * 1.5 - .1), z: s.z - .1 - r() * .8, h: r() * r() * .9, r: .04 + r() * .11, life: 1 });
    const R = cv.getBoundingClientRect(); v.size(R.width || 360, R.height || 260, Math.min(2, devicePixelRatio || 1)); v.draw({ s, c, trail: [], bits, t: 0, calm: false, tuck: .3, pole: 0, cx: s.x * .85 });
  };

  // ---------- The game ----------
  const CSS = `
  .sl { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #1f86d6; color: #0b2a45; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  html.sl-on .modal-backdrop { z-index: 120; } html.sl-on .snow-canvas { display: none; }      /* the nickname box opens over the game */
  .sl canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
  .sl button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .sl button:active { transform: scale(.97); }
  .sl :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; } .sl:focus { outline: none; }
  .sl .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(10px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 104px 1fr 104px; gap: 6px; align-items: start; pointer-events: none; }
  .sl .top > div { display: flex; gap: 8px; } .sl .top > div:last-child { justify-content: flex-end; }
  .sl .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(9,30,54,.86); color: #fff; padding: 0; display: grid; place-items: center; } .sl .top .sos { background: #d92d20; font-size: .86rem; } .sl .top svg { width: 24px; height: 24px; }
  .sl .top .clock { display: block; text-align: center; background: rgba(9,30,54,.86); color: #fff; border-radius: 16px; padding: 5px 4px 6px; min-width: 0; }
  .sl .clock b { display: block; font-size: 1.5rem; line-height: 1.05; font-weight: 900; font-variant-numeric: tabular-nums; } .sl .clock span { font-size: .82rem; font-weight: 800; white-space: nowrap; }
  .sl .shout { position: absolute; z-index: 2; left: 0; right: 0; top: 41%; text-align: center; font-weight: 900; font-size: 1.7rem; pointer-events: none; opacity: 0; color: #0b2a45; text-shadow: 0 0 8px #fff, 0 0 3px #fff, 0 2px 0 #fff; }
  .sl .shout.on { animation: slUp .8s ease-out; } .sl .shout.bad { color: #b42318; } .sl .shout.big { font-size: 5.5rem; top: 33%; color: #0b2a45; }
  @keyframes slUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 18% { opacity: 1; transform: none; } 65% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px); } }
  .sl .hint { position: absolute; z-index: 1; left: 0; right: 0; bottom: calc(22px + env(safe-area-inset-bottom, 0px)); text-align: center; font-weight: 900; color: #0868a3; pointer-events: none; transition: opacity .5s; opacity: 0; } .sl .hint svg { display: block; width: 150px; margin: 0 auto 4px; }
  .sl .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(84px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(6,28,54,.42); touch-action: pan-y; } .sl .veil[hidden] { display: none; }
  .sl .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(0,18,48,.4); }
  .sl .box img { width: 84px; height: 84px; border-radius: 24px; border: 3px solid #0878bd; display: block; margin: -40px auto 8px; background: #0b2239; }
  .sl h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; } .sl .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #33536b; }
  .sl .box .beat { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 6px; font-size: 1.15rem; font-weight: 900; color: #0868a3; overflow-wrap: anywhere; } .sl .beat b { font-variant-numeric: tabular-nums; white-space: nowrap; } .sl .box [hidden] { display: none; }
  .sl .time { font-size: 3.4rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .sl .time small { font-size: 1.2rem; letter-spacing: 0; margin-left: 4px; }
  .sl .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .sl .stars svg { width: 40px; height: 40px; fill: #d7e4ee; } .sl .stars .on { fill: #ffb81c; }
  .sl dl { margin: 12px 0 0; display: grid; gap: 6px; } .sl dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #eaf4fb; font-weight: 800; text-align: left; } .sl dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .sl .acts { display: grid; gap: 8px; margin-top: 14px; } .sl .acts button { min-height: 54px; border-radius: 18px; background: #e3eff8; color: #0b2a45; } .sl .acts .go { background: #0878bd; color: #fff; font-size: 1.12rem; } .sl .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-width: 350px) { .sl .clock span { font-size: .7rem; } }
  @media (max-height: 640px) { .sl .box img { display: none; } .sl .box { padding: 14px; } }
  @media (prefers-reduced-motion: reduce) { .sl .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.500 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.500 9l5.500 6M22 9l-5.500 6" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>', star: '<path d="M12 1.800l3.100 6.700 7.300.8-5.400 5 1.500 7.200L12 17.900l-6.500 3.600L7 14.300l-5.400-5 7.300-.8z"/>' };
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, target = () => (goal ? goal.t : par(day)); let best = o.best || null;      // best: { t, path } of today
    if (!document.getElementById("slCss")) { const s = document.createElement("style"); s.id = "slCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : "");      // the score to beat, asked again before every go
    const el = document.createElement("div"), was = document.activeElement; el.className = "sl"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Stan's Slalom");
    el.innerHTML = `<canvas aria-label="A ski slope with slalom gates"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="clock"><b>0.00</b><span></span></div><div><button class="snd" type="button"></button></div></div>
      <div class="shout" aria-live="off"></div><div class="hint"><svg viewBox="0 0 150 44"><path d="M22 22h106M34 10L20 22l14 12M116 10l14 12-14 12" fill="none" stroke="#0878bd" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="75" cy="22" r="15" fill="#0878bd"/></svg>Slide your thumb to steer</div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("sl-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), V = view(cv), clock = $(".clock b"), sub = $(".clock span"), flash = $(".shout"), veil = $(".veil"), box = $(".box");
    let c, s, mode = "card", raf = 0, last = 0, acc = 0, trail, bits, path, w, cx = 0, count = 0, ended = 0, thumb = null, keys = { l: 0, r: 0 }, tuck = 0, stick = 0, sent = "", slow = 0, dpr = Math.min(2, devicePixelRatio || 1), T = 0;

    // ----- Sound -----
    let ac = null, out, noise, hiss, hissG, hissF, sound = o.sound !== false;
    const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; hiss = ac.createBufferSource(); hiss.buffer = noise; hiss.loop = true; hissF = ac.createBiquadFilter(); hissF.type = "bandpass"; hissF.Q.value = .6; hissG = ac.createGain(); hissG.gain.value = 0; hiss.connect(hissF); hissF.connect(hissG); hissG.connect(out); hiss.start(); } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, at = 0, len = .16, vol = .16, type = "triangle", to) => { if (!ready()) return; const q = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + at; q.type = type; q.frequency.setValueAtTime(hz, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(v); v.connect(out); q.start(t); q.stop(t + len + .02); };
    const puff = (hz, len, vol) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime; n.buffer = noise; f.type = "lowpass"; f.frequency.value = hz; v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random()); n.stop(t + len); };
    const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760], bell = () => { for (let i = 0; i < 9; i++) { note(562, .15 + i * .13, .11, .05, "square"); note(845, .15 + i * .13, .11, .04, "square"); } };
    const wind = () => { if (!ac) return; const on = ready() && mode === "run", t = ac.currentTime; hissG.gain.setTargetAtTime(on ? clamp(s.v / 20, 0, 1) * .05 + Math.abs(s.a) * s.v * .006 : 0, t, .05); hissF.frequency.setTargetAtTime(500 + s.v * 50 + Math.abs(s.a) * 1700, t, .06); };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    // ----- What happens on the way down -----
    const say = (text, cls = "") => { flash.textContent = text; flash.className = "shout " + cls; void flash.offsetWidth; flash.classList.add("on"); };
    const spray = (n, x, z, up, spread, col) => { for (let i = 0; i < n && bits.length < 220; i++) bits.push({ x: x + (Math.random() - .5) * .3, z, h: .05, vx: (Math.random() - .5) * spread, vz: s.v * .75 + (Math.random() - .5) * 2, vh: Math.random() * up, r: .035 + Math.random() * .1, life: .35 + Math.random() * .4, c: col ? col[i % col.length] : null }); };
    const event = (what, g, hit) => {
      if (what === "clean") { g.state = "clean"; if (hit) { g.hit = hit; g.tilt = .05; note(210, 0, .08, .1, "square", 120); } note(SCALE[Math.min(9, s.run - 1)], 0, .2, .14); note(SCALE[Math.min(9, s.run - 1)] * 1.5, .05, .22, .07); if (s.run >= 5 && s.run % 5 === 0) say(s.run + " in a row!"); }
      if (what === "miss") { g.state = "miss"; say("Missed gate +" + MISS + " s", "bad"); note(240, 0, .3, .16, "sawtooth", 110); buzz(60); }
      if (what === "crash") { say("Timber!", "bad"); puff(500, .6, .5); note(300, 0, .5, .12, "triangle", 70); spray(60, s.x, s.z, 5, 7); buzz([60, 40, 90]); }
      if (what === "man") { g.gone = true; say("Sorry, snowman!", "bad"); puff(900, .4, .4); spray(50, g.x, g.z, 5, 6); buzz(50); }
      if (what === "finish") { path.push([s.z, s.x]); mode = "end"; ended = 0; bell(); [523, 659, 784, 1047].forEach((h, i) => note(h, i * .11, .3, .15)); if (!calm) for (let i = 0; i < 90; i++) bits.push({ x: s.x + (Math.random() - .5) * 9, z: s.z + 1 + Math.random() * 7, h: 3 + Math.random() * 4, vx: 0, vz: 1, vh: 1, r: .1, life: 2.2, slow: 1, c: ["#e5383b", "#ffd35c", "#1769d6", "#5df2b0", "#ff8fb1"][i % 5] }); }
    };
    const want = () => { if (mode === "end") return 0; const k = keys.r - keys.l; if (k) return k * .82; if (thumb == null) return 0; const at = V.P(s.x, s.z)[0]; return clamp((thumb - at) / V.px() * .3, -1, 1); };
    const ghostAt = () => { if (!best || !best.path || best.path.length < 2 || mode === "card") return null; const q = s.t * 10, i = Math.floor(q), a = best.path[i], b = best.path[i + 1]; return a && b ? [a[0] + (b[0] - a[0]) * (q - i), a[1] + (b[1] - a[1]) * (q - i)] : null; };
    const paint = () => {
      w = { s, c, trail, bits, t: T, calm, tuck, pole: stick, cx, ghost: ghostAt() }; V.draw(w);
      const total = s.t + s.missed * MISS; clock.textContent = fmt(total); const line = s.missed ? s.gate + "/" + GATES + " · +" + s.missed * MISS + " s" : s.gate + " of " + GATES; if (line !== sent) sub.textContent = sent = line;
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      // A phone that can't keep up gets a slightly less sharp picture instead of a jerky one
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; V.size(el.clientWidth, el.clientHeight, dpr); } }
      if (mode === "count") { count -= dt; const n = Math.ceil(count / .7); if (n > 0 && n !== lastN) { lastN = n; say(String(n), "big"); note(440, 0, .18, .16, "sine"); } if (count <= 0) { mode = "run"; say("Go!", "big"); note(880, 0, .4, .18, "sine"); acc = 0; } }
      if (mode === "run" || mode === "end") {
        acc += dt; while (acc >= DT) { acc -= DT; const ox = s.x; ski(s, want(), c, event); cx += (s.x * .88 - cx) * (1 - Math.exp(-6 * DT)); if (mode === "run" && Math.floor(s.t * 10) >= path.length) path.push([+s.z.toFixed(2), +s.x.toFixed(2)]); if (!trail.length || s.z - trail[trail.length - 1][1] > .25) { trail.push([ox, s.z, s.down > 0]); if (trail.length > 40) trail.shift(); } if (mode === "end") ended += DT; }
        if (s.down <= 0 && Math.abs(s.a) > .22) spray(Math.round(dt * 130 * Math.abs(s.a)), s.x - Math.sign(s.a) * .3, s.z, 2.4, 2); tuck += ((Math.abs(s.a) < .15 && s.v > 14 ? 1 : 0) - tuck) * Math.min(1, dt * 5); stick = Math.sin(T * 7) * .5 + .5;
        for (const g of c.gates) if (g.hit && g.tilt < 1.2) g.tilt += dt * 7;
      }
      for (const b of bits) { b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt; b.vh -= (b.slow ? 2.4 : 9) * dt; b.h = Math.max(0, b.h + b.vh * dt); } bits = bits.filter((b) => b.life > 0);
      wind(); paint();
      if (mode === "end" && ended > 1.5) finish();
    };
    let lastN = 0;
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; wind(); };
    const fresh = () => { askGoal(); c = course(day); s = racer(); trail = []; bits = []; path = [[0, 0]]; cx = 0; T = 0; tuck = 0; thumb = null; keys = { l: 0, r: 0 }; sent = ""; };
    const start = () => { if (o.may && !o.may()) return; wake(); fresh(); veil.hidden = true; $(".hint").style.opacity = 1; mode = "count"; count = 2.1; lastN = 0; el.focus({ preventScroll: true }); go(); setTimeout(() => { const h = $(".hint"); if (h) h.style.opacity = 0; }, 5200); };
    const card = (html2) => { box.innerHTML = html2; veil.hidden = false; veil.scrollTop = 0; const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); };
    const on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const intro = () => { mode = "card"; fresh(); paint();
      card(`<img src="stan.svg" alt=""><h2>Today's slalom</h2><p>Ski between the two flags of every gate. A missed gate adds ${MISS} seconds, and a clean run of gates makes you faster.</p><p>Slide your thumb left and right to steer. On a computer, use the arrow keys.</p><dl>${goalRow()}${best ? `<div><dt>Your best today</dt><dd>${fmt(best.t)} s</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>`); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run" && mode !== "count") return; mode = "pause"; halt(); keys = { l: 0, r: 0 }; thumb = null; card(`<img src="stan.svg" alt=""><h2>Paused</h2><p>Stan is having a hot chocolate.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); veil.hidden = true; mode = "count"; count = 2.1; lastN = 0; el.focus({ preventScroll: true }); go(); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); const t = Math.round((s.t + s.missed * MISS) * 100) / 100, st = starsFor(t, day, target()), old = best ? best.t : null, isBest = old == null || t < old; if (isBest) best = { t, path };
      // The page answers { title, beat: [words, time], note } for the top of the card, `later` = a promise of a newer one, `button` + `press` = saving, which answers the same with `saved`
      const after = (o.onFinish && o.onFinish({ t, missed: s.missed, path, stars: st, best: isBest })) || {};
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"><span></span><b></b></p><div class="time">${fmt(t)}<small>s</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl>${s.missed ? `<div><dt>Skiing time</dt><dd>${fmt(Math.round((t - s.missed * MISS) * 100) / 100)} s</dd></div><div><dt>${s.missed} missed gate${s.missed === 1 ? "" : "s"}</dt><dd>+${s.missed * MISS} s</dd></div>` : "<div><dt>Missed gates</dt><dd>None</dd></div>"}${!isBest ? `<div><dt>Your best today</dt><dd>${fmt(old)} s</dd></div>` : ""}${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Race again">${o.again ? o.again("Race again") : "Race again"}</button>${after.button ? '<button class="sav" type="button"></button>' : ""}<div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const ttl = box.querySelector(".ttl"), beat = box.querySelector(".beat"), line = box.querySelector(".rank"), sav = box.querySelector(".sav"); let news = 0;
      const tell = (r) => { if (r.goal && box.querySelector("dl")) { const q = box.querySelector(".goal"); if (q) q.outerHTML = r.goal; else box.querySelector("dl").insertAdjacentHTML("beforeend", r.goal); } ttl.textContent = r.title || (s.missed > 5 ? "You made it down!" : "Good run!"); beat.firstChild.textContent = r.beat ? r.beat[0] : ""; beat.lastChild.textContent = r.beat && r.beat[1] ? r.beat[1] : ""; beat.hidden = !r.beat; line.textContent = r.note || ""; line.hidden = !r.note; };
      tell(after); if (after.later) after.later.then((r) => { if (r && !news) tell(r); });
      if (sav) { sav.textContent = after.button; sav.addEventListener("click", async () => { sav.disabled = true; const r = await after.press(); news = 1; tell(r); if (r.saved) sav.remove(); else sav.disabled = false; }); } on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults)); };

    // ----- Fingers and keys -----
    const x = (e) => e.clientX - cv.getBoundingClientRect().left; let pid = null;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); pid = e.pointerId; thumb = x(e); try { cv.setPointerCapture(pid); } catch (_) {} });
    cv.addEventListener("pointermove", (e) => { if (e.pointerId === pid) thumb = x(e); }); for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, (e) => { if (e.pointerId === pid) { pid = null; thumb = null; } });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)");      // the SOS or nickname box is on top
    const key = (e, down) => { if (covered()) return; const k = e.key.toLowerCase(); if (k === "arrowleft" || k === "a") { keys.l = down; if (mode !== "card") e.preventDefault(); } else if (k === "arrowright" || k === "d") { keys.r = down; if (mode !== "card") e.preventDefault(); } else if (!down || e.repeat) return; else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (mode === "run" || mode === "count") pause(); else if (k === "escape" && mode === "card") done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const kd = (e) => key(e, 1), ku = (e) => key(e, 0), onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause();
    const onSize = () => { V.size(el.clientWidth, el.clientHeight, dpr); if (!raf) paint(); };
    const shut = () => { live = null; halt(); removeEventListener("popstate", onPop); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("sl-on"); el.remove(); };
    // The phone's Back button and Android's swipe from the edge do nothing during play (only the pause button pauses), and close the game when a card is showing
    const onPop = () => { if (veil.hidden) { history.pushState({ slalom: 1 }, ""); } else { gone = true; done(); } }; let gone = false;
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); };
    const done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ slalom: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode !== "card" && mode !== "pause") el.focus({ preventScroll: true }); });
    live = shut; fresh(); V.size(el.clientWidth, el.clientHeight, dpr); paintSnd(); intro();
    if (o.debug) o.debug({ get s() { return s; }, get c() { return c; }, get mode() { return mode; }, auto: () => autopilot(s, c), thumb: (v) => (thumb = v), px: () => V.px(), at: () => V.P(s.x, s.z)[0], get dpr() { return dpr; } });
  };
  window.Slalom = { play, par, poster, starsFor, fmt, MISS, _sim: { course, racer, ski, autopilot } };
})();
