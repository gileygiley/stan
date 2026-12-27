// Yeti chase. Everything is drawn and sounded here in code: nothing to download, so it works with no signal.
// Yeti.play({ day, best, others, sound, onFinish, onSound, onSos, onResults, onClose }) opens it, Yeti.poster(canvas, day) draws a still picture. Saving and Results: scores.js.
// The score is whole metres. Everyone gets the same mountain on the same day: it is worked out from the date alone.
(() => {
  "use strict";
  // Changing the mountain, the skiing or the yeti changes everyone's distances for that day. MAX is also the limit on the results server.
  const DT = 1 / 120, CW = 6, CH = 7, ZONE = 224, LEAD = 23, MAX = 9999, STARS = [600, 1200], WAKE = 1.5, AIR = 1.05, FALL = 1.15, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fmt = (m) => m.toLocaleString("en-GB"), starsFor = (m) => (m >= STARS[1] ? 3 : m >= STARS[0] ? 2 : 1);
  const seed = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h; };
  const mix = (h, i, j) => { let t = (h ^ Math.imul(i + 7919, 374761393) ^ Math.imul(j + 104729, 668265263)) | 0; return () => { t = (t + 0x6d2b79f5) | 0; let q = Math.imul(t ^ (t >>> 15), 1 | t); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- The day's mountain: endless in every direction, one thing at most in each 6 by 7 metre square, so there is always a way through (odd rows sit half a square over, or lanes would stay clear all the way down) ----------
  // Four kinds of ground take turns, in an order that changes every day: [how full, then the share of trees, rocks, logs and jumps]
  const GROUND = { open: [.46, .56, .26, .08, .1], forest: [.68, .95, .02, .02, .01], rocks: [.58, .26, .65, .04, .05], logs: [.54, .44, .06, .42, .08] };
  const HALF = { tree: .5, rock: .72, log: 1.55, jump: 1.25, cheese: 1.15 }, DEEP = { tree: .45, rock: .5, log: .35, jump: .7, cheese: .9 };
  const mountain = (day) => {
    const h = seed("stan-yeti-" + day), r = mix(h, 1, 1), order = Object.keys(GROUND), kept = new Map();
    for (let i = 3; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
    const at = (i, j) => {      // what stands in column i, row j (or null)
      const key = j * 8192 + i; let o = kept.get(key); if (o !== undefined) return o; o = null;
      const z = j * CH, q = mix(h, i, j), a = q(), b = q(), c = q(), d = q(), v = q();
      if (z > 24) {
        const g = GROUND[order[Math.floor(z / ZONE) % 4]], full = g[0] * Math.min(1.25, .35 + z / 550), x = i * CW + CW / 2 + (j & 1 ? CW / 2 : 0) + (c - .5) * 3.4, zz = z + CH / 2 + (d - .5) * 3;
        if (j % 14 === 9 && (((i + (j / 14 | 0) * 2) % 4) + 4) % 4 === 0) o = { k: "cheese", x, z: zz, v };      // a cheese at least every 24 metres across
        else if (a < full) { let w = b; for (const [n, k] of ["tree", "rock", "log", "jump"].entries()) { if (w < g[n + 1]) { o = { k, x, z: zz, v, h: 3 + v * 1.4 }; break; } w -= g[n + 1]; } }
      }
      if (o) o.id = key; if (kept.size > 6000) kept.clear(); kept.set(key, o); return o;
    };
    return { at, order };
  };

  // ---------- Skiing and chasing: fixed small steps, so it is the same on a slow and a fast phone ----------
  // dir = which way he is turning (0 until the first tap). A tap swaps it. The longer a turn, the more it goes across the hill and the slower he gets down it.
  const skier = () => ({ x: 0, z: 0, v: 7, a: 0, dir: 0, t: 0, air: 0, down: 0, safe: 0, cheese: 0, last: 0, passed: 0, yx: 1.5, yz: -9, eat: 0, near: 0, caught: false });
  const topSpeed = (z) => 12.5 + 7 * (1 - Math.exp(-z / 900));
  const gapOf = (s) => s.z - s.yz;
  const tap = (s) => { s.dir = s.dir ? -s.dir : 1; };
  const step = (s, m, ev) => {
    if (s.caught) return; s.t += DT; const top = topSpeed(s.z);
    if (s.down > 0) { s.down -= DT; s.v = Math.max(1.5, s.v - 30 * DT); s.a *= .97; if (s.down <= 0) { s.safe = 1; s.v = 5; } }
    else {
      const deep = s.a * s.dir, turn = !s.dir ? 0 : deep < 0 ? 4.6 : deep < .34 ? 3 : .95; s.a = clamp(s.a + s.dir * turn * (s.air > 0 ? .45 : 1) * DT, -.8, .8);
      s.v = Math.max(3, s.v + 7.5 * (Math.cos(s.a) - (s.v / top) ** 2) * DT * (s.air > 0 ? .3 : 1)); s.safe = Math.max(0, s.safe - DT);
    }
    if (s.air > 0) { s.air -= DT; if (s.air <= 0) { s.air = 0; if (ev) ev("land"); } }
    s.x += s.v * Math.sin(s.a) * DT; s.z += s.v * Math.cos(s.a) * DT;
    const i0 = Math.floor(s.x / CW), j0 = Math.floor(s.z / CH);
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      const o = m.at(i, j); if (!o || o.id === s.last) continue; const dx = Math.abs(o.x - s.x), dz = Math.abs(o.z - s.z);
      if (o.k === "cheese") { if (dx < HALF.cheese && dz < DEEP.cheese) { s.last = o.id; s.cheese = Math.min(3, s.cheese + 1); if (ev) ev("cheese", o); } continue; }
      if (s.down > 0 || s.air > 0) continue;
      if (dx < HALF[o.k] + .12 && dz < DEEP[o.k]) {
        if (o.k === "jump") { s.last = o.id; s.air = AIR; s.v = Math.min(top * 1.2, s.v + 3); if (ev) ev("jump", o); }
        else if (!s.safe) { s.last = o.id; s.down = FALL; s.near = 0; if (ev) ev("crash", o); }
      } else if (o.k !== "jump" && !s.safe && o.id !== s.passed && dz < .15 && dx < HALF[o.k] + .75) { s.passed = o.id; s.v = Math.min(top * 1.15, s.v + 1); if (ev) ev("close", o); }
    }
    // The yeti sleeps for a moment, then runs a little faster every second. He is never far behind, and he always stops for cheese.
    if (s.t > WAKE) {
      if (s.t - DT <= WAKE && ev) ev("wake");
      if (s.eat > 0) { s.eat -= DT; if (s.eat <= 0 && ev) ev("eaten"); }
      else {
        const gap = gapOf(s);
        if (gap < 6.5 && s.cheese && !s.down) { s.cheese--; s.eat = 1.7; if (ev) ev("throw"); }
        else { s.yz = Math.min(s.yz + top * (.68 + .0042 * s.t) * DT, s.z - .7); const d = s.x - s.yx; s.yx += clamp(d * 5, -11 - s.t * .05, 11 + s.t * .05) * DT; if (s.z - s.yz < 1.1 && Math.abs(s.x - s.yx) < 1.3 && !s.air) { s.caught = true; if (ev) ev("caught"); } }
      }
      s.yz = Math.max(s.yz, s.z - LEAD);
    }
  };
  const score = (s) => clamp(Math.floor(s.z), 1, MAX);

  // ---------- Pictures ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }, oval = (g, x, y, a, b, t = 0) => { g.beginPath(); g.ellipse(x, y, a, b, t, 0, TAU); };
  // Things that stand still are painted once, in metres, with their foot at 0,0
  const Q = 60; let ART = null;
  const paintOnce = (l, t, r, b, f) => { const c = canvas((l + r) * Q, (t + b) * Q), g = c.getContext("2d"); g.scale(Q, Q); g.translate(l, t); g.lineCap = g.lineJoin = "round"; f(g); return { c, l, t, w: l + r, h: t + b }; };
  const art = () => ART || (ART = {
    tree: [0, 1, 2].map((v) => paintOnce(1.7, 4, 1.3, .35, (g) => {
      g.fillStyle = "rgba(10,16,60,.34)"; oval(g, -.45, .02, 1.15, .2); g.fill(); g.fillStyle = "#3a2b3f"; g.fillRect(-.13, -.6, .26, .62);
      const tiers = v === 1 ? [[1.02, -.35, 1.5], [.8, -1.25, 1.4], [.55, -2.2, 1.45]] : [[1.12, -.35, 1.25], [.95, -1.05, 1.2], [.74, -1.8, 1.1], [.48, -2.5, 1.2]];
      for (const [w, y, h] of tiers) {
        const side = (k) => { g.moveTo(0, y - h); g.quadraticCurveTo(k * w * .3, y - h * .35, k * w, y); g.quadraticCurveTo(k * w * .5, y + .2, 0, y + .1); g.closePath(); };
        g.fillStyle = v === 2 ? "#17405a" : "#133654"; g.beginPath(); side(-1); g.fill(); g.fillStyle = v === 2 ? "#0f2c47" : "#0d2545"; g.beginPath(); side(1); g.fill();
        g.fillStyle = "#e9f1ff"; g.beginPath(); g.moveTo(0, y - h); g.quadraticCurveTo(-w * .3, y - h * .35, -w, y); g.quadraticCurveTo(-w * .66, y - .16, -w * .46, y - .12); g.quadraticCurveTo(-w * .3, y - .42, -w * .1, y - .34); g.quadraticCurveTo(w * .02, y - h * .6, 0, y - h); g.fill();
        g.fillStyle = "#a9bdea"; g.beginPath(); g.moveTo(0, y - h); g.quadraticCurveTo(w * .3, y - h * .35, w, y); g.quadraticCurveTo(w * .6, y - .2, w * .42, y - .24); g.quadraticCurveTo(w * .14, y - h * .5, 0, y - h); g.fill();
      }
    })),
    rock: [0, 1].map((v) => paintOnce(1.4, 1.5, 1.2, .4, (g) => {
      g.fillStyle = "rgba(10,16,60,.34)"; oval(g, -.3, .06, 1.05, .22); g.fill(); if (v) g.scale(-1, 1);
      g.fillStyle = "#4a4e78"; g.beginPath(); g.moveTo(-.85, .08); g.lineTo(-.74, -.5); g.lineTo(-.28, -1.02); g.lineTo(.24, -.9); g.lineTo(.66, -.42); g.lineTo(.84, .08); g.quadraticCurveTo(0, .24, -.85, .08); g.fill();
      g.fillStyle = "#363a62"; g.beginPath(); g.moveTo(.02, -.5); g.lineTo(.24, -.9); g.lineTo(.66, -.42); g.lineTo(.84, .08); g.quadraticCurveTo(.4, .18, .1, .16); g.fill();
      g.fillStyle = "#eef4ff"; g.beginPath(); g.moveTo(-.76, -.46); g.lineTo(-.28, -1.06); g.lineTo(.26, -.95); g.lineTo(.5, -.62); g.quadraticCurveTo(.26, -.74, .06, -.6); g.quadraticCurveTo(-.16, -.8, -.34, -.55); g.quadraticCurveTo(-.56, -.62, -.76, -.46); g.fill();
    })),
    log: [paintOnce(2, 1, 2, .4, (g) => {
      g.fillStyle = "rgba(10,16,60,.34)"; rr(g, -1.85, -.14, 3.4, .34, .17); g.fill(); g.fillStyle = "#6b4a3c"; rr(g, -1.6, -.58, 3.2, .62, .3); g.fill(); g.fillStyle = "#4d3431"; rr(g, -1.5, -.2, 3, .22, .1); g.fill();
      g.strokeStyle = "#6b4a3c"; g.lineWidth = .16; g.beginPath(); g.moveTo(-.5, -.5); g.lineTo(-.72, -.86); g.stroke(); g.fillStyle = "#eef4ff"; g.beginPath(); g.moveTo(-1.5, -.42); g.quadraticCurveTo(-1.4, -.74, -.8, -.68); g.quadraticCurveTo(0, -.8, .6, -.68); g.quadraticCurveTo(1.1, -.72, 1.2, -.46); g.quadraticCurveTo(.7, -.38, .3, -.48); g.quadraticCurveTo(-.6, -.36, -1.5, -.42); g.fill();
      g.fillStyle = "#d9ab7c"; oval(g, 1.42, -.27, .23, .31); g.fill(); g.strokeStyle = "#a87650"; g.lineWidth = .05; oval(g, 1.42, -.27, .12, .17); g.stroke();
    })],
    jump: [paintOnce(1.7, .9, 1.7, .6, (g) => {      // a snow ramp with orange edges
      g.fillStyle = "rgba(10,16,60,.3)"; oval(g, 0, .3, 1.5, .24); g.fill(); g.fillStyle = "#f4f8ff"; g.beginPath(); g.moveTo(-1.15, -.72); g.lineTo(1.15, -.72); g.lineTo(1.4, .1); g.lineTo(-1.4, .1); g.fill(); g.fillStyle = "#93a9dd"; g.beginPath(); g.moveTo(-1.4, .1); g.lineTo(1.4, .1); g.lineTo(1.32, .42); g.lineTo(-1.32, .42); g.fill();
      g.strokeStyle = "#ff8f1f"; g.lineWidth = .11; g.beginPath(); g.moveTo(-1.15, -.72); g.lineTo(-1.4, .1); g.moveTo(1.15, -.72); g.lineTo(1.4, .1); g.moveTo(-1.4, .1); g.lineTo(1.4, .1); g.stroke(); g.lineWidth = .15; for (const y of [-.36, -.04]) { g.beginPath(); g.moveTo(-.38, y - .16); g.lineTo(0, y); g.lineTo(.38, y - .16); g.stroke(); }
    })],
    cheese: [paintOnce(1.5, 1.7, 1.5, .7, (g) => {
      const q = g.createRadialGradient(0, -.4, .1, 0, -.4, 1.3); q.addColorStop(0, "rgba(255,221,110,.75)"); q.addColorStop(1, "rgba(255,221,110,0)"); g.fillStyle = q; g.fillRect(-1.5, -1.7, 3, 2.4);
      cheese(g, 0, 0, 1);
    })],
    lamp: (() => { const c = canvas(200, 260), g = c.getContext("2d"); g.filter = "blur(10px)"; const q = g.createLinearGradient(0, 0, 0, 250); q.addColorStop(0, "rgba(255,236,160,.62)"); q.addColorStop(.55, "rgba(255,236,160,.3)"); q.addColorStop(1, "rgba(255,236,160,0)"); g.fillStyle = q; g.beginPath(); g.moveTo(92, 14); g.lineTo(108, 14); g.lineTo(178, 226); g.quadraticCurveTo(100, 262, 22, 226); g.fill(); return c; })()
  });
  const cheese = (g, x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = "#e79a12"; g.beginPath(); g.moveTo(-.62, -.5); g.lineTo(.6, -.42); g.lineTo(.6, .02); g.lineTo(-.62, .02); g.fill(); g.fillStyle = "#ffd447"; g.beginPath(); g.moveTo(-.62, -.5); g.lineTo(.16, -.94); g.quadraticCurveTo(.62, -.84, .6, -.42); g.fill(); g.fillStyle = "#c97c08"; for (const [a, b, r] of [[-.3, -.2, .1], [.08, -.12, .07], [.32, -.27, .1]]) { oval(g, a, b, r, r); g.fill(); } g.restore(); };

  // The yeti, 3 metres tall, facing down the hill. pose: sleep, run, eat, hug. n = his steps, look = -1 to 1
  const fur = (g, x, y, a, b, n, deep, turn = 0) => { g.beginPath(); for (let i = 0; i <= n; i++) { const q = i / n * TAU + turn, px = x + Math.cos(q) * a, py = y + Math.sin(q) * b; if (!i) g.moveTo(px, py); else { const m = q - Math.PI / n; g.quadraticCurveTo(x + Math.cos(m) * a * (1 + deep), y + Math.sin(m) * b * (1 + deep) + deep * .3, px, py); } } g.closePath(); };
  const drawYeti = (g, pose, n, look) => {
    const run = pose === "run", hop = run ? Math.abs(Math.sin(n)) * .16 : pose === "eat" ? Math.abs(Math.sin(n * 2)) * .05 : 0, W = "#fbf4ff", S = "#cdbbe6", SKIN = "#7a5aa6"; g.save(); g.lineCap = g.lineJoin = "round";
    g.fillStyle = "rgba(10,16,60,.36)"; oval(g, 0, .06, 1.35, .26); g.fill();
    if (pose === "sleep") { g.translate(0, .42); g.scale(1.12, .8); }
    for (const s of [-1, 1]) { const up = run ? Math.max(0, Math.sin(n + (s > 0 ? Math.PI : 0))) * .42 : 0; g.fillStyle = S; fur(g, s * .46, -.42 - up, .34, .44, 9, .14); g.fill(); g.fillStyle = SKIN; oval(g, s * .5, -.08 - up, .42, .2); g.fill(); g.fillStyle = "#a584cf"; for (const t of [-1, 0, 1]) { oval(g, s * .5 + t * .22, .03 - up, .1, .09); g.fill(); } }      // feet
    g.translate(0, -hop); if (run) g.rotate(Math.sin(n) * .05);
    const arm = (s, hx, hy) => { g.strokeStyle = S; g.lineWidth = .56; g.beginPath(); g.moveTo(s * .8, -1.62); g.quadraticCurveTo(s * 1.35, (-1.5 + hy) / 2 - .1, hx, hy); g.stroke(); g.strokeStyle = W; g.lineWidth = .44; g.beginPath(); g.moveTo(s * .76, -1.64); g.quadraticCurveTo(s * 1.3, (-1.5 + hy) / 2 - .14, hx, hy - .02); g.stroke(); g.fillStyle = SKIN; oval(g, hx, hy, .25, .23); g.fill(); g.strokeStyle = SKIN; g.lineWidth = .13; for (const t of [-1, 0, 1]) { g.beginPath(); g.moveTo(hx + t * .13, hy); g.lineTo(hx + t * .22, hy + (hy < -1.9 ? -.3 : .28)); g.stroke(); } };
    if (run) for (const s of [-1, 1]) arm(s, s * 1.42, -2.25 + Math.sin(n + (s > 0 ? 0 : Math.PI)) * .42);
    if (pose === "sleep") for (const s of [-1, 1]) arm(s, s * .9, -.6);
    g.fillStyle = S; fur(g, 0, -1.36, 1.06, 1.22, 20, .1, .1); g.fill(); g.fillStyle = W; fur(g, -.05, -1.44, .97, 1.13, 18, .08); g.fill();      // body and head in one
    for (const s of [-1, 1]) { g.fillStyle = "#ff9a3d"; g.beginPath(); g.moveTo(s * .38, -2.5); g.quadraticCurveTo(s * .56, -2.98, s * .98, -3); g.quadraticCurveTo(s * .9, -2.6, s * .68, -2.32); g.closePath(); g.fill(); g.strokeStyle = "#d86e17"; g.lineWidth = .05; g.beginPath(); g.moveTo(s * .55, -2.62); g.lineTo(s * .74, -2.52); g.stroke(); }      // little horns
    g.fillStyle = W; g.beginPath(); g.moveTo(-.42, -2.45); g.lineTo(-.28, -2.86); g.lineTo(-.1, -2.62); g.lineTo(.06, -2.96); g.lineTo(.18, -2.62); g.lineTo(.36, -2.82); g.lineTo(.42, -2.45); g.fill();
    g.fillStyle = SKIN; g.beginPath(); g.moveTo(0, -2.38); g.bezierCurveTo(.36, -2.56, .74, -2.36, .7, -1.98); g.bezierCurveTo(.68, -1.5, .34, -1.36, 0, -1.36); g.bezierCurveTo(-.34, -1.36, -.68, -1.5, -.7, -1.98); g.bezierCurveTo(-.74, -2.36, -.36, -2.56, 0, -2.38); g.fill();      // face
    const shut = pose === "sleep" || pose === "hug";
    for (const s of [-1, 1]) { if (shut) { g.strokeStyle = "#2a1746"; g.lineWidth = .08; g.beginPath(); g.arc(s * .29, -2.06, .16, pose === "hug" ? Math.PI : 0, pose === "hug" ? 0 : Math.PI); g.stroke(); } else { g.fillStyle = "#fff"; oval(g, s * .28, -2.08, .21, .24); g.fill(); g.fillStyle = "#1b1036"; oval(g, s * .28 + look * .08, -2.03, .1, .12); g.fill(); g.fillStyle = "#fff"; oval(g, s * .28 + look * .08 + .04, -2.08, .035, .035); g.fill(); if (run) { g.strokeStyle = W; g.lineWidth = .11; g.beginPath(); g.moveTo(s * .52, -2.42); g.lineTo(s * .14, -2.3); g.stroke(); } } }
    g.fillStyle = "#5a3d85"; oval(g, 0, -1.86, .1, .065); g.fill();
    if (shut) { g.strokeStyle = "#2a1746"; g.lineWidth = .07; g.beginPath(); g.arc(0, -1.74, .2, .3, Math.PI - .3); g.stroke(); }
    else { const open = pose === "eat" ? .1 + Math.abs(Math.sin(n * 2)) * .13 : .27; g.fillStyle = "#2a1040"; g.beginPath(); g.moveTo(-.38, -1.74); g.quadraticCurveTo(0, -1.66, .38, -1.74); g.quadraticCurveTo(.3, -1.74 + open * 1.5, 0, -1.74 + open * 1.5); g.quadraticCurveTo(-.3, -1.74 + open * 1.5, -.38, -1.74); g.fill(); g.fillStyle = "#ff7f9c"; if (open > .2) { oval(g, 0, -1.4, .15, .055); g.fill(); } g.fillStyle = "#fff"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * .3, -1.72); g.lineTo(s * .2, -1.56); g.lineTo(s * .13, -1.71); g.fill(); } }
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#ffe9c9" : "#e63950"; const a = -1.02 + i * .255, d = (x) => -1.3 + .24 * (1 - (x / 1.02) ** 2); g.beginPath(); g.moveTo(a, d(a)); g.lineTo(a + .26, d(a + .26)); g.lineTo(a + .26, d(a + .26) + .25); g.lineTo(a, d(a) + .25); g.fill(); }      // scarf
    g.save(); g.translate(.62, -1.02); g.rotate(run ? -.9 + Math.sin(n * 1.4) * .25 : .1); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#ffe9c9" : "#e63950"; g.fillRect(-.14, i * .19, .29, .2); } g.restore();
    if (pose === "eat") { cheese(g, .05, -1.2, .62); for (const s of [-1, 1]) arm(s, s * .42, -1.2); }
    g.restore();
  };
  const hugArms = (g) => { g.lineCap = "round"; for (const [c, w] of [["#cdbbe6", .54], ["#fbf4ff", .43]]) { g.strokeStyle = c; g.lineWidth = w; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * .88, -1.5); g.quadraticCurveTo(s * 1.3, -.72, s * .3, -.72); g.stroke(); } } g.fillStyle = "#7a5aa6"; for (const s of [-1, 1]) { oval(g, s * .24, -.72, .25, .2); g.fill(); } };
  const YETI = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M27 30Q18 10 4 9 5 25 17 39ZM73 30Q82 10 96 9 95 25 83 39Z" fill="#ff9a3d"/><path d="M50 12l7 10 9-7 4 12 12-1-2 12 11 4-6 10 8 8-9 7 4 10-11 2-1 11-11-3-6 9-9-7-9 7-6-9-11 3-1-11-11-2 4-10-9-7 8-8-6-10 11-4-2-12 12 1 4-12 9 7z" fill="#fbf4ff"/><path d="M50 35c16-9 28 0 27 15-1 19-14 28-27 28S24 69 23 50c-1-15 11-24 27-15z" fill="#7a5aa6"/><circle cx="39" cy="47" r="8" fill="#fff"/><circle cx="61" cy="47" r="8" fill="#fff"/><circle cx="40" cy="49" r="4" fill="#1b1036"/><circle cx="60" cy="49" r="4" fill="#1b1036"/><path d="M34 61q16 4 32 0-3 13-16 13T34 61z" fill="#2a1040"/><path d="M38 62l4 7 3-7zM62 62l-4 7-3-7z" fill="#fff"/></svg>`;

  // Stan from the front, feet at 0,0: beard, green goggles, STAN hat with his headlamp on
  const drawStan = (g, a, o) => {
    const { crouch = 0, arms = 0, skis = true, oops = false, pole = 0 } = o; g.lineCap = g.lineJoin = "round";
    if (skis) for (const s of [-1, 1]) { g.save(); g.translate(s * .2, 0); g.transform(1, 0, Math.tan(clamp(a, -1, 1)) * .9, 1, 0, 0); g.fillStyle = "#081c3a"; g.beginPath(); g.moveTo(-.085, -.4); g.lineTo(.085, -.4); g.lineTo(.09, .5); g.quadraticCurveTo(0, .74, -.09, .5); g.closePath(); g.fill(); g.fillStyle = "#5ee7ff"; g.fillRect(-.045, .12, .09, .34); g.restore(); }
    g.save(); g.rotate(a * .4); const d = crouch * .18;
    g.strokeStyle = "#1a2440"; g.lineWidth = .27; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * .2, -.12); g.quadraticCurveTo(s * .32, -.42 + d, s * .15, -.78 + d); g.stroke(); } g.fillStyle = "#e8eef4"; for (const s of [-1, 1]) { rr(g, s * .2 - .14, -.18, .28, .22, .06); g.fill(); }
    for (const s of [-1, 1]) { const hx = s * (.64 + arms * .1), hy = -.86 + d - arms * .95 + s * a * .14; if (skis) { g.strokeStyle = "#b6c4da"; g.lineWidth = .045; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + s * .26, hy + (arms > .5 ? -.7 : .72 - pole * .1)); g.stroke(); } g.strokeStyle = s > 0 ? "#0c6078" : "#0e7490"; g.lineWidth = .23; g.beginPath(); g.moveTo(s * .28, -1.34 + d); g.quadraticCurveTo(s * .66, -1.2 + d - arms * .1, hx, hy); g.stroke(); g.fillStyle = "#1e293b"; oval(g, hx, hy, .125, .125); g.fill(); }
    g.fillStyle = "#0e7490"; g.beginPath(); g.moveTo(-.35, -.7 + d); g.quadraticCurveTo(-.47, -1.2 + d, -.36, -1.46 + d); g.quadraticCurveTo(0, -1.62 + d, .36, -1.46 + d); g.quadraticCurveTo(.47, -1.2 + d, .35, -.7 + d); g.quadraticCurveTo(0, -.62 + d, -.35, -.7 + d); g.fill(); g.strokeStyle = "#164e63"; g.lineWidth = .06; g.beginPath(); g.moveTo(0, -1.4 + d); g.lineTo(0, -.68 + d); g.stroke();
    g.save(); g.scale(.01, .01); g.fillStyle = "#5ee7ff"; g.font = "900 26px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("6", -17, -93 + d * 100); g.fillText("7", 18, -93 + d * 100); g.restore();
    const y = -1.74 + d, l = clamp(a * .12, -.08, .08); g.fillStyle = "#f1c2a5"; oval(g, 0, y + .06, .28, .28); g.fill(); g.fillStyle = "#6b7280"; g.beginPath(); g.moveTo(-.28, y + .1); g.quadraticCurveTo(0, y + .2, .28, y + .1); g.quadraticCurveTo(.26, y + .48, 0, y + .5); g.quadraticCurveTo(-.26, y + .48, -.28, y + .1); g.fill();
    if (oops) { g.fillStyle = "#3b1220"; oval(g, l, y + .3, .08, .09); g.fill(); } else { g.strokeStyle = "#0f172a"; g.lineWidth = .04; g.beginPath(); g.moveTo(-.1 + l, y + .28); g.quadraticCurveTo(l, y + .35, .1 + l, y + .28); g.stroke(); }
    g.fillStyle = "#22c55e"; g.strokeStyle = "#0f172a"; g.lineWidth = .045; rr(g, -.24 + l, y - .05, .48, .23, .1); g.fill(); g.stroke(); g.fillStyle = "rgba(255,255,255,.55)"; rr(g, -.17 + l, y - .01, .15, .06, .03); g.fill();
    g.fillStyle = "#1e293b"; g.strokeStyle = "#38bdf8"; g.lineWidth = .035; g.beginPath(); g.moveTo(-.31, y - .06); g.bezierCurveTo(-.34, y - .48, .34, y - .48, .31, y - .06); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#0f172a"; rr(g, -.33, y - .16, .66, .17, .05); g.fill(); g.save(); g.scale(.01, .01); g.fillStyle = "#fff"; g.font = "900 15px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("STAN", l * 60, y * 100 - 2.5); g.restore();
    g.fillStyle = "#fff3c4"; oval(g, l, y - .26, .075, .065); g.fill(); g.restore();
  };

  // The view looks up the hill at Stan: he skis towards you, the yeti comes from behind him. x = metres across, z = metres down the hill, h = up
  const view = (cv) => {
    const g = cv.getContext("2d"), C = 120, TILT = .5; let W = 0, H = 0, u = 1, y0 = 0, dpr = 1, cx = 0, cz = 0, back = null;
    const size = (w, h, d, close) => {
      W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); u = Math.min(W / 15.5, H / 29); y0 = Math.max(H * .36, Math.min(210, H * .45)); if (close) { u = Math.min(W / 9.5, H / 6); y0 = H * .76; }
      // The snow and the dark edges never change, so they are painted once, at the size of the screen
      back = canvas(W * d, H * d); const b = back.getContext("2d"); b.scale(d, d); let q = b.createLinearGradient(0, 0, 0, H); q.addColorStop(0, "#5a74bd"); q.addColorStop(.4, "#7f9cda"); q.addColorStop(1, "#a3bdee"); b.fillStyle = q; b.fillRect(0, 0, W, H);
      q = b.createRadialGradient(W / 2, H * .52, H * .36, W / 2, H * .52, H * .88); q.addColorStop(0, "rgba(16,20,74,0)"); q.addColorStop(1, "rgba(16,20,74,.42)"); b.fillStyle = q; b.fillRect(0, 0, W, H);
    };
    const P = (x, z, h = 0) => { const s = u * C / (C - Math.min(C - 20, z - cz)); return [W / 2 + (x - cx) * s, y0 + TILT * C * (s - u) - h * s * .92, s]; };
    const put = (a, x, y, s) => g.drawImage(a.c, x - a.l * s, y - a.t * s, a.w * s, a.h * s);
    const flag = (f, t) => {      // a name or a distance on a lantern pole
      const [x, y, s] = P(f.x, f.z); g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = "rgba(10,16,60,.3)"; oval(g, -.2, .02, .5, .1); g.fill(); g.fillStyle = "#3a2b3f"; g.fillRect(-.06, -2.7, .12, 2.7); g.scale(.01, .01); g.font = "900 62px Nunito, system-ui, sans-serif"; const w = g.measureText(f.text).width + 44, l = clamp(-w / 2, (8 - x) / s * 100, (W - 8 - x) / s * 100 - w);
      g.fillStyle = f.c; rr(g, l, -340 + Math.sin(t * 3) * 2, w, 92, 22); g.fill(); g.fillStyle = f.ink; g.textAlign = "left"; g.fillText(f.text, l + 22, -273 + Math.sin(t * 3) * 2); g.restore();
    };
    // w: { s, m, cx, t, calm, trail, prints, bits, flags, steps, zoom, dizzy }
    const draw = (w) => {
      const { s, m } = w, A = art(); cx = w.cx; cz = s.z; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
      if (w.zoom) { const k = 1 + w.zoom * .5; g.translate(W / 2, y0); g.scale(k, k); g.translate(-W / 2, -y0 + w.zoom * H * .03); }
      g.drawImage(back, 0, 0, W, H);
      let z0 = cz - 24, z1 = cz + 8; while (z1 < cz + 60 && P(0, z1)[1] < H + 10) z1 += 2; const half = W / u * .62 + 3, i0 = Math.floor((cx - half) / CW) - 1, i1 = Math.floor((cx + half) / CW), L = [];
      // Bumps in the snow, which show how fast he is going
      for (const odd of [0, 1]) { g.fillStyle = odd ? "rgba(50,72,150,.15)" : "rgba(236,244,255,.3)"; g.beginPath(); for (let j = Math.floor(z0 / 3.5); j < z1 / 3.5; j++) for (let i = Math.floor((cx - half) / 4.5); i <= (cx + half) / 4.5; i++) { const r = ((i * 31 + j * 57) % 89 + 89) % 89 / 89; if (r >= .5 !== !!odd) continue; const q = ((i * 7919 + j * 104729) % 97 + 97) % 97 / 97, [x, y, k] = P(i * 4.5 + q * 4, j * 3.5 + r * 3), a = (.5 + q * 1.1) * k; if (x + a < 0 || x - a > W || y < -9 || y > H + 9) continue; g.moveTo(x + a, y); g.ellipse(x, y, a, (.06 + r * .12) * k, 0, 0, TAU); } g.fill(); }
      const line = (pts, off, wide, col) => { if (pts.length < 2) return; g.strokeStyle = col; g.lineWidth = wide * u; g.beginPath(); let on = 0; for (const p of pts) { const [x, y] = P(p[0] + off, p[1]); if (on && !p[2]) g.lineTo(x, y); else g.moveTo(x, y); on = 1; } g.stroke(); };
      line(w.trail, -.2, .1, "rgba(40,58,140,.42)"); line(w.trail, .2, .1, "rgba(40,58,140,.42)"); g.fillStyle = "rgba(40,58,140,.36)"; for (const p of w.prints) { const [x, y, k] = P(p[0], p[1]); oval(g, x, y, .34 * k, .17 * k); g.fill(); }
      const up = s.air > 0 ? Math.sin((1 - s.air / AIR) * Math.PI) * 1.9 : 0, [sx, sy, sk] = P(s.x, s.z);
      if (!s.caught && s.down <= 0) { g.save(); g.translate(sx, sy - 6); g.rotate(-s.a * .8); g.drawImage(A.lamp, -7 * u, 0, 14 * u, 17 * u); g.restore(); }      // his headlamp
      for (let j = Math.floor(z0 / CH); j <= (z1 + 9) / CH; j++) for (let i = i0; i <= i1; i++) { const o = m.at(i, j); if (o && !(o.k === "cheese" && w.taken.has(o.id))) L.push([o.z - (o.k === "jump" ? .9 : 0), 0, o]); }
      for (const f of w.flags) if (f.x != null && f.z > z0 && f.z < z1 + 9) L.push([f.z, 1, f]); L.push([s.z, 2]); if (!s.caught) L.push([s.yz, 3]); L.sort((a, b) => a[0] - b[0]);
      for (const [z, k, o] of L) {
        if (k === 0) { const [x, y, q] = P(o.x, z + (o.k === "jump" ? .9 : 0)), set = A[o.k]; const shake = w.shake.get(o.id); g.globalAlpha = o.k === "tree" && z > s.z && z < s.z + 7 && Math.abs(x - sx) < 1.5 * q ? .5 : 1; if (o.k === "tree") { const e = q * o.h / 3.7; g.save(); g.translate(x, y); if (shake) g.rotate(Math.sin(w.t * 34) * shake * .12); put(set[Math.floor(o.v * 3)], 0, 0, e); g.restore(); } else put(set[Math.floor(o.v * set.length)], x, y + (o.k === "cheese" ? -Math.abs(Math.sin(w.t * 4)) * .18 * q : 0), q); g.globalAlpha = 1; }
        else if (k === 1) flag(o, w.t);
        else if (k === 3) { const [x, y, q] = P(s.yx, s.yz); g.save(); g.translate(x, y); g.scale(q, q); drawYeti(g, s.t < WAKE ? "sleep" : s.eat > 0 ? "eat" : "run", w.steps, clamp((s.x - s.yx) * .4, -1, 1)); g.restore(); }
        else {
          g.save(); g.translate(sx, sy); g.scale(sk * 1.28, sk * 1.28);
          if (s.caught) { drawYeti(g, "hug", w.steps, 0); g.save(); g.translate(0, -.36 + Math.sin(w.t * 6) * .04); g.scale(.8, .8); drawStan(g, Math.sin(w.t * 6) * .12, { skis: false, arms: -.1 }); g.restore(); g.translate(0, Math.sin(w.t * 6) * .03); hugArms(g); }
          else {
            g.fillStyle = "rgba(10,16,60,.36)"; oval(g, 0, .08, .7 - up * .12, .16); g.fill(); g.translate(0, -up);
            if (s.down > 0) { const q = 1 - s.down / FALL; g.translate(0, -.85 - Math.sin(q * Math.PI) * .5); g.rotate(w.calm ? 1.4 : q * TAU * (s.dir || 1)); g.translate(0, .85); } else if (up && !w.calm) { g.translate(0, -.9); g.rotate((1 - s.air / AIR) * TAU * (s.dir || 1)); g.translate(0, .9); } else if (s.safe && Math.floor(s.safe * 10) % 2) g.globalAlpha = .5;
            drawStan(g, s.a, { crouch: up ? .6 : .4 - Math.abs(s.a) * .4, arms: up ? 1 : 0, oops: s.down > 0 || (gapOf(s) < 5 && s.t > WAKE), pole: Math.sin(w.t * 9) });
          }
          g.restore(); g.globalAlpha = 1;
        }
      }
      for (const b of w.bits) { const [x, y, q] = P(b.x, b.z, b.h); g.globalAlpha = clamp(b.life * 2.2, 0, 1); if (b.heart) { g.fillStyle = b.c; const r = b.r * q; g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.9, y - r * .3, x - r * .8, y - r * 1.5, x, y - r * .5); g.bezierCurveTo(x + r * .8, y - r * 1.5, x + r * 1.9, y - r * .3, x, y + r); g.fill(); } else if (b.z8) { g.fillStyle = "#fff"; g.font = `900 ${b.r * q}px Nunito, system-ui, sans-serif`; g.fillText("Z", x, y); } else { g.fillStyle = b.c || "#f4f8ff"; g.beginPath(); g.arc(x, y, b.r * q, 0, TAU); g.fill(); } }
      if (w.fly) { const q = w.fly.q, a = P(w.fly.x, w.fly.z), b = P(s.yx, s.yz, 1.2); g.globalAlpha = 1; g.save(); g.translate(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q - Math.sin(q * Math.PI) * 50); g.rotate(q * 7); g.scale(u, u); cheese(g, 0, .3, .8); g.restore(); }
      g.globalAlpha = 1; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = "rgba(255,255,255,.8)"; for (let i = 0; i < 34; i++) { const q = (i * 61 % 97) / 97, r = 1 + (i % 3) * .7; const x = ((q * W + Math.sin(w.t + i) * 14 - cx * 7 * r) % W + W) % W, y = (((i * 37 % 89) / 89 * H + w.t * 34 * r - (w.calm ? 0 : cz * 5 * r)) % H + H) % H; g.fillRect(x, y, r * 1.5, r * 1.5); }      // falling snow
      if (s.t > WAKE && !s.caught && !w.poster) { const q = P(s.yx, s.yz); if (q[1] < 60 && H > 480) { const x = clamp(q[0], 40, W - 40), y = 124 + Math.sin(w.t * 9) * 3; g.fillStyle = "rgba(14,16,58,.55)"; oval(g, x, y, 34, 20); g.fill(); g.fillStyle = "#ffe45c"; for (const e of [-1, 1]) { oval(g, x + e * 12, y, 7, w.t % 3 < .12 ? 1 : 8); g.fill(); } g.fillStyle = "#1b1036"; for (const e of [-1, 1]) { oval(g, x + e * 12, y + 2, 3, 4); g.fill(); } } }      // only his eyes, when he is too far back to see
    };
    return { size, draw, P: (...a) => P(...a) };
  };
  const still = (s, m, more) => ({ s, m, cx: s.x, t: 1, calm: true, trail: [], prints: [], bits: [], flags: [], steps: 1, taken: new Set(), shake: new Map(), ...more });
  const poster = (cv, day) => {
    const m = mountain(day), s = skier(), R = cv.getBoundingClientRect(), v = view(cv); s.z = ZONE * 1.4 + 3; s.t = 9; s.a = .5; s.dir = 1; const clear = () => { for (let j = -1; j < 3; j++) for (let i = -1; i < 2; i++) { const o = m.at(Math.floor(s.x / CW) + i, Math.floor(s.z / CH) + j); if (o && Math.abs(o.x - s.x) < 2.4 && o.z > s.z - 5 && o.z < s.z + 6) return false; } return true; }; for (let i = 0; i < 80 && !clear(); i++) s.x += 1.5; s.yz = s.z - 2.6; s.yx = s.x - 1.9;
    const trail = []; for (let i = 0; i < 24; i++) trail.push([s.x - Math.sin(.5 - i * .06) * i * .35, s.z - i * .4]); trail.reverse(); const bits = [], r = mix(5, 5, 5); for (let i = 0; i < 40; i++) bits.push({ x: s.x - r() * 1.4, z: s.z - r() * .8, h: r() * .8, r: .04 + r() * .1, life: 1 });
    v.size(R.width || 360, R.height || 260, Math.min(2, devicePixelRatio || 1), true); v.draw(still(s, m, { trail, bits, poster: true }));
  };

  // ---------- The game ----------
  const CSS = `
  .yc { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #7f9cda; color: #1b1b4d; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .yc canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; } .yc:focus { outline: none; }
  .yc button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .yc button:active { transform: scale(.97); } .yc :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; }
  .yc .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(10px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 104px 1fr 104px; gap: 8px 6px; align-items: center; pointer-events: none; }
  .yc .top > div { display: flex; gap: 8px; } .yc .top > div:nth-child(3) { justify-content: flex-end; }
  .yc .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(19,18,66,.88); color: #fff; padding: 0; display: grid; place-items: center; } .yc .top .sos { background: #d92d20; font-size: .86rem; } .yc .top button svg { width: 24px; height: 24px; }
  .yc .top .far { justify-content: center; align-items: center; height: 48px; background: rgba(19,18,66,.88); color: #fff; border-radius: 16px; font-size: 1.4rem; font-weight: 900; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .yc .top .chase { grid-column: 1 / -1; gap: 10px; align-items: center; height: 34px; padding: 0 10px; border-radius: 17px; background: rgba(19,18,66,.88); }
  .yc .bar { position: relative; flex: 1; height: 8px; border-radius: 4px; background: linear-gradient(90deg, #4f5aa8 45%, #ffb02e 78%, #ff4d5e); margin-right: 16px; } .yc .bar i, .yc .bar img { position: absolute; top: 50%; width: 30px; height: 30px; margin: -15px; } .yc .bar i { left: 0; } .yc .bar svg { width: 30px; height: 30px; display: block; } .yc .bar img { left: 100%; border-radius: 50%; border: 2px solid #5ee7ff; background: #0b2239; box-sizing: border-box; }
  .yc .top:has(~ .veil:not([hidden])) .chase { visibility: hidden; }
  .yc .bag { display: flex; gap: 3px; } .yc .bag svg { width: 22px; height: 20px; opacity: .25; filter: grayscale(1); } .yc .bag .on { opacity: 1; filter: none; }
  .yc .shout { position: absolute; z-index: 2; left: 8px; right: 8px; top: 49%; text-align: center; overflow-wrap: anywhere; font-weight: 900; font-size: 1.8rem; pointer-events: none; opacity: 0; color: #1b1b4d; text-shadow: 0 0 8px #fff, 0 0 3px #fff, 0 2px 0 #fff; } .yc .shout.on { animation: ycUp .85s ease-out; } .yc .shout.bad { color: #a4123a; } .yc .shout.big { font-size: 5.5rem; top: 42%; }
  @keyframes ycUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 18% { opacity: 1; transform: none; } 65% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px); } }
  .yc .hint { position: absolute; z-index: 1; left: 0; right: 0; bottom: calc(26px + env(safe-area-inset-bottom, 0px)); text-align: center; pointer-events: none; transition: opacity .4s; opacity: 0; } .yc .hint span { display: inline-block; padding: 10px 18px; border-radius: 22px; background: rgba(19,18,66,.88); color: #fff; font-weight: 900; }
  .yc .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(76px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(17,16,66,.5); touch-action: pan-y; } .yc .veil[hidden], .yc [hidden] { display: none !important; }
  .yc .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(8,6,48,.45); } .yc .face { width: 96px; height: 96px; margin: -52px auto 2px; } .yc .face svg { width: 100%; height: 100%; display: block; filter: drop-shadow(0 3px 6px rgba(20,16,70,.35)); }
  .yc h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; } .yc .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #42426f; }
  .yc .box .beat { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 6px; font-size: 1.15rem; font-weight: 900; color: #6a3fb0; overflow-wrap: anywhere; } .yc .beat b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .yc .dist { font-size: 3.3rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .yc .dist small { font-size: 1.3rem; letter-spacing: 0; margin-left: 5px; } .yc .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .yc .stars svg { width: 40px; height: 40px; fill: #dcdcee; } .yc .stars .on { fill: #ffb81c; }
  .yc dl { margin: 12px 0 0; display: grid; gap: 6px; } .yc dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #efedfb; font-weight: 800; text-align: left; } .yc dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .yc .acts { display: grid; gap: 8px; margin-top: 14px; } .yc .acts button { min-height: 54px; border-radius: 18px; background: #e8e6f8; color: #1b1b4d; } .yc .acts .go { background: #5b34a8; color: #fff; font-size: 1.12rem; } .yc .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-width: 350px) { .yc .top .far { font-size: 1.1rem; } } @media (max-height: 640px) { .yc .face { display: none; } .yc .box { padding: 14px; } }
  @media (prefers-reduced-motion: reduce) { .yc .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.5 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.5 9l5.5 6M22 9l-5.5 6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
    star: '<path d="M12 1.8l3.1 6.7 7.3.8-5.4 5 1.5 7.2L12 17.9l-6.5 3.6L7 14.3l-5.4-5 7.3-.8z"/>', cheese: '<svg viewBox="0 0 26 22"><path d="M1 10L16 1q9 2 9 9v10H1z" fill="#ffd447"/><path d="M1 10h24v10H1z" fill="#f0a71c"/><circle cx="8" cy="15" r="2" fill="#c97c08"/><circle cx="18" cy="14" r="2.5" fill="#c97c08"/></svg>' };
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let best = (o.best && o.best.t) || 0;      // best: { t } of today, in metres
    if (!document.getElementById("ycCss")) { const s = document.createElement("style"); s.id = "ycCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : "");      // the score to beat, asked again before every go
    const el = document.createElement("div"), was = document.activeElement; el.className = "yc game-full"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Yeti chase");
    el.innerHTML = `<canvas aria-label="Stan skiing down a moonlit slope with a yeti behind him"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="far">0 m</div><div><button class="snd" type="button"></button></div>
      <div class="chase" aria-hidden="true"><div class="bar"><i>${YETI}</i><img src="stan.svg" alt=""></div><div class="bag">${IC.cheese.repeat(3)}</div></div></div>
      <div class="shout" aria-live="off"></div><div class="hint"><span>Tap to turn</span></div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("game-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), V = view(cv), far = $(".far"), bar = $(".bar"), mark = $(".bar i"), bag = [...el.querySelectorAll(".bag svg")], flash = $(".shout"), veil = $(".veil"), box = $(".box");
    let m, s, w, mode = "card", raf = 0, last = 0, acc = 0, T = 0, count = 0, lastN = 0, ended = 0, taps = 0, slow = 0, dpr = Math.min(2, devicePixelRatio || 1), sentM = -1, sentC = -1, foot = 0, snore = 0;

    // ----- Sound -----
    let ac = null, out, noise, hissG, hissF, sound = o.sound !== false; const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; hissF = ac.createBiquadFilter(); hissF.type = "bandpass"; hissF.Q.value = .6; hissG = ac.createGain(); hissG.gain.value = 0; n.connect(hissF); hissF.connect(hissG); hissG.connect(out); n.start(); } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, at = 0, len = .16, vol = .16, type = "triangle", to) => { if (!ready()) return; const q = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + at; q.type = type; q.frequency.setValueAtTime(hz, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(v); v.connect(out); q.start(t); q.stop(t + len + .02); };
    const puff = (hz, len, vol) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime; n.buffer = noise; f.type = "lowpass"; f.frequency.value = hz; v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random()); n.stop(t + len); };
    const roar = () => { note(120, 0, .8, .2, "sawtooth", 62); note(151, .03, .7, .12, "sawtooth", 80); puff(700, .8, .25); };
    const wind = () => { if (!ac) return; const t = ac.currentTime; hissG.gain.setTargetAtTime(ready() && mode === "run" && !s.air ? clamp(s.v / 20, 0, 1) * .04 + Math.abs(s.a) * s.v * .005 : 0, t, .05); hissF.frequency.setTargetAtTime(450 + s.v * 45 + Math.abs(s.a) * 1500, t, .06); };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    // ----- What happens on the way down -----
    const say = (text, cls = "") => { flash.textContent = text; flash.className = "shout " + cls; void flash.offsetWidth; flash.classList.add("on"); };
    const spray = (n, x, z, up, spread, more) => { for (let i = 0; i < n && w.bits.length < 200; i++) w.bits.push({ x: x + (Math.random() - .5) * .5, z, h: .1, vx: (Math.random() - .5) * spread, vz: s.v * .6 * Math.random(), vh: Math.random() * up, r: .04 + Math.random() * .1, life: .3 + Math.random() * .4, ...more }); };
    const hearts = (n, x, z, h) => { for (let i = 0; i < n; i++) w.bits.push({ x: x + (Math.random() - .5) * 2.4, z, h: h + Math.random(), vx: (Math.random() - .5) * 1.4, vz: 0, vh: 1.2 + Math.random() * 1.6, r: .16 + Math.random() * .16, life: .9 + Math.random() * .9, float: 1, heart: 1, c: ["#ff4d7a", "#ff8fb1", "#e63950"][i % 3] }); };
    const event = (what, q) => {
      if (what === "wake") { say("He's awake!", "bad"); roar(); buzz([40, 40, 80]); }
      if (what === "close") { say("Close!"); note(900, 0, .12, .08, "sine", 1500); }
      if (what === "crash") { say({ tree: "Timber!", rock: "Ouch!", log: "Tripped!" }[q.k], "bad"); puff(500, .6, .5); note(300, 0, .5, .12, "triangle", 70); spray(50, s.x, s.z, 5, 7); if (q.k === "tree") w.shake.set(q.id, 1); buzz([60, 40, 90]); }
      if (what === "jump") { say("Whee!"); note(330, 0, .5, .14, "sine", 990); }
      if (what === "land") { puff(700, .3, .3); spray(22, s.x, s.z, 3, 5); }
      if (what === "cheese") { w.taken.add(q.id); say("Cheese!"); note(784, 0, .12, .14); note(1175, .08, .22, .14); buzz(20); }
      if (what === "throw") { w.fly = { x: s.x, z: s.z, q: 0 }; say("Yeti snack!"); note(500, 0, .3, .12, "sine", 1100); for (let i = 0; i < 7; i++) note(170 + (i % 2) * 40, .35 + i * .18, .08, .14, "square", 90); hearts(5, s.yx, s.yz, 2.4); }
      if (what === "eaten") roar();
      if (what === "caught") { mode = "end"; ended = 0; say("Caught!", "bad"); note(200, 0, .3, .2, "triangle", 90); [392, 523, 659, 784].forEach((h, i) => note(h, .45 + i * .13, .34, .14)); buzz([80, 60, 160]); spray(30, s.x, s.z, 4, 6); hearts(8, s.x, s.z, 1.5); }
    };
    // Lantern signs: every 250 metres, this phone's best, and the names of the others at the distance they reached
    const signs = () => { const f = []; for (let z = 250; z <= MAX; z += 250) f.push({ z, text: fmt(z) + " m", c: "#ffd35c", ink: "#3b2a00" }); if (best > 5) f.push({ z: best, text: "Your best", c: "#5ee7ff", ink: "#06304a", mine: true }); for (const q of (o.others ? o.others() : []).slice(0, 40)) if (q.t > 5) f.push({ z: q.t + .1, text: q.nick.length > 18 ? q.nick.slice(0, 17) + "…" : q.nick, who: q.nick, c: "#ff8fb1", ink: "#4a0d26", name: true }); return f; };
    const paint = () => {
      w.s = s; w.t = T; V.draw(w); const d = score(s) * (s.z >= 1); if (d !== sentM) far.textContent = fmt(sentM = d) + " m"; if (s.cheese !== sentC) { sentC = s.cheese; bag.forEach((b, i) => b.classList.toggle("on", i < sentC)); }
      mark.style.transform = `translateX(${((1 - clamp((gapOf(s) - 1) / (LEAD - 1), 0, 1)) * (bar.clientWidth - 26)).toFixed(1)}px)`;
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      // A phone that can't keep up gets a slightly less sharp picture instead of a jerky one
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; V.size(el.clientWidth, el.clientHeight, dpr); } }
      if (mode === "count") { count -= dt; const n = Math.ceil(count / .7); if (n > 0 && n !== lastN) { lastN = n; say(String(n), "big"); note(440, 0, .18, .16, "sine"); } if (count <= 0) { mode = "run"; say("Go!", "big"); note(880, 0, .4, .18, "sine"); acc = 0; } }
      if (mode === "run") {
        acc += dt; while (acc >= DT && mode === "run") {
          acc -= DT; step(s, m, event); w.cx += (s.x + s.a * 3.4 - w.cx) * (1 - Math.exp(-5 * DT)); const e = w.trail[w.trail.length - 1];
          if (!e || s.z - e[1] > .3) { w.trail.push([s.x, s.z, s.air > 0 || s.down > 0]); if (w.trail.length > 90) w.trail.shift(); }
          if (s.t > WAKE && s.eat <= 0) { w.steps += (9 + s.t * .03) * DT; const k = Math.floor(w.steps / Math.PI); if (k !== foot) { foot = k; w.prints.push([s.yx + (k % 2 ? .45 : -.45), s.yz]); if (w.prints.length > 24) w.prints.shift(); const near = clamp(1 - gapOf(s) / 26, 0, 1); if (near > 0) { note(74 + near * 16, 0, .13, .05 + near * .24, "sine", 40); } const g = m.at(Math.floor(s.yx / CW), Math.floor(s.yz / CH)); if (g && g.k === "tree" && Math.abs(g.x - s.yx) < 1.8) { w.shake.set(g.id, 1); if (gapOf(s) < 16) spray(8, g.x, g.z, 3, 4, { h: 2, vz: 0 }); } } }
          else if (s.eat > 0) w.steps += 7 * DT;
        }
        if (!s.down && !s.air && Math.abs(s.a) > .2) spray(Math.round(dt * 110 * Math.abs(s.a)), s.x - Math.sign(s.a) * .3, s.z - .2, 2.2, 2, { vz: 0 });
        for (const f of w.flags) if (f.x == null && f.z < s.z + 48) { const d = Math.max(0, f.z - s.z); f.x = s.x + Math.tan(s.a * .5) * d * .5 + (f.name ? -3 : f.mine ? 3 : 0) + Math.sin(f.z) * 1.5; }
        for (const f of w.flags) if (!f.past && s.z > f.z) { f.past = 1; if (f.mine) { say("New best!"); [659, 880, 1319].forEach((h, i) => note(h, i * .09, .25, .13)); } else if (f.name) { say("You passed " + f.who + "!"); note(660, 0, .1, .1); note(990, .08, .2, .1); } }
      } else if (mode === "count" && s.z < 1) { snore -= dt; if (snore < 0) { snore = .6; w.bits.push({ x: s.yx + 1, z: s.yz, h: 2.2, vx: .6, vz: 0, vh: 1, r: .7, life: 1.2, float: 1, z8: 1 }); } }
      if (mode === "end") { ended += dt; w.zoom = calm ? 0 : Math.min(1, ended / .7) ** .6; w.cx += (s.x - w.cx) * Math.min(1, dt * 6); if (Math.random() < dt * 5) hearts(1, s.x, s.z, 2.6); if (ended > .8 && ended - dt <= .8) say("Yeti hug!"); }
      for (const [k, v] of w.shake) v > dt ? w.shake.set(k, v - dt) : w.shake.delete(k); if (w.fly && (w.fly.q += dt * 2.6) >= 1) w.fly = null;
      for (const b of w.bits) { b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt; if (!b.float) b.vh -= 9 * dt; b.h = Math.max(0, b.h + b.vh * dt); } w.bits = w.bits.filter((b) => b.life > 0);
      wind(); paint(); if (mode === "end" && ended > 2) finish();
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; wind(); };
    const fresh = () => { askGoal(); m = mountain(day); s = skier(); w = still(s, m, { cx: 0, calm, flags: signs(), steps: 0, zoom: 0 }); T = 0; acc = 0; foot = 0; snore = 0; taps = 0; sentM = sentC = -1; };
    const hint = (on) => { const h = $(".hint"); if (h) h.style.opacity = on ? 1 : 0; };
    const toCount = () => { veil.hidden = true; mode = "count"; count = 2.1; lastN = 0; el.focus({ preventScroll: true }); go(); }, start = () => { if (o.may && !o.may()) return; wake(); fresh(); hint(true); toCount(); };
    const card = (inner) => { box.innerHTML = inner; veil.hidden = false; veil.scrollTop = 0; hint(false); const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); }, on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const intro = () => { mode = "card"; fresh(); paint(); card(`<div class="face">${YETI}</div><h2>Yeti chase</h2><p>Stan has woken the yeti! Ski as far as you can before he catches up.</p><p><b>Tap anywhere to turn.</b> Short turns are fast. Long ones across the hill let the yeti gain on you. On a computer, use the space bar or the arrow keys.</p><p>Pick up cheese. Stan throws it when the yeti gets close.</p>${best || goal ? `<dl>${goalRow()}${best ? `<div><dt>Your best today</dt><dd>${fmt(best)} m</dd></div>` : ""}</dl>` : ""}<div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>`); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run" && mode !== "count") return; mode = "pause"; halt(); card(`<div class="face">${YETI}</div><h2>Paused</h2><p>The yeti is tying his scarf.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); toCount(); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); const d = score(s), st = starsFor(d), old = best, isBest = d > old; if (isBest) best = d;
      // The page answers { title, beat: [words, distance], note } for the top of the card, `later` = a promise of a newer one, `button` + `press` = saving, which answers the same with `saved`
      const after = (o.onFinish && o.onFinish({ t: d, stars: st, best: isBest })) || {}, next = STARS[st - 1];
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"><span></span><b></b></p><div class="dist">${fmt(d)}<small>m</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl>${old && !isBest ? `<div><dt>Your best today</dt><dd>${fmt(old)} m</dd></div>` : ""}${next ? `<div><dt>Next star</dt><dd>${fmt(next)} m</dd></div>` : ""}${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Ski again">${o.again ? o.again("Ski again") : "Ski again"}</button>${after.button ? '<button class="sav" type="button"></button>' : ""}<div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const ttl = box.querySelector(".ttl"), beat = box.querySelector(".beat"), line = box.querySelector(".rank"), sav = box.querySelector(".sav"); let news = 0;
      const tell = (r) => { if (r.goal && box.querySelector("dl")) { const q = box.querySelector(".goal"); if (q) q.outerHTML = r.goal; else box.querySelector("dl").insertAdjacentHTML("beforeend", r.goal); } ttl.textContent = r.title || (isBest && old ? "New best!" : "He only wanted a hug!"); beat.firstChild.textContent = r.beat ? r.beat[0] : ""; beat.lastChild.textContent = r.beat && r.beat[1] ? r.beat[1] : ""; beat.hidden = !r.beat; line.textContent = r.note || ""; line.hidden = !r.note; };
      tell(after); if (after.later) after.later.then((r) => { if (r && !news) tell(r); });
      if (sav) { sav.textContent = after.button; sav.addEventListener("click", async () => { sav.disabled = true; const r = await after.press(); news = 1; tell(r); if (r.saved) sav.remove(); else sav.disabled = false; }); } on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults));
      // Someone still tapping when the card arrives must not press a button on it by accident
      box.inert = true; setTimeout(() => { box.inert = false; const b = box.querySelector(".go"); if (b && mode === "card" && !covered()) b.focus({ preventScroll: true }); }, 700); };

    // ----- Fingers and keys: every tap swaps the turn. On a keyboard the arrows also pick a side. -----
    const turn = (d) => { if (mode !== "run" || s.down > 0) return; if (d) { if (s.dir === d) return; s.dir = d; } else tap(s); puff(2600, .12, .07); if (++taps === 3) hint(false); };
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); wake(); turn(); }); cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)");      // the SOS or nickname box is on top
    const onKey = (e) => { if (covered() || e.repeat) return; const k = e.key.toLowerCase(), playing = mode !== "card" && mode !== "pause"; if (playing && [" ", "enter", "arrowdown", "arrowup", "arrowleft", "arrowright", "a", "d"].includes(k)) { if ((k === " " || k === "enter") && e.target.closest && e.target.closest("button")) return; e.preventDefault(); turn(k === "arrowleft" || k === "a" ? -1 : k === "arrowright" || k === "d" ? 1 : 0); }
      else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (mode === "run" || mode === "count") pause(); else if (k === "escape" && mode === "card") done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause(), onSize = () => { V.size(el.clientWidth, el.clientHeight, dpr); if (!raf) paint(); };
    const shut = () => { live = null; halt(); removeEventListener("popstate", onPop); removeEventListener("keydown", onKey); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("game-on"); el.remove(); };
    // The phone's Back button and Android's swipe from the edge do nothing during play (only the pause button pauses), and close the game when a card is showing
    let gone = false; const onPop = () => { if (veil.hidden) { history.pushState({ yeti: 1 }, ""); } else { gone = true; done(); } };
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); }, done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ yeti: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", onKey); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode !== "card" && mode !== "pause") el.focus({ preventScroll: true }); });
    live = shut; fresh(); V.size(el.clientWidth, el.clientHeight, dpr); paintSnd(); intro();
    if (o.debug) o.debug({ get s() { return s; }, get m() { return m; }, get w() { return w; }, get mode() { return mode; }, get dpr() { return dpr; }, turn });
  };
  window.Yeti = { play, poster, starsFor, fmt, MAX, _sim: { mountain, skier, step, tap, score, gapOf, DT } };
})();

if (window.StanGames) StanGames.add({
  id: "yeti", name: "Yeti chase", emoji: "👣", engine: () => window.Yeti, unit: "m", thing: "distance", card: "Today's yeti chase",
  desc: "A yeti is after Stan. Tap to turn, dodge what's in the way and see how far you get.",
  about: "Ski as far as you can before the yeti catches Stan. A new mountain every day, the same for everyone.", picture: "A yeti running after Stan on a moonlit slope",
  rule: "The longest distance wins.", play: "Ski", again: "Ski again", goes: "Runs today", first: "First one today!", top: "longest"
});
