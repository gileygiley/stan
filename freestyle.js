// Stan's Freestyle. Tricks off ten jumps. Everything is drawn and sounded here in code: nothing to download, so it works with no signal.
// Freestyle.play({ day, best, sound, onFinish, onSound, onSos, onResults, onClose }) opens it (best = { t: score }). Freestyle.par(day) is the target score, Freestyle.poster(canvas, day) a still picture.
// Everyone gets the same ten jumps on the same day: they are worked out from the date alone. It is about tricks, not distance: how far he flies scores nothing.
(() => {
  "use strict";
  // Changing the jumps, the tricks or the points changes everyone's scores for that day, and may need the freestyle limit in worker/stan-results.js changed too (40,000; the best possible run is about 30,000).
  const DT = 1 / 120, V = 13, G = 7, SLOPE = .26, STRIP = 5, MAXX = 5, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (u) => u * u * (3 - 2 * u), pts = (n) => n.toLocaleString("en-GB");
  const rng = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // t = seconds a trick takes, p = its points. A grab is held for as long as the finger stays down: HELD points for every extra second
  const TRICKS = { back: { name: "Back flip", t: .75, p: 200 }, front: { name: "Front flip", t: .85, p: 240 }, spin: { name: "Spin", t: .6, p: 150 }, grab: { name: "Grab", t: .45, p: 100 } }, KINDS = Object.keys(TRICKS);
  const HELD = 200, LETGO = .15, ALL4 = 500;
  // air = seconds in the air without a pop, h = height of the lip in metres
  const SIZES = { S: { name: "SMALL", air: 1.15, h: 1.2, c: "#0f8a4b" }, M: { name: "MEDIUM", air: 1.6, h: 1.8, c: "#1769d6" }, L: { name: "LARGE", air: 2.1, h: 2.6, c: "#d92d20" }, X: { name: "BIG AIR", air: 2.6, h: 3.4, c: "#0b2a45" } };

  // ---------- The day's jumps ----------
  const course = (day) => {
    const r = rng("stan-freestyle-" + day), mid = ["S", "S", "M", "M", "M", "L", "L", "X"];
    for (let i = mid.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [mid[i], mid[j]] = [mid[j], mid[i]]; }
    let x = 48; const jumps = ["S", ...mid, "X"].map((k) => { const z = SIZES[k], up = G * z.air / 2 - z.h / z.air, len = V * 2 * z.h / up, lip = x + len; x = lip + V * (z.air + .4) + 24 + r() * 7; return { k, ...z, up, from: lip - len, lip, len }; });
    const end = x + 6, trees = [], fans = [];
    for (let q = -30; q < end + 60; q += 2.6) if (r() < .8) trees.push({ x: q + r() * 2, h: 3.6 + r() * 3.4, v: r() < .5 ? 0 : 1 });
    for (const j of jumps) for (let i = 0; i < 5; i++) fans.push({ x: j.lip + V * j.air * (.45 + r() * .55), c: ["#ff5a4f", "#ffd35c", "#5ee7ff", "#ff8fb1", "#5df2b0", "#b9a2ff"][Math.floor(r() * 6)], p: r() * TAU, b: r() });
    return { jumps, end, trees, fans };
  };
  const ground = (c, x) => { for (const j of c.jumps) if (x >= j.from && x <= j.lip) { const u = (x - j.from) / j.len; return j.h * u * u; } return 0; };      // metres above the plain slope

  // ---------- Skiing and tricks: fixed small steps, so it is the same on a slow and a fast phone ----------
  // r = height above the plain slope, rv = how fast that changes, trick = {k, t, out}, list = finished tricks of this jump
  const rider = () => ({ x: 0, v: 9, r: 0, rv: 0, t: 0, air: 0, fly: false, n: 0, trick: null, next: null, hold: false, list: [], pop: 0, popped: false, score: 0, mult: 1, clean: 0, falls: 0, top: 0, down: 0, safe: 0, done: false });
  const upcoming = (s, c) => { const j = c.jumps[s.n]; return j && !s.fly && !s.down && j.lip - s.x < j.len + 4 ? j : null; };
  // A finger or the space bar goes down: a pop when it is close to the lip. One try for each jump
  const press = (s, c, ev) => {
    if (s.popped || s.down > 0 || s.done) return;
    if (s.fly) { if (s.air < .08) { s.popped = true; s.pop = .6; s.rv += .72; if (ev) ev("pop", s.pop); } return; }
    const j = upcoming(s, c); if (!j) return;
    s.popped = true; const d = j.lip - s.x; s.pop = d <= STRIP ? 1 - d / STRIP * .6 : 0; if (ev) ev(s.pop ? "pop" : "early", s.pop);
  };
  // A swipe: starts the trick, or lines it up behind the one he is doing. On the ramp it waits for the take-off
  const act = (s, c, k) => { if (s.down > 0 || s.done) return; if (s.fly || upcoming(s, c)) { s.next = k; s.hold = k === "grab"; } };
  const worth = (list) => { const seen = {}; let sum = 0; for (const q of list) { sum += seen[q.k] ? q.p / 2 : q.p; seen[q.k] = 1; } return sum + (Object.keys(seen).length === KINDS.length ? ALL4 : 0); };
  const step = (s, c, ev) => {
    s.t += DT; s.safe = Math.max(0, s.safe - DT);
    if (s.down > 0) { s.down -= DT; s.v = Math.max(3, s.v - 12 * DT); if (s.down <= 0) s.safe = 1; }
    else if (!s.fly) s.v += ((s.done ? 2.5 : V) - s.v) * (1 - Math.exp(-(s.done ? 1.6 : 2.4) * DT));
    s.x += s.v * DT; const j = c.jumps[s.n];
    if (!s.fly) {
      s.r = ground(c, s.x);
      if (j && s.x >= j.lip) { s.fly = true; s.air = 0; s.r = j.h; s.rv = j.up + s.pop * 1.2; s.list = []; s.trick = null; if (ev) ev("off", j); }
    } else {
      s.air += DT; s.rv -= G * DT; s.r += s.rv * DT;
      const q = s.trick;
      if (q) {
        q.t += DT; const T = TRICKS[q.k]; let end = q.t >= T.t;
        if (q.k === "grab") { if (q.out) end = q.t >= q.out + LETGO; else { if (q.t >= T.t && !s.hold) q.out = q.t; end = false; } }
        if (end) { const p = T.p + (q.k === "grab" ? Math.floor((q.out - T.t) * HELD / 10) * 10 : 0), again = s.list.some((o) => o.k === q.k); s.list.push({ k: q.k, p }); s.trick = null; if (ev) ev("trick", q.k, again ? p / 2 : p); }
      }
      if (!s.trick && s.next) { s.trick = { k: s.next, t: 0, out: 0 }; s.next = null; if (ev) ev("start", s.trick.k); }
      if (s.r <= 0) land(s, ev);
    }
    if (!s.done && s.x >= c.end) { s.done = true; if (ev) ev("finish"); }
  };
  const land = (s, ev) => {
    const q = s.trick, u = !q ? 1 : q.k === "grab" ? (q.out ? .9 : q.t / TRICKS.grab.t) : q.t / TRICKS[q.k].t; let how = "clean", got = 0;
    if (q && u >= .15) { if (u >= .85 && !(q.k === "grab" && !q.out)) { how = "wobbly"; s.list.push({ k: q.k, p: TRICKS[q.k].p }); } else how = "crash"; }
    s.fly = false; s.r = 0; s.n++; s.trick = s.next = null; s.hold = false; const n = s.list.length, was = s.mult;
    if (how === "crash") { s.down = 1.3; s.falls++; s.mult = 1; }
    else if (n) {
      const sum = worth(s.list) + Math.round(s.pop * 10) * 10; got = Math.round((how === "wobbly" ? sum / 2 : sum * was) / 10) * 10; s.score += got; s.top = Math.max(s.top, got);
      if (how === "clean") { s.clean++; s.mult = Math.min(MAXX, s.mult + 1); }
    }
    const all = worth(s.list) >= ALL4 && new Set(s.list.map((o) => o.k)).size === KINDS.length; s.pop = 0; s.popped = false; if (ev) ev("land", { how, got, n, was, all });
  };

  // ---------- Stan's target: a careful run, with different tricks that leave time to spare ----------
  const PLANS = []; (function add(list, left) { PLANS.push(list); left.forEach((k, i) => add([...list, k], left.filter((_, j) => j !== i))); })([], KINDS);
  const time = (list) => list.reduce((a, k) => a + TRICKS[k].t + (k === "grab" ? LETGO : 0), 0);
  const plan = (j, spare) => PLANS.filter((l) => time(l) <= j.air - spare).sort((a, b) => worth(b.map((k) => ({ k, p: TRICKS[k].p }))) - worth(a.map((k) => ({ k, p: TRICKS[k].p }))) || time(a) - time(b))[0];
  const pilot = (spare, popAt) => { let at = -1, todo = []; return (s, c) => {
    const j = c.jumps[s.n]; if (!j || s.down > 0) return; if (at !== s.n) { at = s.n; todo = plan(j, spare).slice(); }
    if (!s.fly && popAt && j.lip - s.x <= popAt) press(s, c, s.ev);
    if (s.fly && s.air > .12 && !s.trick && !s.next && todo.length) act(s, c, todo.shift());
    if (s.trick && s.trick.k === "grab" && s.trick.t >= TRICKS.grab.t) s.hold = false; }; };
  const pars = {};
  const par = (day) => { if (pars[day]) return pars[day]; const c = course(day), s = rider(), p = pilot(.3, 0); while (!s.done && s.t < 200) { p(s, c); step(s, c); } return (pars[day] = Math.round(s.score / 100) * 100); };
  const starsFor = (n, day, p = par(day)) => { return n >= p ? 3 : n >= p * .45 ? 2 : 1; };

  // ---------- Pictures ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  let TREES = null;
  const treeSprites = () => TREES || (TREES = [0, 1].map((v) => {
    const c = canvas(150, 220), g = c.getContext("2d"), dark = v ? "#1c5a55" : "#17504f", lit = v ? "#2b7a6d" : "#266d63";
    g.fillStyle = "#5b4636"; g.fillRect(69, 180, 13, 40);
    [[64, 188, 78], [52, 143, 74], [38, 99, 66], [25, 58, 54]].forEach(([w, y, h]) => {
      g.fillStyle = dark; g.beginPath(); g.moveTo(75, y - h); g.quadraticCurveTo(75 + w * .35, y - h * .3, 75 + w, y); g.quadraticCurveTo(75, y + 9, 75 - w, y); g.quadraticCurveTo(75 - w * .35, y - h * .3, 75, y - h); g.fill();
      g.fillStyle = lit; g.beginPath(); g.moveTo(75, y - h); g.quadraticCurveTo(75 + w * .35, y - h * .3, 75 + w, y); g.quadraticCurveTo(75 + w * .5, y + 7, 77, y + 4); g.quadraticCurveTo(88, y - h * .4, 75, y - h); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(75, y - h); g.quadraticCurveTo(75 + w * .35, y - h * .3, 75 + w, y); g.quadraticCurveTo(75 + w * .62, y - 9, 75 + w * .48, y - 15); g.quadraticCurveTo(75 + w * .3, y - 12, 75 + w * .2, y - h * .42); g.quadraticCurveTo(75 - w * .02, y - h * .36, 75 - w * .2, y - h * .42); g.quadraticCurveTo(72, y - h * .7, 75, y - h); g.fill();
    });
    return c;
  }));
  // Stan from the side, in metres, skis at 0,0 and facing right. yaw = how far round he has turned, low = 0 standing to 1 tucked, grab = 0 to 1, arms = 0 to 1 raised
  // Each part has a place forward (f), towards us (l) and up (h), so one drawing works all the way round a spin
  const drawStan = (g, yaw, low, grab, arms) => {
    const co = Math.cos(yaw), si = Math.sin(yaw), X = (f, l) => f * co - l * si, Z = (f, l) => f * si + l * co, parts = [], put = (z, f) => parts.push([z, f]);
    const mix = (a, b, u) => a + (b - a) * u, hip = [mix(-.1, -.34, low), mix(.88, .56, low)], knee = [mix(.16, .34, low), mix(.46, .42, low)], sh = [mix(.08, .16, low), mix(1.42, 1.06, low)], hd = [mix(.16, .3, low), mix(1.74, 1.36, low)];
    g.lineCap = "round"; g.lineJoin = "round";
    const line = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0][0], -pts[0][1]); if (pts.length === 3) g.quadraticCurveTo(pts[1][0], -pts[1][1], pts[2][0], -pts[2][1]); else g.lineTo(pts[1][0], -pts[1][1]); g.stroke(); };
    for (const l of [-1, 1]) {
      const o = l * .17, cross = grab * l * .34;
      put(Z(0, o) - .6, () => {      // ski, with a turned-up tip. The two cross in a grab
        const a = [X(-.82, o + cross), .03 + grab * .22], b = [X(.88, o - cross), .03 - grab * .1], tip = [X(1.02, o - cross * 1.1), .17 - grab * .08];
        g.strokeStyle = "#0b2a45"; g.lineWidth = .11; g.beginPath(); g.moveTo(a[0], -a[1]); g.lineTo(b[0], -b[1]); g.lineTo(tip[0], -tip[1]); g.stroke(); line([[mix(a[0], b[0], .2), mix(a[1], b[1], .2) + .02], [mix(a[0], b[0], .8), mix(a[1], b[1], .8) + .02]], .045, l > 0 ? "#5ee7ff" : "#38bdf8");
      });
      put(Z(0, o), () => { const c = l * co >= 0 ? "#26344a" : "#1a2536"; line([[X(hip[0], l * .12), hip[1]], [X(knee[0] * 1.5, o), knee[1]], [X(0, o), .2]], .25, c); line([[X(-.02, o), .16], [X(.09, o), .14]], .19, "#e8eef4"); });
      const hand = l > 0 ? [mix(mix(.52, .1, arms), .02, grab), mix(.36 + arms * .35, .2, grab), mix(mix(sh[1] - .42, sh[1] + .5, arms), .2, grab)] : [mix(mix(.5, 0, arms), -.55, grab), mix(.36 + arms * .35, .6, grab), mix(mix(sh[1] - .4, sh[1] + .5, arms), sh[1] + .42, grab)];
      put(Z(.1, l * .34) * 1.4, () => {
        const hx = X(hand[0], l * hand[1]), hy = hand[2]; line([[hx, hy], [X(hand[0] - .55, l * (hand[1] + .1)), hy - .34 - .1 * (1 - grab)]], .04, "#94a3b8");
        line([[X(sh[0], l * .26), sh[1] - .06], [X(mix(sh[0], hand[0], .5) - .1, l * .42), mix(sh[1], hy, .55) - .08], [hx, hy]], .2, l * co >= 0 ? "#0e8099" : "#0b5a6e"); g.fillStyle = "#1e293b"; g.beginPath(); g.arc(hx, -hy, .115, 0, TAU); g.fill();
      });
    }
    put(0, () => {      // jacket
      const w = .27 + .1 * Math.abs(si); g.fillStyle = "#0e7490"; g.strokeStyle = "#0e7490"; g.lineWidth = w * 2; g.beginPath(); g.moveTo(X(hip[0] + .03, 0), -(hip[1] + .16)); g.lineTo(X(sh[0], 0), -(sh[1] - .14)); g.stroke();
      const face = Math.abs(co); g.save(); g.translate((X(hip[0], 0) + X(sh[0], 0)) / 2, -(hip[1] + sh[1]) / 2 - .02); g.rotate(Math.atan2(sh[0] - hip[0], sh[1] - hip[1]) * co); g.scale(.01 * Math.max(.5, face), .01); g.fillStyle = "#5ee7ff"; g.font = "900 30px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("67", 0, 11); g.restore();
    });
    put(.02, () => {      // head: beard, goggles, hat and headband
      const x = X(hd[0], 0), y = -hd[1], d = X(1, 0), front = si > .25 ? 1 : 0; g.save(); g.translate(x, y);
      g.fillStyle = "#f1c2a5"; g.beginPath(); g.ellipse(0, .06, .24, .27, 0, 0, TAU); g.fill();
      if (Math.abs(d) > .3) { const k = Math.sign(d); g.beginPath(); g.moveTo(k * .2, .02); g.lineTo(k * .32, .12); g.lineTo(k * .2, .15); g.fill(); }
      if (si > -.75) { g.fillStyle = "#6b7280"; g.beginPath(); g.ellipse(d * .11, .22, .17, .13, 0, 0, TAU); g.fill(); }
      g.fillStyle = "#1e293b"; g.strokeStyle = "#38bdf8"; g.lineWidth = .035; g.beginPath(); g.moveTo(-.28, -.02); g.bezierCurveTo(-.31, -.4, .31, -.4, .28, -.02); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "#0f172a"; g.beginPath(); g.roundRect(-.29, -.12, .58, .17, .05); g.fill(); g.save(); g.scale(.01, .01); g.fillStyle = "#fff"; g.font = "900 15px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("STAN", -d * 5, 2); g.restore();
      if (si > -.75) { g.fillStyle = "#22c55e"; g.strokeStyle = "#0f172a"; g.lineWidth = .04; g.beginPath(); const w = front ? mix(.24, .4, (si - .25) / .75) : .22; g.roundRect(d * .16 - w / 2, .02, w, .16, .06); g.fill(); g.stroke(); }
      g.restore();
    });
    parts.sort((a, b) => a[0] - b[0]); for (const p of parts) p[1]();
  };

  const view = (cv) => {
    const g = cv.getContext("2d"); let W = 0, H = 0, q = 30, dpr = 1, back = null, wood = null, wx = 0, camX = 0, camY = 0;
    const size = (w, h, d, zoom = 1) => {
      W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); q = Math.max(18, Math.min(W, H * .62) / 11.2) * zoom; wx = W * (W > H ? .32 : .29);
      const bw = W * 1.5, hor = H * .6; back = canvas(bw * d, H * d); const b = back.getContext("2d"); b.scale(d, d);      // sky and mountains never change, so they are painted once
      const sky = b.createLinearGradient(0, 0, 0, hor); sky.addColorStop(0, "#1f86d6"); sky.addColorStop(1, "#cdebfb"); b.fillStyle = sky; b.fillRect(0, 0, bw, H);
      const sr = Math.min(W, H) * .5, sun = b.createRadialGradient(bw * .5, H * .22, 0, bw * .5, H * .22, sr); sun.addColorStop(0, "rgba(255,246,205,1)"); sun.addColorStop(.14, "rgba(255,240,190,.9)"); sun.addColorStop(.18, "rgba(255,240,200,.35)"); sun.addColorStop(1, "rgba(255,240,200,0)"); b.fillStyle = sun; b.fillRect(0, 0, bw, hor);
      const r = rng("freestyle-peaks"), range = (n, top, base, body, lit, snow) => { for (let i = 0; i <= n; i++) { const x = bw * (i + (r() - .5) * .5) / n, h = (base - top) * (.55 + r() * .45), w = h * (.8 + r() * .35), y = base - h, k = (r() - .5) * w * .2;
        b.fillStyle = body; b.beginPath(); b.moveTo(x - w, base); b.lineTo(x - w * .42, y + h * .5); b.lineTo(x - w * .3, y + h * .42); b.lineTo(x, y); b.lineTo(x + w * .36, y + h * .38); b.lineTo(x + w * .5, y + h * .45); b.lineTo(x + w, base); b.fill();
        b.fillStyle = lit; b.beginPath(); b.moveTo(x, y); b.lineTo(x + w * .36, y + h * .38); b.lineTo(x + w * .5, y + h * .45); b.lineTo(x + w, base); b.lineTo(x + k + w * .1, base); b.lineTo(x + k, y + h * .55); b.closePath(); b.fill();
        b.fillStyle = snow; b.beginPath(); b.moveTo(x, y); b.lineTo(x + w * .3, y + h * .32); b.lineTo(x + w * .15, y + h * .27); b.lineTo(x + w * .06, y + h * .42); b.lineTo(x - w * .05, y + h * .28); b.lineTo(x - w * .14, y + h * .36); b.lineTo(x - w * .22, y + h * .31); b.closePath(); b.fill(); } };
      range(6, H * .26, hor, "#8fbde0", "#b4d6ee", "#f2faff"); range(5, H * .38, hor + 20, "#6a9fca", "#93c0e0", "#ffffff"); b.fillStyle = "#b7d8ec"; b.fillRect(0, hor + 18, bw, H);
      wood = canvas(640 * d, 90 * d); const o = wood.getContext("2d"); o.scale(d, d); o.fillStyle = "#4a8a9e"; const rw = rng("wood"); for (let x = 0; x < 640; x += 7) { const h = 26 + rw() * 34; for (const s of [-640, 0, 640]) { o.beginPath(); o.moveTo(x + s - 11, 90); o.lineTo(x + s, 90 - h); o.lineTo(x + s + 11, 90); o.fill(); } } o.fillStyle = "#4a8a9e"; o.fillRect(0, 78, 640, 12);
    };
    const P = (x, r) => [wx + (x - camX) * q, camY + ((x - camX) * SLOPE - r) * q];
    // w: { s, c, t, calm, cam (how far the picture has moved up with him), trail, bits, look: {rot, yaw, low, grab, arms} }
    const draw = (w) => {
      const { s, c } = w; camX = s.x; camY = H * .6 + w.cam * q; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
      const pan = w.calm ? 0 : clamp(s.x / c.end, 0, 1.05) * W * .45; g.drawImage(back, -pan, Math.min(0, w.cam * q * .1 - 40), W * 1.5, H + 40);
      const ox = -((s.x * q * .3) % 640), wy = camY - 90 + W * .04 - w.cam * q * .5; for (let x = ox - 640; x < W; x += 640) g.drawImage(wood, x, wy - 20, 641, 90); g.fillStyle = "#4a8a9e"; g.fillRect(0, wy + 68, W, H);
      const a = s.x - wx / q - 1, b = s.x + (W - wx) / q + 1, T = treeSprites();
      for (const t of c.trees) if (t.x > a - 3 && t.x < b + 3) { const [x, y] = P(t.x, 0), h = t.h * q; g.drawImage(T[t.v], x - h * .34, y - h * .93, h * .68, h); }
      for (const n of c.fans) if (n.x > a && n.x < b) { const [x, y] = P(n.x, .1 + n.b * .3 + (w.calm ? 0 : Math.max(0, Math.sin(w.t * 9 + n.p)) * .2)); g.save(); g.translate(x, y); g.scale(q * .85, q * .85); g.fillStyle = "#1e293b"; g.fillRect(-.17, -.75, .14, .9); g.fillRect(.03, -.75, .14, .9); g.strokeStyle = n.c; g.lineWidth = .16; g.lineCap = "round"; g.beginPath(); g.moveTo(-.2, -1.3); g.lineTo(-.45, -1.8); g.moveTo(.2, -1.3); g.lineTo(.45, -1.75); g.stroke(); g.fillStyle = n.c; g.beginPath(); g.roundRect(-.27, -1.42, .54, .75, .16); g.fill(); g.fillStyle = "#f1c2a5"; g.beginPath(); g.arc(0, -1.62, .2, 0, TAU); g.fill(); g.fillStyle = "#0b2a45"; g.beginPath(); g.arc(0, -1.68, .21, Math.PI, 0); g.fill(); g.restore(); }
      // Snow
      const sn = g.createLinearGradient(0, camY - 40, 0, H); sn.addColorStop(0, "#ffffff"); sn.addColorStop(1, "#d8eaf7"); g.fillStyle = sn; g.beginPath(); g.moveTo(-5, H + 5); g.lineTo(...P(a, 0)); g.lineTo(...P(b, 0)); g.lineTo(W + 5, H + 5); g.fill();
      g.strokeStyle = "rgba(80,140,195,.28)"; g.lineWidth = 2; g.lineCap = "round"; for (let i = Math.floor(a / 1.9), e = b / 1.9; i < e; i++) for (let k = 0; k < 3; k++) { const u = (((i * 7919 + k * 3571) % 97) + 97) % 97 / 97, [x, y] = P(i * 1.9 + u * 1.5, -(.7 + k * 2.1 + u * 1.7)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (.5 + u) * q * .5, y + (.5 + u) * q * .5 * SLOPE); g.stroke(); }
      for (const j of c.jumps) {
        if (j.lip < a - 2 || j.from > b + 6) continue;
        const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14; pts.push(P(j.from + j.len * u, j.h * u * u)); } const foot = P(j.lip + .5, -.35);
        g.fillStyle = "#a9d0ea"; g.beginPath(); g.moveTo(...P(j.from, -.3)); for (const p of pts) g.lineTo(...p); g.lineTo(...foot); g.fill();
        g.fillStyle = "rgba(255,255,255,.5)"; for (let i = 5; i < 14; i += 3) { g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[i + 1]); g.lineTo(pts[i + 1][0], foot[1]); g.lineTo(pts[i][0], foot[1]); g.save(); g.clip(); g.beginPath(); g.moveTo(...P(j.from, -.3)); for (const p of pts) g.lineTo(...p); g.lineTo(...foot); g.fill(); g.restore(); }
        g.lineCap = "round"; g.strokeStyle = "#fff"; g.lineWidth = q * .16; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
        g.strokeStyle = "#ff7a1a"; g.lineWidth = q * .2; g.beginPath(); for (let i = 0; i <= 6; i++) { const x = j.lip - STRIP * (1 - i / 6), u = (x - j.from) / j.len, p = P(x, j.h * u * u); if (i) g.lineTo(...p); else g.moveTo(...p); } g.stroke();      // press here to pop
        const f = P(j.lip, j.h); g.strokeStyle = "#0b2a45"; g.lineWidth = q * .07; g.beginPath(); g.moveTo(...f); g.lineTo(f[0], f[1] - q * 1.7); g.stroke(); g.fillStyle = j.c; g.beginPath(); g.moveTo(f[0], f[1] - q * 1.7); g.lineTo(f[0] - q * (.8 + (w.calm ? 0 : Math.sin(w.t * 6) * .06)), f[1] - q * 1.42); g.lineTo(f[0], f[1] - q * 1.12); g.fill();
        const m = P(j.from - 2.4, 0), bw = q * 2.7; g.strokeStyle = "#5b4636"; g.lineWidth = q * .1; g.beginPath(); g.moveTo(m[0], m[1]); g.lineTo(m[0], m[1] - q * 2.6); g.stroke(); g.fillStyle = j.c; g.beginPath(); g.roundRect(m[0] - bw / 2, m[1] - q * 3.3, bw, q * .95, q * .2); g.fill(); g.fillStyle = "#fff"; g.font = `900 ${q * .56}px Nunito, system-ui, sans-serif`; g.textAlign = "center"; g.fillText(j.name, m[0], m[1] - q * 2.63);
      }
      for (const [x0, text, col] of [[c.end, "FINISH", "#e5383b"]]) if (x0 > a - 4 && x0 < b + 4) { const [x, y] = P(x0, 0); g.fillStyle = "#0b2a45"; g.fillRect(x - q * 2, y - q * 5, q * .2, q * 5); g.fillRect(x + q * 1.8, y - q * 5, q * .2, q * 5.5); g.fillStyle = col; g.fillRect(x - q * 2, y - q * 5.4, q * 4, q * 1.2); g.fillStyle = "#fff"; g.font = `900 ${q * .85}px Nunito, system-ui, sans-serif`; g.textAlign = "center"; g.fillText(text, x, y - q * 4.5); }
      const tr = w.trail; if (tr.length > 1) { g.strokeStyle = "rgba(70,130,185,.5)"; g.lineWidth = q * .1; g.beginPath(); let on = 0; for (const p of tr) { if (p[0] < a) continue; const v = P(p[0], p[1] - .03); if (on && !p[2]) g.lineTo(...v); else g.moveTo(...v); on = 1; } g.stroke(); }
      if (s.r > .05) { const [x, y] = P(s.x, ground(c, s.x)), k = clamp(1 - s.r / 14, .4, 1); g.save(); g.translate(x, y + q * .05); g.rotate(Math.atan(SLOPE)); g.fillStyle = `rgba(30,80,130,${.42 * k})`; g.beginPath(); g.ellipse(0, 0, q * 1.35 * k, q * .17, 0, 0, TAU); g.fill(); g.restore(); }
      { const L = w.look, k = q * 1.6, [x, y] = P(s.x, s.r); g.save(); g.translate(x, y); if (s.safe && !s.fly && Math.floor(s.safe * 10) % 2) g.globalAlpha = .55; g.scale(k, k); g.translate(0, -.85 * L.up); g.rotate(L.rot); g.translate(0, .85); drawStan(g, L.yaw, L.low, L.grab, L.arms); g.restore(); }
      for (const n of w.bits) { const [x, y] = P(n.x, n.r); g.globalAlpha = clamp(n.life * 2.2, 0, 1); g.fillStyle = n.c || (n.d > .1 ? "#ffffff" : "#c4dff2"); if (n.c) g.fillRect(x, y, n.d * q, n.d * q * 1.6); else { g.beginPath(); g.arc(x, y, n.d * q, 0, TAU); g.fill(); } } g.globalAlpha = 1;
    };
    return { size, draw, get q() { return q; } };
  };
  // How he looks right now. pitch = the way the snow (or his flight) tips him
  const pose = (s, c, calm, was) => {
    const slope = (x) => { const e = .3; return Math.atan(SLOPE - (ground(c, x + .01) - ground(c, x - e)) / (e + .01)); }, flat = Math.atan(SLOPE), j = c.jumps[s.n], q = s.trick, L = { rot: 0, yaw: 0, low: .25, grab: 0, arms: 0, up: 1 };
    if (s.fly) { const lip = Math.atan(SLOPE - 2 * j.h / j.len); L.rot = lip + (flat - lip) * clamp(s.air / j.air, 0, 1); L.arms = .45; L.low = .3; } else { const near = j && j.lip - s.x < j.len; L.rot = slope(s.x); L.low = near ? .75 : s.done ? .1 : .3; if (s.done) L.arms = .6 + (calm ? 0 : Math.sin(s.t * 12) * .4); }
    if (q) { const u = clamp(q.t / TRICKS[q.k].t, 0, 1), mid = Math.sin(u * Math.PI); if (q.k === "back") { L.rot -= ease(u) * TAU; L.low = .3 + mid * .7; L.arms = .2; } if (q.k === "front") { L.rot += ease(u) * TAU; L.low = .3 + mid * .7; L.arms = .2; } if (q.k === "spin") { L.yaw = ease(u) * TAU; L.arms = .45 + mid * .5; } if (q.k === "grab") { L.grab = q.out ? 1 - clamp((q.t - q.out) / LETGO, 0, 1) : clamp(q.t / .16, 0, 1); L.low = .3 + L.grab * .7; } }
    if (s.down > 0) { const u = 1 - s.down / 1.3; L.rot += calm ? 1.5 * Math.sin(u * Math.PI) : ease(u) * TAU; L.low = .8; L.arms = 1; L.up = .55 + Math.abs(Math.sin(u * TAU)) * .5; }
    if (was) for (const k of ["low", "arms"]) L[k] = was[k] + (L[k] - was[k]) * .25;
    return L;
  };
  const poster = (cv, day) => {      // a still from today's first medium or larger jump
    const c = course(day), s = rider(), v = view(cv), at = c.jumps.findIndex((j) => j.k === "L"), p = pilot(.3, 2); while (s.n < at) { p(s, c); step(s, c); } while (!s.fly) step(s, c); while (s.air < .85) { if (!s.trick) act(s, c, "back"); step(s, c); } s.trick = { k: "grab", t: .4, out: 0 };
    const bits = [], r = rng("bits"), j = c.jumps[at]; for (let i = 0; i < 40; i++) bits.push({ x: j.lip + 2.2 - r() * 2.4, r: s.r - .1 - r() * 1.2, d: .03 + r() * .1, life: 1 });
    const R = cv.getBoundingClientRect(); v.size(R.width || 360, R.height || 260, Math.min(2, devicePixelRatio || 1), 1.45); const look = pose(s, c, false); look.rot -= .5; s.x = j.lip + 3.4; v.draw({ s, c, t: 0, calm: false, cam: s.r * .8 + .5, trail: [], bits, look });
  };

  // ---------- The game ----------
  const CSS = `
  .fs { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #1f86d6; color: #0b2a45; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .fs canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
  .fs button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .fs button:active { transform: scale(.97); }
  .fs :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; } .fs:focus { outline: none; }
  .fs .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(10px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 104px 1fr 104px; gap: 6px; align-items: start; pointer-events: none; }
  .fs .top > div { display: flex; gap: 8px; } .fs .top > div:last-child { justify-content: flex-end; }
  .fs .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(9,30,54,.86); color: #fff; padding: 0; display: grid; place-items: center; } .fs .top .sos { background: #d92d20; font-size: .86rem; } .fs .top svg { width: 24px; height: 24px; }
  .fs .top .clock { display: block; text-align: center; background: rgba(9,30,54,.86); color: #fff; border-radius: 16px; padding: 5px 4px 6px; min-width: 0; }
  .fs .clock b { display: block; font-size: 1.5rem; line-height: 1.05; font-weight: 900; font-variant-numeric: tabular-nums; } .fs .clock span { font-size: .82rem; font-weight: 800; white-space: nowrap; } .fs .clock em { font-style: normal; }
  .fs .combo { position: absolute; z-index: 2; left: 10px; right: 10px; top: calc(74px + env(safe-area-inset-top, 0px)); display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; pointer-events: none; } .fs .combo i { font-style: normal; font-weight: 900; font-size: .9rem; padding: 4px 10px; border-radius: 999px; background: #fff; color: #0b2a45; } .fs .combo i.now { background: #ffd35c; }
  .fs .shout { position: absolute; z-index: 2; left: 8px; right: 8px; top: 21%; text-align: center; font-weight: 900; font-size: 1.7rem; line-height: 1.1; pointer-events: none; opacity: 0; color: #0b2a45; text-shadow: 0 0 8px #fff, 0 0 3px #fff, 0 2px 0 #fff; } .fs .shout small { display: block; font-size: 1.15rem; }
  .fs .shout.on { animation: fsUp 1.1s ease-out; } .fs .shout.bad { color: #b42318; } .fs .shout.big { font-size: 5.5rem; }
  @keyframes fsUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 14% { opacity: 1; transform: none; } 70% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px); } }
  /* The swipe guide: one picture of a moving finger, never boxes round the words, or people tap them as buttons */
  .fs .pad { position: absolute; z-index: 1; left: 50%; transform: translateX(-50%); bottom: calc(10px + env(safe-area-inset-bottom, 0px)); width: max-content; pointer-events: none; }
  .fs .guide { display: grid; grid-template-columns: 1fr 78px 1fr; align-items: center; gap: 0 6px; color: #0b4a73; font-weight: 900; font-size: .95rem; line-height: 1.2; white-space: nowrap; text-shadow: 0 0 6px #fff, 0 0 2px #fff; }
  .fs .guide b { grid-column: 1 / 4; text-align: center; font-size: 1.1rem; color: #0b2a45; margin-bottom: 4px; } .fs .guide span { position: relative; z-index: 1; display: flex; align-items: center; gap: 5px; } .fs .guide svg { width: 18px; height: 18px; flex: none; }
  .fs .guide .u, .fs .guide .d { grid-column: 1 / 4; justify-content: center; } .fs .guide .l { justify-content: flex-end; } .fs .guide .on { color: #c2410c; }
  .fs .finger { width: 78px; height: 44px; display: grid; place-items: center; } .fs .finger::before { content: ""; width: 24px; height: 24px; border-radius: 50%; background: #0878bd; box-shadow: 0 0 0 6px rgba(8,120,189,.25); animation: fsSwipe 6s ease-in-out infinite; }
  @keyframes fsSwipe { 0%, 25%, 50%, 75%, 100% { transform: none; opacity: 0; } 4%, 29%, 54%, 79% { transform: none; opacity: 1; } 15% { transform: translateX(-22px); opacity: 1; } 40% { transform: translateY(-13px); opacity: 1; } 65% { transform: translateX(22px); opacity: 1; } 90% { transform: translateY(13px); opacity: 1; } 21% { transform: translateX(-22px); opacity: 0; } 46% { transform: translateY(-13px); opacity: 0; } 71% { transform: translateX(22px); opacity: 0; } 96% { transform: translateY(13px); opacity: 0; } }
  .fs .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(84px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(6,28,54,.42); touch-action: pan-y; } .fs .veil[hidden] { display: none; }
  .fs .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(0,18,48,.4); }
  .fs .box img { width: 84px; height: 84px; border-radius: 24px; border: 3px solid #0878bd; display: block; margin: -40px auto 8px; background: #0b2239; }
  .fs h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; } .fs .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #33536b; }
  .fs .box .beat { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 6px; font-size: 1.15rem; font-weight: 900; color: #0868a3; overflow-wrap: anywhere; } .fs .beat b { font-variant-numeric: tabular-nums; white-space: nowrap; } .fs .box [hidden] { display: none; }
  .fs .how { margin-top: 8px; padding: 8px 4px; border-radius: 16px; background: #eaf4fb; } .fs .how b { display: none; }
  .fs .time { font-size: 3.2rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .fs .time small { font-size: 1.1rem; letter-spacing: 0; margin-left: 5px; }
  .fs .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .fs .stars svg { width: 40px; height: 40px; fill: #d7e4ee; } .fs .stars .on { fill: #ffb81c; }
  .fs dl { margin: 12px 0 0; display: grid; gap: 6px; } .fs dl div { display: flex; justify-content: space-between; gap: 10px; padding: 7px 12px; border-radius: 12px; background: #eaf4fb; font-weight: 800; text-align: left; } .fs dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fs .acts { display: grid; gap: 8px; margin-top: 14px; } .fs .acts button { min-height: 54px; border-radius: 18px; background: #e3eff8; color: #0b2a45; } .fs .acts .go { background: #0878bd; color: #fff; font-size: 1.12rem; } .fs .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-width: 350px) { .fs .guide { grid-template-columns: 1fr 56px 1fr; font-size: .88rem; } .fs .finger { width: 56px; } .fs .clock em { display: none; } .fs .clock b { font-size: 1.3rem; } }
  @media (max-height: 640px) { .fs .box img { display: none; } .fs .box { padding: 14px; } }
  @media (max-height: 480px) { .fs .pad .guide { display: flex; gap: 14px; } .fs .pad .finger { display: none; } .fs .pad .guide b { margin: 0; } }
  @media (prefers-reduced-motion: reduce) { .fs .shout.on { animation-timing-function: steps(1); } .fs .finger::before { animation: none; } }`;
  const arrow = (deg) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round" transform="rotate(${deg} 12 12)"/></svg>`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.500 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.500 9l5.500 6M22 9l-5.500 6" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>', star: '<path d="M12 1.800l3.100 6.700 7.300.8-5.400 5 1.500 7.200L12 17.900l-6.500 3.600L7 14.300l-5.400-5 7.300-.8z"/>' };
  const guide = (title) => `<div class="guide"><b>${title}</b><span class="u" data-k="spin">${arrow(-90)}Spin</span><span class="l" data-k="back">Back flip${arrow(180)}</span><i class="finger"></i><span data-k="front">${arrow(0)}Front flip</span><span class="d" data-k="grab">${arrow(90)}Grab (keep holding)</span></div>`;
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, target = () => (goal ? goal.t : par(day)); let best = o.best ? o.best.t : null;      // today's best score so far
    if (!document.getElementById("fsCss")) { const s = document.createElement("style"); s.id = "fsCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : "");      // the score to beat, asked again before every go
    const el = document.createElement("div"), was = document.activeElement; el.className = "game-full fs"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Stan's Freestyle");
    el.innerHTML = `<canvas aria-label="Stan skiing towards a row of jumps"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="clock"><b>0</b><span></span></div><div><button class="snd" type="button"></button></div></div>
      <div class="combo" aria-hidden="true"></div><div class="shout" aria-live="off"></div>
      <div class="pad" aria-hidden="true">${guide("Swipe anywhere")}</div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("game-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), S = view(cv), clock = $(".clock b"), sub = $(".clock span"), flash = $(".shout"), veil = $(".veil"), box = $(".box"), combo = $(".combo"), pads = [...el.querySelectorAll(".pad [data-k]")];
    let c, s, mode = "card", raf = 0, last = 0, acc = 0, trail, bits, look, cam = 0, count = 0, lastN = 0, ended = 0, sent = "", list = "", shown = 0, slow = 0, dpr = Math.min(2, devicePixelRatio || 1), T = 0;

    // ----- Sound -----
    let ac = null, out, noise, hiss, hissG, hissF, sound = o.sound !== false;
    const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; hiss = ac.createBufferSource(); hiss.buffer = noise; hiss.loop = true; hissF = ac.createBiquadFilter(); hissF.type = "bandpass"; hissF.Q.value = .6; hissG = ac.createGain(); hissG.gain.value = 0; hiss.connect(hissF); hissF.connect(hissG); hissG.connect(out); hiss.start(); } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, at = 0, len = .16, vol = .16, type = "triangle", to) => { if (!ready()) return; const q = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + at; q.type = type; q.frequency.setValueAtTime(hz, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(v); v.connect(out); q.start(t); q.stop(t + len + .02); };
    // Noise through a filter: a thump, a whoosh (the filter slides from hz to `to`) or a cheer (it swells first)
    const puff = (hz, len, vol, to, swell) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime; n.buffer = noise; n.loop = true; f.type = to ? "bandpass" : "lowpass"; f.frequency.setValueAtTime(hz, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(swell ? .001 : vol, t); if (swell) v.gain.exponentialRampToValueAtTime(vol, t + swell); v.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random()); n.stop(t + len); };
    const SCALE = [523, 659, 784, 1047, 1319, 1568], cheer = (big) => puff(900, big ? 1.6 : .9, big ? .3 : .16, 1500, .2);
    const wind = () => { if (!ac) return; const on = ready() && mode === "run", t = ac.currentTime; hissG.gain.setTargetAtTime(on ? (s.fly ? .035 : .075) * clamp(s.v / V, 0, 1) : 0, t, .05); hissF.frequency.setTargetAtTime(s.fly ? 420 : 1150, t, .06); };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    // ----- What happens on the way down -----
    const say = (text, cls = "", more) => { flash.textContent = text; if (more) { const m = document.createElement("small"); m.textContent = more; flash.append(m); } flash.className = "shout " + cls; void flash.offsetWidth; flash.classList.add("on"); };
    const spray = (n, up, back, cols) => { for (let i = 0; i < n && bits.length < 200; i++) bits.push({ x: s.x + (Math.random() - .5) * 1.6, r: s.r + .05, vx: s.v * back + (Math.random() - .5) * 5, vr: Math.random() * up, d: .035 + Math.random() * .1, life: .35 + Math.random() * .45, c: cols ? cols[i % cols.length] : null }); };
    const event = (what, a, b) => {
      if (what === "early") { say("Too early", "bad"); note(230, 0, .15, .1, "square", 160); }
      if (what === "pop") { say(a >= .8 ? "Perfect pop!" : "Pop!"); note(300, 0, .18, .18, "sine", a >= .8 ? 900 : 600); buzz(15); }
      if (what === "off") { puff(500, .5, .14, 1800); spray(10, 2, .4); }
      if (what === "start") { if (a === "grab") note(520, 0, .07, .1, "square"); else puff(a === "spin" ? 700 : 400, TRICKS[a].t, .22, a === "spin" ? 2600 : 1700, .12); }
      if (what === "trick") { const i = Math.min(5, s.list.length - 1); note(SCALE[i], 0, .2, .15); note(SCALE[i] * 1.5, .05, .22, .07); }
      if (what === "land") {
        puff(a.how === "crash" ? 420 : 260, a.how === "crash" ? .6 : .25, a.how === "crash" ? .5 : .32); spray(a.how === "crash" ? 60 : 26, a.how === "crash" ? 5 : 3, .5);
        if (a.how === "crash") { say("Wipeout!", "bad", a.was > 1 ? "Combo lost" : ""); note(300, 0, .5, .12, "triangle", 70); buzz([60, 40, 90]); }
        else if (a.how === "wobbly") { say("Wobbly! +" + pts(a.got), "", "Half points"); note(330, 0, .2, .12, "sawtooth", 250); buzz(30); }
        else if (a.n) { say((a.all ? "All four! +" : a.n > 2 ? "Huge! +" : "+") + pts(a.got), "", a.was > 1 ? "Combo ×" + a.was : ""); for (let i = 0; i < Math.min(4, a.n + 1); i++) note(SCALE[i + 1], .05 + i * .07, .2, .12); cheer(a.n > 2); buzz(25); if (a.all && !calm) spray(60, 7, .7, ["#e5383b", "#ffd35c", "#1769d6", "#5df2b0", "#ff8fb1"]); }
      }
      if (what === "finish") { mode = "end"; ended = 0; cheer(true); [523, 659, 784, 1047].forEach((h, i) => note(h, i * .11, .3, .15)); if (!calm) spray(90, 9, 1, ["#e5383b", "#ffd35c", "#1769d6", "#5df2b0", "#ff8fb1"]); }
    };
    const paint = () => {
      look = pose(s, c, calm, look); S.draw({ s, c, t: T, calm, cam, trail, bits, look });
      shown = s.score - shown < 4 ? s.score : shown + (s.score - shown) * .2; clock.textContent = pts(Math.round(shown));
      const line = Math.min(10, s.n + 1) + "/10 · ×" + s.mult; if (line !== sent) { sent = line; sub.innerHTML = "<em>Jump </em>" + line; }
      const now = s.trick && s.trick.k, tags = s.fly ? [...s.list.map((q) => TRICKS[q.k].name + (q.k === "grab" && q.p > 100 ? " " + q.p : "")), ...(now ? ["*" + TRICKS[now].name] : [])] : [], key = tags.join("|");
      if (key !== list) { list = key; combo.innerHTML = tags.map((t) => t[0] === "*" ? `<i class="now">${t.slice(1)}</i>` : `<i>${t}</i>`).join(""); for (const p of pads) p.classList.toggle("on", s.fly && (p.dataset.k === now || s.list.some((q) => q.k === p.dataset.k))); }
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      // A phone that can't keep up gets a slightly less sharp picture instead of a jerky one
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; S.size(el.clientWidth, el.clientHeight, dpr); } }
      if (mode === "count") { count -= dt; const n = Math.ceil(count / .7); if (n > 0 && n !== lastN) { lastN = n; say(String(n), "big"); note(440, 0, .18, .16, "sine"); } if (count <= 0) { mode = "run"; say("Go!", "big"); note(880, 0, .4, .18, "sine"); acc = 0; } }
      if (mode === "run" || mode === "end") {
        acc += dt; while (acc >= DT) { acc -= DT; if (o.auto) o.auto(s, c); step(s, c, event); cam += (s.r * (s.fly ? .45 : .2) - cam) * (1 - Math.exp(-5 * DT)); const e = trail[trail.length - 1]; if (!e || s.x - e[0] > .3) { trail.push([s.x, s.r, s.fly || s.down > 0]); if (trail.length > 60) trail.shift(); } if (mode === "end") ended += DT; }
        if (!s.fly && !s.down && Math.random() < dt * 30) spray(1, 1.4, .25);
      }
      for (const b of bits) { b.life -= dt; b.x += b.vx * dt; b.vr -= 9 * dt; b.r = Math.max(0, b.r + b.vr * dt); } bits = bits.filter((b) => b.life > 0);
      wind(); paint();
      if (mode === "end" && ended > 1.7) finish();
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; wind(); };
    const fresh = () => { askGoal(); c = course(day); s = rider(); trail = []; bits = []; look = null; cam = 0; T = 0; shown = 0; sent = ""; list = "-"; };
    const count3 = () => { veil.hidden = true; mode = "count"; count = 2.1; lastN = 0; el.focus({ preventScroll: true }); go(); };
    const start = () => { if (o.may && !o.may()) return; wake(); fresh(); count3(); };
    const card = (html2) => { box.innerHTML = html2; veil.hidden = false; veil.scrollTop = 0; const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); };
    const on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const intro = () => { mode = "card"; fresh(); paint();
      card(`<img src="stan.svg" alt=""><h2>Today's freestyle</h2><p>In the air, <strong>swipe anywhere on the screen</strong> to do a trick. Finish it before you land.</p><div class="how">${guide("")}</div><p>Press on the orange strip for a higher jump. Clean landings build your combo.</p>${matchMedia("(hover: hover) and (pointer: fine)").matches ? "<p>With a keyboard: arrow keys for tricks, space to jump higher.</p>" : ""}<dl>${goalRow()}${best ? `<div><dt>Your best today</dt><dd>${pts(best)}</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>`); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run" && mode !== "count") return; mode = "pause"; halt(); s.hold = false; card(`<img src="stan.svg" alt=""><h2>Paused</h2><p>Stan is having a hot chocolate.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); count3(); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); const n = s.score, st = starsFor(n, day, target()), old = best, isBest = n > 0 && (!old || n > old); if (isBest) best = n;
      // The page answers { title, beat: [words, score], note } for the top of the card, `later` = a promise of a newer one, `button` + `press` = saving, which answers the same with `saved`
      const after = (o.onFinish && o.onFinish({ score: n, falls: s.falls, clean: s.clean, stars: st, best: isBest })) || {};
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"><span></span><b></b></p><div class="time">${pts(n)}<small>points</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl>${old && !isBest ? `<div><dt>Your best today</dt><dd>${pts(old)}</dd></div>` : ""}<div><dt>Best jump</dt><dd>${pts(s.top)}</dd></div><div><dt>Crashes</dt><dd>${s.falls || "None"}</dd></div>${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Go again">${o.again ? o.again("Go again") : "Go again"}</button>${after.button ? '<button class="sav" type="button"></button>' : ""}<div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const ttl = box.querySelector(".ttl"), beat = box.querySelector(".beat"), line = box.querySelector(".rank"), sav = box.querySelector(".sav"); let news = 0;
      const tell = (r) => { if (r.goal && box.querySelector("dl")) { const q = box.querySelector(".goal"); if (q) q.outerHTML = r.goal; else box.querySelector("dl").insertAdjacentHTML("beforeend", r.goal); } ttl.textContent = r.title || (s.falls > 3 ? "Ouch! Good effort!" : "Good run!"); beat.firstChild.textContent = r.beat ? r.beat[0] : ""; beat.lastChild.textContent = r.beat && r.beat[1] ? r.beat[1] : ""; beat.hidden = !r.beat; line.textContent = r.note || ""; line.hidden = !r.note; };
      tell(after); if (after.later) after.later.then((r) => { if (r && !news) tell(r); });
      if (sav) { sav.textContent = after.button; sav.addEventListener("click", async () => { sav.disabled = true; const r = await after.press(); news = 1; tell(r); if (r.saved) sav.remove(); else sav.disabled = false; }); } on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults)); };

    // ----- Fingers and keys -----
    // Putting a finger down pops; moving it 24 px does the trick in that direction; a grab lasts until the finger is lifted
    let pid = null, from = null, taps = 0; const playing = () => mode === "run";
    const swipe = (k) => act(s, c, k), drop = () => { pid = null; from = null; s.hold = false; };
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); if (pid != null) s.hold = false; pid = e.pointerId; from = [e.clientX, e.clientY]; try { cv.setPointerCapture(pid); } catch (_) {} taps = playing() && s.fly && s.air > .15 ? 1 : 0; if (playing()) press(s, c, event); });
    cv.addEventListener("pointermove", (e) => { if (e.pointerId !== pid || !from || !playing()) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; if (Math.hypot(dx, dy) < 24) return; from = null; swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "front" : "back") : dy > 0 ? "grab" : "spin"); });
    for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, (e) => { if (e.pointerId === pid) { if (taps && from && t === "pointerup" && playing()) { say("Swipe!", "", "Slide your finger, don't tap"); taps = 0; } drop(); } });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)");      // the SOS or nickname box is on top
    const KEYS = { arrowleft: "back", a: "back", arrowright: "front", d: "front", arrowup: "spin", w: "spin", arrowdown: "grab", s: "grab" };
    const key = (e, down) => { if (covered() || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), trick = KEYS[k];
      if (trick) { if (mode !== "card" && mode !== "pause") e.preventDefault(); if (!down) { if (trick === "grab") s.hold = false; } else if (!e.repeat && playing()) swipe(trick); }
      else if (k === " " && (playing() || mode === "count" || mode === "end") && !(e.target.closest && e.target.closest("button"))) { e.preventDefault(); if (down && !e.repeat && playing()) press(s, c, event); }
      else if (!down || e.repeat) return; else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (mode === "run" || mode === "count") pause(); else if (k === "escape" && mode !== "end") done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const kd = (e) => key(e, 1), ku = (e) => key(e, 0), onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause();
    const onSize = () => { S.size(el.clientWidth, el.clientHeight, dpr); if (!raf) paint(); };
    const shut = () => { live = null; halt(); removeEventListener("popstate", onPop); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("game-on"); el.remove(); };
    // The phone's Back button and Android's swipe from the edge do nothing during play (only the pause button pauses), and close the game when a card is showing
    const onPop = () => { if (veil.hidden) { history.pushState({ game: 1 }, ""); } else { gone = true; done(); } }; let gone = false;
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); };
    const done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ game: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode !== "card" && mode !== "pause") el.focus({ preventScroll: true }); });
    live = shut; fresh(); S.size(el.clientWidth, el.clientHeight, dpr); paintSnd(); intro();
    if (o.debug) o.debug({ get s() { return s; }, get c() { return c; }, get mode() { return mode; }, get dpr() { return dpr; }, get slow() { return slow; } });
  };
  const api = { play, par, poster, starsFor, fmt: pts, _sim: { course, rider, step, press, act, pilot, plan, SIZES } };
  if (typeof window !== "undefined") window.Freestyle = api; else module.exports = api;
})();
// Cards, saving and Results are in scores.js. A run without a single landed trick has no score
if (typeof StanGames !== "undefined") StanGames.add({
  id: "freestyle", name: "Freestyle", emoji: "🤸", engine: () => window.Freestyle, unit: "pts", desc: "Ten jumps a run. Swipe in the air for flips, spins and grabs, and land them to score.", about: "Ten jumps, the same for everyone today. Swipe in the air for tricks and land them.", picture: "Stan flying off a jump with his skis crossed",
  rule: "The highest score wins. After a crash the combo starts again.", goes: "Runs today", target: (day) => Freestyle.par(day),
  result: (r) => (r.score > 0 ? { v: r.score, x: r.falls } : null), sub: (x) => (!x ? "No crashes" : x === 1 ? "1 crash" : x + " crashes")
});
