// Stan's Bluebird Day. Bad weather marches down on the piste in rows and Stan clears it with the sun lamp on a piste basher. Drawn and sounded here in code: nothing to download.
// Bluebird.play({ day, best, goal, sound, onSound, onFinish, onSos, onResults, onClose }) opens it. Bluebird.TARGET is Stan's target, Bluebird.poster(canvas, day) a still picture.
// Everyone gets the same clouds, gondolas and gifts on the same day: they are worked out from the date alone.
(() => {
  "use strict";
  // The field is always 360 by 540 units, whatever the screen, so it plays the same on every phone. Changing the numbers or the points makes scores unfair for that day.
  const FW = 360, FH = 540, STEP = 1 / 120, BULBS = 3, TARGET = 2500, PX = 36, PY = 29, CELL = 6, WALLS = [54, 138, 222, 306], WALL_Y = 404, LAMP_Y = 452, STAN_Y = 498, CABLE = 14;
  const POINTS = { fog: 10, snow: 20, storm: 30, big: 250 }, GONDOLA = 100, CLEAR = 100, GIFT_T = 8;
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const rng = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const nice = (n) => n.toLocaleString("en-GB");

  // ---------- The day's weather: which clouds each wave brings ----------
  // One letter per place, top row first: f fog, s snow cloud, t thunder cloud, B the big blizzard (3 wide, 2 high), . nothing
  const SHAPES = [
    ["Snow showers", ["tttttttt", "ssssssss", "ssssssss", "ffffffff", "ffffffff"]],
    ["Patchy cloud", ["t.t.t.t.", ".s.s.s.s", "s.s.s.s.", ".s.s.s.s", "f.f.f.f.", ".f.f.f.f"]],
    ["Mountain weather", ["...tt...", "..tsst..", ".tsssst.", "ssffffss", "ffffffff"]],
    ["Two fronts", ["ttt..ttt", "sss..sss", "sss..sss", "fff..fff", "fff..fff"]],
    ["Thunder valley", ["tt....tt", "stt..tts", "sstttsss", "ffssssff", ".ffffff."]],
  ];
  const wave = (day, n) => {
    if (n === 1) return ["Morning mist", [".ssssss.", "ffffffff", "ffffffff", ".ffffff."]];
    if (n % 4 === 0) return ["The big blizzard", ["tt.B..tt", "ss....ss", "ssssssss", "ffffffff"]];
    const r = rng("stan-bluebird-order-" + day), bag = SHAPES.slice(); for (let i = bag.length - 1; i; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    return bag[(n - 2 - Math.floor(n / 4)) % bag.length];
  };
  const wallCells = () => WALLS.map((x) => ({ x, on: Array.from({ length: 32 }, (_, i) => { const c = i % 8, r = Math.floor(i / 8); return !(r === 0 && (c === 0 || c === 7)) && !(r === 3 && c > 1 && c < 6); }) }));

  // ---------- The rules, apart from the picture, so they can be checked without one ----------
  // step({ to, dir, fire }): to = where the thumb wants Stan, dir = -1, 0 or 1 from the keyboard, fire = the lamp is on. What happened is put in `events`.
  const game = (day) => {
    const g = { T: 0, score: 0, wave: 0, bulbs: BULBS, x: FW / 2, mode: "play", hold: 0, safe: 0, shots: [], drops: [], gifts: [], clouds: [], walls: wallCells(), gondola: null, power: "", powerT: 0, cleared: 0, fired: 0, events: [], name: "", beat: 0, total: 1, alive: 0 };
    let ox, oy, px, py, dir, clock, gap, cool = 0, nextDrop, nextGon = 0, r, gr = rng("stan-bluebird-gondola-" + day), bag = [];
    const ev = (what, more) => g.events.push({ what, ...more });
    const gift = () => { if (!bag.length) { bag = ["three", "fast", "wall", "bulb"]; for (let i = 3; i; i--) { const j = Math.floor(gr() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } } const k = bag.pop(); return k === "bulb" && g.bulbs >= BULBS ? "three" : k; };
    const begin = () => {
      g.wave++; const [name, rows] = wave(day, g.wave); g.name = name; r = rng("stan-bluebird-" + day + "-" + g.wave); g.clouds = []; g.shots = []; g.drops = [];
      rows.forEach((s, y) => [...s].forEach((c, x) => { if (c === ".") return; const kind = { f: "fog", s: "snow", t: "storm", B: "big" }[c]; g.clouds.push({ kind, gx: x * PX + 18 + (c === "B" ? 18 : 0), gy: y * PY + (c === "B" ? 12 : 0), hp: kind === "big" ? 12 + g.wave : kind === "storm" && g.wave > 2 ? 2 : 1, hw: kind === "big" ? 44 : 15, hh: kind === "big" ? 24 : 10, warn: 0 }); }));
      for (const c of g.clouds) c.max = c.hp;
      g.total = g.alive = g.clouds.length; ox = px = (FW - 8 * PX) / 2; oy = py = 58 + Math.min(g.wave - 1, 6) * 9; dir = 1; clock = 0; gap = .6; nextDrop = g.T + 1.6; if (!nextGon) nextGon = g.T + 9 + gr() * 5; if (g.wave > 1) g.walls = wallCells(); place(); g.mode = "ready"; g.hold = 1.5; ev("wave", { n: g.wave, name });
    };
    const place = () => { const k = clamp(clock / Math.min(.11, gap), 0, 1), e = k * (2 - k), x = lerp(px, ox, e), y = lerp(py, oy, e); for (const c of g.clouds) { c.x = c.gx + x; c.y = c.gy + y; } };
    const pace = () => (.05 + .62 * Math.pow(g.alive / g.total, .85)) / (1 + .09 * Math.min(g.wave - 1, 12));
    // Takes a bite out of a snow wall. Answers true when something was there.
    const bite = (x, y, rad) => { let hit = false; for (const w of g.walls) { if (Math.abs(x - w.x) > 24 + rad || y < WALL_Y - rad || y > WALL_Y + 24 + rad) continue; w.on.forEach((on, i) => { if (!on) return; const cx = w.x - 21 + (i % 8) * CELL, cy = WALL_Y + 3 + Math.floor(i / 8) * CELL; if (Math.abs(cx - x) <= rad + 2 && Math.abs(cy - y) <= rad + 2) { w.on[i] = false; hit = true; } }); } return hit; };
    const solid = (x, y) => g.walls.some((w) => { const c = Math.floor((x - w.x + 24) / CELL), q = Math.floor((y - WALL_Y) / CELL); return c >= 0 && c < 8 && q >= 0 && q < 4 && w.on[q * 8 + c]; });
    const lose = (why) => { g.mode = "over"; g.why = why; ev("over", { why }); };
    const struck = () => { g.bulbs--; g.shots = []; g.drops = []; g.power = ""; ev("struck", { x: g.x }); if (g.bulbs <= 0) lose("bulbs"); else { g.mode = "down"; g.hold = 1.3; } };
    g.step = (inp) => {
      const dt = STEP; if (g.mode === "over") return; g.T += dt;
      if (g.mode === "down") { if ((g.hold -= dt) <= 0) { g.mode = "play"; g.safe = 1.6; } return; }
      // Stan
      const was = g.x; if (inp.to != null) g.x += clamp(inp.to - g.x, -520 * dt, 520 * dt); else if (inp.dir) g.x += inp.dir * 235 * dt; g.x = clamp(g.x, 24, FW - 24); g.v = (g.x - was) / dt;
      if (g.mode === "clear") { if ((g.hold -= dt) <= 0) begin(); return; }
      if (g.mode === "ready") { if ((g.hold -= dt) <= 0) g.mode = "play"; return; }
      g.safe = Math.max(0, g.safe - dt); if (g.power && (g.powerT -= dt) <= 0) { g.power = ""; ev("spent"); }
      cool -= dt; const most = g.power === "fast" ? 5 : g.power === "three" ? 6 : 2;
      if (inp.fire && cool <= 0 && g.shots.length < most) { cool = g.power === "fast" ? .13 : .3; g.fired++; for (const vx of g.power === "three" ? [-75, 0, 75] : [0]) g.shots.push({ x: g.x, y: LAMP_Y - 6, vx }); ev("shot"); }
      // The clouds' march: one hop a beat, quicker as they get fewer
      clock += dt;
      if (clock >= gap) {
        clock = 0; px = ox; py = oy; let lo = 1e9, hi = -1e9; for (const c of g.clouds) { lo = Math.min(lo, c.gx - c.hw); hi = Math.max(hi, c.gx + c.hw); }
        if (ox + dir * 6 + lo < 4 || ox + dir * 6 + hi > FW - 4) { dir = -dir; oy += 12; } else ox += dir * 6;
        g.beat++; gap = pace(); ev("beat", { n: g.beat, gap });
      }
      place();
      // What they throw. A thunder cloud lights up first, so there is time to move.
      const fall = (c) => { const n = c.kind === "big" ? [-60, 0, 60] : [0]; for (const vx of n) g.drops.push({ kind: c.kind === "storm" ? "bolt" : c.kind === "snow" ? "hail" : "clump", x: c.x, y: c.y + c.hh, x0: c.x, vx, t: 0, v: { fog: 125, snow: 165, storm: 250, big: 135 }[c.kind] * (1 + .03 * Math.min(g.wave - 1, 10)) }); if (c.kind === "storm") ev("bolt"); };
      for (const c of g.clouds) if (c.warn > 0 && (c.warn -= dt) <= 0) { c.warn = 0; fall(c); }
      if (g.T >= nextDrop && g.clouds.length) {
        nextDrop = g.T + lerp(1.15, .42, Math.min(1, (g.wave - 1) / 9)) * (.6 + r() * .8);
        if (g.drops.length < 3 + g.wave * .6) { const low = new Map(); for (const c of g.clouds) { const o = low.get(c.gx); if (!o || c.gy > o.gy) low.set(c.gx, c); } const L = [...low.values()], big = g.clouds.find((c) => c.kind === "big"), c = big && r() < .3 ? big : r() < .45 ? L.reduce((a, b) => (Math.abs(b.x - g.x) < Math.abs(a.x - g.x) ? b : a)) : L[Math.floor(r() * L.length)]; if (!c.warn) { if (c.kind === "storm") { c.warn = .45; ev("warn"); } else fall(c); } }
      }
      for (const d of g.drops) { d.t += dt; d.y += d.v * dt; d.x0 += d.vx * dt; d.x = d.x0 + (d.kind === "clump" ? Math.sin(d.t * 4) * 7 : 0); if (d.y > STAN_Y + 8) { d.dead = 1; ev("ground", { x: d.x, kind: d.kind }); } else if (solid(d.x, d.y + 4)) { bite(d.x, d.y + 5, d.kind === "bolt" ? 7 : 5); d.dead = 1; ev("wall", { x: d.x, y: d.y + 4 }); } else if (!g.safe && Math.abs(d.x - g.x) < 22 && d.y > LAMP_Y + 6 - Math.max(0, Math.abs(d.x - g.x) - 9) * -1.4) { struck(); return; } }
      // The light
      for (const s of g.shots) {
        s.y -= 470 * dt; s.x += s.vx * dt; if (s.y < -4 || s.x < 0 || s.x > FW) { s.dead = 1; continue; }
        if (solid(s.x, s.y)) { bite(s.x, s.y, 2); s.dead = 1; ev("wall", { x: s.x, y: s.y }); continue; }
        const d = g.drops.find((q) => !q.dead && q.kind !== "bolt" && Math.abs(q.x - s.x) < 9 && Math.abs(q.y - s.y) < 11); if (d) { d.dead = s.dead = 1; ev("melt", { x: d.x, y: d.y }); continue; }
        const c = g.clouds.find((q) => Math.abs(q.x - s.x) < q.hw + 1 && Math.abs(q.y - s.y) < q.hh + 3);
        if (c) { s.dead = 1; if (--c.hp > 0) { c.hurt = g.T; ev("dent", { x: s.x, y: s.y }); continue; } c.dead = 1; g.score += POINTS[c.kind]; g.cleared++; g.alive--; ev("gone", { x: c.x, y: c.y, kind: c.kind, pts: POINTS[c.kind] }); continue; }
        const q = g.gondola; if (q && !q.warm && Math.abs(q.x - s.x) < 20 && s.y < CABLE + 30) { s.dead = 1; q.warm = g.T; g.score += GONDOLA; const k = gift(); g.gifts.push({ kind: k, x: q.x, y: CABLE + 30 }); ev("gondola", { x: q.x, y: CABLE + 20, pts: GONDOLA }); }
      }
      g.shots = g.shots.filter((s) => !s.dead); g.drops = g.drops.filter((d) => !d.dead); if (g.clouds.some((c) => c.dead)) g.clouds = g.clouds.filter((c) => !c.dead);
      // The gondola overhead, and the presents out of it
      if (!g.gondola && g.T >= nextGon) { const d = gr() < .5 ? -1 : 1; g.gondola = { dir: d, x: d > 0 ? -30 : FW + 30, warm: 0 }; ev("bell"); }
      if (g.gondola) { const q = g.gondola; q.x += q.dir * 58 * dt; if (q.x < -40 || q.x > FW + 40) { g.gondola = null; nextGon = g.T + 11 + gr() * 8; } }
      for (const p of g.gifts) { p.y += 105 * dt; if (Math.abs(p.x - g.x) < 34 && p.y > LAMP_Y - 4) { p.dead = 1; if (p.kind === "bulb") g.bulbs = Math.min(BULBS, g.bulbs + 1); else if (p.kind === "wall") g.walls = wallCells(); else { g.power = p.kind; g.powerT = GIFT_T; } ev("gift", { kind: p.kind, x: p.x, y: p.y }); } else if (p.y > STAN_Y + 10) p.dead = 1; }
      g.gifts = g.gifts.filter((p) => !p.dead);
      // Too low: they eat the walls, then it is a whiteout
      for (const c of g.clouds) { const b = c.y + c.hh; if (b > WALL_Y) for (let x = -c.hw; x <= c.hw; x += 6) bite(c.x + x, b, 3); if (b >= LAMP_Y - 6) { lose("whiteout"); return; } }
      if (!g.clouds.length) { const pts = CLEAR * Math.min(g.wave, 5); g.score += pts; g.mode = "clear"; g.hold = 2.4; g.drops = []; g.shots = []; g.safe = 1; ev("clear", { n: g.wave, pts }); }
    };
    // How blue the sky is, 0 to 1
    g.blue = () => (g.mode === "clear" ? 1 : 1 - g.alive / g.total);
    begin(); return g;
  };
  const starsFor = (n, t = TARGET) => (n >= t ? 3 : n >= t * .5 ? 2 : 1);

  // ---------- Pictures ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }, disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  const poly = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const BLOBS = [[-9, 1.5, 6], [-3.5, -3.5, 7], [5, -2.5, 6.5], [10, 2, 5]], LOOK = { fog: ["#f4f7fb", "#c3cedd", "#5f6f88"], snow: ["#d9ecff", "#8fbbe8", "#28578f"], storm: ["#7d73a8", "#524a80", "#241f47"], big: ["#a9b6dc", "#6a78ad", "#262f5e"] };
  const BOLT = [[1, 0], [-4, 7], [-.5, 7], [-3, 14], [4, 5], [.5, 5], [3, 0]];
  // A cloud about 30 wide, middle at 0,0. `lit` = about to throw a bolt.
  const cloud = (g, kind, lit) => {
    const [hi, lo, ink] = LOOK[kind], mass = (o, dy) => { g.beginPath(); for (const [x, y, r] of BLOBS) { g.moveTo(x + r + o, y + dy); g.arc(x, y + dy, r + o, 0, TAU); } g.roundRect(-15 - o, 1 - o + dy, 30 + o * 2, 7 + o * 2, 3.5 + o); g.fill(); };
    g.lineCap = "round"; g.lineJoin = "round"; g.fillStyle = ink; mass(1.3, 0); g.fillStyle = lo; mass(0, 0); g.save(); g.beginPath(); g.rect(-20, -20, 40, 23.5); g.clip(); g.fillStyle = hi; mass(-.9, -.6); g.restore();
    g.fillStyle = g.strokeStyle = kind === "storm" ? "#fff" : ink; g.lineWidth = 1.5;
    if (kind === "fog") { for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 4.5, -.5, 2.2, .15 * Math.PI, .85 * Math.PI); g.stroke(); } disc(g, 0, 4.3, 1.3); g.fill(); g.strokeStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.moveTo(-10, 11.5); g.lineTo(3, 11.5); g.moveTo(6, 11.5); g.lineTo(10, 11.5); g.stroke(); }
    if (kind === "snow") { for (const s of [-1, 1]) { disc(g, s * 4.5, -.3, 1.7); g.fill(); } g.beginPath(); g.moveTo(-2.5, 4.8); g.quadraticCurveTo(0, 3, 2.5, 4.8); g.stroke(); g.fillStyle = "#fff"; for (const [x, y] of [[-8, 11.5], [0, 12.5], [8, 11.5]]) { disc(g, x, y, 1.5); g.fill(); } }
    if (kind === "storm" || kind === "big") { const e = kind === "big" ? "#fff" : "#ffe25c"; g.fillStyle = e; for (const s of [-1, 1]) { disc(g, s * 4.7, .4, kind === "big" ? 2 : 1.9); g.fill(); } g.fillStyle = "#1b1638"; for (const s of [-1, 1]) { disc(g, s * 4.4, .7, .95); g.fill(); } g.strokeStyle = "#1b1638"; g.lineWidth = 1.7; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 7.5, -3.4); g.lineTo(s * 2.3, -1.3); g.stroke(); } g.lineWidth = 1.4; g.beginPath(); g.moveTo(-3, 5.2); g.quadraticCurveTo(0, 2.8, 3, 5.2); g.stroke(); }
    if (kind === "storm") { g.save(); g.translate(0, 8); g.scale(lit ? 1 : .62, lit ? 1 : .62); poly(g, BOLT); g.fillStyle = lit ? "#fff7b0" : "#ffd21f"; g.strokeStyle = "#7a4a00"; g.lineWidth = 1; g.fill(); g.stroke(); g.restore(); }
    if (kind === "big") { g.fillStyle = "#eaf4ff"; g.strokeStyle = ink; g.lineWidth = .7; for (const [x, h] of [[-10, 5], [-6, 3.5], [6.5, 3.5], [10.5, 5]]) { poly(g, [[x - 1.5, 8], [x, 8 + h], [x + 1.5, 8]]); g.fill(); g.stroke(); } }
  };
  let FACE = null;
  const face = () => FACE || (FACE = [["M54 44C54 25 76 18 92 26c10 5 14 16 14 24l8 8-8 4c1 7-2 15-10 19-9 5-26 5-35-3-7-7-7-22-7-34Z", "#f1c2a5"], ["M76 62c10 1 22-1 29-4 0 10-4 19-12 23-9 4-22 3-28-4 4-5 8-10 11-15Z", "#6b7280"], ["M88 67q8 3 14-1", 0, "#0f172a", 2], ["M46 42C45 18 74 10 100 22c8 4 12 12 12 18Z", "#1e293b", "#38bdf8", 2], ["M52 44l31 1", 0, "#0f172a", 3]].map(([d, f, s, w]) => [new Path2D(d), f, s, w]));
  // Stan at the wheel of the piste basher, 60 wide, the middle of the tracks' underside at 0,0, the lamp 46 up
  const basher = (g, w) => {
    const run = w.run || 0; g.lineCap = "round"; g.lineJoin = "round";
    g.fillStyle = "rgba(30,60,110,.28)"; g.beginPath(); g.ellipse(0, 1, 34, 4, 0, 0, TAU); g.fill();
    g.fillStyle = "#1d2637"; rr(g, -28, -12, 56, 13, 6.5); g.fill(); g.strokeStyle = "#5b6880"; g.lineWidth = 1.6; for (let i = 0; i < 10; i++) { const x = -26 + (((i * 5.6 + run) % 56) + 56) % 56; if (x > -24 && x < 25) { g.beginPath(); g.moveTo(x, -.4); g.lineTo(x, 1.5); g.moveTo(x, -12); g.lineTo(x, -10.5); g.stroke(); } } g.fillStyle = "#8c9ab3"; for (const x of [-20, -7, 7, 20]) { disc(g, x, -5.5, 3.6); g.fill(); } g.fillStyle = "#1d2637"; for (const x of [-20, -7, 7, 20]) { disc(g, x, -5.5, 1.2); g.fill(); }
    g.fillStyle = "#d92d20"; g.strokeStyle = "#7d130b"; g.lineWidth = 1.3; poly(g, [[-27, -11], [-25, -22], [22, -22], [28, -15], [28, -11]]); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.fillRect(-24, -17.5, 47, 2.4); g.fillStyle = "#ffe48a"; rr(g, 22, -16.5, 4.5, 4, 1.5); g.fill();
    // The open cab, with Stan in it, and the frame that carries the lamp
    g.fillStyle = "#0e7490"; g.beginPath(); g.moveTo(-13, -21.5); g.quadraticCurveTo(-11, -28, 0, -28); g.quadraticCurveTo(11, -28, 13, -21.5); g.fill();
    g.strokeStyle = "#1d2637"; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-17, -22); g.lineTo(-15, -42); g.lineTo(15, -42); g.lineTo(17, -22); g.stroke();
    g.save(); g.translate(-15.2, -45.5); g.scale(.19, .235); g.translate(0, 0); face().forEach(([p, f, s, lw], i) => { if (f) { g.fillStyle = f; g.fill(p); } if (s) { g.strokeStyle = s; g.lineWidth = lw; g.stroke(p); } if (i === 4) { g.fillStyle = "#22c55e"; g.strokeStyle = "#0f172a"; g.lineWidth = 3; rr(g, 81, 38, 32, 18, 6); g.fill(); g.stroke(); } }); g.restore();
    // The sun lamp
    const on = w.lit || 0; g.save(); g.translate(0, -46); if (!w.dark) { g.fillStyle = `rgba(255,221,90,${.25 + on * .35})`; disc(g, 0, -2, 12 + on * 5); g.fill(); } g.fillStyle = "#33415c"; poly(g, [[-9, -4], [9, -4], [6, 4], [-6, 4]]); g.fill(); g.fillStyle = w.dark ? "#77839a" : "#ffd21f"; g.strokeStyle = w.dark ? "#3a4660" : "#c57a00"; g.lineWidth = 1.2; g.beginPath(); g.arc(0, -4, 7.5, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); if (!w.dark) { g.strokeStyle = "#ffb000"; g.lineWidth = 1.8; for (const a of [-.95, -.48, 0, .48, .95]) { g.beginPath(); g.moveTo(Math.sin(a) * 9.5, -4 - Math.cos(a) * 9.5); g.lineTo(Math.sin(a) * 12.5, -4 - Math.cos(a) * 12.5); g.stroke(); } } g.restore();
    if (w.dark) { g.fillStyle = "#fff"; g.strokeStyle = "#a9bfe0"; g.lineWidth = 1; g.beginPath(); g.moveTo(-25, -19); g.bezierCurveTo(-24, -32, -12, -28, -10, -36); g.bezierCurveTo(-6, -48, 8, -48, 11, -36); g.bezierCurveTo(14, -28, 24, -30, 26, -18); g.quadraticCurveTo(14, -13, 5, -18); g.quadraticCurveTo(-8, -12, -25, -19); g.fill(); g.stroke(); g.fillStyle = "#22c55e"; g.strokeStyle = "#0f172a"; rr(g, 0, -36, 9, 5, 2); g.fill(); g.stroke(); }
  };
  const gondola = (g, warm) => { g.strokeStyle = "#27354f"; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 9); g.stroke(); g.fillStyle = "#27354f"; rr(g, -5, -2, 10, 3.5, 1.5); g.fill(); g.fillStyle = warm ? "#ffb81c" : "#1769d6"; g.strokeStyle = "#123a75"; g.lineWidth = 1.2; rr(g, -17, 8, 34, 21, 6); g.fill(); g.stroke(); g.fillStyle = warm ? "#fff3b0" : "#cfe6fb"; for (const x of [-13.5, -4, 5.5]) { rr(g, x, 11.5, 8, 8, 2); g.fill(); } if (!warm) { g.fillStyle = "#fff"; g.beginPath(); g.moveTo(-18, 12); g.bezierCurveTo(-18, 4, 18, 4, 18, 12); g.quadraticCurveTo(12, 9, 8, 12); g.quadraticCurveTo(3, 9, -2, 12); g.quadraticCurveTo(-9, 9, -18, 12); g.fill(); } };
  const GIFTS = { three: ["#ff8a00", "Three beams!"], fast: ["#d6249f", "Turbo lamp!"], wall: ["#1769d6", "Snow walls mended!"], bulb: ["#0b8a4d", "Spare bulb!"] };
  const present = (g, kind) => { g.fillStyle = "#fff"; g.strokeStyle = GIFTS[kind][0]; g.lineWidth = 2.5; disc(g, 0, 0, 12); g.fill(); g.stroke(); g.fillStyle = g.strokeStyle = GIFTS[kind][0]; g.lineWidth = 2.4; g.lineCap = "round";
    if (kind === "three") { g.beginPath(); for (const a of [-.55, 0, .55]) { g.moveTo(Math.sin(a) * 2, 6 - Math.cos(a) * 2); g.lineTo(Math.sin(a) * 12, 6 - Math.cos(a) * 12); } g.stroke(); } else if (kind === "fast") { g.save(); g.translate(0, -7); poly(g, BOLT); g.fill(); g.restore(); } else if (kind === "wall") { for (const [x, y] of [[-6.5, 1], [.5, 1], [-3, -5]]) { rr(g, x, y, 6, 5, 1); g.fill(); } } else { disc(g, 0, -2, 5); g.fill(); g.fillRect(-2.5, 3, 5, 4); } };

  const view = (cv) => {
    const g = cv.getContext("2d"); let W = 0, H = 0, dpr = 1, S = 1, X = 0, Y = 0, grey = null, blue = null, sun = null, SPR = {};
    const V = { g, get W() { return W; }, get H() { return H; }, get S() { return S; }, sx: (x) => X + x * S, sy: (y) => Y + y * S };
    // One background for the bad weather and one for the bluebird day: the second is faded in as the clouds go
    const scenery = (good) => {
      const c = canvas(W * dpr, H * dpr), b = c.getContext("2d"), r = rng("ridge"), hor = V.sy(394), C = good ? { sky: ["#0a5fd0", "#3f9cf0", "#bfe6ff"], a: ["#6d9fd8", "#a9cdf2", "#ffffff"], b: ["#3c70b4", "#74a5dd", "#ffffff"], tree: ["#145a4a", "#ffffff"], snow: ["#ffffff", "#d5e9fb"], line: "rgba(120,170,220,.35)" } : { sky: ["#39456b", "#66769d", "#a5b3cd"], a: ["#6a7a9e", "#8595b6", "#c3cee0"], b: ["#4a5a80", "#667699", "#b3c0d8"], tree: ["#2b4358", "#c6d2e4"], snow: ["#d3deed", "#aebfd8"], line: "rgba(80,105,150,.28)" };
      b.scale(dpr, dpr); const sky = b.createLinearGradient(0, 0, 0, hor); C.sky.forEach((x, i) => sky.addColorStop(i / 2, x)); b.fillStyle = sky; b.fillRect(0, 0, W, H);
      const range = (hi, step, [body, lit, cap]) => { for (let x = -step * .3; x < W + step; x += step * (.7 + r() * .4)) { const h = hi * (.65 + r() * .35) * S, w = h * (.8 + r() * .3), y = hor - h; b.fillStyle = body; poly(b, [[x - w, hor + 9], [x - w * .4, y + h * .5], [x, y], [x + w * .42, y + h * .42], [x + w, hor + 9]]); b.fill(); b.fillStyle = lit; poly(b, [[x, y], [x + w * .42, y + h * .42], [x + w, hor + 9], [x + w * .1, hor + 9], [x - w * .05, y + h * .5]]); b.fill(); b.fillStyle = cap; poly(b, [[x, y], [x + w * .3, y + h * .3], [x + w * .13, y + h * .26], [x + w * .04, y + h * .42], [x - w * .08, y + h * .27], [x - w * .24, y + h * .3]]); b.fill(); } };
      range(235, 118 * S, C.a); range(130, 92 * S, C.b);
      for (let x = -6; x < W + 20; x += (9 + r() * 15) * S) { const h = (18 + r() * 22) * S, y = hor + 8 * S; for (let i = 0; i < 3; i++) { const yy = y - h * (.08 + i * .25), ww = h * (.3 - i * .07); b.fillStyle = C.tree[0]; poly(b, [[x - ww, yy], [x, yy - h * .42], [x + ww, yy]]); b.fill(); b.fillStyle = C.tree[1]; poly(b, [[x, yy - h * .42], [x + ww * .5, yy - h * .2], [x + ww * .1, yy - h * .25], [x - ww * .45, yy - h * .2]]); b.fill(); } }
      const hut = (x, w) => { const h = w * .5, y = hor + 6 * S; b.save(); b.translate(x, y); b.fillStyle = good ? "#8a4a2a" : "#4b3340"; b.fillRect(-w * .42, -h, w * .84, h + 4); poly(b, [[-w * .42, -h], [0, -h * 1.72], [w * .42, -h]]); b.fill(); b.fillStyle = "#ffd978"; for (const q of [-.28, .13]) b.fillRect(w * q, -h * .72, w * .15, h * .34); b.strokeStyle = C.snow[0]; b.lineWidth = w * .1; b.lineCap = b.lineJoin = "round"; b.beginPath(); b.moveTo(-w * .54, -h * .83); b.lineTo(0, -h * 1.8); b.lineTo(w * .54, -h * .83); b.stroke(); b.restore(); }; hut(V.sx(96), 38 * S); hut(V.sx(268), 32 * S);
      const q = b.createLinearGradient(0, hor, 0, H); q.addColorStop(0, C.snow[0]); q.addColorStop(1, C.snow[1]); b.fillStyle = q; b.beginPath(); b.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) b.lineTo(x, hor + 3 * S + Math.sin(x / S / 60) * 3 * S); b.lineTo(W, H); b.fill();
      // Corduroy: what a piste basher leaves behind
      b.strokeStyle = C.line; b.lineWidth = 1.5 * S; for (let i = -60; i < 60; i++) { const x = W / 2 + i * 9 * S; b.beginPath(); b.moveTo(W / 2 + (x - W / 2) * .92, V.sy(440)); b.lineTo(W / 2 + (x - W / 2) * 1.5, Math.max(H, V.sy(600))); b.stroke(); }
      // The lift that carries the gondolas: masts only where there is room beside the field
      b.strokeStyle = good ? "#33507a" : "#2b3853"; const wide = X > 26, cy = V.sy(CABLE); if (wide) for (const x of [V.sx(-14), V.sx(FW + 14)]) { b.lineWidth = 7 * S; b.beginPath(); b.moveTo(x, cy); b.lineTo(x, V.sy(462)); b.stroke(); b.lineWidth = 5 * S; b.beginPath(); b.moveTo(x - 12 * S, cy); b.lineTo(x + 12 * S, cy); b.stroke(); } b.lineWidth = 1.8; b.beginPath(); b.moveTo(0, cy); b.lineTo(W, cy); b.stroke(); return c;
    };
    const sunny = () => { const c = canvas(W * dpr, H * dpr), b = c.getContext("2d"); b.scale(dpr, dpr); const x = W / 2 + Math.min(W * .3, 120 * S), y = V.sy(74), q = b.createRadialGradient(x, y, 8, x, y, 150 * S); q.addColorStop(0, "rgba(255,247,190,.95)"); q.addColorStop(.25, "rgba(255,236,150,.4)"); q.addColorStop(1, "rgba(255,236,150,0)"); b.fillStyle = q; b.fillRect(0, 0, W, V.sy(394)); b.strokeStyle = "#ffe066"; b.lineWidth = 5 * S; b.lineCap = "round"; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.beginPath(); b.moveTo(x + Math.cos(a) * 34 * S, y + Math.sin(a) * 34 * S); b.lineTo(x + Math.cos(a) * 44 * S, y + Math.sin(a) * 44 * S); b.stroke(); } b.fillStyle = "#ffd93b"; disc(b, x, y, 26 * S); b.fill();  return c; };
    const sprite = (kind, lit) => { const k = S * dpr, big = kind === "big" ? 3 : 1, c = canvas(40 * k * big, 44 * k * big), b = c.getContext("2d"); b.scale(k * big, k * big); b.translate(20, 18); cloud(b, kind, lit); return c; };
    V.size = (w, h, d) => { W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); const top = h > 420 ? 80 : 8; S = Math.min(W / FW, (H - top - 12) / FH); X = (W - FW * S) / 2; const over = H - top - FH * S; Y = top + over - Math.min(over * .75, 110); grey = scenery(false); blue = scenery(true); sun = sunny(); SPR = {}; for (const k of ["fog", "snow", "storm", "big"]) SPR[k] = sprite(k); SPR.lit = sprite("storm", true); };
    // w: { m rules, blue, bits, pops, t clock, calm, run, lit, hint }
    V.draw = (w) => {
      const { m } = w; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.drawImage(grey, 0, 0, W, H); if (w.blue > .01) { g.globalAlpha = w.blue; g.drawImage(blue, 0, 0, W, H); g.globalAlpha = 1; } if (w.blue > .4) { g.globalAlpha = clamp((w.blue - .4) / .45, 0, 1); g.drawImage(sun, 0, 0, W, H); g.globalAlpha = 1; }
      const shake = w.shake && !w.calm ? Math.sin(w.t * 80) * 5 * w.shake : 0; g.save(); g.translate(X + shake, Y); g.scale(S, S);
      if (m.gondola) { g.save(); g.translate(m.gondola.x, CABLE); g.rotate(Math.sin(w.t * 2.2) * .05); gondola(g, m.gondola.warm); g.restore(); }
      for (const q of m.walls) { g.fillStyle = "#4f78b0"; q.on.forEach((on, i) => { if (on) g.fillRect(q.x - 24 + (i % 8) * CELL - .8, WALL_Y + Math.floor(i / 8) * CELL - .8, CELL + 1.6, CELL + 1.6); }); q.on.forEach((on, i) => { if (!on) return; g.fillStyle = i < 8 || !q.on[i - 8] ? "#ffffff" : (i + Math.floor(i / 8)) % 2 ? "#e3eefb" : "#eff6fe"; g.fillRect(q.x - 24 + (i % 8) * CELL, WALL_Y + Math.floor(i / 8) * CELL, CELL + .3, CELL + .3); }); }
      const hop = m.beat % 2;
      for (const c of m.clouds) { const big = c.kind === "big" ? 3 : 1, sq = w.calm ? 0 : (hop ? .05 : -.04), hurt = c.hurt && m.T - c.hurt < .12; g.save(); g.translate(c.x, c.y + (big > 1 ? 4 : 0)); g.scale(1 + sq, 1 - sq); if (c.warn && !w.calm) g.rotate(Math.sin(w.t * 60) * .08); g.drawImage(c.warn ? SPR.lit : SPR[c.kind], -20 * big, -18 * big, 40 * big, 44 * big); if (hurt) { g.globalAlpha = .6; g.fillStyle = "#ffe066"; disc(g, 0, 0, 14 * big); g.fill(); g.globalAlpha = 1; } g.restore();
        if (big > 1) { g.fillStyle = "#262f5e"; rr(g, c.x - 31, c.y - 38, 62, 7, 3.5); g.fill(); g.fillStyle = "#ffd21f"; rr(g, c.x - 29.5, c.y - 36.5, Math.max(4, 59 * c.hp / c.max), 4, 2); g.fill(); } }
      for (const d of m.drops) { if (d.kind === "bolt") { g.save(); g.translate(d.x, d.y - 8); g.scale(1.35, 1.35); poly(g, BOLT); g.fillStyle = "#fff27a"; g.strokeStyle = "#5c3a00"; g.lineWidth = 1.3; g.lineJoin = "round"; g.fill(); g.stroke(); g.restore(); } else if (d.kind === "hail") { g.save(); g.translate(d.x, d.y); g.rotate(d.t * 5); g.fillStyle = "#e9f7ff"; g.strokeStyle = "#1f4f8a"; g.lineWidth = 1.4; poly(g, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * 6, Math.sin(i * TAU / 6) * 6])); g.fill(); g.stroke(); g.fillStyle = "#9fd0f5"; disc(g, 1, 1, 2.2); g.fill(); g.restore(); } else { g.fillStyle = "#fff"; g.strokeStyle = "#4d6590"; g.lineWidth = 1.4; g.beginPath(); for (const [x, y, q] of [[-3.5, 2, 4], [3.5, 2, 4], [0, -2.5, 4.5]]) { g.moveTo(d.x + x + q, d.y + y); g.arc(d.x + x, d.y + y, q, 0, TAU); } g.stroke(); g.fill(); } }
      for (const s of m.shots) { g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.vx, 470)); g.fillStyle = "rgba(255,196,0,.4)"; rr(g, -5, -11, 10, 24, 5); g.fill(); g.fillStyle = "#ffb000"; rr(g, -3, -9, 6, 19, 3); g.fill(); g.fillStyle = "#fffbe0"; rr(g, -1.4, -8, 2.8, 15, 1.4); g.fill(); g.restore(); }
      for (const p of m.gifts) { g.save(); g.translate(p.x, p.y); g.rotate(Math.sin(p.y / 14) * .2); present(g, p.kind); g.restore(); }
      if (!m.safe || m.mode === "clear" || w.calm || Math.sin(w.t * 28) > -.2) { g.save(); g.translate(m.x, STAN_Y); if (!w.calm && m.mode !== "down") g.translate(0, Math.abs(Math.sin((w.run || 0) * .35)) * -1); basher(g, { run: w.run, lit: w.lit, dark: m.mode === "down" || (m.mode === "over" && m.bulbs <= 0) }); g.restore(); }
      if (m.power && m.mode === "play") { g.fillStyle = "rgba(9,30,54,.5)"; rr(g, m.x - 24, STAN_Y + 7, 48, 5, 2.5); g.fill(); g.fillStyle = GIFTS[m.power][0]; rr(g, m.x - 24, STAN_Y + 7, 48 * m.powerT / GIFT_T, 5, 2.5); g.fill(); }
      for (const b of w.bits) { g.globalAlpha = clamp(b.life * 3, 0, 1) * (b.a || 1); g.fillStyle = b.c; disc(g, b.x, b.y, b.r); g.fill(); } g.globalAlpha = 1;
      if (w.hint > 0) { const x = m.x + Math.sin(w.t * 2.6) * 60, y = FH - 2; g.globalAlpha = clamp(w.hint, 0, 1); g.strokeStyle = "#0b2a45"; g.lineWidth = 2; g.lineCap = "round"; g.setLineDash([1, 7]); g.beginPath(); g.moveTo(m.x - 72, y); g.lineTo(m.x + 72, y); g.stroke(); g.setLineDash([]); g.fillStyle = "rgba(11,42,69,.25)"; disc(g, x, y, 15); g.fill(); g.fillStyle = "#fff"; disc(g, x, y, 9); g.fill(); g.stroke(); g.globalAlpha = 1; }
      g.textAlign = "center"; g.lineJoin = "round"; for (const p of w.pops) { g.globalAlpha = clamp(p.life * 3, 0, 1); g.font = `900 ${p.big ? 20 : 15}px Nunito, system-ui, sans-serif`; const x = clamp(p.x, 34, FW - 34); g.lineWidth = 4; g.strokeStyle = "#16233f"; g.strokeText(p.s, x, p.y); g.fillStyle = p.big ? "#ffe066" : "#fff"; g.fillText(p.s, x, p.y); } g.globalAlpha = 1; g.restore();
      if (w.white > 0) { g.fillStyle = `rgba(255,255,255,${w.white})`; g.fillRect(0, 0, W, H); }
    };
    return V;
  };
  const poster = (cv) => {      // a still of a wave half cleared
    const v = view(cv), R = cv.getBoundingClientRect(), W = R.width || 360, H = R.height || 260, full = canvas(1, 1), d = Math.min(2, devicePixelRatio || 1), v2 = view(full), wide = Math.max(FW, 216 * W / H); v2.size(wide, FH + 92, d);      // at least 216 units high: from the clouds to the tracks
    const m = game("poster"); m.clouds = m.clouds.filter((c, i) => i % 5 !== 3); [["storm", 0], ["storm", 2], ["storm", 5]].forEach(([k, i]) => { if (m.clouds[i]) m.clouds[i].kind = k; }); for (const c of m.clouds) c.y += 262; m.x = 150; m.shots = [{ x: 150, y: 429, vx: 0 }]; m.drops = [{ kind: "bolt", x: 232, y: 440, t: 0 }, { kind: "hail", x: 74, y: 438, t: 1 }]; m.walls = [];
    v2.draw({ m, blue: .62, bits: [], pops: [{ s: "+30", x: 200, y: 352, life: 1, big: 1 }], t: 1, calm: true, run: 0, lit: 1 });
    cv.width = W * d; cv.height = H * d; const sc = wide / W, hh = H * sc, y0 = v2.sy(STAN_Y + 14) - hh; cv.getContext("2d").drawImage(full, 0, y0 * d, wide * d, hh * d, 0, 0, W * d, H * d);
  };
  const badge = (cv, kind) => { const d = Math.min(3, devicePixelRatio || 1); cv.width = 52 * d; cv.height = 40 * d; const g = cv.getContext("2d"); g.scale(d, d); g.translate(26, 17); if (kind === "gondola") { g.translate(0, -15); g.scale(1.2, 1.2); gondola(g, 0); } else { g.scale(1.4, 1.4); cloud(g, kind); } };

  // ---------- The game ----------
  const CSS = `
  .bb { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #66769d; color: #0b2a45; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .bb canvas.field { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
  .bb button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .bb button:active { transform: scale(.97); }
  .bb :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; } .bb:focus { outline: none; }
  .bb .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(10px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 104px 1fr 104px; gap: 6px; align-items: start; pointer-events: none; }
  .bb .top > div { display: flex; gap: 8px; } .bb .top > div:last-child { justify-content: flex-end; }
  .bb .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(9,30,54,.86); color: #fff; padding: 0; display: grid; place-items: center; } .bb .top .sos { background: #d3291d; font-size: .86rem; } .bb .top svg { width: 24px; height: 24px; }
  .bb .top .clock { display: block; text-align: center; background: rgba(9,30,54,.86); color: #fff; border-radius: 16px; padding: 4px; min-width: 0; height: 48px; }
  .bb .clock b { display: block; font-size: 1.45rem; line-height: 1.05; font-weight: 900; font-variant-numeric: tabular-nums; } .bb .clock span { display: flex; justify-content: center; align-items: center; gap: 4px; font-size: .8rem; font-weight: 800; white-space: nowrap; } @media (max-width: 350px) { .bb .top .clock span { font-size: .7rem; gap: 3px; } .bb .top .clock i { width: 8px; height: 8px; } }
  .bb .clock i { flex: none; width: 10px; height: 10px; border-radius: 50%; background: #56657c; } .bb .clock i.on { background: #ffd21f; box-shadow: 0 0 6px #ffd21f; }
  .bb .shout { position: absolute; z-index: 2; left: 8px; right: 8px; top: 48%; text-align: center; font-weight: 900; font-size: 1.7rem; line-height: 1.1; pointer-events: none; opacity: 0; color: #fff; text-shadow: 0 0 8px #16233f, 0 0 3px #16233f, 0 2px 0 #16233f; } .bb .shout small { display: block; font-size: 1.1rem; }
  .bb .shout.on { animation: bbUp 1.3s ease-out; } .bb .shout.big { font-size: 2.7rem; } .bb .shout.big.on { animation-duration: 2.2s; }
  @keyframes bbUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 15% { opacity: 1; transform: none; } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-18px); } }
  .bb .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(84px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(20,34,74,.5); touch-action: pan-y; } .bb .veil[hidden] { display: none; }
  .bb .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(0,8,48,.45); }
  .bb .box img { width: 84px; height: 84px; border-radius: 24px; border: 3px solid #0878bd; display: block; margin: -40px auto 8px; background: #0b2239; }
  .bb h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; } .bb .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #33536b; }
  .bb .box .beat { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 6px; font-size: 1.15rem; font-weight: 900; color: #0868a3; overflow-wrap: anywhere; } .bb .beat b { font-variant-numeric: tabular-nums; white-space: nowrap; } .bb .box [hidden] { display: none; }
  .bb .cast { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 5px; } .bb .cast li { display: grid; grid-template-columns: 52px 1fr auto; align-items: center; gap: 10px; text-align: left; font-weight: 800; line-height: 1.2; padding: 2px 12px 2px 6px; border-radius: 14px; background: #a9c9ea; } .bb .cast canvas { width: 52px; height: 40px; display: block; } .bb .cast b { font-weight: 900; font-variant-numeric: tabular-nums; }
  .bb .time { font-size: 3.4rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .bb .time small { font-size: 1.2rem; letter-spacing: 0; margin-left: 6px; }
  .bb .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .bb .stars svg { width: 40px; height: 40px; fill: #d7e4ee; } .bb .stars .on { fill: #ffb81c; }
  .bb dl { margin: 12px 0 0; display: grid; gap: 6px; } .bb dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #eaf4fb; font-weight: 800; text-align: left; } .bb dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bb .acts { display: grid; gap: 8px; margin-top: 14px; } .bb .acts button { min-height: 54px; border-radius: 18px; background: #e3eff8; color: #0b2a45; } .bb .acts .go { background: #0878bd; color: #fff; font-size: 1.12rem; } .bb .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-height: 700px) { .bb .box img { display: none; } .bb .box { padding: 12px; } .bb .cast { gap: 3px; } .bb .cast li { padding-block: 0; } .bb .cast + dl { margin-top: 6px; } .bb .cast ~ .acts { margin-top: 8px; } }
  @media (prefers-reduced-motion: reduce) { .bb .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.5 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.5 9l5.5 6M22 9l-5.5 6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>', star: '<path d="M12 1.8l3.1 6.7 7.3.8-5.4 5 1.5 7.2L12 17.9l-6.5 3.600L7 14.300l-5.4-5 7.3-.8z"/>' };
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let best = o.best ? o.best.t : null;      // best: today's best score so far
    if (!document.getElementById("bbCss")) { const s = document.createElement("style"); s.id = "bbCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : "");      // the score to beat, asked again before every go
    const el = document.createElement("div"), was = document.activeElement; el.className = "bb game-full"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Bluebird day");
    el.innerHTML = `<canvas class="field" aria-label="Rows of clouds coming down over the mountains, and Stan on a piste basher with a sun lamp"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="clock"><b>0</b><span></span></div><div><button class="snd" type="button"></button></div></div>
      <div class="shout" aria-live="off"></div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("game-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), V = view(cv), num = $(".clock b"), sub = $(".clock span"), flash = $(".shout"), veil = $(".veil"), box = $(".box");
    let m, mode = "card", raf = 0, last = 0, bank = 0, T = 0, bits = [], pops = [], blue = 0, run = 0, lit = 0, shake = 0, white = 0, ended = 0, hint = 0, seen = "", slow = 0, dpr = Math.min(2, devicePixelRatio || 1), finger = null, to = null; const keys = new Set();

    // ----- Sound -----
    let ac = null, out, noise, sound = o.sound !== false;
    const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, at = 0, len = .16, vol = .16, type = "triangle", till) => { if (!ready()) return; const q = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + at; q.type = type; q.frequency.setValueAtTime(hz, t); if (till) q.frequency.exponentialRampToValueAtTime(till, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(v); v.connect(out); q.start(t); q.stop(t + len + .02); };
    const puff = (hz, len, vol, till) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime; n.buffer = noise; f.type = "lowpass"; f.frequency.setValueAtTime(hz, t); if (till) f.frequency.exponentialRampToValueAtTime(till, t + len); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random()); n.stop(t + len); };
    // The clouds march to a brass band: oom-pah-pah, quicker and quicker
    const OOM = [98, 0, 0, 73.4, 0, 0, 98, 0, 0, 110, 0, 0], PAH = [[247, 294, 392], [262, 330, 440], [247, 294, 392], [262, 370, 440]];
    const band = (n) => { const i = n % 12; if (OOM[i]) note(OOM[i], 0, .16, .26, "triangle"); else for (const h of PAH[Math.floor(i / 3)]) note(h, 0, .07, .035, "square"); };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    // ----- What happened, seen and heard -----
    const say = (text, small = "", cls = "") => { flash.textContent = text; if (small) { const s = document.createElement("small"); s.textContent = small; flash.append(s); } flash.className = "shout " + cls; void flash.offsetWidth; flash.classList.add("on"); };
    const burst = (x, y, n, cols, sp = 60, r = 4) => { if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n && bits.length < 260; i++) { const a = Math.random() * TAU, v = Math.random() * sp; bits.push({ x: x + (Math.random() - .5) * 16, y: y + (Math.random() - .5) * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: r * (.4 + Math.random() * .8), life: .25 + Math.random() * .4, c: cols[i % cols.length], g: 0 }); } };
    const pop = (s, x, y, big) => pops.push({ s, x, y, big, life: .8 });
    const heard = { beat: (e) => band(e.n), shot: () => { lit = 1; note(1250, 0, .09, .05, "sine", 1900); }, warn: () => note(190, 0, .4, .05, "sawtooth", 260), bolt: () => { note(1500, 0, .16, .06, "sawtooth", 200); },
      gone: (e) => { burst(e.x, e.y, e.kind === "big" ? 60 : 13, [LOOK[e.kind][0], "#ffffff", "#ffe066"], e.kind === "big" ? 170 : 70, e.kind === "big" ? 8 : 5); pop("+" + e.pts, e.x, e.y, e.kind === "big"); puff(1800, .16, .22, 300); note({ fog: 659, snow: 784, storm: 988, big: 523 }[e.kind], 0, .16, .11); if (e.kind === "big") { say("Blizzard blown out!"); [523, 659, 784, 1047].forEach((h, i) => note(h, i * .07, .25, .13)); buzz(40); } },
      dent: (e) => { burst(e.x, e.y, 4, ["#ffe066", "#fff"], 50, 3); note(420, 0, .07, .07, "square"); }, melt: (e) => { burst(e.x, e.y, 6, ["#d9f1ff", "#fff"], 50, 3); note(1568, 0, .08, .06, "sine"); }, wall: (e) => { burst(e.x, e.y, 5, ["#fff", "#dbe9fa"], 45, 3); puff(900, .08, .12, 300); }, ground: (e) => { burst(e.x, STAN_Y + 2, 5, e.kind === "bolt" ? ["#fff27a", "#fff"] : ["#fff"], 45, 3); },
      bell: () => { note(1319, 0, .5, .07, "sine"); note(1319, .28, .5, .07, "sine"); }, gondola: (e) => { pop("+" + e.pts, e.x, e.y + 36, 1); burst(e.x, e.y, 16, ["#ffe066", "#fff"], 80); [784, 988, 1175, 1568].forEach((h, i) => note(h, i * .06, .2, .1)); say("Gondola thawed!", "Catch what falls out"); }, gift: (e) => { say(GIFTS[e.kind][1]); burst(e.x, e.y, 14, [GIFTS[e.kind][0], "#fff"], 90); [659, 880, 1319].forEach((h, i) => note(h, i * .05, .18, .12)); buzz(20); }, spent: () => note(500, 0, .2, .06, "sine", 260),
      struck: (e) => { shake = 1; burst(e.x, LAMP_Y + 8, 34, ["#fff", "#dbe9fa", "#ffe066"], 130, 6); puff(700, .5, .6, 120); note(330, 0, .4, .16, "sawtooth", 90); buzz([60, 40, 90]); if (m.bulbs > 0) say(m.bulbs === 1 ? "Last bulb!" : "Bulb blown!", "Stan is fitting a new one"); },
      wave: (e) => { say(e.name, "Wave " + e.n, "big"); note(392, 0, .2, .12); note(523, .14, .3, .12); }, clear: (e) => { say("Bluebird!", "Sky cleared: +" + e.pts, "big"); [523, 659, 784, 1047, 784, 1047, 1319].forEach((h, i) => note(h, i * .1, .26, .14)); buzz([20, 40, 20]); if (!calm) for (let i = 0; i < 40; i++) bits.push({ x: Math.random() * FW, y: -20 - Math.random() * 140, vx: 0, vy: 160 + Math.random() * 90, r: 1.5 + Math.random() * 2, life: 2.3, c: ["#ffe066", "#fff"][i % 2], g: 0 }); },
      over: (e) => { mode = "end"; ended = 0; say(e.why === "whiteout" ? "Whiteout!" : "Lights out!", e.why === "whiteout" ? "The clouds reached the piste" : "That was the last bulb", "big"); [392, 330, 262, 196].forEach((h, i) => note(h, .15 + i * .16, .3, .14)); } };
    const paint = () => {
      V.draw({ m, blue, bits, pops, t: T, calm, run, lit, shake, white, hint: mode === "run" ? hint : 0 });
      const line = m.score + "|" + m.wave + "|" + m.bulbs; if (line !== seen) { seen = line; num.textContent = nice(m.score); sub.innerHTML = `Wave ${m.wave} ${[1, 2, 3].map((i) => `<i class="${i <= m.bulbs ? "on" : ""}"></i>`).join("")}`; sub.setAttribute("aria-label", `Wave ${m.wave}, ${m.bulbs} bulbs left`); }
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      // A phone that can't keep up gets a slightly less sharp picture instead of a jerky one
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; V.size(el.clientWidth, el.clientHeight, dpr); } }
      if (mode === "run") {
        const dir = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0), x0 = m.x; bank += dt; if (dir) to = null;
        while (bank >= STEP && m.mode !== "over") { bank -= STEP; m.step({ to: finger ? to : null, dir, fire: !!finger || keys.has("f") }); }
        run += (m.x - x0) * .9; if (hint > 0 && (finger || keys.size)) hint -= dt * 1.5; for (const e of m.events) if (heard[e.what]) heard[e.what](e); m.events.length = 0;
      } else if (mode === "end") { ended += dt; if (m.why === "whiteout") white = Math.min(.8, ended * .7); }
      blue += (m.blue() - blue) * Math.min(1, dt * (m.mode === "clear" ? 3 : 2)); lit = Math.max(0, lit - dt * 7); shake = Math.max(0, shake - dt * 2.5);
      for (const b of bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; } bits = bits.filter((b) => b.life > 0); for (const p of pops) { p.life -= dt; p.y -= dt * 26; } pops = pops.filter((p) => p.life > 0);
      paint(); if (mode === "end" && ended > 2.1) finish();
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; };
    const fresh = () => { askGoal(); m = game(day); bits = []; pops = []; T = 0; bank = 0; blue = 0; white = 0; shake = 0; hint = 1.5; seen = ""; finger = null; keys.clear(); };
    const start = () => { if (o.may && !o.may()) return; wake(); fresh(); resume(); }, resume = () => { veil.hidden = true; mode = "run"; finger = null; keys.clear(); el.focus({ preventScroll: true }); go(); };
    const card = (html2) => { flash.className = "shout"; box.innerHTML = html2; veil.hidden = false; const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); veil.scrollTop = 0; };
    const on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const intro = () => { mode = "card"; fresh(); paint(); const mouse = matchMedia("(pointer: fine)").matches;
      card(`<img src="stan.svg" alt=""><h2>Bluebird day</h2><p>Bad weather is marching on the piste. Clear it with the sun lamp before it lands.</p><p>${mouse ? "Arrow keys steer and the space bar shines, or hold the mouse button and drag." : "Hold your thumb down to shine, and slide it to steer."} The light melts your snow walls too.</p>
        <ul class="cast"><li><canvas data-k="fog"></canvas><span>Sleepy fog</span><b>${POINTS.fog}</b></li><li><canvas data-k="snow"></canvas><span>Snow cloud</span><b>${POINTS.snow}</b></li><li><canvas data-k="storm"></canvas><span>Thunder: shakes before it strikes</span><b>${POINTS.storm}</b></li><li><canvas data-k="gondola"></canvas><span>Frozen gondola: thaw it for a gift</span><b>${GONDOLA}</b></li></ul>
        <dl>${goalRow()}${best != null ? `<div><dt>Your best today</dt><dd>${nice(best)}</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>`);
      box.querySelectorAll("[data-k]").forEach((c) => badge(c, c.dataset.k)); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run") return; mode = "pause"; halt(); card(`<img src="stan.svg" alt=""><h2>Paused</h2><p>The weather is waiting. For once.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); resume(); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); const n = m.score, st = starsFor(n, goal ? goal.t : TARGET), old = best, isBest = n > (old || 0); if (isBest) best = n;
      // The page answers { title, beat: [words, score], note } for the top of the card, `later` = a promise of a newer one
      const after = (o.onFinish && o.onFinish({ score: n, wave: m.wave, cleared: m.cleared, stars: st, best: isBest })) || {};
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"><span></span><b></b></p><div class="time">${nice(n)}<small>points</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl>${!isBest && old ? `<div><dt>Your best today</dt><dd>${nice(old)}</dd></div>` : ""}<div><dt>Reached</dt><dd>Wave ${m.wave}</dd></div><div><dt>Clouds cleared</dt><dd>${m.cleared}</dd></div>${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Play again">${o.again ? o.again("Play again") : "Play again"}</button><div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const ttl = box.querySelector(".ttl"), beat = box.querySelector(".beat"), line = box.querySelector(".rank");
      const tell = (r) => { if (r.goal && box.querySelector("dl")) { const q = box.querySelector(".goal"); if (q) q.outerHTML = r.goal; else box.querySelector("dl").insertAdjacentHTML("beforeend", r.goal); } ttl.textContent = r.title || (st === 3 ? "Blue sky hero!" : st === 2 ? "Brighter already!" : "The weather won!"); beat.firstChild.textContent = r.beat ? r.beat[0] : ""; beat.lastChild.textContent = r.beat && r.beat[1] ? r.beat[1] : ""; beat.hidden = !r.beat; line.textContent = r.note || ""; line.hidden = !r.note; };
      tell(after); if (after.later) after.later.then((r) => { if (r) tell(r); }); on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults)); };

    // ----- Fingers and keys -----
    // Stan goes as far as the thumb does, and a bit more, from wherever the thumb is put down
    const GAIN = 1.25;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); if (mode !== "run" || finger) return; finger = { id: e.pointerId, x: e.clientX }; to = m.x; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener("pointermove", (e) => { if (!finger || e.pointerId !== finger.id) return; to = clamp(to + (e.clientX - finger.x) / V.S * GAIN, 24, FW - 24); finger.x = e.clientX; });
    const up = (e) => { if (finger && e.pointerId === finger.id) finger = null; }; for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) cv.addEventListener(k, up);
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)");      // the SOS or nickname box is on top
    const KEY = { arrowleft: "l", a: "l", arrowright: "r", d: "r", " ": "f", arrowup: "f" };
    const kd = (e) => { if (covered() || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), onBtn = document.activeElement && document.activeElement.tagName === "BUTTON";
      if (mode === "run" && KEY[k] && !(k === " " && onBtn)) { e.preventDefault(); keys.add(KEY[k]); } else if (e.repeat) return;
      else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (mode === "run") pause(); else if (k === "escape" && mode === "card") done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), n = f.indexOf(document.activeElement); if (e.shiftKey ? n <= 0 : n === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const ku = (e) => { const k = KEY[e.key.toLowerCase()]; if (k) keys.delete(k); };
    const onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause();
    const onSize = () => { V.size(el.clientWidth, el.clientHeight, dpr); if (!raf) paint(); };
    const shut = () => { live = null; halt(); removeEventListener("popstate", onPop); removeEventListener("keydown", kd, true); removeEventListener("keyup", ku); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("game-on"); el.remove(); };
    // The phone's Back button and Android's swipe from the edge do nothing during play (only the pause button pauses), and close the game when a card is showing
    const push = () => { try { history.pushState({ bluebird: 1 }, ""); return true; } catch (_) { return false; } };
    const onPop = () => { if (veil.hidden) { push(); } else { gone = true; done(); } }; let gone = false;
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } let did = false; const end = () => { if (did) return; did = true; removeEventListener("popstate", end); if (then) then(); }; addEventListener("popstate", end); setTimeout(end, 500); history.back(); };
    const done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    gone = !push(); addEventListener("popstate", onPop); addEventListener("keydown", kd, true); addEventListener("keyup", ku); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode === "run") el.focus({ preventScroll: true }); });
    live = shut; V.size(el.clientWidth, el.clientHeight, dpr); paintSnd(); intro();
    if (o.debug) o.debug({ get m() { return m; }, get mode() { return mode; }, get V() { return V; } });
  };
  const api = { play, poster, starsFor, TARGET, _sim: { game, wave, STEP } };
  if (typeof window !== "undefined") { window.Bluebird = api; if (window.StanGames) StanGames.add({ id: "bluebird", name: "Bluebird day", emoji: "🌤️", engine: () => api, thing: "score", unit: "points",
    desc: "Rows of clouds march down on the piste. Clear them with the sun lamp on Stan's piste basher before they land.",
    about: "The same weather for everyone today, new tomorrow. Your best score counts.", picture: "Stan on a piste basher shining a lamp at rows of clouds", top: "highest scores", target: () => TARGET, rule: "The highest score wins. Thunder clouds are worth more than fog, and thawing a gondola gives 100 points.",
    result: (r) => (r.score > 0 ? { v: r.score, x: r.wave } : null), sub: (x) => "Reached wave " + x }); }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
