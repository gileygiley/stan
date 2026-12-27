// The Big Cheese: a climbing game. Gustav the goat has pinched Stan's skis. Drawn and sounded here in code, nothing to download.
// BigCheese.play({ day, best, sound, goal, others, onFinish, onSound, onSos, onResults, onClose }) opens it, the same way as the app's other games. BigCheese.poster(canvas, day) draws a still picture. Cards, saving and Results: scores.js.
// level = 1 or 2 starts on a later stage; only for trying things out, the app never passes it.
// The score is points, highest wins. The cheeses are worked out from the date, so everybody gets the same ones.
(() => {
  "use strict";
  const DT = 1 / 120, W = 14, H = 20, TAU = Math.PI * 2, LIVES = 3, TARGET = 12000;
  const RUN = 3.7, CLIMB = 2.7, JUMP = 7.3, GRAV = 20, TALL = 1.3, CHAIR = 100, SHOVEL = 7;
  const PTS = { over: 100, smash: 300, item: 500, peg: 200, second: 50 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fmt = (n) => Math.round(n).toLocaleString("en-GB"), starsFor = (n, p = TARGET) => (n >= p ? 3 : n >= p / 2 ? 2 : 1);
  const seed = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h | 0; };
  const mix = (t) => { t = (t + 0x6d2b79f5) | 0; let q = Math.imul(t ^ (t >>> 15), 1 | t); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
  const hash = (s, a, b = 0) => mix((s.seed ^ Math.imul(a + 7919, 374761393) ^ Math.imul(b + 104729, 668265263)) | 0);

  // ---------- The three stages. Metres, 14 wide and 20 high, y goes up ----------
  // ledge: from a to b, y at each end, dir = the way cheeses roll. ladder: x, from ledge, to ledge, broken (only cheeses use those)
  const L = (a, b, y0, y1 = y0, dir = 0) => ({ a, b, y0, y1, dir }), D = (x, lo, hi, broken = false) => ({ x, lo, hi, broken });
  const slope = (k) => { const y = .85 + 2.85 * k, right = k % 2 === 1; return k === 0 ? L(0, 14, y - .28, y + .28, -1) : right ? L(0, 12.5, y + .28, y - .28, 1) : L(1.5, 14, y - .28, y + .28, -1); };
  const STAGES = [
    { name: "Cheese run", tip: "Climb up to the skis", clock: 80, start: [2.6, 0], goal: 6, boss: { x: 1.75, l: 5 }, skis: [6.6, 6],
      ledges: [0, 1, 2, 3, 4, 5].map(slope).concat(L(5.2, 9, 17.75)),
      ladders: [D(11.4, 0, 1), D(2.7, 1, 2), D(11.4, 2, 3), D(8, 2, 3), D(2.7, 3, 4), D(11.4, 4, 5), D(8.2, 5, 6), D(4.7, 0, 1, true), D(8.4, 1, 2, true), D(4.2, 2, 3, true), D(8.9, 3, 4, true), D(5.2, 4, 5, true)],
      items: [["shovel", 4.4, 1], ["shovel", 10.2, 4], ["cocoa", 12.9, 2], ["glove", 5, 3]] },
    { name: "Chairlift", tip: "Hop on the chairs", clock: 80, start: [1.2, 0], goal: 8, boss: { x: 1.6, l: 7 }, skis: [7.4, 8],
      ledges: [L(0, 2.7, 1.5), L(5.9, 8.1, 3.6), L(5.9, 8.1, 7.2), L(5.9, 8.1, 10.6), L(11.4, 14, 4), L(11.4, 14, 7.3), L(11.4, 14, 10.6), L(0, 14, 13.9), L(6.4, 10, 17.1), L(0, 2.7, 8.2)],
      ladders: [D(6.5, 1, 2), D(7.5, 2, 3), D(13.3, 4, 5), D(12.1, 5, 6), D(12.9, 6, 7), D(8.5, 7, 8)],
      chairs: [{ x: 4.3, dir: 1 }, { x: 9.75, dir: -1 }], items: [["cocoa", .8, 9], ["glove", 7, 3], ["shovel", 13.2, 6]], blobs: [[7, 2], [12.6, 5]] },
    { name: "Hut roof", tip: "Knock out all 8 pegs", clock: 90, start: [4.2, 0], goal: -1, boss: { x: 7, l: 4 }, skis: null,
      ledges: [L(0, 14, .9), L(.8, 13.2, 4.3), L(1.6, 12.4, 7.7), L(2.4, 11.6, 11.1), L(3.2, 10.8, 14.5)],
      ladders: [D(1.6, 0, 1), D(7, 0, 1), D(12.4, 0, 1), D(2.4, 1, 2), D(11.6, 1, 2), D(3.2, 2, 3), D(7, 2, 3), D(10.8, 2, 3), D(4, 3, 4), D(10, 3, 4)],
      pegs: [[4.6, 1], [9.4, 1], [5, 2], [9, 2], [5.4, 3], [8.6, 3], [4.9, 4], [9.1, 4]], items: [["shovel", 7, 1], ["shovel", 7, 3], ["cocoa", 2.1, 2], ["glove", 12.9, 1]], blobs: [[11, 1], [3, 2], [9, 3]] }
  ];
  const SPAN = 12.4, GAP = 3.1, HALF = .8, HOP = 2.2;      // chairs: how far they travel, how far apart, half their width. HOP = one bounce of a snowball
  const yAt = (l, x) => l.y0 + (l.y1 - l.y0) * clamp((x - l.a) / (l.b - l.a), 0, 1);
  const chairs = (s, t = s.t) => { const c = STAGES[s.n].chairs, out = []; if (c) for (const [j, q] of c.entries()) for (let i = 0; i < 4; i++) { const p = ((q.dir * t * (1.35 + s.lap * .15) + i * GAP + j * 1.4) % SPAN + SPAN) % SPAN; out.push({ x: q.x, y: p, dir: q.dir }); } return out; };

  // ---------- The rules, in fixed small steps. s is plain data, so it can be copied and played ahead for testing ----------
  const begin = (day, level, carry) => {
    const n = level % 3, S = STAGES[n], s = { day, level, n, lap: Math.floor(level / 3), seed: seed("stan-cheese-" + day + "-" + level), rs: 0, t: 0, clock: S.clock, x: S.start[0], y: 0, vx: 0, vy: 0, on: S.start[1], ld: -1, face: 1, coy: 0, jb: 0, walk: 0, safe: 1, down: 0, sh: 0, home: S.start[1], foes: [], made: 0, next: .5, toss: 0,
      items: S.items.map(([k, x, l]) => ({ k, x, l, got: false })), pegs: (S.pegs || []).map(([x, l]) => ({ x, l, out: 0 })), won: 0, over: false, lives: LIVES, score: 0, jumped: 0, ...carry };
    s.y = yAt(S.ledges[s.on], s.x); for (const [x, l] of (S.blobs || []).slice(0, 2 + s.lap)) blob(s, x, l);
    if (n === 0) { for (let i = 0; i < 9 / DT; i++) { s.t += DT; foes(s); } s.foes = s.foes.filter((f) => f.l > 0); s.t = 0; s.next -= 9; }      // some cheeses are already on their way
    return s;
  };
  const rnd = (s) => { s.rs = (s.rs + 1) | 0; return hash(s, 900000 + s.rs); };
  const blob = (s, x, l) => s.foes.push({ k: "blob", id: ++s.made, x, y: yAt(STAGES[s.n].ledges[l], x), l, dir: rnd(s) < .5 ? -1 : 1, st: "go", ld: -1, r: .36, got: false, born: s.t });
  const foes = (s, ev) => {
    const S = STAGES[s.n], fast = 3.3 + Math.min(1.5, s.lap * .35);
    if (S.boss && s.n < 2 && s.t >= s.next) {      // Gustav sends the next one
      const id = ++s.made; s.toss = .5; if (ev) ev("toss");
      if (s.n === 0) { s.foes.push({ k: "wheel", id, x: 3, y: yAt(S.ledges[5], 3), l: 5, st: "go", vx: 0, vy: 0, ld: -1, r: .43, rot: 0, got: false }); s.next = s.t + Math.max(1.7, 2.9 - s.lap * .3) * (.8 + hash(s, id) * .45); }
      else { s.foes.push({ k: "ball", id, x: 3, y: S.ledges[7].y0, l: 7, st: "go", r: .4, rot: 0, got: false }); s.next = s.t + Math.max(1.9, 2.9 - s.lap * .3); }
    }
    s.toss = Math.max(0, s.toss - DT);
    for (const f of s.foes) {
      const l = S.ledges[f.l], was = f.x;
      if (f.k === "ball") { f.x += (2.5 + s.lap * .25) * DT; f.rot += 5 * DT; const u = ((f.x - 3) / HOP) % 1; f.y = l.y0 + 9.2 * u * (1 - u); if (ev && Math.floor((f.x - 3) / HOP) !== Math.floor((was - 3) / HOP) && f.x < 14) ev("thud", f); if (f.x > 14.8) f.gone = true; continue; }
      if (f.st === "ladder") {
        const d = S.ladders[f.ld], to = f.up ? d.hi : d.lo, end = yAt(S.ledges[to], d.x), v = f.k === "wheel" ? 3.1 : 1.3; f.y += (f.up ? v : -v) * DT; if (f.k === "wheel") f.rot += 4 * DT;
        if (f.up ? f.y >= end : f.y <= end) { f.y = end; f.l = to; f.st = "go"; f.ld = -1; if (f.k === "blob") f.dir = rnd(s) < .5 ? -1 : 1; } continue;
      }
      if (f.k === "wheel") {
        if (f.st === "fall") { f.vy -= GRAV * DT; f.vx *= .985; f.x += f.vx * DT; f.y += f.vy * DT; const b = S.ledges[f.l - 1], y = yAt(b, f.x); if (f.y <= y) { f.y = y; if (f.vy < -4) { f.vy *= -.22; if (ev) ev("thud", f); } else { f.l--; f.st = "go"; } } continue; }
        f.x += l.dir * fast * DT; f.rot += l.dir * fast / f.r * DT; f.y = yAt(l, f.x);
        for (const [i, d] of S.ladders.entries()) if (d.hi === f.l && (was - d.x) * (f.x - d.x) <= 0 && s.ld !== i && hash(s, f.id, i) < (d.broken ? .3 : .2)) { f.x = d.x; f.st = "ladder"; f.ld = i; f.up = false; break; }
        if (f.l > 0 && (l.dir > 0 ? f.x > l.b + .1 : f.x < l.a - .1)) { f.st = "fall"; f.vx = l.dir * 1.6; f.vy = 0; }
        if (f.l === 0 && f.x < 1.15) { f.gone = true; if (ev) ev("melt"); if (f.id % 4 === 0 && s.foes.filter((q) => q.k === "blob").length < 1 + s.lap) f.pop = true; }
      } else {      // a blob of hot fondue wanders about and likes to head for Stan
        const v = 1.35 + Math.min(1, s.lap * .2); f.x += f.dir * v * DT; if (f.x < l.a + .4) { f.x = l.a + .4; f.dir = 1; } if (f.x > l.b - .4) { f.x = l.b - .4; f.dir = -1; } f.y = yAt(l, f.x);
        for (const [i, d] of S.ladders.entries()) if (!d.broken && (d.hi === f.l || d.lo === f.l) && (was - d.x) * (f.x - d.x) < 0 && d.hi !== S.goal && s.n !== 1 && !(s.n === 0 && d.hi > 2)) { const up = d.lo === f.l, nice = up === s.y > f.y + 1; if (rnd(s) < (nice ? .5 : .12)) { f.x = d.x; f.st = "ladder"; f.ld = i; f.up = up; break; } }
      }
    }
    for (const f of s.foes.slice()) if (f.pop) { blob(s, 1.6, 0); s.foes[s.foes.length - 1].dir = 1; }
    s.foes = s.foes.filter((f) => !f.gone);
  };
  const add = (s, n, x, y, ev) => { s.score += n; if (ev) ev("points", { n, x, y }); };
  const hurt = (s, how, ev) => { if (s.down || s.won) return; s.lives--; s.down = DT; s.how = how; s.sh = 0; s.vx = s.vy = 0; if (ev) ev("hurt", how); };
  // i = { x: -1 to 1, y: -1 to 1 (1 is up), j: true when jump has just been pressed }
  const step = (s, i, ev) => {
    if (s.over) return; if (s.won) { s.won += DT; return; } const S = STAGES[s.n];
    if (s.down) {
      s.down += DT; if (s.down < 1.5) return; if (s.lives <= 0) { s.over = true; if (ev) ev("over"); return; }
      const l = S.ledges[s.home]; s.x = clamp(s.x, l.a + .6, l.b - .6); s.y = yAt(l, s.x); s.on = s.home; s.ld = -1; s.down = 0; s.jb = 0; s.safe = 2.5; if (s.how === "late") s.clock = 40; s.foes = s.foes.filter((f) => f.k !== "wheel" || Math.abs(f.y - s.y) > 1.6 || Math.abs(f.x - s.x) > 4); if (ev) ev("up"); return;
    }
    const before = s.t; s.t += DT; s.clock -= DT; s.safe = Math.max(0, s.safe - DT); const swing = s.sh; s.sh = Math.max(0, s.sh - DT); if (swing && !s.sh && ev) ev("tired");
    foes(s, ev); if (s.clock <= 0) { s.clock = 0; return hurt(s, "late", ev); }
    const cs = chairs(s), old = S.chairs ? chairs(s, before) : cs; s.jb = i.j ? .13 : Math.max(0, s.jb - DT); s.coy = Math.max(0, s.coy - DT);
    // On a ladder
    if (s.ld >= 0) {
      const d = S.ladders[s.ld], lo = yAt(S.ledges[d.lo], d.x), hi = yAt(S.ledges[d.hi], d.x); s.x += (d.x - s.x) * .12; s.vx = 0; s.y += clamp(i.y, -1, 1) * CLIMB * DT; s.walk += Math.abs(i.y) * DT * 9;
      if (s.y >= hi || (i.x && !i.y && hi - s.y < .3)) { s.y = hi; s.on = d.hi; s.ld = -1; } else if (s.y <= lo || (i.x && !i.y && s.y - lo < .35)) { s.y = lo; s.on = d.lo; s.ld = -1; }
      if (s.ld < 0) s.home = s.on;
    } else {
      let want = i.x;
      if (s.on >= 0 && s.on < CHAIR && i.y) {      // up or down near a ladder: he walks to it and climbs
        let near = -1, far = 1.05; for (const [k, d] of S.ladders.entries()) if (!d.broken && (i.y > 0 ? d.lo : d.hi) === s.on && Math.abs(d.x - s.x) < far) { near = k; far = Math.abs(d.x - s.x); }
        if (near >= 0) { if (far < .22) { s.ld = near; s.on = -1; s.y += i.y * .02; s.vx = 0; } else want = Math.sign(S.ladders[near].x - s.x); }
      }
      if (s.ld < 0) {
        const air = s.on < 0; s.vx += clamp(want * RUN - s.vx, -(air ? 16 : 45) * DT, (air ? 16 : 45) * DT); if (want) s.face = Math.sign(want); s.x = clamp(s.x + s.vx * DT, .35, W - .35);
        if (!air) {
          s.walk += Math.abs(s.vx) * DT * 3.4; const c = s.on >= CHAIR ? cs[s.on - CHAIR] : null, l = c ? { a: c.x - HALF, b: c.x + HALF, y0: c.y, y1: c.y } : S.ledges[s.on];
          if (s.x < l.a - .18 || s.x > l.b + .18 || (c && Math.abs(c.y - s.y) > 1)) { s.on = -1; s.vy = 0; s.coy = .09; } else { s.y = yAt(l, s.x); if (!c) s.home = s.on; }
        }
        if (s.jb && (s.on >= 0 || s.coy)) { s.on = -1; s.jb = s.coy = 0; s.vy = JUMP; if (ev) ev("jump"); }
        if (s.on < 0) {
          const y = s.y; s.vy = Math.max(-14, s.vy - GRAV * DT); s.y += s.vy * DT;
          if (s.vy <= 0) {
            for (const [k, l] of S.ledges.entries()) if (s.x > l.a - .18 && s.x < l.b + .18 && y >= yAt(l, s.x) - .03 && s.y <= yAt(l, s.x)) { s.on = s.home = k; s.y = yAt(l, s.x); break; }
            if (s.on < 0) for (const [k, c] of cs.entries()) if (Math.abs(s.x - c.x) < HALF + .18 && y >= old[k].y - .06 && s.y <= c.y) { s.on = CHAIR + k; s.y = c.y; break; }
            if (s.on >= 0) { s.vy = 0; if (ev) ev("land"); }
          }
          if (s.y < -.6) return hurt(s, "fell", ev);
        }
      }
    }
    // What he touches
    for (const q of s.items) if (!q.got && Math.abs(q.x - s.x) < .6) { const y = yAt(S.ledges[q.l], q.x); if (s.y > y - .8 && s.y < y + 1.1) { q.got = true; if (q.k === "shovel") { s.sh = SHOVEL; if (ev) ev("shovel"); } else { add(s, PTS.item, q.x, y + 1, ev); if (ev) ev("item", q); } } }
    for (const p of s.pegs) if (!p.out && s.on === p.l && Math.abs(p.x - s.x) < .32) { p.out = s.t; add(s, PTS.peg, p.x, s.y + 1.5, ev); if (ev) ev("peg", p); const left = s.pegs.filter((q) => !q.out).length; if (left && left % 3 === 0 && s.foes.length < 5 + s.lap) blob(s, s.x < 7 ? 13 : 1, 0); }
    for (const f of s.foes) {
      const cy = f.y + f.r, dx = Math.max(0, Math.abs(f.x - s.x) - .2), dy = Math.max(0, s.y + .1 - cy, cy - s.y - TALL);
      if (dx * dx + dy * dy < (f.r * .78) ** 2 && !(f.k === "blob" && s.t - f.born < .8)) { if (s.sh) { f.gone = true; add(s, PTS.smash, f.x, f.y + 1.2, ev); if (ev) ev("smash", f); } else if (!s.safe) return hurt(s, f.k, ev); }
      else if (!f.got && s.on < 0 && s.ld < 0 && Math.abs(f.x - s.x) < .3 && s.y > f.y + .3 && s.y - f.y < 1.7) { f.got = true; s.jumped++; add(s, PTS.over, s.x, s.y + 1.9, ev); if (ev) ev("over1"); }
    }
    s.foes = s.foes.filter((f) => !f.gone);
    const B = S.boss, by = yAt(S.ledges[B.l], B.x); if (!s.safe && Math.abs(s.x - B.x) < .95 && s.y > by - .3 && s.y < by + 2) return hurt(s, "goat", ev);
    if (S.goal >= 0 ? s.on === S.goal : s.pegs.every((p) => p.out)) { s.won = DT; s.bonus = Math.ceil(s.clock) * PTS.second; s.score += s.bonus; if (ev) ev("won"); }
  };
  const nextStage = (s) => begin(s.day, s.level + 1, { lives: s.lives, score: s.score, jumped: s.jumped });

  if (typeof window === "undefined") { module.exports = { begin, step, nextStage, STAGES, DT, yAt, chairs, TARGET }; return; }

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
  // Gustav, a mountain goat of 2.6 metres who walks upright. pose: idle, toss, laugh, dizzy, run
  const drawGoat = (g, pose, n) => {
    g.save(); g.lineCap = g.lineJoin = "round"; const laugh = pose === "laugh", bob = laugh ? Math.abs(Math.sin(n * 6)) * .09 : pose === "run" ? Math.abs(Math.sin(n * 9)) * .14 : Math.sin(n * 2.4) * .025, F = "#a9683f", DK = "#7d4529", C = "#f6dfbf", HO = "#3a2230";
    for (const k of [-1, 1]) { const lift = pose === "run" ? Math.max(0, Math.sin(n * 9 + k)) * .25 : pose === "dizzy" ? .3 : 0; line(g, DK, .42, k * .36, -.75, k * .46, -.3 - lift, k * .42, -.2 - lift); g.fillStyle = HO; rr(g, k * .43 - .23, -.24 - lift, .46, .25, .08); g.fill(); }
    g.translate(0, -bob); g.fillStyle = F; g.beginPath(); g.moveTo(-.62, -.55); g.bezierCurveTo(-1, -1.15, -.72, -1.75, -.42, -1.8); g.lineTo(.42, -1.8); g.bezierCurveTo(.72, -1.75, 1, -1.15, .62, -.55); g.quadraticCurveTo(0, -.32, -.62, -.55); g.fill(); g.fillStyle = C; dot(g, 0, -1.02, .46, .52);
    const arm = (k, hx, hy) => { line(g, DK, .33, k * .6, -1.58, k * 1.05, (hy - 1.58) / 2, hx, hy); g.fillStyle = HO; dot(g, hx, hy, .19, .17); };
    if (pose === "toss") { arm(-1, .45, -1.05); arm(1, 1.02, -.85); } else if (laugh) { const q = Math.sin(n * 12) > 0; arm(-1, q ? -.2 : -.75, q ? -1.35 : -1.75); arm(1, q ? .75 : .2, q ? -1.75 : -1.35); } else if (pose === "dizzy" || pose === "run") { arm(-1, -1.1, -2.15); arm(1, 1.1, -2.15); } else { arm(-1, -.68, -.86); arm(1, .68, -.86); }
    for (const k of [-1, 1]) {      // horns: long, curved, with ridges
      g.fillStyle = "#e9c98d"; g.beginPath(); g.moveTo(k * .12, -2.42); g.bezierCurveTo(k * .3, -3.05, k * .98, -3.15, k * 1.12, -2.35); g.bezierCurveTo(k * .92, -2.75, k * .56, -2.72, k * .42, -2.3); g.closePath(); g.fill(); g.strokeStyle = "#a97e43"; g.lineWidth = .05;
      for (const [a, b, c, d] of [[.2, -2.62, .46, -2.46], [.32, -2.8, .55, -2.6], [.5, -2.91, .66, -2.68], [.7, -2.92, .8, -2.68], [.88, -2.8, .92, -2.62]]) { g.beginPath(); g.moveTo(k * a, b); g.lineTo(k * c, d); g.stroke(); }
      g.fillStyle = DK; dot(g, k * .62, -2.12, .24, .1, k * .35); g.fillStyle = "#f2a7a0"; dot(g, k * .62, -2.11, .14, .05, k * .35);
    }
    g.fillStyle = F; g.beginPath(); g.moveTo(-.42, -2.35); g.quadraticCurveTo(0, -2.62, .42, -2.35); g.quadraticCurveTo(.44, -1.95, .3, -1.68); g.quadraticCurveTo(0, -1.45, -.3, -1.68); g.quadraticCurveTo(-.44, -1.95, -.42, -2.35); g.fill(); g.fillStyle = C; dot(g, 0, -1.8, .32, .24);
    g.fillStyle = "#fff8ea"; g.beginPath(); g.moveTo(-.19, -1.62); g.quadraticCurveTo(-.12, -1.2, .04, -1.08); g.quadraticCurveTo(.16, -1.3, .19, -1.62); g.fill(); g.fillStyle = HO; dot(g, -.1, -1.9, .035, .045); dot(g, .1, -1.9, .035, .045);
    if (pose === "dizzy") for (const k of [-1, 1]) { line(g, HO, .06, k * .2 - .08, -2.22, k * .2 + .08, -2.06); line(g, HO, .06, k * .2 + .08, -2.22, k * .2 - .08, -2.06); }
    else for (const k of [-1, 1]) { g.fillStyle = "#fff"; dot(g, k * .19, -2.14, .125, .135); g.fillStyle = HO; dot(g, k * .19 + .035, -2.12, .06, .075); line(g, DK, .08, k * .34, -2.34, k * .1, -2.25); }
    if (laugh || pose === "toss") { g.fillStyle = "#5c1a2a"; g.beginPath(); g.arc(0, -1.77, .17, 0, Math.PI); g.fill(); g.fillStyle = "#fff"; g.fillRect(-.09, -1.77, .18, .055); } else line(g, HO, .045, -.14, -1.74, 0, -1.67, .14, -1.74);
    g.fillStyle = "#1f7a4d"; rr(g, -.46, -2.52, .92, .13, .06); g.fill(); g.beginPath(); g.moveTo(-.29, -2.48); g.quadraticCurveTo(-.24, -2.95, -.05, -2.86); g.quadraticCurveTo(.2, -2.95, .29, -2.48); g.fill(); g.fillStyle = "#ffd35c"; g.fillRect(-.29, -2.6, .58, .08); g.fillStyle = "#ff5a4d"; g.beginPath(); g.moveTo(.2, -2.56); g.quadraticCurveTo(.22, -3, .5, -3.12); g.quadraticCurveTo(.46, -2.8, .27, -2.54); g.fill();
    g.restore();
  };
  const drawWheel = (g, r, rot) => { g.save(); g.translate(0, -r); g.rotate(rot); g.fillStyle = "#c2410c"; dot(g, 0, 0, r); g.fillStyle = "#ffc83a"; dot(g, 0, 0, r * .82); g.fillStyle = "#ffe07a"; dot(g, -r * .18, -r * .2, r * .52); g.fillStyle = "#d98a0b"; dot(g, r * .3, r * .12, r * .2); dot(g, -r * .28, r * .34, r * .14); dot(g, -r * .3, -r * .28, r * .16); dot(g, r * .16, -r * .46, r * .1); g.restore(); };
  const drawBlob = (g, n, dir) => { const q = Math.sin(n * 7) * .07; g.save(); g.scale((dir < 0 ? -1 : 1) * (1 + q), 1 - q); g.fillStyle = "#e07b00"; g.beginPath(); g.moveTo(-.46, 0); g.bezierCurveTo(-.52, -.5, -.3, -.62, -.2, -.84); g.quadraticCurveTo(-.06, -.7, .02, -.96); g.quadraticCurveTo(.16, -.72, .28, -.78); g.bezierCurveTo(.36, -.5, .52, -.4, .46, 0); g.closePath(); g.fill(); g.fillStyle = "#ffd447"; g.beginPath(); g.moveTo(-.37, 0); g.bezierCurveTo(-.4, -.44, -.2, -.5, -.12, -.66); g.quadraticCurveTo(.02, -.56, .08, -.7); g.bezierCurveTo(.3, -.5, .4, -.36, .37, 0); g.closePath(); g.fill(); g.fillStyle = "#3a1c08"; dot(g, .02, -.36, .055, .08); dot(g, .23, -.36, .055, .08); line(g, "#3a1c08", .05, .03, -.19, .13, -.12, .24, -.19); g.restore(); };
  const drawBall = (g, r, rot) => { g.save(); g.translate(0, -r); g.fillStyle = "#8fb4e6"; dot(g, 0, 0, r); g.fillStyle = "#fff"; dot(g, -r * .1, -r * .12, r * .84); g.rotate(rot); g.fillStyle = "#cfe0f7"; dot(g, r * .3, r * .1, r * .2, r * .12); dot(g, -r * .35, -r * .2, r * .16, r * .1); g.restore(); };
  const drawSkis = (g) => { for (const k of [-1, 1]) { g.save(); g.rotate(k * .16); g.fillStyle = "#ff3d6e"; g.beginPath(); g.moveTo(-.1, 0); g.lineTo(-.1, -1.55); g.quadraticCurveTo(0, -1.85, .1, -1.55); g.lineTo(.1, 0); g.fill(); g.fillStyle = "#fff"; g.fillRect(-.1, -1.2, .2, .14); g.fillStyle = "#2b1140"; g.fillRect(-.12, -.86, .24, .22); g.restore(); } };
  const drawItem = (g, k) => {
    if (k === "shovel") { g.rotate(.5); line(g, "#c98a4b", .09, 0, 0, 0, -.7); g.fillStyle = "#ff5a4d"; rr(g, -.22, -1.12, .44, .46, .09); g.fill(); g.fillStyle = "#ffb0a6"; g.fillRect(-.14, -1.06, .06, .32); line(g, "#c98a4b", .09, -.14, .02, .14, .02); }
    else if (k === "cocoa") { line(g, "#fff", .08, .2, -.42, .44, -.3, .2, -.14); g.fillStyle = "#e5383b"; rr(g, -.26, -.5, .5, .5, .1); g.fill(); g.fillStyle = "#fff"; dot(g, -.12, -.54, .14, .1); dot(g, .1, -.54, .14, .1); dot(g, 0, -.64, .12, .1); }
    else { g.fillStyle = "#ff8f1f"; rr(g, -.22, -.62, .44, .46, .18); g.fill(); dot(g, .27, -.34, .1, .16, .5); g.fillStyle = "#fff"; rr(g, -.24, -.2, .48, .2, .07); g.fill(); }
  };

  // The scenery of a stage is painted once. The day goes on: late afternoon, sunset, night
  const SKY = [["#3f2a78", "#c2518a", "#ff9a6b", "#ffd79a"], ["#1d1c5a", "#6a3a97", "#e2678f", "#ffb37d"], ["#0b1038", "#1f2464", "#4a3a8c", "#8b5aa8"]], PEAK = [["#ffb3a0", "#c9688f", "#8a3f7c", "#52285f"], ["#ff9fae", "#91509a", "#5a3380", "#35205e"], ["#a9b4ea", "#4a4a96", "#2f3176", "#1b1d52"]];
  const WOOD = [["#8e4f2f", "#6a3621", "#b9713f"], ["#7a4a6a", "#573050", "#a56a90"], ["#6b4a8a", "#472f66", "#9372b8"]];
  const scenery = (n, w, h, u, ox, oy, dpr) => {
    const c = canvas(w * dpr, h * dpr), g = c.getContext("2d"), q = (k) => mix(4242 + n * 97 + k), S = STAGES[n], P = PEAK[n]; g.scale(dpr, dpr); g.lineCap = g.lineJoin = "round";
    const sky = g.createLinearGradient(0, 0, 0, oy); SKY[n].forEach((k, i) => sky.addColorStop([0, .4, .78, 1][i], k)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    if (n > 0) for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${.25 + q(i) * .6 * (n / 2)})`; dot(g, q(i + 100) * w, q(i + 200) * oy * (n === 2 ? .7 : .35), .5 + q(i + 300) * 1.1); }
    if (n === 2) { g.fillStyle = "#fff3cf"; dot(g, w * .84, oy * .14 + 40, 22); g.fillStyle = "#1a2060"; dot(g, w * .84 + 9, oy * .14 + 34, 19); }
    const range = (base, high, step, lit, dark, id) => { let x = -step * q(id), i = 0; while (x < w + step) { const wd = step * (1 + q(id + i * 3) * .8), hh = high * (.55 + q(id + i * 3 + 1) * .6), px = x + wd * .5; g.fillStyle = dark; g.beginPath(); g.moveTo(x - wd * .25, base); g.lineTo(px, base - hh); g.lineTo(x + wd * 1.25, base); g.fill(); g.fillStyle = lit; g.beginPath(); g.moveTo(px, base - hh); g.lineTo(px - wd * .2, base - hh * .73); g.lineTo(px - wd * .1, base - hh * .76); g.lineTo(px - wd * .13, base - hh * .5); g.lineTo(px + wd * .04, base - hh * .68); g.lineTo(px + wd * .08, base - hh * .8); g.closePath(); g.fill(); x += wd * .8; i++; } };
    g.globalAlpha = .75; range(oy, oy * .82, w * .5 + 60, P[0], P[1], 500); g.globalAlpha = 1; range(oy + 20, oy * .42, w * .32 + 40, P[1], P[2], 600);
    g.fillStyle = P[3]; for (let x = -10; x < w + 20; x += 13) { const t = 22 + q(700 + x) * 34; g.beginPath(); g.moveTo(x - 10, oy + 6); g.lineTo(x, oy - t); g.lineTo(x + 10, oy + 6); g.fill(); } g.fillRect(0, oy, w, h);
    g.save(); g.translate(ox, oy); g.scale(u, u);
    if (n === 2) {      // a hut front behind the ledges, narrower towards the roof
      g.fillStyle = "rgba(20,12,50,.45)"; g.beginPath(); g.moveTo(.4, 0); g.lineTo(3, -14.5); g.lineTo(11, -14.5); g.lineTo(13.6, 0); g.fill();
      for (const [x, y] of [[4.6, 1.6], [9.4, 1.6], [7, 5.1], [4.6, 8.5], [9.4, 8.5], [7, 11.9]]) { const l = g.createRadialGradient(x, -y - .8, .1, x, -y - .8, 1.7); l.addColorStop(0, "rgba(255,200,90,.38)"); l.addColorStop(1, "rgba(255,200,90,0)"); g.fillStyle = l; g.fillRect(x - 1.8, -y - 2.6, 3.6, 3.6); g.fillStyle = "#b98234"; rr(g, x - .5, -y - 1.3, 1, 1.1, .06); g.fill(); g.fillStyle = "#4a2d5e"; g.fillRect(x - .04, -y - 1.3, .08, 1.1); g.fillRect(x - .5, -y - .8, 1, .08); }
    }
    if (S.chairs) { for (const k of S.chairs) { line(g, "rgba(20,14,60,.8)", .1, k.x, 0, k.x, -13.2); g.fillStyle = "#2b2158"; dot(g, k.x, -13.1, .46); g.fillStyle = "#ffd35c"; dot(g, k.x, -13.1, .2); type(g, k.dir > 0 ? "▲" : "▼", k.x, -12.96, .3, "#2b2158"); } }
    const [A, B, C] = WOOD[n];
    for (const d of S.ladders) {
      const lo = yAt(S.ledges[d.lo], d.x), hi = yAt(S.ledges[d.hi], d.x), ink = "rgba(30,12,50,.75)", part = (a, b) => { for (const [col, o] of [[ink, .09], [d.broken ? "#b99a86" : "#ffe3a8", 0]]) { for (const k of [-.3, .3]) line(g, col, .1 + o, d.x + k, -a, d.x + k, -b); for (let y = a + .22; y < b - .05; y += .36) line(g, col, .085 + o, d.x - .3, -y, d.x + .3, -y); } };
      if (d.broken) { const m = (hi - lo) * .34; part(lo, lo + m); part(hi - m * .8, hi); } else part(lo, hi);
    }
    for (const [i, l] of S.ledges.entries()) {
      const poly = (t, b, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(l.a, -l.y0 + t); g.lineTo(l.b, -l.y1 + t); g.lineTo(l.b, -l.y1 + b); g.lineTo(l.a, -l.y0 + b); g.fill(); }, y = (x) => -yAt(l, x), thick = i === S.goal ? .3 : .46;
      poly(0, thick, B); poly(0, thick - .1, A); for (let x = l.a + .25; x < l.b - .3; x += .7) line(g, C, .055, x, y(x) + thick - .13, Math.min(l.b, x + .35), y(x) + .16, Math.min(l.b, x + .7), y(x) + thick - .13);
      g.fillStyle = "#dfe9ff"; for (let x = l.a + .2, k = 0; x < l.b - .1; x += .42, k++) { const t = q(800 + i * 40 + k); if (t > .45) { g.beginPath(); g.moveTo(x - .06, y(x) + thick - .02); g.lineTo(x + .06, y(x) + thick - .02); g.lineTo(x, y(x) + thick + .1 + t * .22); g.fill(); } }
      g.fillStyle = "#c3d2f5"; g.beginPath(); g.moveTo(l.a - .06, y(l.a)); for (let x = l.a, k = 0; x <= l.b; x += .5, k++) g.quadraticCurveTo(x + .25, y(x) + .16 + q(860 + i * 9 + k) * .14, Math.min(l.b + .06, x + .5), y(Math.min(l.b, x + .5)) + .1); g.lineTo(l.b + .06, y(l.b)); g.fill(); line(g, "#fff", .13, l.a, y(l.a) + .045, l.b, y(l.b) + .045);
    }
    if (n === 0) {      // Gustav's cheeses, and the fondue pot at the bottom
      for (const [x, k] of [[.35, 0], [.35, 1], [.35, 2]]) { g.save(); g.translate(x, y5(S, x) - k * .32); g.fillStyle = "#c2410c"; rr(g, -.42, -.32, .84, .32, .1); g.fill(); g.fillStyle = "#ffc83a"; rr(g, -.36, -.27, .72, .2, .07); g.fill(); g.restore(); }
      const y = -yAt(S.ledges[0], .6); line(g, "#ff8f1f", .1, .3, y, .6, y - .2, .9, y); g.fillStyle = "#b3262b"; g.beginPath(); g.moveTo(.02, y - .95); g.lineTo(1.18, y - .95); g.quadraticCurveTo(1.14, y - .14, .6, y - .14); g.quadraticCurveTo(.06, y - .14, .02, y - .95); g.fill(); g.fillStyle = "#ffd447"; dot(g, .6, y - .95, .6, .16); type(g, "+", .6, y - .3, .6, "#fff");
    }
    g.restore(); return c;
  };
  const y5 = (S, x) => -yAt(S.ledges[5], x);

  const view = (cv) => {
    const g = cv.getContext("2d"); let w = 0, h = 0, u = 1, ox = 0, oy = 0, dpr = 1, kept = {};
    const size = (W1, H1, d, top, foot) => { w = W1; h = H1; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); u = Math.min(w / (W + .3), (h - top - foot) / (H - .2)); ox = (w - W * u) / 2; oy = h - foot; kept = {}; };
    const put = (x, y, f) => { g.save(); g.translate(x, -y); f(g); g.restore(); };
    const draw = (v) => {
      const s = v.s, S = STAGES[s.n], T = v.t; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(kept[s.n] || (kept[s.n] = scenery(s.n, w, h, u, ox, oy, dpr)), 0, 0);
      g.setTransform(dpr * u, 0, 0, dpr * u, dpr * (ox + (v.shake ? Math.sin(T * 70) * v.shake * 5 : 0)), dpr * oy); g.lineCap = g.lineJoin = "round";
      if (!v.calm) { g.fillStyle = "rgba(255,255,255,.7)"; for (let i = 0; i < 26; i++) { const x = (mix(i) * 16 + Math.sin(T * .6 + i) * .7 + T * .25) % 16 - 1, y = 20 - (mix(i + 50) * 21 + T * (.5 + mix(i + 90) * .6)) % 21; dot(g, x, -y, .03 + mix(i + 20) * .045); } }
      if (S.chairs) for (const c of chairs(s)) { g.globalAlpha = clamp(Math.min(c.y, SPAN - c.y) / .5, 0, 1); put(c.x, c.y, () => { line(g, "#1b1448", .08, 0, -2.1, -.62, -1.9, -.62, 0); g.fillStyle = "#2b1140"; rr(g, -.84, 0, 1.68, .34, .12); g.fill(); g.fillStyle = "#ff5a4d"; rr(g, -.8, .02, 1.6, .22, .09); g.fill(); g.fillStyle = "#fff"; rr(g, -.8, -.03, 1.6, .1, .05); g.fill(); }); g.globalAlpha = 1; }
      for (const p of s.pegs) if (!p.out) put(p.x, yAt(S.ledges[p.l], p.x), () => { g.fillStyle = "#4b1020"; rr(g, -.24, -.4, .48, .86, .1); g.fill(); g.fillStyle = "#ffd35c"; rr(g, -.17, -.33, .34, .74, .07); g.fill(); g.fillStyle = "#ff3d6e"; rr(g, -.24, -.4, .48, .24, .09); g.fill(); });
      for (const q of s.items) if (!q.got) put(q.x, yAt(S.ledges[q.l], q.x) + .22 + Math.sin(T * 3 + q.x) * .06, () => { g.fillStyle = "rgba(255,240,170,.35)"; dot(g, 0, -.45, .62); drawItem(g, q.k); });
      // Gustav and the skis
      const B = S.boss, by = yAt(S.ledges[B.l], B.x), W1 = s.won, gone = W1 && s.n < 2 ? clamp((W1 - .9) / 1.1, 0, 1) : 0;
      if (S.skis && !gone) put(S.skis[0], yAt(S.ledges[S.skis[1]], S.skis[0]), () => { g.fillStyle = "rgba(255,230,160,.3)"; dot(g, 0, -.85, 1); drawSkis(g); });
      if (W1 && s.n === 2) { const f = clamp((W1 - .5) / .8, 0, 1); put(B.x, by - (by - 1) * f * f, () => { g.translate(0, -1.2); g.rotate(f * Math.PI); g.translate(0, 1.2); drawGoat(g, "dizzy", T); }); if (f === 1) put(B.x, .9, () => { g.fillStyle = "#fff"; for (const [x, y, r] of [[-1.1, 0, .7], [0, -.2, 1], [1.1, 0, .75]]) dot(g, x, y, r, r * .8); for (let i = 0; i < 4; i++) type(g, "★", Math.cos(T * 4 + i * 1.57) * 1.5, -2.9 + Math.sin(T * 4 + i * 1.57) * .3, .55, "#ffd35c"); }); }
      else if (gone) { const x = S.skis[0] + gone * 9 * (gone > .3 ? 1 : .6), y = yAt(S.ledges[S.skis[1]], S.skis[0]) + Math.sin(gone * 3.1) * 1.4; put(x, y, () => { g.save(); g.translate(1.1, -1.5); g.rotate(.5); g.scale(.9, .9); drawSkis(g); g.restore(); drawGoat(g, "run", T); }); }
      else put(B.x, by, () => { drawGoat(g, s.toss > 0 ? "toss" : v.laugh > 0 ? "laugh" : "idle", T); if (s.toss > 0) { g.translate(1.1, -.45); s.n ? drawBall(g, .4, 0) : drawWheel(g, .43, 0); } });
      for (const f of s.foes) put(f.x, f.y, () => { if (f.k === "wheel") { if (f.st === "ladder") { g.scale(1, .62); } drawWheel(g, f.r, f.rot); } else if (f.k === "ball") drawBall(g, f.r, f.rot); else drawBlob(g, T + f.id, f.dir); });
      if (!(s.safe > 0 && s.t > .2 && Math.sin(T * 26) > .3 && s.safe < 2.6 && !s.won && !v.poster)) put(s.x, s.y, () => {
        if (s.down) { if (s.how === "fell") return; const q = Math.min(1, s.down / .7); g.translate(0, -Math.sin(q * Math.PI) * .9); g.scale(1.08, 1.08); drawStan(g, "oops", q * TAU, s.face); return; }
        g.scale(1.08, 1.08); drawStan(g, s.won ? "cheer" : s.ld >= 0 ? "climb" : s.on < 0 ? "jump" : Math.abs(s.vx) > .4 ? "run" : "stand", s.sh ? T * 9 : s.walk, s.face, s.sh > 0 && s.ld < 0 && !s.won);
      });
      if (s.sh > 0 && !s.down) { g.fillStyle = "rgba(20,10,50,.7)"; rr(g, s.x - .6, -s.y - 2.12, 1.2, .2, .1); g.fill(); g.fillStyle = "#ffd35c"; rr(g, s.x - .56, -s.y - 2.08, 1.12 * s.sh / SHOVEL, .12, .06); g.fill(); }
      for (const b of v.bits) { g.globalAlpha = Math.min(1, b.life * 3); g.fillStyle = b.c; dot(g, b.x, -b.y, b.r); } g.globalAlpha = 1;
      for (const p of v.pops) { g.globalAlpha = Math.min(1, p.life * 2.5); type(g, p.text, clamp(p.x, 1, W - 1), -p.y - (1 - p.life) * .8, .62, "#fff3b8", "#3a1050"); g.globalAlpha = 1; }
    };
    return { size, draw };
  };
  const still = (s, more) => ({ s, t: 1, bits: [], pops: [], shake: 0, laugh: 0, ...more });
  const poster = (cv, day) => {
    const R = cv.getBoundingClientRect(), v = view(cv), s = begin(day, 0); for (let i = 0; i < 700; i++) { s.t += DT; foes(s); }
    s.x = 7; s.on = -1; s.y = yAt(STAGES[0].ledges[3], 7) + 1.05; s.face = -1; s.safe = 0; s.foes = s.foes.filter((f) => f.l !== 3 && f.k === "wheel"); s.foes.push({ k: "wheel", x: 6.9, y: yAt(STAGES[0].ledges[3], 6.9), l: 3, st: "go", r: .43, rot: 1 }); s.toss = 1;
    // A wide picture shows the top of the mountain: Gustav, his cheeses and Stan
    const w = R.width || 360, h = R.height || 240, k = w / (W + .3), wide = h < k * 16; if (wide) { s.x = 8.6; s.y = yAt(STAGES[0].ledges[4], 8.6) + 1; s.foes = [[8.5, 4], [4.2, 4], [6.6, 5], [11, 5], [10.4, 3]].map(([x, l]) => ({ k: "wheel", x, y: yAt(STAGES[0].ledges[l], x), l, st: "go", r: .43, rot: x })); }
    const foot = wide ? h - k * 19 : 14; v.size(w, h, Math.min(2, devicePixelRatio || 1), wide ? h - foot - k * (H - .2) : 14, foot); v.draw(still(s, { poster: true, calm: false }));
  };

  // ---------- The game on the screen ----------
  const CSS = `
  .bc { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #3f2a78; color: #2b1140; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .bc canvas { position: absolute; inset: 0; width: 100%; height: 100%; } .bc:focus { outline: none; }
  .bc button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .bc :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; }
  .bc .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(8px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 102px 1fr 102px; gap: 6px; align-items: center; pointer-events: none; }
  .bc .top > div { display: flex; gap: 6px; } .bc .top > div:nth-child(3) { justify-content: flex-end; }
  .bc .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(43,17,64,.9); color: #fff; padding: 0; display: grid; place-items: center; } .bc .top .sos { background: #d3291d; font-size: .86rem; } .bc .top button svg { width: 24px; height: 24px; }
  .bc .pts { justify-content: center; align-items: center; height: 48px; background: rgba(43,17,64,.9); color: #fff; border-radius: 16px; font-size: 1.4rem; font-weight: 900; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bc .row { grid-column: 1 / -1; justify-content: space-between; align-items: center; height: 32px; padding: 0 12px; border-radius: 16px; background: rgba(43,17,64,.9); color: #fff; font-weight: 800; font-size: .92rem; white-space: nowrap; } .bc .row b { font-variant-numeric: tabular-nums; } .bc .row .low { color: #ffb0a6; }
  .bc .liv { display: flex; gap: 3px; } .bc .liv img { width: 24px; height: 24px; border-radius: 50%; } .bc .liv .no { opacity: .25; filter: grayscale(1); }
  .bc .top:has(~ .veil:not([hidden])) .row { visibility: hidden; }
  .bc .pad { position: absolute; z-index: 2; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); pointer-events: none; } .bc .stick { left: 12px; width: 136px; height: 136px; } .bc .hop { right: 18px; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); width: 108px; height: 108px; border-radius: 50%; background: #ffd35c; color: #2b1140; display: grid; place-items: center; font-weight: 900; font-size: 1.3rem; box-shadow: 0 6px 0 #c98a0b; } .bc .hop.on { transform: translateY(5px); box-shadow: 0 1px 0 #c98a0b; }
  .bc .stick path { fill: rgba(255,255,255,.9); } .bc .stick rect { fill: rgba(43,17,64,.88); stroke: rgba(255,255,255,.35); stroke-width: 1.5; } .bc .stick .on { fill: #ffd35c; }
  .bc.keys .pad { display: none; }
  .bc .shout { position: absolute; z-index: 2; left: 8px; right: 8px; top: 38%; text-align: center; font-weight: 900; font-size: 2.1rem; line-height: 1.1; pointer-events: none; opacity: 0; color: #fff; text-shadow: 0 0 3px #2b1140, 0 0 10px #2b1140, 0 3px 0 #2b1140; } .bc .shout.on { animation: bcUp 1.3s ease-out; } .bc .shout.long { animation-duration: 2.2s; } .bc .shout small { display: block; font-size: 1.1rem; margin-top: 4px; }
  @keyframes bcUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 14% { opacity: 1; transform: none; } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-18px); } }
  .bc .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(72px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(35,14,60,.55); touch-action: pan-y; } .bc [hidden] { display: none !important; }
  .bc .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(25,6,48,.5); } .bc .face { position: static; display: block; width: 120px; height: 104px; margin: -4px auto 4px; }
  .bc h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; } .bc .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #573f68; } .bc .box .beat { font-size: 1.15rem; font-weight: 900; color: #a52a5c; overflow-wrap: anywhere; }
  .bc .big { font-size: 3.3rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .bc .big small { font-size: 1.2rem; letter-spacing: 0; margin-left: 5px; } .bc .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .bc .stars svg { width: 40px; height: 40px; fill: #e6dcec; } .bc .stars .on { fill: #ffb81c; }
  .bc dl { margin: 12px 0 0; display: grid; gap: 6px; } .bc dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #f6eef8; font-weight: 800; text-align: left; } .bc dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bc .acts { display: grid; gap: 8px; margin-top: 14px; } .bc .acts button { min-height: 52px; border-radius: 18px; background: #efe4f3; color: #2b1140; } .bc .acts .go { background: #a52a5c; color: #fff; font-size: 1.12rem; } .bc .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-width: 350px) { .bc .pts { font-size: 1.1rem; } .bc .stick { width: 124px; height: 124px; left: 8px; } .bc .hop { width: 96px; height: 96px; } } @media (max-height: 660px) { .bc .box .face { display: none; } .bc .box { padding: 14px; } }
  @media (prefers-reduced-motion: reduce) { .bc .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.5 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.5 9l5.5 6M22 9l-5.5 6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>', star: '<path d="M12 1.8l3.1 6.7 7.3.8-5.4 5 1.5 7.2L12 17.9l-6.5 3.6L7 14.3l-5.4-5 7.3-.8z"/>',
    stick: '<svg class="pad stick" viewBox="0 0 136 136" aria-hidden="true"><rect x="46" y="2" width="44" height="132" rx="14"/><rect x="2" y="46" width="132" height="44" rx="14"/><rect x="47" y="47.5" width="42" height="41" style="stroke:none"/><path data-d="u" d="M68 12l15 20H53z"/><path data-d="d" d="M68 124l15-20H53z"/><path data-d="l" d="M12 68l20-15v30z"/><path data-d="r" d="M124 68l-20-15v30z"/></svg>' };
  const OUCH = { wheel: "Squashed by a cheese!", blob: "Hot fondue!", ball: "Snowballed!", goat: "Butted!", fell: "Into the deep snow!", late: "Too slow!" };
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let best = (o.best && o.best.t) || 0;
    if (!document.getElementById("bcCss")) { const s = document.createElement("style"); s.id = "bcCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : `<div class="goal"><dt>Stan's target</dt><dd>${fmt(TARGET)} points</dd></div>`);
    const el = document.createElement("div"), was = document.activeElement; el.className = "bc game-full"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "The Big Cheese");
    el.innerHTML = `<canvas aria-label="Stan climbing snowy ledges while a goat rolls cheeses at him"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="pts">0</div><div><button class="snd" type="button"></button></div>
      <div class="row"><span class="liv">${'<img src="stan.svg" alt="">'.repeat(LIVES)}</span><span class="stg"></span><span class="bon">Bonus <b></b></span></div></div>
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
    const BASS = [131, 0, 98, 0, 131, 0, 98, 0, 175, 0, 131, 0, 98, 0, 98, 0], TUNE = [523, 0, 659, 784, 0, 659, 523, 0, 698, 0, 880, 698, 784, 0, 587, 0], HOT = [784, 988, 1175, 988];
    const music = (dt) => { beat -= dt; if (beat > 0) return; beat += s.sh ? .11 : s.clock < 15 ? .13 : .17; const i = beatN++ % 32; if (s.sh) return note(HOT[i % 4], 0, .09, .05, "square"); if (BASS[i % 16]) note(BASS[i % 16], 0, .16, .07); else if (i % 2) note(330, 0, .05, .022, "square"); if (i >= 16 && TUNE[i - 16]) note(TUNE[i - 16], 0, .14, .035); };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    const say = (text, small, long) => { flash.textContent = text; if (small) { const q = document.createElement("small"); q.textContent = small; flash.append(q); } flash.className = "shout" + (long ? " long" : ""); void flash.offsetWidth; flash.classList.add("on"); };
    const spray = (n, x, y, c, up = 4) => { for (let i = 0; i < n && v.bits.length < 160; i++) v.bits.push({ x: x + (Math.random() - .5) * .5, y: y + Math.random() * .4, vx: (Math.random() - .5) * 6, vy: Math.random() * up, r: .05 + Math.random() * .11, life: .4 + Math.random() * .5, c: Array.isArray(c) ? c[i % c.length] : c }); };
    const event = (what, q) => {
      if (what === "toss") note(150, 0, .18, .09, "sawtooth", 90);
      if (what === "thud") { puff(260, .12, s.n ? .1 : .12); spray(4, q.x, q.y, "#fff", 2); }
      if (what === "jump") note(330, 0, .2, .1, "square", 760);
      if (what === "land") { puff(500, .08, .08); spray(5, s.x, s.y, "#fff", 1.5); }
      if (what === "points") v.pops.push({ text: "+" + q.n, x: q.x, y: q.y, life: 1 });
      if (what === "over1") { note(660, 0, .08, .1); note(990, .07, .14, .1); }
      if (what === "smash") { puff(1400, .2, .3); note(200, 0, .12, .16, "square", 90); spray(26, q.x, q.y, q.k === "ball" ? "#fff" : ["#ffc83a", "#ffe07a", "#c2410c"], 6); buzz(25); v.shake = calm ? 0 : .5; }
      if (what === "shovel") { say("Shovel!", "Smash everything"); [523, 659, 784, 1047].forEach((h, i) => note(h, i * .06, .14, .1, "square")); beat = .3; buzz(30); }
      if (what === "tired") note(500, 0, .3, .08, "triangle", 200);
      if (what === "item") { [880, 1175, 1568].forEach((h, i) => note(h, i * .06, .14, .1)); buzz(15); }
      if (what === "peg") { note(240, 0, .1, .16, "square"); note(480, .06, .14, .12, "square"); puff(900, .1, .2); spray(8, q.x, s.y, "#ffd35c"); buzz(20); const n = s.pegs.filter((p) => !p.out).length; if (n && n <= 3) say(n + (n === 1 ? " peg" : " pegs") + " to go"); }
      if (what === "melt") { puff(600, .25, .1); note(140, 0, .2, .07, "sine", 240); spray(6, .6, 1.6, "#ffd447", 4); }
      if (what === "hurt" || what === "won") stay();
      if (what === "hurt") { say(OUCH[q]); v.laugh = 1.5; v.shake = calm ? 0 : .8; note(420, 0, .5, .18, "square", 70); puff(700, .4, .35); spray(q === "fell" ? 40 : 20, s.x, Math.max(0, s.y) + .5, "#fff", 7); for (let i = 0; i < 4; i++) note(300 + (i % 2) * 90, .55 + i * .13, .1, .07, "sawtooth", 240); buzz([60, 40, 90]); }
      if (what === "over") { [392, 330, 262, 196].forEach((h, i) => note(h, i * .17, .3, .13)); finish(); }
      if (what === "won") { say(s.n === 2 ? "Timber!" : "Nearly!", "Bonus " + fmt(s.bonus), true); [523, 659, 784, 1047, 784, 1047].forEach((h, i) => note(h, i * .11, .2, .12)); if (s.n === 2) { v.shake = calm ? 0 : 1; puff(300, 1.2, .4); } buzz([40, 40, 120]); }
    };
    const show = (k, x, f) => { if (sent[k] !== x) { sent[k] = x; f(x); } };
    const paint = () => { v.s = s; v.t = T; V.draw(v); show("p", s.score, (x) => { $(".pts").textContent = fmt(x); }); show("l", s.lives, (x) => el.querySelectorAll(".liv img").forEach((q, i) => q.classList.toggle("no", i >= x))); show("n", s.level, () => { $(".stg").textContent = "Stage " + (s.level + 1); }); show("c", Math.ceil(s.clock), (x) => { bonus.textContent = fmt(x * PTS.second); bonus.className = x <= 15 ? "low" : ""; }); };
    // A swipe sends him off (swipe.x) and a swipe up or down waits for the next ladder (swipe.y). Swiping never walks him off an edge: he stops there, and a tap jumps the same way
    const edge = (x) => { if (s.on < 0) return false; const c = s.on >= CHAIR ? chairs(s)[s.on - CHAIR] : null, l = c ? { a: c.x - HALF, b: c.x + HALF } : STAGES[s.n].ledges[s.on]; return x > 0 ? l.b < W && s.x > l.b - .3 : l.a > 0 && s.x < l.a + .3; };
    // Jumping to a chair or a short ledge with a swipe: he lets himself come down on it instead of sailing over
    let from = -1; const over = (x) => { if (s.on >= 0 || s.ld >= 0 || !STAGES[s.n].chairs) return false; const spot = (id, m, y) => id !== from && (s.x - m) * x > -.25 && Math.abs(s.x - m) < 1.2 && y < s.y + .3 && y > s.y - 2.6; return chairs(s).some((c, i) => spot(CHAIR + i, c.x, c.y)) || STAGES[s.n].ledges.some((l, i) => l.b - l.a < 3 && spot(i, (l.a + l.b) / 2, l.y0)); };
    const input = () => { let x = held.r - held.l, y = held.u - held.d; for (const p of thumbs.values()) { x = x || p.x || 0; y = y || p.y || 0; } if (!x && !y) { y = swipe.y; x = swipe.x && !press && (edge(swipe.x) || over(swipe.x)) ? 0 : swipe.x; } return { x, y, j: press }; };
    const titles = () => say(STAGES[s.n].name, STAGES[s.n].tip, true);
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; size(); } }
      if (mode === "count") { count -= dt; if (count <= 0) { mode = "run"; acc = 0; press = false; } }
      for (const p of thumbs.values()) if (p.free && !p.moved && !p.held && now - p.t > 260) { p.held = true; stay(); }      // a finger held still stops him
      if (mode === "run") {
        acc += dt; while (acc >= DT && mode === "run") { acc -= DT; const ld = s.ld; if (s.on >= 0) from = s.on; step(s, input(), event); press = false; if (ld >= 0 && s.ld < 0) stay(); }
        if (mode === "run" && !s.won && !s.down) { music(dt); const k = Math.floor(s.walk / Math.PI); if (k !== foot) { foot = k; if (s.on >= 0 || s.ld >= 0) note(s.ld >= 0 ? 260 : 190, 0, .03, .025, "square"); } }
        if (s.won > (s.n === 2 ? 3 : 2.3)) { s = nextStage(s); v.bits = []; v.pops = []; titles(); }
      }
      v.shake = Math.max(0, v.shake - dt * 1.6); v.laugh = Math.max(0, v.laugh - dt); for (const b of v.bits) { b.life -= dt; b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; } v.bits = v.bits.filter((b) => b.life > 0); for (const p of v.pops) p.life -= dt; v.pops = v.pops.filter((p) => p.life > 0);
      paint();
    };
    const size = () => { const touch = !el.classList.contains("keys"); V.size(el.clientWidth, el.clientHeight, dpr, 98 + (parseFloat(getComputedStyle($(".top")).top) - 8 || 0), touch ? 156 : 16); };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; };
    const fresh = () => { askGoal(); s = begin(day, o.level || 0); v = still(s, { calm }); T = 0; acc = 0; sent = {}; beatN = 0; beat = 0; };
    const letGo = () => { held.l = held.r = held.u = held.d = 0; thumbs.clear(); stay(); press = false; lit(); };
    const toRun = (first) => { veil.hidden = true; letGo(); mode = "count"; count = first ? 1 : .6; el.focus({ preventScroll: true }); if (first) titles(); go(); }, start = () => { if (o.may && !o.may()) return; wake(); fresh(); toRun(true); };
    const card = (inner) => { letGo(); box.innerHTML = inner; veil.hidden = false; veil.scrollTop = 0; const f = box.querySelector(".face"); if (f) { const g = f.getContext("2d"); f.width = 240; f.height = 208; g.translate(120, 200); g.scale(63, 63); drawGoat(g, f.dataset.p, 1.2); } const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); }, on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const face = (p) => `<canvas class="face" data-p="${p}"></canvas>`;
    const intro = () => { mode = "card"; fresh(); paint(); const touch = !el.classList.contains("keys"); card(`${face("idle")}<h2>The Big Cheese</h2><p>Gustav the goat has pinched Stan's skis! Climb up and get them back.</p><p>${touch ? "<b>Swipe</b> to run and climb the ladders, <b>tap</b> to jump, hold still to stop. Or use the arrows and the Jump button." : "Arrow keys to run and climb the ladders. <b>Space</b> to jump."} Jump over cheeses for points, or grab a shovel and smash them.</p><dl>${goalRow()}${best ? `<div><dt>Your best today</dt><dd>${fmt(best)} points</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>`); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run" && mode !== "count") return; mode = "pause"; halt(); card(`${face("idle")}<h2>Paused</h2><p>Gustav is having a nibble.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); toRun(false); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); paint(); const d = s.score, st = starsFor(d, (goal && goal.v) || TARGET), old = best, isBest = d > old; if (isBest) best = d; const after = (o.onFinish && o.onFinish({ t: d, stage: s.level + 1, jumped: s.jumped, stars: st, best: isBest })) || {};
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"></p><div class="big">${fmt(d)}<small>points</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl><div><dt>Stage reached</dt><dd>${s.level + 1}</dd></div><div><dt>Jumped over</dt><dd>${s.jumped}</dd></div>${old && !isBest ? `<div><dt>Your best today</dt><dd>${fmt(old)} points</dd></div>` : ""}${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Climb again">${o.again ? o.again("Climb again") : "Climb again"}</button><div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const tell = (r) => { const q = box.querySelector(".goal"); if (r.goal && q) q.outerHTML = r.goal; box.querySelector(".ttl").textContent = r.title || (isBest && old ? "New best!" : "Gustav wins this time"); const b = box.querySelector(".beat"); b.textContent = r.beat ? r.beat.filter(Boolean).join(": ") : ""; b.hidden = !r.beat; const k = box.querySelector(".rank"); k.textContent = r.note || ""; k.hidden = !r.note; };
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
    let gone = false; const onPop = () => { if (veil.hidden) { history.pushState({ cheese: 1 }, ""); } else { gone = true; done(); } };
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); }, done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ cheese: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", onKey); addEventListener("keyup", onUp); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode === "run") el.focus({ preventScroll: true }); });
    live = shut; fresh(); size(); paintSnd(); intro();
    if (o.debug) o.debug({ get s() { return s; }, set s(q) { s = q; }, get mode() { return mode; }, get dpr() { return dpr; }, begin, held, step, chairs, STAGES });
  };
  window.BigCheese = { play, poster, starsFor, fmt, TARGET };
})();

if (typeof window !== "undefined" && window.StanGames) StanGames.add({
  id: "bigcheese", name: "The Big Cheese", emoji: "🧀", engine: () => window.BigCheese, unit: "points", thing: "score", card: "Today's Big Cheese",
  desc: "Gustav the goat has pinched Stan's skis. Climb the ladders, jump the rolling cheeses and get them back.",
  about: "The same cheeses for everyone today, new ones tomorrow. Your best score counts.", picture: "Stan jumping over a rolling cheese while Gustav the goat gets the next one ready",
  rule: "The highest score wins. Points come from jumping over and smashing cheeses, things you pick up, pegs, and time left at the end of a stage.",
  again: "Climb again", play: "Climb", target: () => BigCheese.TARGET, top: "highest scores",
  result: (r) => (r.t > 0 ? { v: Math.min(r.t, 999999), x: r.stage } : null), sub: (x) => "Reached stage " + x
});
