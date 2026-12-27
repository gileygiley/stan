// Cuckoo Chalet: run, jump and climb through five chalets and collect the cowbells. Drawn and sounded here in code, nothing to download.
// Cuckoo.play({ day, best, sound, goal, others, onFinish, onSound, onSos, onResults, onClose }) opens it, the same way as the app's other games. Cuckoo.poster(canvas, day) draws a still picture.
// level = 1 to 4 starts in a later chalet; only for trying things out.
// The score is points, highest wins. The dormice choose their ladders from the date, so everybody meets the same ones.
(() => {
  "use strict";
  const DT = 1 / 120, W = 14, H = 19, TAU = Math.PI * 2, LIVES = 3, TARGET = 8000;
  const RUN = 4.5, CLIMB = 3.7, JUMP = 7.7, GRAV = 22, TALL = 1.25, LIFT = 100, HALF = .85, RISE = 1.55, SPAN = 19.2, CARS = 3;
  const PTS = { bell: 100, seed: 50, second: 10, extra: 10000 }, FREEZE = 3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fmt = (n) => Math.round(n).toLocaleString("en-GB"), starsFor = (n, p = TARGET) => (n >= p ? 3 : n >= p / 2 ? 2 : 1);
  const seed = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h | 0; };
  const mix = (t) => { t = (t + 0x6d2b79f5) | 0; let q = Math.imul(t ^ (t >>> 15), 1 | t); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };

  // ---------- The five chalets, one letter per metre, top line first ----------
  // = floor, # floor with a ladder through it, H ladder, o cowbell, m muesli, d dormouse, S Stan. lifts: the middle of each shaft
  const MAPS = [
    { name: "The hayloft", tip: "Collect all 12 cowbells", clock: 90, map: `
....o...m...o.
...=#=====#===
....H.....H...
o...H..o..H..d
==#=#==.==#=#=
..H.........H.
..H.m.o.....Ho
===#==..==#===
...H......H...
o..H..m.d.H..o
=#====.===#=#=
.H........H...
.H.o..o...H.m.
=#===#=.====#=
.....H......H.
m....H.o.S..Ho
==============` },
    { name: "The kitchen", tip: "Mind the holes", clock: 90, map: `
...o.....m..o.
...=#=.=#=.=#=
....H...H...H.
m...H.o.H...Ho
#=.====.=#=.==
H........H....
H.o...d..H..o.
====.=#===.=#=
......H.....H.
o...m.H..o..H.
=#=.===.=#=.==
.H.......H....
.H.o.....H.o.d
==.=#==.====#=
....H.......H.
o..mH..o.S..H.
=====.=====.==` },
    { name: "The ski lift", tip: "Hop on and off the lift", clock: 100, lifts: [7], map: `
...o.....o..m.
...=#=..=#====
....H....H....
o...H....H...o
=====....=====
..............
.o.m........o.
====#=..==#===
....H.....H...
o.d.H.....H.o.
=#====..======
.H............
.H..o....o.d.m
======..==#===
..........H...
o...m.....H.So
=====...======` },
    { name: "The clockmaker", tip: "The cuckoo is awake!", clock: 100, map: `
...........o..
...=#=.o..=#=.
....H.===..H..
o...H......H.m
==#==..==.=#==
..H........H..
..H..o..d..H.o
====.=#==.====
......H.......
o.....H..m...o
=.=#..=..#=.==
...H.....H....
.o.H.d.o.H..o.
=#====.=====#=
.H..........H.
.Ho..m.o.S..H.
====.=====.===` },
    { name: "The top station", tip: "Two lifts and a cuckoo", clock: 110, lifts: [4, 10], map: `
......o.....o.
.....====..===
..............
o............o
===..=#==..===
......H.......
.o....H.o...o.
===..====..=#=
............H.
m....o......H.
=#=..====..===
.H............
.H....d.m..o..
===..=#==..===
......H.......
o....SH.o...o.
===..====..===` }
  ];
  const CHALETS = MAPS.map((m) => {
    const rows = m.map.trim().split("\n").reverse(), c = { ...m, lifts: m.lifts || [], floors: [], ladders: [], bells: [], seeds: [], mice: [], start: [7, 1] };
    rows.forEach((r, y) => {
      for (let x = 0, a = -1; x <= W; x++) { const solid = "=#".includes(r[x] || "."); if (solid && a < 0) a = x; if (!solid && a >= 0) { c.floors.push({ a, b: x, y: y + 1 }); a = -1; } }
      [...r].forEach((k, x) => {
        if (k === "o") c.bells.push([x + .5, y]); if (k === "m") c.seeds.push([x + .5, y]); if (k === "d") c.mice.push([x + .5, y]); if (k === "S") c.start = [x + .5, y];
        if ("H#".includes(k) && !"H#".includes((rows[y - 1] || "")[x] || ".")) { let top = y; while ("H#".includes((rows[top + 1] || "")[x] || ".")) top++; c.ladders.push({ x: x + .5, lo: k === "#" ? y + 1 : y, hi: top + 1 }); }
      });
    });
    for (const l of c.ladders) l.stops = [...new Set(c.floors.filter((f) => l.x > f.a && l.x < f.b && f.y >= l.lo && f.y <= l.hi).map((f) => f.y))].sort((a, b) => a - b);
    return c;
  });
  const HOME = { x: 1.55, y: 17.1 };      // the cuckoo's little door
  const lifts = (s, t = s.t) => CHALETS[s.n].lifts.flatMap((x, j) => Array.from({ length: CARS }, (_, i) => ({ x, y: (t * RISE + (i + j * .5) * SPAN / CARS) % SPAN - .6 })));
  const under = (s, x) => CHALETS[s.n].floors.some((f) => f.y < s.y - .1 && x > f.a && x < f.b);      // is there a floor to drop onto?

  // ---------- The rules, in fixed small steps. s is plain data, so it can be copied and played ahead for testing ----------
  const begin = (day, level = 0, carry) => {
    const n = level % CHALETS.length, C = CHALETS[n], s = { day, level, n, lap: Math.floor(level / CHALETS.length), seed: seed("stan-cuckoo-" + day + "-" + level), t: 0, clock: C.clock, ice: 0, bells: C.bells.map(([x, y]) => ({ x, y, got: false })), seeds: C.seeds.map(([x, y]) => ({ x, y, got: false })), rung: 0, all: 0, lives: LIVES, score: 0, won: 0, over: false, ...carry };
    place(s); return s;
  };
  const place = (s) => {      // everybody back to where they started; bells already collected stay collected
    const C = CHALETS[s.n]; Object.assign(s, { x: C.start[0], y: C.start[1], vx: 0, vy: 0, on: 0, ld: -1, cd: 1, face: 1, coy: 0, jb: 0, walk: 0, safe: 1, down: 0, how: "", go: 0 });
    s.on = C.floors.findIndex((f) => f.y === s.y && s.x > f.a && s.x < f.b);
    s.mice = C.mice.concat(s.lap ? [extra(s)] : []).map(([x, y], i) => ({ id: i, x, y, dir: i % 2 ? 1 : -1, ld: -1, to: 0, up: 0, eat: 0, k: 0 }));
    s.bird = { x: HOME.x, y: HOME.y, vx: 0, vy: 0, out: 0 };
  };
  const extra = (s) => { const C = CHALETS[s.n], f = C.floors.filter((q) => q.b - q.a >= 3 && Math.abs(q.y - C.start[1]) > 2 && !C.mice.some((m) => m[1] === q.y && m[0] > q.a && m[0] < q.b)); const q = f[Math.floor(mix(s.seed) * f.length)]; return [(q.a + q.b) / 2, q.y]; };      // one more dormouse from the second time round
  const awake = (s) => s.level >= 3;
  const hurt = (s, how, ev) => { if (s.down || s.won) return; s.lives--; s.down = DT; s.how = how; s.vx = s.vy = 0; if (ev) ev("hurt", how); };
  const add = (s, n, x, y, ev) => { s.score += n; if (ev) ev("points", { n, x, y }); if (Math.floor(s.score / PTS.extra) > s.all) { s.all++; if (s.lives < 5) { s.lives++; if (ev) ev("life"); } } };
  const mice = (s, ev) => {
    const C = CHALETS[s.n], v = 1.55 + Math.min(.9, s.lap * .3);
    for (const m of s.mice) {
      if (m.eat > 0) { m.eat -= DT; continue; }
      if (m.ld >= 0) { const d = Math.sign(m.to - m.y); m.y += d * v * .8 * DT; if ((m.to - m.y) * d <= 0) { m.y = m.to; m.ld = -1; m.dir = mix(s.seed + m.id * 977 + ++m.k) < .5 ? -1 : 1; } continue; }
      const f = C.floors.find((q) => q.y === m.y && m.x >= q.a && m.x <= q.b), was = m.x; m.x += m.dir * v * DT;
      if (m.x < f.a + .4) { m.x = f.a + .4; m.dir = 1; } if (m.x > f.b - .4) { m.x = f.b - .4; m.dir = -1; }
      for (const [i, l] of C.ladders.entries()) {
        const j = l.stops.indexOf(m.y); if (j < 0 || (was - l.x) * (m.x - l.x) >= 0) continue;
        const ways = [l.stops[j - 1], l.stops[j + 1]].filter((q) => q !== undefined); if (!ways.length || mix(s.seed + m.id * 977 + ++m.k) > .55) continue;
        m.x = l.x; m.ld = i; m.to = ways[Math.floor(mix(s.seed + m.id * 977 + ++m.k) * ways.length)]; break;
      }
      for (const q of s.seeds) if (!q.got && q.y === m.y && Math.abs(q.x - m.x) < .2) { q.got = true; m.eat = 1.6; if (ev) ev("nibble", q); }
    }
  };
  const bird = (s, ev) => {
    const b = s.bird; if (!awake(s)) return; s.go += DT; if (s.go < 2.5) return; if (!b.out) { b.out = 1; if (ev) ev("cuckoo"); }
    // He flies after Stan but turns slowly, so he can be led past and dodged
    const top = 1.95 + Math.min(.8, s.lap * .25), pull = 2.3 * DT, dx = s.x - b.x, dy = s.y + .65 - b.y, d = Math.hypot(dx, dy) || 1; b.vx += dx / d * pull; b.vy += dy / d * pull; const v = Math.hypot(b.vx, b.vy); if (v > top) { b.vx *= top / v; b.vy *= top / v; } b.x += b.vx * DT; b.y += b.vy * DT;
  };
  // i = { x: -1 to 1, y: -1 to 1 (1 is up), j: true when jump has just been pressed }
  const step = (s, i, ev) => {
    if (s.over) return; if (s.won) { s.won += DT; return; } const C = CHALETS[s.n];
    if (s.down) { s.down += DT; if (s.down < 1.6) return; if (s.lives <= 0) { s.over = true; if (ev) ev("over"); return; } const late = s.how === "late"; place(s); s.safe = 1.5; if (late) s.clock = 45; if (ev) ev("up"); return; }
    const before = s.t; s.t += DT; s.safe = Math.max(0, s.safe - DT); if (s.ice > 0) s.ice = Math.max(0, s.ice - DT); else s.clock -= DT;
    mice(s, ev); bird(s, ev); if (s.clock <= 0) { s.clock = 0; return hurt(s, "late", ev); }
    const cars = lifts(s), old = C.lifts.length ? lifts(s, before) : cars; s.jb = i.j ? .13 : Math.max(0, s.jb - DT); s.coy = Math.max(0, s.coy - DT);
    const floorAt = (y) => C.floors.findIndex((f) => Math.abs(f.y - y) < .01 && s.x > f.a - .15 && s.x < f.b + .15);
    if (s.ld >= 0) {      // on a ladder. Left or right: he carries on to the next floor and steps off. Jump: he lets go
      const l = C.ladders[s.ld]; s.x += (l.x - s.x) * .15; s.vx = 0; if (i.x) s.face = Math.sign(i.x);
      if (s.jb && i.x) { s.ld = -1; s.on = -1; s.jb = 0; s.vy = JUMP * .8; s.vx = i.x * RUN; if (ev) ev("jump"); }
      else {
        const near = l.stops.reduce((a, b) => (Math.abs(b - s.y) < Math.abs(a - s.y) ? b : a), l.stops[0]); let d = clamp(i.y, -1, 1);
        if (d) s.cd = Math.sign(d); else if (i.x) { const want = Math.abs(near - s.y) < .55 ? near : l.stops.filter((q) => (q - s.y) * s.cd > 0).sort((a, b) => Math.abs(a - s.y) - Math.abs(b - s.y))[0] ?? near; d = Math.abs(want - s.y) < CLIMB * DT * 1.1 ? 0 : Math.sign(want - s.y); if (!d) { s.y = want; s.on = floorAt(want); s.ld = -1; } }
        if (s.ld >= 0) { s.y += d * CLIMB * DT; s.walk += Math.abs(d) * DT * 10; const hi = l.stops[l.stops.length - 1]; if (s.y >= hi) { s.y = hi; s.on = floorAt(hi); s.ld = -1; } else if (s.y <= l.stops[0]) { s.y = l.stops[0]; s.on = floorAt(s.y); s.ld = -1; } }
      }
    } else {
      let want = i.x;
      if (i.y) {      // up or down near a ladder: he walks to it and climbs. In the air he grabs it
        let near = -1, far = s.on >= 0 ? 1.05 : .34; for (const [k, l] of C.ladders.entries()) if ((s.on >= 0 ? (i.y > 0 ? s.y < l.stops[l.stops.length - 1] - .1 && s.y >= l.stops[0] - .1 : s.y > l.stops[0] + .1 && s.y <= l.stops[l.stops.length - 1] + .1) : s.y > l.stops[0] && s.y < l.stops[l.stops.length - 1]) && Math.abs(l.x - s.x) < far) { near = k; far = Math.abs(l.x - s.x); }
        if (near >= 0 && s.on < LIFT) { if (far < .24 || s.on < 0) { s.ld = near; s.on = -1; s.y += s.on < 0 ? i.y * .02 : 0; s.vx = s.vy = 0; s.cd = Math.sign(i.y); } else want = Math.sign(C.ladders[near].x - s.x); }
      }
      if (s.ld < 0) {
        const air = s.on < 0; s.vx += clamp(want * RUN - s.vx, -(air ? 15 : 55) * DT, (air ? 15 : 55) * DT); if (want) s.face = Math.sign(want); s.x += s.vx * DT; if (s.x < .35 || s.x > W - .35) { s.x = clamp(s.x, .35, W - .35); s.vx = air ? -s.vx * .5 : 0; }
        if (!air) {
          s.walk += Math.abs(s.vx) * DT * 3.2; const c = s.on >= LIFT ? cars[s.on - LIFT] : null, l = c ? { a: c.x - HALF, b: c.x + HALF, y: c.y } : C.floors[s.on];
          if (s.x < l.a - .15 || s.x > l.b + .15 || (c && Math.abs(c.y - s.y) > 1)) { s.on = -1; s.vy = 0; s.coy = .09; } else s.y = l.y;
        }
        if (s.jb && (s.on >= 0 || s.coy)) { s.on = -1; s.jb = s.coy = 0; s.vy = JUMP; if (ev) ev("jump"); }
        if (s.on < 0) {
          const y = s.y; s.vy = Math.max(-12, s.vy - GRAV * DT); s.y += s.vy * DT;
          if (s.vy <= 0) {
            const k = C.floors.findIndex((f) => s.x > f.a - .15 && s.x < f.b + .15 && y >= f.y - .02 && s.y <= f.y); if (k >= 0) { s.on = k; s.y = C.floors[k].y; }
            else for (const [q, c] of cars.entries()) if (Math.abs(s.x - c.x) < HALF + .15 && y >= old[q].y - .06 && s.y <= c.y) { s.on = LIFT + q; s.y = c.y; break; }
            if (s.on >= 0) { if (ev) ev("land", s.vy); s.vy = 0; }
          }
          if (s.y < -1) return hurt(s, "fell", ev);
        }
        if (s.on >= LIFT && s.y > SPAN - 1.7) return hurt(s, "top", ev);
      }
    }
    for (const q of s.bells) if (!q.got && Math.abs(q.x - s.x) < .62 && s.y > q.y - .9 && s.y < q.y + .85) { q.got = true; add(s, PTS.bell, q.x, q.y + 1, ev); if (ev) ev("bell", { ...q, n: s.rung }); s.rung++; }
    for (const q of s.seeds) if (!q.got && Math.abs(q.x - s.x) < .55 && s.y > q.y - .8 && s.y < q.y + .7) { q.got = true; s.ice = FREEZE; add(s, PTS.seed, q.x, q.y + 1, ev); if (ev) ev("seed", q); }
    if (s.bells.every((q) => q.got)) { s.won = DT; s.bonus = Math.ceil(s.clock) * PTS.second; add(s, s.bonus, s.x, s.y + 1.5, null); if (ev) ev("won"); return; }
    if (s.safe) return;
    for (const m of s.mice) if (Math.abs(m.x - s.x) < .5 && s.y < m.y + .58 && s.y + TALL > m.y + .1) return hurt(s, "mouse", ev);
    const b = s.bird; if (b.out && Math.abs(b.x - s.x) < .55 && b.y > s.y - .15 && b.y < s.y + TALL + .1) return hurt(s, "bird", ev);
  };
  const nextStage = (s) => begin(s.day, s.level + 1, { lives: s.lives, score: s.score, all: s.all });

  if (typeof window === "undefined") { module.exports = { begin, step, nextStage, CHALETS, DT, lifts, TARGET, LIFT, SPAN, CARS, RISE, HALF, W, under }; return; }

  // ---------- Pictures: drawn in metres, y down, feet at 0,0 ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }, dot = (g, x, y, a, b = a, t = 0) => { g.beginPath(); g.ellipse(x, y, a, b, t, 0, TAU); g.fill(); };
  const type = (g, text, x, y, size, col, edge) => { g.save(); g.translate(x, y); g.scale(.01, .01); g.font = `900 ${size * 100}px Nunito, system-ui, sans-serif`; g.textAlign = "center"; if (edge) { g.lineJoin = "round"; g.strokeStyle = edge; g.lineWidth = size * 24; g.strokeText(text, 0, 0); } g.fillStyle = col; g.fillText(text, 0, 0); g.restore(); };
  const line = (g, col, wide, ...p) => { g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); g.moveTo(p[0], p[1]); if (p.length === 6) g.quadraticCurveTo(p[2], p[3], p[4], p[5]); else for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };

  // Stan: navy hat, green goggles, grey beard, teal jacket. pose: stand, run, jump, climb, oops, cheer
  const drawStan = (g, pose, n, face, shovel) => {
    g.save(); g.lineCap = g.lineJoin = "round"; g.scale(face < 0 ? -1 : 1, 1); const run = pose === "run", up = pose === "climb", sw = Math.sin(n), hop = run ? Math.abs(Math.cos(n)) * .05 : 0;
    if (pose === "oops") { g.translate(0, -.5); g.rotate(n); g.translate(0, .6); }
    const leg = (x, k) => { const fx = run ? k * sw * .3 : pose === "jump" ? k * .24 + .04 : k * .14, fy = run ? -Math.max(0, k * Math.cos(n)) * .16 : pose === "jump" ? -.12 - (k > 0 ? .12 : 0) : up ? -.12 - k * sw * .13 : 0; line(g, "#1a2440", .2, x, -.52, x + (fx - x) * .6 + .04, -.28 + fy, fx, -.1 + fy); g.fillStyle = "#e8eef4"; rr(g, fx - .11, -.15 + fy, .3, .16, .06); g.fill(); };
    leg(-.09, -1); leg(.09, 1); g.translate(0, -hop);
    const arm = (x, hx, hy, col) => { line(g, col, .17, x, -.88, (x + hx) / 2 + (hx > x ? .06 : -.06), (hy - .88) / 2 + .02, hx, hy); g.fillStyle = "#ff8f1f"; dot(g, hx, hy, .1); };
    if (up) { arm(-.24, -.3, -1.3 - sw * .16, "#0c6078"); arm(.24, .3, -1.3 + sw * .16, "#0c6078"); }
    else if (!shovel) arm(-.2, run ? -.3 + sw * .2 : pose === "jump" || pose === "oops" ? -.46 : pose === "cheer" ? -.36 : -.32, pose === "cheer" ? -1.42 : pose === "jump" || pose === "oops" ? -1.08 : -.56, "#0c6078");
    g.fillStyle = "#0e8aa6"; rr(g, -.3, -1, .6, .56, .18); g.fill(); g.fillStyle = "#0c6078"; rr(g, -.3, -.56, .6, .13, .06); g.fill(); if (up) type(g, "67", 0, -.64, .26, "#5ee7ff"); else line(g, "#0c6078", .04, .12, -.96, .12, -.5);
    if (shovel) { g.save(); g.translate(.1, -.78); g.rotate(-.35 + (Math.sin(n * 1.6) > 0 ? 1.15 : -.7)); line(g, "#c98a4b", .08, 0, .1, 0, -.95); g.fillStyle = "#ff5a4d"; rr(g, -.22, -1.42, .44, .5, .09); g.fill(); g.fillStyle = "#ffb0a6"; g.fillRect(-.14, -1.36, .06, .36); g.fillStyle = "#ff8f1f"; dot(g, 0, -.2, .11); dot(g, 0, 0, .11); g.restore(); }
    else if (!up) arm(.2, run ? .3 - sw * .2 : pose === "jump" || pose === "oops" ? .5 : pose === "cheer" ? .4 : .33, pose === "cheer" ? -1.42 : pose === "jump" || pose === "oops" ? -1.14 : -.56, "#0e8aa6");
    if (up) { g.fillStyle = "#6b7280"; dot(g, 0, -1.12, .27, .2); g.fillStyle = "#1e293b"; dot(g, 0, -1.28, .33, .29); g.fillStyle = "#38bdf8"; g.fillRect(-.31, -1.24, .62, .07); g.restore(); return; }
    g.fillStyle = "#f1c2a5"; dot(g, .04, -1.2, .28, .26); dot(g, .33, -1.15, .07, .06); g.fillStyle = "#77808f"; g.beginPath(); g.moveTo(-.2, -1.2); g.quadraticCurveTo(-.2, -.86, .1, -.86); g.quadraticCurveTo(.36, -.88, .33, -1.08); g.quadraticCurveTo(.1, -1.06, -.02, -1.2); g.fill();
    if (pose === "oops") { g.fillStyle = "#3b1220"; dot(g, .2, -1, .06, .07); } else line(g, "#0f172a", .03, .12, -1.01, .21, -.97, .29, -1.02);
    g.fillStyle = "#1e293b"; g.beginPath(); g.moveTo(-.29, -1.28); g.bezierCurveTo(-.32, -1.66, .34, -1.68, .36, -1.3); g.closePath(); g.fill(); line(g, "#38bdf8", .055, -.29, -1.29, .36, -1.31); g.fillStyle = "#38bdf8"; dot(g, .02, -1.61, .08);
    g.fillStyle = "#0f172a"; rr(g, -.02, -1.29, .4, .17, .07); g.fill(); g.fillStyle = "#35e07a"; rr(g, .01, -1.265, .34, .12, .05); g.fill(); g.fillStyle = "rgba(255,255,255,.75)"; g.fillRect(.06, -1.25, .1, .035); g.restore();
  };
  const heart = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.7, y - r * .2, x - r * .8, y - r * 1.4, x, y - r * .45); g.bezierCurveTo(x + r * .8, y - r * 1.4, x + r * 1.7, y - r * .2, x, y + r); g.fill(); };
  const flower = (g, x, y, r, col, mid) => { g.fillStyle = col; for (let i = 0; i < 6; i++) { const a = i * TAU / 6; dot(g, x + Math.cos(a) * r * .6, y + Math.sin(a) * r * .6, r * .5, r * .24, a); } g.fillStyle = mid; dot(g, x, y, r * .26); };
  // A garden dormouse: black mask, big ears, long tail with a tuft. They live in mountain huts
  const drawMouse = (g, n, dir, climb, eat) => {
    g.save(); g.lineCap = g.lineJoin = "round"; const F = "#b98457", DK = "#8a5a38", C = "#fff3e2", INK = "#241a2b", sw = Math.sin(n * 13);
    if (climb) {
      line(g, DK, .11, 0, -.1, .1 + sw * .14, .16, .02 - sw * .1, .42); g.fillStyle = "#fff"; dot(g, .02 - sw * .1, .48, .09, .14); g.fillStyle = DK; for (const k of [-1, 1]) { dot(g, k * .3, -.2 - k * sw * .08, .1); dot(g, k * .29, -.62 + k * sw * .08, .09); }
      g.fillStyle = F; dot(g, 0, -.36, .3, .38); g.fillStyle = F; dot(g, 0, -.8, .27, .24); for (const k of [-1, 1]) { g.fillStyle = DK; dot(g, k * .23, -.98, .14, .16); g.fillStyle = "#f3b1a6"; dot(g, k * .23, -.97, .08, .1); } g.restore(); return;
    }
    g.scale(dir < 0 ? -1 : 1, 1); g.translate(0, -Math.abs(sw) * (eat ? 0 : .04));
    line(g, DK, .11, -.3, -.2, -.72, -.12, -.68, -.58 + sw * .05); g.fillStyle = INK; dot(g, -.67, -.66 + sw * .05, .1, .17, .15); g.fillStyle = "#fff"; dot(g, -.65, -.78 + sw * .05, .07, .1, .15);
    g.fillStyle = DK; for (const [x, k] of [[-.2, 1], [.18, -1]]) { const m = eat ? 0 : k * sw; dot(g, x + m * .1, -.05 - Math.max(0, m) * .07, .13, .07); }
    g.fillStyle = F; dot(g, -.06, -.31, .4, .29); g.fillStyle = C; dot(g, .04, -.2, .27, .15);
    g.save(); if (eat) { g.translate(.05, .16 + Math.sin(n * 22) * .03); g.rotate(.12); }
    for (const [x, c] of [[.12, DK], [.36, F]]) { g.fillStyle = c; dot(g, x, -.78, .15, .18); g.fillStyle = "#f3b1a6"; dot(g, x + .01, -.77, .08, .11); }
    g.fillStyle = F; dot(g, .28, -.52, .27, .24); dot(g, .5, -.46, .14, .1); g.fillStyle = C; dot(g, .38, -.4, .2, .11); g.fillStyle = INK; g.beginPath(); g.moveTo(.5, -.52); g.quadraticCurveTo(.36, -.72, .06, -.6); g.quadraticCurveTo(.16, -.46, .5, -.48); g.fill();
    g.fillStyle = "#fff"; dot(g, .3, -.57, .075); g.fillStyle = INK; dot(g, .325, -.565, .042); g.fillStyle = "#e5536b"; dot(g, .64, -.48, .05); g.restore(); g.restore();
  };
  // The cuckoo out of the clock: painted wood, wild eyes
  const drawBird = (g, n, face, sleep) => {
    g.save(); g.scale(face < 0 ? -1 : 1, 1); g.lineCap = g.lineJoin = "round"; const f = sleep ? 0 : Math.sin(n * 15), B = "#2f7de0", D = "#1b4fa6", INK = "#14183a";
    g.fillStyle = D; g.beginPath(); g.moveTo(-.4, .02); g.lineTo(-1.02, -.16); g.lineTo(-.92, .06); g.lineTo(-1.02, .22); g.lineTo(-.38, .24); g.fill();
    if (!sleep) { g.fillStyle = D; g.beginPath(); g.moveTo(-.2, -.1); g.quadraticCurveTo(-.5, -.5 - f * .5, -.62, -.3 - f * .85); g.quadraticCurveTo(-.1, -.35 - f * .4, .2, -.08); g.fill(); }
    g.fillStyle = B; dot(g, -.04, .04, .54, .4); g.fillStyle = "#fff1cf"; dot(g, .08, .18, .36, .22); g.strokeStyle = "#e08a2a"; g.lineWidth = .05; for (const x of [-.06, .1, .26]) { g.beginPath(); g.arc(x, .18, .06, .2, 2.9); g.stroke(); }
    g.fillStyle = B; dot(g, .34, -.3, .33, .31); g.fillStyle = "#e5383b"; for (const [x, a] of [[.12, -.5], [.24, -.15], [.36, .2]]) dot(g, x, -.68, .07, .17, a);
    g.fillStyle = "#ffb01f"; g.beginPath(); g.moveTo(.6, -.4); g.lineTo(1.08, -.27 - Math.max(0, f) * .06); g.lineTo(.62, -.22); g.fill(); g.fillStyle = "#e07b00"; g.beginPath(); g.moveTo(.6, -.23); g.lineTo(.94, -.15 + Math.max(0, f) * .06); g.lineTo(.56, -.1); g.fill();
    if (sleep) line(g, INK, .05, .32, -.33, .4, -.27, .5, -.33); else { g.fillStyle = "#fff"; dot(g, .42, -.36, .15); dot(g, .18, -.38, .12); g.fillStyle = INK; dot(g, .47, -.35, .06); dot(g, .22, -.37, .05); line(g, INK, .06, .3, -.56, .54, -.48); }
    g.fillStyle = "#f7c948"; g.beginPath(); g.moveTo(-.34, -.02); g.quadraticCurveTo(-.1, -.28 + f * .5, .16, .06); g.quadraticCurveTo(-.1, .26 + f * .3, -.34, -.02); g.fill(); line(g, "#d08f12", .04, -.2, .02, 0, .04 + f * .1); g.restore();
  };
  const drawBell = (g, sway) => { g.save(); g.translate(0, -.78); g.rotate(sway); line(g, "#c81d3a", .13, -.2, .12, 0, -.16, .2, .12); g.fillStyle = "#9a5a06"; dot(g, 0, .66, .09, .1); g.fillStyle = "#9a5a06"; g.beginPath(); g.moveTo(-.2, .06); g.lineTo(.2, .06); g.quadraticCurveTo(.3, .4, .39, .64); g.lineTo(-.39, .64); g.quadraticCurveTo(-.3, .4, -.2, .06); g.fill(); g.fillStyle = "#ffc928"; g.beginPath(); g.moveTo(-.15, .1); g.lineTo(.15, .1); g.quadraticCurveTo(.24, .4, .32, .56); g.lineTo(-.32, .56); g.quadraticCurveTo(-.24, .4, -.15, .1); g.fill(); g.fillStyle = "#fff2b0"; g.beginPath(); g.moveTo(-.1, .14); g.lineTo(-.02, .14); g.lineTo(-.1, .5); g.lineTo(-.22, .5); g.fill(); g.fillStyle = "#c81d3a"; heart(g, .07, .36, .075); g.restore(); };
  const drawSeed = (g) => { g.fillStyle = "#ffe9b8"; dot(g, 0, -.32, .3, .17); g.fillStyle = "#b5651d"; for (const [x, y] of [[-.15, -.38], [.02, -.44], [.16, -.37]]) dot(g, x, y, .05); g.fillStyle = "#d62246"; dot(g, -.05, -.36, .055); dot(g, .1, -.43, .05); g.fillStyle = "#17306b"; g.beginPath(); g.moveTo(-.36, -.31); g.lineTo(.36, -.31); g.quadraticCurveTo(.3, 0, .14, 0); g.lineTo(-.14, 0); g.quadraticCurveTo(-.3, 0, -.36, -.31); g.fill(); g.fillStyle = "#fff"; for (const x of [-.18, 0, .18]) dot(g, x, -.18, .04); };

  // Each chalet has its own wall colour: [wall, darker, pattern]
  const WALL = [["#a82f3c", "#8b2231", "#bd4650"], ["#2d6e45", "#21573a", "#3f8558"], ["#2b50ae", "#203f91", "#4067c4"], ["#6a3488", "#54276f", "#7f479e"], ["#1f2a66", "#161e4d", "#303d82"]];
  const scenery = (n, w, h, u, ox, oy, dpr) => {
    const c = canvas(w * dpr, h * dpr), g = c.getContext("2d"), q = (k) => mix(9100 + n * 131 + k), C = CHALETS[n], [A, B, P] = WALL[n]; g.scale(dpr, dpr); g.lineCap = g.lineJoin = "round"; g.fillStyle = A; g.fillRect(0, 0, w, h);
    g.save(); g.translate(ox, oy); g.scale(u, u); const L = -ox / u, R = L + w / u, TOP = -oy / u, BOT = (h - oy) / u;
    for (let x = Math.floor(L); x < R; x += 1) { g.fillStyle = B; g.fillRect(x - .03, TOP, .06, BOT - TOP); }
    for (let y = 1, r = 0; y < -TOP; y += 1.5, r++) for (let x = Math.floor(L) + .5 + (r % 2); x < R; x += 2) if ((x * 2 + r) % 3) { g.fillStyle = P; heart(g, x, -y, .15); } else flower(g, x, -y, .24, P, A);
    // Windows with the mountains outside
    for (const [x, y] of [[[7, 11.2], [12.4, 5.3]], [[4.5, 5.2], [12, 8.6]], [[2.6, 10.6], [11.6, 5.1]], [[6, 11.4], [7, 5.2]], [[1.4, 5.2], [12.5, 14.6]]][n]) {
      g.fillStyle = "#5c3015"; rr(g, x - 1.02, -y - 1.12, 2.04, 2.04, .14); g.fill(); g.save(); rr(g, x - .84, -y - .95, 1.68, 1.68, .06); g.clip(); const night = n > 2; g.fillStyle = night ? "#0c1440" : "#8fd3ff"; g.fillRect(x - 1, -y - 1, 2, 2); g.fillStyle = night ? "#fff3c4" : "#ffe27a"; dot(g, x + .42, -y - .55, .2);
      g.fillStyle = night ? "#4a5aa8" : "#4f86c9"; g.beginPath(); g.moveTo(x - 1.1, -y + .8); g.lineTo(x - .3, -y - .55); g.lineTo(x + .15, -y + .1); g.lineTo(x + .5, -y - .25); g.lineTo(x + 1.2, -y + .8); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(x - .3, -y - .55); g.lineTo(x - .58, -y - .08); g.lineTo(x - .36, -y - .18); g.lineTo(x - .22, -y + .02); g.lineTo(x - .02, -y - .14); g.fill(); dot(g, x, -y + .85, 1.1, .35); g.restore(); line(g, "#5c3015", .1, x, -y - .95, x, -y + .73); line(g, "#5c3015", .1, x - .84, -y - .1, x + .84, -y - .1);
      g.fillStyle = "#fff"; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x + k * .9, -y - 1); g.lineTo(x + k * .1, -y - 1); g.quadraticCurveTo(x + k * .3, -y - .5, x + k * .9, -y - .2); g.fill(); } g.fillStyle = "#e5383b"; for (const k of [-1, 1]) for (const [a, b] of [[.75, -.8], [.5, -.8], [.75, -.5]]) dot(g, x + k * a, -y + b, .05);
    }
    // Lift shafts, then the deep snow under the house
    for (const x of C.lifts) { g.fillStyle = "rgba(8,10,40,.42)"; g.fillRect(x - 1, TOP, 2, BOT - TOP); for (const k of [-1, 1]) line(g, "#d9a441", .05, x + k * .94, TOP, x + k * .94, 0); line(g, "#c9d3ee", .05, x, TOP, x, 0); }
    g.fillStyle = "rgba(8,10,40,.45)"; g.fillRect(L, -.1, R - L, 2); g.fillStyle = "#cfe0ff"; g.beginPath(); g.moveTo(L, BOT); g.lineTo(L, .75); for (let x = L; x < R; x += 1.6) g.quadraticCurveTo(x + .8, .3 + q(Math.round(x * 3)) * .3, x + 1.6, .8); g.lineTo(R, BOT); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(L, BOT); g.lineTo(L, 1.1); for (let x = L - .7; x < R; x += 2.1) g.quadraticCurveTo(x + 1, .65, x + 2.1, 1.15); g.lineTo(R, BOT); g.fill();
    // Ladders and floors
    for (const l of C.ladders) for (const [col, o] of [["rgba(20,10,30,.55)", .1], ["#fff4dc", 0]]) { const lo = -l.lo, hi = -l.hi - .02; for (const k of [-.33, .33]) line(g, col, .11 + o, l.x + k, lo, l.x + k, hi); for (let y = lo - .25; y > hi; y -= .4) line(g, o ? col : "#ff9d5c", .1 + o, l.x - .3, y, l.x + .3, y); }
    for (const f of C.floors) {
      const y = -f.y, wd = f.b - f.a; g.fillStyle = "rgba(10,5,25,.35)"; rr(g, f.a - .02, y + .1, wd + .04, .5, .1); g.fill(); g.fillStyle = "#8a4a17"; rr(g, f.a, y, wd, .46, .09); g.fill(); g.fillStyle = "#e39a3f"; rr(g, f.a, y, wd, .36, .09); g.fill(); g.fillStyle = "#ffcf7d"; rr(g, f.a, y, wd, .12, .06); g.fill(); g.fillStyle = "#8a4a17"; for (let x = f.a + .5; x < f.b; x++) heart(g, x, y + .235, .075);
      for (const l of C.ladders) if (l.x > f.a && l.x < f.b && l.hi > f.y && l.lo <= f.y) for (const k of [-.33, .33]) line(g, "#fff4dc", .11, l.x + k, y - .02, l.x + k, y + .4);
    }
    // The clock on the wall, top left. Its hand shows the time left, so that part is drawn later
    g.save(); g.translate(1.55, -16.9); g.fillStyle = "rgba(10,5,25,.35)"; rr(g, -1.02, -.9, 2.14, 2.2, .15); g.fill(); g.fillStyle = "#6b3412"; rr(g, -1.05, -.95, 2.1, 2.15, .15); g.fill(); g.fillStyle = "#8f4a1c"; rr(g, -.9, -.8, 1.8, 1.85, .1); g.fill(); g.fillStyle = "#1c5b36"; g.beginPath(); g.moveTo(-1.4, -.72); g.lineTo(0, -1.85); g.lineTo(1.4, -.72); g.lineTo(1.2, -.55); g.lineTo(0, -1.45); g.lineTo(-1.2, -.55); g.fill(); g.fillStyle = "#6b3412"; g.beginPath(); g.moveTo(-1.02, -.6); g.lineTo(0, -1.42); g.lineTo(1.02, -.6); g.fill(); g.fillStyle = "#e5383b"; heart(g, 0, -.98, .13);
    for (const k of [-1, 1]) { line(g, "#ffd35c", .035, k * .45, 1.2, k * .45, k < 0 ? 2.1 : 1.75); g.fillStyle = "#6b3412"; dot(g, k * .45, k < 0 ? 2.25 : 1.9, .11, .22); } g.restore(); g.restore(); return c;
  };

  const view = (cv) => {
    const g = cv.getContext("2d"); let w = 0, h = 0, u = 1, ox = 0, oy = 0, dpr = 1, kept = {};
    const size = (W1, H1, d, top, foot) => { w = W1; h = H1; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); u = Math.min(w / (W + .3), (h - top - foot) / (H + .1)); ox = (w - W * u) / 2; oy = h - foot; kept = {}; };
    const put = (x, y, f) => { g.save(); g.translate(x, -y); f(g); g.restore(); };
    const draw = (v) => {
      const s = v.s, C = CHALETS[s.n], T = v.t; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(kept[s.n] || (kept[s.n] = scenery(s.n, w, h, u, ox, oy, dpr)), 0, 0);
      g.setTransform(dpr * u, 0, 0, dpr * u, dpr * (ox + (v.shake ? Math.sin(T * 70) * v.shake * 5 : 0)), dpr * oy); g.lineCap = g.lineJoin = "round";
      // The clock: face, hand, door and pendulum
      const b = s.bird, up = awake(s), part = clamp(s.clock / C.clock, 0, 1);
      put(1.55, 16.9, () => { const a = v.calm ? .2 : Math.sin(T * 4) * .35; g.save(); g.translate(0, 1.15); g.rotate(a); line(g, "#ffd35c", .05, 0, 0, 0, .85); g.fillStyle = "#ffc928"; dot(g, 0, .92, .17); g.restore(); g.fillStyle = "#fff4dc"; dot(g, 0, .47, .5); g.fillStyle = s.ice > 0 ? "#7fd0ff" : s.clock < 20 ? "#ff5a4d" : "#5fbf6a"; g.beginPath(); g.moveTo(0, .47); g.arc(0, .47, .42, -Math.PI / 2, -Math.PI / 2 + TAU * part); g.fill(); g.fillStyle = "#3b1d0a"; dot(g, 0, .47, .07); const q = -Math.PI / 2 + TAU * part; line(g, "#3b1d0a", .07, 0, .47, Math.cos(q) * .36, .47 + Math.sin(q) * .36);
        g.fillStyle = "#1a0c05"; rr(g, -.38, -.72, .76, .68, .08); g.fill(); if (!b.out) { g.save(); rr(g, -.38, -.72, .76, .68, .08); g.clip(); g.translate(-.02, -.26); g.scale(.62, .62); drawBird(g, T, 1, !up || s.go < 1.2); g.restore(); if (!up && !v.calm) type(g, "z", .62 + Math.sin(T * 2) * .06, -.55 - (T * .4 % .6), .34, "#fff"); }
        g.fillStyle = "#c0702c"; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * .38, -.72); g.lineTo(k * (b.out || (up && s.go > 1.2) ? .72 : .52), -.64); g.lineTo(k * (b.out || (up && s.go > 1.2) ? .72 : .52), -.0); g.lineTo(k * .38, -.04); g.fill(); } });
      for (const c of lifts(s)) { g.globalAlpha = clamp(Math.min(c.y + .6, SPAN - .6 - c.y) / .8, 0, 1); put(c.x, c.y, () => { line(g, "#c9d3ee", .06, -.75, 0, 0, -1.9); line(g, "#c9d3ee", .06, .75, 0, 0, -1.9); g.fillStyle = "#c9d3ee"; dot(g, 0, -1.9, .13); g.fillStyle = "#7d0f22"; rr(g, -.9, 0, 1.8, .4, .12); g.fill(); g.fillStyle = "#ff4d5e"; rr(g, -.87, .02, 1.74, .28, .1); g.fill(); g.fillStyle = "#fff"; rr(g, -.87, -.02, 1.74, .1, .05); g.fill(); type(g, "▲", 0, .28, .22, "#fff"); }); g.globalAlpha = 1; }
      for (const q of s.bells) if (!q.got) put(q.x, q.y + .12, () => { g.fillStyle = "rgba(255,235,150,.28)"; dot(g, 0, -.4, .6); drawBell(g, v.calm ? 0 : Math.sin(T * 3 + q.x * 2) * .13); });
      for (const q of s.seeds) if (!q.got) put(q.x, q.y, () => drawSeed(g));
      for (const m of s.mice) put(m.x, m.y, () => { g.scale(1.12, 1.12); drawMouse(g, T + m.id, m.dir, m.ld >= 0, m.eat > 0); });
      if (!(s.safe > 0 && s.t > 1.1 && Math.sin(T * 26) > .3 && !s.won && !v.poster)) put(s.x, s.y, () => {
        if (s.down) { if (s.how === "fell") return; const q = Math.min(1, s.down / .7); g.translate(0, -Math.sin(q * Math.PI) * .9); drawStan(g, "oops", q * TAU, s.face); return; }
        drawStan(g, s.won ? "cheer" : s.ld >= 0 ? "climb" : s.on < 0 ? "jump" : Math.abs(s.vx) > .4 ? "run" : "stand", s.walk, s.face);
      });
      if (b.out && !(s.won > .6)) put(b.x, b.y, () => { g.fillStyle = "rgba(255,255,255,.16)"; dot(g, 0, 0, .95); g.rotate(clamp(-b.vy * .12, -.4, .4) * (b.vx < 0 ? -1 : 1)); drawBird(g, T, s.x < b.x ? -1 : 1); });
      for (const q of v.bits) { g.globalAlpha = Math.min(1, q.life * 3); g.fillStyle = q.c; dot(g, q.x, -q.y, q.r); } g.globalAlpha = 1;
      for (const p of v.pops) { g.globalAlpha = Math.min(1, p.life * 2.5); type(g, p.text, clamp(p.x, 1, W - 1), -p.y - (1 - p.life) * .8, .62, "#fff6c9", "#3a1408"); g.globalAlpha = 1; }
    };
    return { size, draw };
  };
  const still = (s, more) => ({ s, t: 1, bits: [], pops: [], shake: 0, laugh: 0, ...more });
  const poster = (cv, day) => {
    const R = cv.getBoundingClientRect(), v = view(cv), s = begin(day, 0), w = R.width || 360, h = R.height || 240; for (const k of [5, 9, 11]) s.bells[k].got = true; s.t = 2;
    s.x = 7.6; s.y = 14; s.on = -1; s.face = 1; s.safe = 0; s.mice = [[10.6, 13, -1], [2.6, 13, 1], [5.6, 10, 1], [9.5, 7, -1]].map(([x, y, dir], id) => ({ id, x, y, dir, ld: -1, eat: 0 })); s.bird = { x: 4.1, y: 14.6, vx: 1.6, vy: -.4, out: 1 };
    // A wide picture shows the top of the chalet: the clock, the cuckoo, Stan and the bells
    const k = w / (W + .3), foot = h < k * (H + .1) ? h - k * (H - .1) : 10; v.size(w, h, Math.min(2, devicePixelRatio || 1), h - foot - k * (H + .1), foot); v.draw(still(s, { poster: true }));
  };

  // ---------- The game on the screen ----------
  const CSS = `
  .cu { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #7a1f2b; color: #30160a; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .cu canvas { position: absolute; inset: 0; width: 100%; height: 100%; } .cu:focus { outline: none; }
  .cu button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .cu :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; }
  .cu .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(8px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 102px 1fr 102px; gap: 6px; align-items: center; pointer-events: none; }
  .cu .top > div { display: flex; gap: 6px; } .cu .top > div:nth-child(3) { justify-content: flex-end; }
  .cu .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(48,22,10,.9); color: #fff; padding: 0; display: grid; place-items: center; } .cu .top .sos { background: #d3291d; font-size: .86rem; } .cu .top button svg { width: 24px; height: 24px; }
  .cu .pts { justify-content: center; align-items: center; height: 48px; background: rgba(48,22,10,.9); color: #fff; border-radius: 16px; font-size: 1.4rem; font-weight: 900; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cu .row { grid-column: 1 / -1; justify-content: space-between; align-items: center; height: 32px; padding: 0 12px; border-radius: 16px; background: rgba(48,22,10,.9); color: #fff; font-weight: 800; font-size: .92rem; white-space: nowrap; } .cu .row b { font-variant-numeric: tabular-nums; } .cu .row .low { color: #ffb0a6; } .cu .row .ice { color: #8fdcff; }
  .cu .liv { display: flex; gap: 3px; } .cu .liv img { width: 24px; height: 24px; border-radius: 50%; } .cu .liv .no { opacity: .25; filter: grayscale(1); }
  .cu .top:has(~ .veil:not([hidden])) .row { visibility: hidden; }
  .cu .pad { position: absolute; z-index: 2; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); pointer-events: none; } .cu .stick { left: 12px; width: 136px; height: 136px; } .cu .hop { right: 18px; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); width: 108px; height: 108px; border-radius: 50%; background: #ffd35c; color: #30160a; display: grid; place-items: center; font-weight: 900; font-size: 1.3rem; box-shadow: 0 6px 0 #c98a0b; } .cu .hop.on { transform: translateY(5px); box-shadow: 0 1px 0 #c98a0b; }
  .cu .stick path { fill: rgba(255,255,255,.9); } .cu .stick rect { fill: rgba(48,22,10,.85); stroke: rgba(255,255,255,.35); stroke-width: 1.5; } .cu .stick .on { fill: #ffd35c; }
  .cu.keys .pad { display: none; }
  .cu .shout { position: absolute; z-index: 2; left: 8px; right: 8px; top: 38%; text-align: center; font-weight: 900; font-size: 2.1rem; line-height: 1.1; pointer-events: none; opacity: 0; color: #fff; text-shadow: 0 0 3px #30160a, 0 0 10px #30160a, 0 3px 0 #30160a; } .cu .shout.on { animation: cuUp 1.3s ease-out; } .cu .shout.long { animation-duration: 2.2s; } .cu .shout small { display: block; font-size: 1.1rem; margin-top: 4px; }
  @keyframes cuUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 14% { opacity: 1; transform: none; } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-18px); } }
  .cu .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(72px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(48,16,10,.55); touch-action: pan-y; } .cu [hidden] { display: none !important; }
  .cu .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(30,8,0,.5); } .cu .face { position: static; display: block; width: 120px; height: 104px; margin: -4px auto 4px; }
  .cu h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; } .cu .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #6a4a3a; } .cu .box .beat { font-size: 1.15rem; font-weight: 900; color: #b3262f; overflow-wrap: anywhere; }
  .cu .big { font-size: 3.3rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .cu .big small { font-size: 1.2rem; letter-spacing: 0; margin-left: 5px; } .cu .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .cu .stars svg { width: 40px; height: 40px; fill: #eadfd4; } .cu .stars .on { fill: #ffb81c; }
  .cu dl { margin: 12px 0 0; display: grid; gap: 6px; } .cu dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #fbf1e4; font-weight: 800; text-align: left; } .cu dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cu .acts { display: grid; gap: 8px; margin-top: 14px; } .cu .acts button { min-height: 52px; border-radius: 18px; background: #f5e3cc; color: #30160a; } .cu .acts .go { background: #b3262f; color: #fff; font-size: 1.12rem; } .cu .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-width: 350px) { .cu .pts { font-size: 1.1rem; } .cu .stick { width: 124px; height: 124px; left: 8px; } .cu .hop { width: 96px; height: 96px; } } @media (max-height: 660px) { .cu .box .face { display: none; } .cu .box { padding: 14px; } }
  @media (prefers-reduced-motion: reduce) { .cu .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.5 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.5 9l5.5 6M22 9l-5.5 6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>', star: '<path d="M12 1.8l3.1 6.7 7.3.8-5.4 5 1.5 7.2L12 17.9l-6.5 3.6L7 14.3l-5.4-5 7.3-.8z"/>',
    stick: '<svg class="pad stick" viewBox="0 0 136 136" aria-hidden="true"><rect x="46" y="2" width="44" height="132" rx="14"/><rect x="2" y="46" width="132" height="44" rx="14"/><rect x="47" y="47.5" width="42" height="41" style="stroke:none"/><path data-d="u" d="M68 12l15 20H53z"/><path data-d="d" d="M68 124l15-20H53z"/><path data-d="l" d="M12 68l20-15v30z"/><path data-d="r" d="M124 68l-20-15v30z"/></svg>' };
  const OUCH = { mouse: "Nipped by a dormouse!", bird: "Cuckoo!", fell: "Into the deep snow!", top: "Off the top of the lift!", late: "Too slow!" };
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let best = (o.best && o.best.t) || 0;
    if (!document.getElementById("cuCss")) { const s = document.createElement("style"); s.id = "cuCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : `<div class="goal"><dt>Stan's target</dt><dd>${fmt(TARGET)} points</dd></div>`);
    const el = document.createElement("div"), was = document.activeElement; el.className = "cu game-full"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Cuckoo Chalet");
    el.innerHTML = `<canvas aria-label="Stan collecting cowbells in a wooden chalet while dormice patrol the floors"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="pts">0</div><div><button class="snd" type="button"></button></div>
      <div class="row"><span class="liv">${'<img src="stan.svg" alt="">'.repeat(5)}</span><span class="stg"></span><span class="bon">Time <b></b></span></div></div>
      ${IC.stick}<div class="pad hop" aria-hidden="true">Jump</div><div class="shout" aria-live="off"></div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("game-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), V = view(cv), flash = $(".shout"), veil = $(".veil"), box = $(".box"), hop = $(".hop"), stick = $(".stick"), bonus = $(".bon b"); el.classList.toggle("keys", matchMedia("(hover: hover) and (pointer: fine)").matches);
    let s, v, mode = "card", raf = 0, last = 0, acc = 0, T = 0, count = 0, lastN = 0, dpr = Math.min(2, devicePixelRatio || 1), slow = 0, press = false, sent = {}, beat = 0, beatN = 0, foot = 0;
    const held = { l: 0, r: 0, u: 0, d: 0 }, thumbs = new Map(), swipe = { x: 0, y: 0 }, stay = () => { swipe.x = swipe.y = 0; };

    // ----- Sound: a small oompah tune, and noises -----
    let ac = null, out, noise, sound = o.sound !== false; const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, at = 0, len = .16, vol = .14, type1 = "triangle", to) => { if (!ready()) return; const q = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + at; q.type = type1; q.frequency.setValueAtTime(hz, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(vol, t + .008); a.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(a); a.connect(out); q.start(t); q.stop(t + len + .02); };
    const puff = (hz, len, vol) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain(), t = ac.currentTime; n.buffer = noise; f.type = "lowpass"; f.frequency.value = hz; a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f); f.connect(a); a.connect(out); n.start(t, Math.random() * .4); n.stop(t + len); };
    const RING = [523, 659, 784, 659, 698, 880, 784, 659, 587, 784, 988, 1047];      // the twelve bells play a tune
    const chime = (hz, at = 0, vol = .16) => { note(hz, at, .5, vol, "sine"); note(hz * 2.76, at, .22, vol * .35, "sine"); note(hz * 5.4, at, .08, vol * .2, "sine"); };
    // A little waltz: bass, pluck, pluck, with a tune on top
    const BASS = [131, 98, 175, 131, 98, 147, 98, 131], PLUCK = [330, 330, 349, 330, 392, 349, 392, 330], TUNE = [784, 0, 659, 784, 0, 659, 880, 784, 698, 659, 0, 0, 698, 0, 587, 698, 0, 587, 784, 698, 587, 523, 0, 0];
    const music = (dt) => { beat -= dt; if (beat > 0) return; beat += s.clock < 20 ? .15 : .21; const i = beatN++ % 48, bar = Math.floor(i / 3) % 8; if (s.ice > 0) return note(i % 2 ? 1319 : 1047, 0, .05, .03, "sine"); if (i % 3 === 0) note(BASS[bar], 0, .2, .08); else note(PLUCK[bar], 0, .05, .02, "square"); if (i >= 24 && TUNE[i - 24]) note(TUNE[i - 24], 0, .16, .032); };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    const say = (text, small, long) => { flash.textContent = text; if (small) { const q = document.createElement("small"); q.textContent = small; flash.append(q); } flash.className = "shout" + (long ? " long" : ""); void flash.offsetWidth; flash.classList.add("on"); };
    const spray = (n, x, y, c, up = 4) => { for (let i = 0; i < n && v.bits.length < 160; i++) v.bits.push({ x: x + (Math.random() - .5) * .5, y: y + Math.random() * .4, vx: (Math.random() - .5) * 6, vy: Math.random() * up, r: .05 + Math.random() * .11, life: .4 + Math.random() * .5, c: Array.isArray(c) ? c[i % c.length] : c }); };
    const event = (what, q) => {
      if (what === "jump") note(300, 0, .16, .07, "square", 640);
      if (what === "land" && q < -4) { puff(420, .07, .09); spray(4, s.x, s.y, "#ffcf7d", 1.5); }
      if (what === "points") v.pops.push({ text: "+" + q.n, x: q.x, y: q.y, life: 1 });
      if (what === "bell") { chime(RING[q.n % 12]); spray(12, q.x, q.y + .4, ["#ffc928", "#fff2b0", "#c81d3a"], 4); buzz(15); const n = s.bells.filter((p) => !p.got).length; if (n && n <= 3) say(n + (n === 1 ? " bell" : " bells") + " to go"); }
      if (what === "seed") { puff(1800, .12, .14); note(880, .05, .16, .09, "triangle", 1320); spray(8, q.x, q.y + .3, ["#ffe9b8", "#b5651d", "#d62246"], 3); }
      if (what === "nibble") { for (let k = 0; k < 4; k++) note(1500 + (k % 2) * 200, k * .09, .03, .03, "square"); }
      if (what === "cuckoo") { note(784, 0, .28, .18); note(622, .34, .42, .18); say("Cuckoo!", "Keep moving"); }
      if (what === "life") { [659, 784, 1047, 1319].forEach((h, k) => note(h, .1 + k * .08, .16, .1)); say("Extra life!"); }
      if (what === "hurt" || what === "won") stay();
      if (what === "hurt") { say(OUCH[q]); v.shake = calm ? 0 : .8; note(420, 0, .5, .18, "square", 70); puff(700, .4, .35); spray(q === "fell" ? 40 : 20, s.x, Math.max(0, s.y) + .5, "#fff", 7); if (q === "bird") { note(784, .5, .2, .14); note(622, .74, .3, .14); } buzz([60, 40, 90]); }
      if (what === "over") { [392, 330, 262, 196].forEach((h, i) => note(h, i * .17, .3, .13)); finish(); }
      if (what === "won") { say("All 12 bells!", "Time bonus " + fmt(s.bonus), true); [523, 659, 784, 1047, 988, 1047, 1319].forEach((h, k) => chime(h, .15 + k * .13, .12)); for (const b of s.bells) spray(5, b.x, b.y + .5, ["#ffc928", "#fff2b0"], 5); buzz([40, 40, 120]); }
    };
    const show = (k, x, f) => { if (sent[k] !== x) { sent[k] = x; f(x); } };
    const paint = () => { v.s = s; v.t = T; V.draw(v); show("p", s.score, (x) => { $(".pts").textContent = fmt(x); }); show("l", s.lives, (x) => el.querySelectorAll(".liv img").forEach((q, i) => { q.classList.toggle("no", i >= x); q.hidden = i >= Math.max(LIVES, x); })); show("n", s.level, () => { $(".stg").textContent = "Chalet " + (s.level + 1); }); show("c", Math.ceil(s.clock), (x) => { bonus.textContent = x; }); show("i", s.ice > 0 ? "ice" : s.clock <= 20 ? "low" : "", (x) => { bonus.className = x; }); };
    // A swipe sends him off (swipe.x) and a swipe up or down waits for the next ladder (swipe.y). Swiping never walks him into the deep snow or off a lift: he stops at the edge, and a tap jumps the same way. Where there is a floor below, he drops down to it
    const edge = (x) => { if (s.on < 0) return false; const c = s.on >= LIFT ? lifts(s)[s.on - LIFT] : null, l = c ? { a: c.x - HALF, b: c.x + HALF } : CHALETS[s.n].floors[s.on]; if (x > 0 ? l.b >= W || s.x < l.b - .25 : l.a <= 0 || s.x > l.a + .25) return false; return !!c || !under(s, x > 0 ? l.b + .5 : l.a - .5); };
    // Jumping to a lift with a swipe: he lets himself come down on it instead of sailing over
    let from = -1; const over = (x) => s.on < 0 && s.ld < 0 && lifts(s).some((c, i) => LIFT + i !== from && (s.x - c.x) * x > -.25 && Math.abs(s.x - c.x) < 1.1 && c.y < s.y + .3 && c.y > s.y - 2.6);
    const input = () => { let x = held.r - held.l, y = held.u - held.d; for (const p of thumbs.values()) { x = x || p.x || 0; y = y || p.y || 0; } if (!x && !y) { y = swipe.y; x = swipe.x && !press && (edge(swipe.x) || over(swipe.x)) ? 0 : swipe.x; } return { x, y, j: press }; };
    const titles = () => say(CHALETS[s.n].name, s.lap ? "Round " + (s.lap + 1) + ": the cuckoo is awake" : CHALETS[s.n].tip, true);
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; size(); } }
      if (mode === "count") { count -= dt; if (count <= 0) { mode = "run"; acc = 0; press = false; } }
      for (const p of thumbs.values()) if (p.free && !p.moved && !p.held && now - p.t > 260) { p.held = true; stay(); }      // a finger held still stops him
      if (mode === "run") {
        acc += dt; while (acc >= DT && mode === "run") { acc -= DT; const ld = s.ld; if (s.on >= 0) from = s.on; step(s, input(), event); press = false; if (ld >= 0 && s.ld < 0) stay(); }
        if (mode === "run" && !s.won && !s.down) { music(dt); const k = Math.floor(s.walk / Math.PI); if (k !== foot) { foot = k; if (s.on >= 0 || s.ld >= 0) note(s.ld >= 0 ? 260 : 190, 0, .03, .025, "square"); } }
        if (s.won > 2.4) { s = nextStage(s); v.bits = []; v.pops = []; titles(); }
      }
      v.shake = Math.max(0, v.shake - dt * 1.6); for (const b of v.bits) { b.life -= dt; b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; } v.bits = v.bits.filter((b) => b.life > 0); for (const p of v.pops) p.life -= dt; v.pops = v.pops.filter((p) => p.life > 0);
      paint();
    };
    const size = () => { const touch = !el.classList.contains("keys"); V.size(el.clientWidth, el.clientHeight, dpr, 98 + (parseFloat(getComputedStyle($(".top")).top) - 8 || 0), touch ? 156 : 16); };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; };
    const fresh = () => { askGoal(); s = begin(day, o.level || 0); v = still(s, { calm }); T = 0; acc = 0; sent = {}; beatN = 0; beat = 0; };
    const letGo = () => { held.l = held.r = held.u = held.d = 0; thumbs.clear(); stay(); press = false; lit(); };
    const toRun = (first) => { veil.hidden = true; letGo(); mode = "count"; count = first ? 1 : .6; el.focus({ preventScroll: true }); if (first) titles(); go(); }, start = () => { if (o.may && !o.may()) return; wake(); fresh(); toRun(true); };
    const card = (inner) => { letGo(); box.innerHTML = inner; veil.hidden = false; veil.scrollTop = 0; const f = box.querySelector(".face"); if (f) { const g = f.getContext("2d"); f.width = 240; f.height = 208; if (f.dataset.p === "bird") { g.translate(112, 122); g.scale(104, 104); drawBird(g, .1, 1); } else { g.translate(112, 196); g.scale(170, 170); drawMouse(g, .1, 1); } } const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); }, on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const face = (p) => `<canvas class="face" data-p="${p}"></canvas>`;
    const intro = () => { mode = "card"; fresh(); paint(); const touch = !el.classList.contains("keys"); card(`${face("bird")}<h2>Cuckoo Chalet</h2><p>Collect all the cowbells before the time runs out. Keep away from the dormice. From the fourth chalet the cuckoo is awake too.</p><p>${touch ? "<b>Swipe</b> to run and climb, <b>tap</b> to jump, hold still to stop. Or use the arrows and the Jump button." : "Arrow keys to run and climb. <b>Space</b> to jump."} Muesli stops the clock for a moment.</p><dl>${goalRow()}${best ? `<div><dt>Your best today</dt><dd>${fmt(best)} points</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>`); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run" && mode !== "count") return; mode = "pause"; halt(); card(`${face("mouse")}<h2>Paused</h2><p>The dormice are having a nibble.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); toRun(false); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); paint(); const d = s.score, st = starsFor(d, (goal && goal.v) || TARGET), old = best, isBest = d > old; if (isBest) best = d; const after = (o.onFinish && o.onFinish({ t: d, stage: s.level + 1, stars: st, best: isBest })) || {};
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"></p><div class="big">${fmt(d)}<small>points</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl><div><dt>Chalet reached</dt><dd>${s.level + 1}</dd></div>${old && !isBest ? `<div><dt>Your best today</dt><dd>${fmt(old)} points</dd></div>` : ""}${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Play again">${o.again ? o.again("Play again") : "Play again"}</button><div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const tell = (r) => { const q = box.querySelector(".goal"); if (r.goal && q) q.outerHTML = r.goal; box.querySelector(".ttl").textContent = r.title || (isBest && old ? "New best!" : "The chalet wins this time"); const b = box.querySelector(".beat"); b.textContent = r.beat ? r.beat.filter(Boolean).join(": ") : ""; b.hidden = !r.beat; const k = box.querySelector(".rank"); k.textContent = r.note || ""; k.hidden = !r.note; };
      tell(after); if (after.later) after.later.then((r) => { if (r && mode === "card" && box.querySelector(".ttl")) tell(r); }); if (!o.onResults) { const q = box.querySelector(".two"); q.style.gridTemplateColumns = "1fr"; q.firstChild.remove(); } on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults));
      box.inert = true; setTimeout(() => { box.inert = false; const b = box.querySelector(".go"); if (b && mode === "card" && !covered()) b.focus({ preventScroll: true }); }, 700); };      // someone still tapping must not press a button by accident

    // ----- Thumbs: the cross and the Jump button, or anywhere else on the screen: swipe to move, tap to jump -----
    // A quick swipe keeps him going, a slow one moves him until the finger lifts. A second finger jumps as soon as it touches.
    const lit = () => { const i = input(); for (const [k, on1] of [["l", i.x < 0], ["r", i.x > 0], ["u", i.y > 0], ["d", i.y < 0]]) stick.querySelector(`[data-d=${k}]`).classList.toggle("on", on1); };
    const aim = (e) => { const R = stick.getBoundingClientRect(), dx = e.clientX - R.left - R.width / 2, dy = e.clientY - R.top - R.height / 2, side = Math.abs(dx) >= Math.abs(dy) * .9, p = { x: 0, y: 0 }; if (Math.hypot(dx, dy) > 11) { if (side) p.x = Math.sign(dx); else p.y = -Math.sign(dy); } thumbs.set(e.pointerId, p); lit(); };
    const within = (q, e, more) => { const R = q.getBoundingClientRect(); return R.width && e.clientX > R.left - more && e.clientX < R.right + more && e.clientY > R.top - more && e.clientY < R.bottom + more; }, FAR = 20;
    cv.addEventListener("pointerdown", (e) => {
      e.preventDefault(); wake(); if (e.pointerType !== "mouse" && el.classList.contains("keys")) { el.classList.remove("keys"); size(); } if (mode !== "run" && mode !== "count") return; try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      if (within(stick, e, 6)) { stay(); aim(e); } else if (within(hop, e, 10)) { press = true; hop.classList.add("on"); thumbs.set(e.pointerId, { jump: true }); }
      else if ([...thumbs.values()].some((p) => !p.jump)) { press = true; thumbs.set(e.pointerId, { jump: true }); }
      else thumbs.set(e.pointerId, { free: true, ax: e.clientX, ay: e.clientY, t: performance.now() });
    });
    cv.addEventListener("pointermove", (e) => {
      const p = thumbs.get(e.pointerId); if (!p || p.jump) return; if (!p.free) return aim(e);
      const dx = e.clientX - p.ax, dy = e.clientY - p.ay, far = Math.hypot(dx, dy); if (far < FAR) return;
      if (Math.abs(dx) >= Math.abs(dy)) { swipe.x = Math.sign(dx); swipe.y = 0; } else swipe.y = -Math.sign(dy); p.moved = true; p.ax = e.clientX - dx / far * FAR; p.ay = e.clientY - dy / far * FAR; lit();      // the start point trails behind the finger, so turning back is quick
    });
    const lift = (e) => { const p = thumbs.get(e.pointerId); if (!p) return; hop.classList.remove("on"); thumbs.delete(e.pointerId); if (p.free && e.type === "pointerup") { const quick = performance.now() - p.t < 260; if (!p.moved && !p.held) press = true; else if (p.moved && !quick) stay(); } lit(); };
    cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift); cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)"), KEYS = { arrowleft: "l", a: "l", arrowright: "r", d: "r", arrowup: "u", w: "u", arrowdown: "d", s: "d" };
    const onKey = (e) => { if (covered()) return; const k = e.key.toLowerCase(), playing = mode === "run" || mode === "count";
      if (playing && KEYS[k]) { e.preventDefault(); held[KEYS[k]] = 1; } else if (playing && k === " ") { if (e.target.closest && e.target.closest("button")) return; e.preventDefault(); if (!e.repeat) press = true; }
      else if (e.repeat) return; else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (playing) pause(); else if (k === "escape" && mode === "card") done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const onUp = (e) => { const k = KEYS[e.key.toLowerCase()]; if (k) held[k] = 0; };
    const onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause(), onSize = () => { size(); if (!raf) paint(); };
    const shut = () => { live = null; halt(); removeEventListener("popstate", onPop); removeEventListener("keydown", onKey); removeEventListener("keyup", onUp); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("game-on"); el.remove(); };
    // The phone's Back button and Android's swipe from the edge do nothing during play (only the pause button pauses), and close the game when a card is showing
    let gone = false; const onPop = () => { if (veil.hidden) { history.pushState({ cuckoo: 1 }, ""); } else { gone = true; done(); } };
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); }, done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ cuckoo: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", onKey); addEventListener("keyup", onUp); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode === "run") el.focus({ preventScroll: true }); });
    live = shut; fresh(); size(); paintSnd(); intro();
    if (o.debug) o.debug({ get s() { return s; }, set s(q) { s = q; }, get mode() { return mode; }, get dpr() { return dpr; }, begin, held, step, lifts, CHALETS });
  };
  window.Cuckoo = { play, poster, starsFor, fmt, TARGET };
})();

if (typeof window !== "undefined" && window.StanGames) StanGames.add({
  id: "cuckoo", name: "Cuckoo Chalet", emoji: "🔔", engine: () => window.Cuckoo, unit: "points", thing: "score", card: "Today's Cuckoo Chalet",
  desc: "Run, jump and climb through the chalets and collect every cowbell. Keep away from the dormice, and from the cuckoo once it wakes up.",
  about: "The same dormice for everyone today, new ones tomorrow. Your best score counts.", picture: "Stan jumping for a cowbell in a wooden chalet, with dormice on the floors and the cuckoo out of the clock",
  rule: "The highest score wins. Points come from cowbells, muesli, and time left when all the bells in a chalet are collected.",
  again: "Play again", play: "Play", target: () => Cuckoo.TARGET, top: "highest scores",
  result: (r) => (r.t > 0 ? { v: Math.min(r.t, 999999), x: r.stage } : null), sub: (x) => "Reached chalet " + x
});
