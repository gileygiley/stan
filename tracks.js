// Fresh Tracks: ski every lane of the forest while four hungry animals chase Stan's sandwiches.
// Tracks.play({ day, best, goal, sound, onSound, onFinish, onSos, onResults, onClose }) opens it, Tracks.poster(canvas, day) draws a still.
// Everything is drawn and sounded here in code. The top half (maze and rules) has no page access and runs in node.
(() => {
  "use strict";
  const STEP = 1 / 120, COLS = 15, ROWS = 21, TAU = Math.PI * 2, PAR = 5000;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];                                  // right, down, left, up
  const DOOR = { x: 7, y: 11 }, HOME = { x: 7, y: 9.75 }, START = { x: 7, y: 15 }, TREATS = [100, 200, 300, 500], CATCH = [100, 200, 400, 800], EXTRA = 5000;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, wrap = (x) => (x + COLS) % COLS;
  const rng = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- The maze: worked out from the date and the round, the same left and right, no dead ends ----------
  const maze = (day, round) => {
    const r = rng("stan-tracks-" + day + "-" + round), CW = 7, CH = 10, open = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    const barn = (cx, cy) => cy === 4 && cx > 1 && cx < 5, id = (cx, cy) => cy * CW + cx, up = Array.from({ length: CW * CH }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i]; return i; };
    for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) if (!barn(cx, cy)) open[cy * 2 + 1][cx * 2 + 1] = true;
    const edges = []; for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < 4; cx++) for (const d of [0, 1]) { const nx = cx + DX[d], ny = cy + DY[d]; if (ny >= CH || barn(cx, cy) || barn(nx, ny) || (d === 0 && cx === 3)) continue; edges.push({ cx, cy, d, w: r() }); }
    const isOpen = (e) => open[e.cy * 2 + 1 + DY[e.d]][e.cx * 2 + 1 + DX[e.d]];
    const cut = (e) => { const y = e.cy * 2 + 1 + DY[e.d], x = e.cx * 2 + 1 + DX[e.d]; open[y][x] = open[y][COLS - 1 - x] = true; const a = id(e.cx, e.cy), b = id(e.cx + DX[e.d], e.cy + DY[e.d]), m = (i) => i - (i % CW) + CW - 1 - (i % CW); up[root(a)] = root(b); up[root(m(a))] = root(m(b)); };
    const force = (cx, cy, d) => cut({ cx, cy, d }); force(2, 5, 0); force(2, 7, 0); force(0, 4, 1); force(0, 3, 1);            // in front of the barn, Stan's start, and past the gondola station
    for (const e of edges.sort((a, b) => a.w - b.w)) if (root(id(e.cx, e.cy)) !== root(id(e.cx + DX[e.d], e.cy + DY[e.d]))) cut(e);
    open[9][0] = open[9][14] = true;                                            // the gondola from one side to the other
    const ways = (x, y) => [0, 1, 2, 3].filter((d) => { const yy = y + DY[d]; return yy >= 0 && yy < ROWS && open[yy][wrap(x + DX[d])]; });
    const touch = (cx, cy) => edges.filter((e) => !isOpen(e) && ((e.cx === cx && e.cy === cy) || (e.cx + DX[e.d] === cx && e.cy + DY[e.d] === cy)));
    for (let go = 0; go < 3; go++) for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < 4; cx++) { if (barn(cx, cy)) continue; const w = ways(cx * 2 + 1, cy * 2 + 1); if (w.length > 1) continue; const t = touch(cx, cy), same = t.filter((e) => (e.d % 2) === (w[0] % 2)); const l = same.length && r() < .7 ? same : t; if (l.length) cut(l[Math.floor(r() * l.length)]); }
    // A few more ways through, so there is always somewhere to turn off
    const shut = edges.filter((e) => !isOpen(e)); for (let i = 0; i < 5 && shut.length; i++) cut(shut.splice(Math.floor(r() * shut.length), 1)[0]);
    const snow = open.map((row) => row.map((o) => (o ? 1 : 0))); snow[START.y][START.x] = 0; snow[9][0] = snow[9][14] = 0;
    for (const [x, y] of [[1, 3], [13, 3], [1, 17], [13, 17]]) snow[y][x] = 2;
    const left = snow.flat().filter(Boolean).length;
    // How far every lane is from the barn door, for animals running home
    const far = open.map((row) => row.map(() => 999)), q = [[DOOR.x, DOOR.y]]; far[DOOR.y][DOOR.x] = 0; while (q.length) { const [x, y] = q.shift(); for (const d of ways(x, y)) { const nx = wrap(x + DX[d]), ny = y + DY[d]; if (far[ny][nx] === 999) { far[ny][nx] = far[y][x] + 1; q.push([nx, ny]); } } }
    return { open, snow, left, all: left, far, ways, can: (x, y, d) => { const yy = y + DY[d]; return yy >= 0 && yy < ROWS && open[yy][wrap(x + DX[d])]; } };
  };

  // ---------- The rules ----------
  const KINDS = ["marmot", "ibex", "chough", "dog"], CORNER = [[13, 1], [1, 1], [13, 19], [1, 19]], WAIT = [0, 3, 7, 12], PHASE = [5, 18, 5, 18, 4, 22, 3, 1e9];
  const hard = (n) => ({ v: Math.min(6.4, 5 + n * .2), chase: Math.min(.98, .74 + n * .045), fright: Math.max(2, 7.5 - n * .8) });      // n: the round, from 1
  const game = (day) => {
    const g = { T: 0, round: 0, score: 0, lives: 3, caught: 0, treats: 0, ev: [], state: "ready", wait: 0, over: false, extra: false }, r = rng("stan-tracks-luck-" + day);
    const say = (what, more) => g.ev.push({ what, ...more });
    const add = (n) => { g.score += n; if (!g.extra && g.score >= EXTRA) { g.extra = true; g.lives++; say("extra"); } };
    const place = () => {
      g.stan = { x: START.x, y: START.y, d: 2, want: null, f: 0, stop: true, sx: 0, sy: 0 }; g.fright = 0; g.chain = 0; g.phase = 0; g.phaseT = 0; g.out = 0; g.treat = null;
      g.beasts = KINDS.map((kind, i) => ({ kind, i, x: DOOR.x, y: DOOR.y, d: i % 2 ? 0 : 2, f: 0, mode: i ? "home" : "run", scared: false, px: HOME.x + (i ? i - 2 : 0) * 1.25, py: HOME.y }));
    };
    const next = () => { g.round++; g.h = hard(g.round); g.maze = maze(day, g.round); place(); g.state = "ready"; g.wait = 1.3; say("round"); };
    g.pos = (e) => (e.mode === "home" || e.mode === "out" || e.mode === "in" ? { x: e.px, y: e.py } : { x: e.x + DX[e.d] * e.f, y: e.y + DY[e.d] * e.f });
    g.turn = (d) => { g.stan.want = d; };
    const flip = (e) => { if (e.f > 0) { e.x = wrap(e.x + DX[e.d]); e.y += DY[e.d]; e.f = 1 - e.f; } e.d = (e.d + 2) % 4; };
    const aim = (b) => {
      const s = g.stan; if (g.phase % 2 === 0) return CORNER[b.i];
      if (b.kind === "marmot") return [s.x, s.y];                                                         // straight after him
      if (b.kind === "ibex") return [s.x + DX[s.d] * 4, s.y + DY[s.d] * 4];                              // tries to get in front
      if (b.kind === "chough") { const m = g.beasts[0]; return [2 * (s.x + DX[s.d] * 2) - m.x, 2 * (s.y + DY[s.d] * 2) - m.y]; }      // comes from the other side
      return (b.x - s.x) ** 2 + (b.y - s.y) ** 2 > 30 ? [s.x, s.y] : CORNER[b.i];                       // loses interest when close
    };
    const steer = (b) => {
      if (b.mode === "back") { if (b.x === DOOR.x && b.y === DOOR.y) { b.mode = "in"; b.px = b.x; b.py = b.y; b.f = 0; return; } let to = 1e9; for (const d of g.maze.ways(b.x, b.y)) { const k = g.maze.far[b.y + DY[d]][wrap(b.x + DX[d])]; if (k < to) { to = k; b.d = d; } } return; }
      const l = g.maze.ways(b.x, b.y).filter((d) => d !== (b.d + 2) % 4); if (!l.length) { b.d = (b.d + 2) % 4; return; }
      if (b.scared) { b.d = l[Math.floor(r() * l.length)]; return; }
      const [tx, ty] = aim(b); let to = 1e9; for (const d of l) { const k = (b.x + DX[d] - tx) ** 2 + (b.y + DY[d] - ty) ** 2; if (k < to) { to = k; b.d = d; } }
    };
    const moveStan = (dt) => {
      const s = g.stan, M = g.maze, w = s.want;
      if (w !== null) {
        if (s.stop) { if (M.can(s.x, s.y, w)) { s.d = w; s.stop = false; s.want = null; } }
        else if (w === s.d) s.want = null;
        else if (w === (s.d + 2) % 4) { flip(s); s.want = null; }
        else if (s.f < .34 && M.can(s.x, s.y, w)) { s.sx += (DX[s.d] - DX[w]) * s.f; s.sy += (DY[s.d] - DY[w]) * s.f; s.d = w; s.want = null; }      // a turn that comes a moment late still counts
      }
      const k = Math.exp(-dt * 16); s.sx *= k; s.sy *= k; if (s.stop) return;
      s.f += g.h.v * dt; if (s.f >= 1) { s.f -= 1; s.x = wrap(s.x + DX[s.d]); s.y += DY[s.d]; if (s.want !== null && M.can(s.x, s.y, s.want)) { s.sx += (DX[s.d] - DX[s.want]) * s.f; s.sy += (DY[s.d] - DY[s.want]) * s.f; s.d = s.want; s.want = null; } else if (!M.can(s.x, s.y, s.d)) { s.stop = true; s.f = 0; } }
      const half = s.f > .55, x = half ? wrap(s.x + DX[s.d]) : s.x, y = half ? s.y + DY[s.d] : s.y, it = M.snow[y][x];
      if (it) {
        M.snow[y][x] = 0; M.left--; add(it === 2 ? 50 : 10); say(it === 2 ? "bell" : "snow", { x, y });
        if (it === 2) { g.fright = g.h.fright; g.chain = 0; for (const b of g.beasts) if (b.mode === "run") { b.scared = true; flip(b); } else if (b.mode !== "back" && b.mode !== "in") b.scared = true; }
        const done = 1 - M.left / M.all; if ((g.treats === g.round * 2 - 2 && done > .3) || (g.treats === g.round * 2 - 1 && done > .7)) { g.treats++; g.treat = { ...START, n: Math.min(3, g.round - 1), t: 9 }; say("treat"); }
        if (!M.left) { g.state = "clear"; g.wait = 1.8; add(200); say("clear"); }
      }
      if (g.treat && g.treat.x === x && g.treat.y === y) { const p = TREATS[g.treat.n]; add(p); say("yum", { x, y, p }); g.treat = null; }
    };
    const moveBeast = (b, dt) => {
      const v = g.h.v;
      if (b.mode === "home") { b.t = (b.t || 0) + dt; if (g.out >= WAIT[b.i] || b.quick) { b.mode = "out"; b.quick = false; } return; }
      if (b.mode === "out" || b.mode === "in") { const tx = HOME.x, ty = b.mode === "in" ? HOME.y : DOOR.y, s = v * (b.mode === "in" ? 1.2 : .6) * dt; if (Math.abs(b.px - tx) > .001) b.px += clamp(tx - b.px, -s, s); else if (Math.abs(b.py - ty) > .001) b.py += clamp(ty - b.py, -s, s); else if (b.mode === "in") { b.mode = "home"; b.quick = true; b.scared = false; } else { b.mode = "run"; b.x = DOOR.x; b.y = DOOR.y; b.f = 0; b.d = b.i % 2 ? 0 : 2; } return; }
      const slow = b.y === 9 && (b.x < 2 || b.x > 12); b.f += v * dt * (b.mode === "back" ? 2 : b.scared ? .52 : slow ? .5 : g.h.chase);
      if (b.f >= 1) { b.f -= 1; b.x = wrap(b.x + DX[b.d]); b.y += DY[b.d]; steer(b); }
    };
    g.step = () => {
      const dt = STEP; g.T += dt; if (g.over) return;
      if (g.state !== "play") { g.wait -= dt; if (g.wait > 0) return; if (g.state === "clear") return next(); if (g.state === "lost") { if (!g.lives) { g.over = true; say("over"); return; } place(); g.state = "ready"; g.wait = .9; return; } g.state = "play"; return; }
      g.out += dt; if (g.treat && (g.treat.t -= dt) <= 0) g.treat = null;
      if (g.fright > 0) { g.fright -= dt; if (g.fright <= 0) for (const b of g.beasts) b.scared = false; } else { g.phaseT += dt; if (g.phaseT > PHASE[g.phase]) { g.phaseT = 0; g.phase++; for (const b of g.beasts) if (b.mode === "run") flip(b); } }
      moveStan(dt); if (g.state !== "play") return; for (const b of g.beasts) moveBeast(b, dt);
      const p = g.pos(g.stan); for (const b of g.beasts) { if (b.mode !== "run") continue; const q = g.pos(b); if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > .65) continue;
        if (b.scared) { const n = CATCH[Math.min(3, g.chain++)]; add(n); g.caught++; b.scared = false; b.mode = "back"; g.state = "catch"; g.wait = .35; say("catch", { x: q.x, y: q.y, p: n, kind: b.kind }); }
        else { g.lives--; g.state = "lost"; g.wait = 1.9; g.thief = b; say("lost", { x: p.x, y: p.y, kind: b.kind }); } return; }
    };
    next(); return g;
  };
  const nice = (n) => n.toLocaleString("en-GB"), starsFor = (n, p = PAR) => (n >= p ? 3 : n >= p / 2 ? 2 : 1);

  // ---------- Pictures ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  const disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); }, rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }, oval = (g, x, y, a, b, t = 0) => { g.beginPath(); g.ellipse(x, y, a, b, t, 0, TAU); };
  const LOOK = [{ floor: "#132c57", bank: "#dcebff", lane: "#3f74cf", cord: "#5a8ce0", tree: ["#0f3b3c", "#17504d", "#1f6460"], cap: "#f1f7ff" }, { floor: "#331b55", bank: "#ffe3ee", lane: "#8a55bd", cord: "#a06cd0", tree: ["#1f2f57", "#2a3d6b", "#35507e"], cap: "#ffeaf2" }, { floor: "#0c3a4a", bank: "#dcfbf6", lane: "#1b8299", cord: "#2f99ae", tree: ["#0d3a34", "#145046", "#1d6757"], cap: "#effffb" }];
  // Everyone faces right and stands on 0,0, about 1 tall. `k` is the step (0 or 1), `s` scared.
  const eye = (g, x, y, r, s) => { if (s) { g.fillStyle = "#fff"; disc(g, x, y, r * 1.75); g.fill(); g.strokeStyle = "#16233f"; g.lineWidth = .02; g.stroke(); } g.fillStyle = "#16233f"; disc(g, x, y, s ? r * .7 : r); g.fill(); if (!s) { g.fillStyle = "#fff"; disc(g, x + r * .3, y - r * .35, r * .35); g.fill(); } };
  const mouth = (g, x, y, s) => { if (s) { g.fillStyle = "#5b1520"; oval(g, x, y + .02, .045, .06); g.fill(); } else { g.strokeStyle = "#16233f"; g.lineWidth = .03; g.beginPath(); g.moveTo(x - .08, y); g.quadraticCurveTo(x, y + .06, x + .08, y); g.stroke(); } };
  const DRAW = {
    marmot(g, k, s) {
      g.fillStyle = "#6d3d1a"; oval(g, -.38, -.12, .16, .07, k ? -.5 : -.2); g.fill(); g.fillStyle = "#a8642c"; oval(g, 0, -.27, .33, .27); g.fill(); g.fillStyle = "#e2b27a"; oval(g, .03, -.22, .2, .2); g.fill();
      g.fillStyle = "#5a3115"; oval(g, -.15 + k * .05, -.03, .12, .05); g.fill(); oval(g, .17 - k * .05, -.03, .12, .05); g.fill();
      g.fillStyle = "#7d481f"; for (const q of [-1, 1]) { disc(g, q * .24, -.86, .085); g.fill(); } g.fillStyle = "#b87238"; oval(g, 0, -.66, .34, .28); g.fill(); g.fillStyle = "#f0cfa0"; oval(g, .02, -.55, .21, .15); g.fill();
      g.fillStyle = "#fff"; g.strokeStyle = "#16233f"; g.lineWidth = .02; for (const q of [-.045, .045]) { g.beginPath(); g.rect(q + .02 - .04, -.53, .08, .12); g.fill(); g.stroke(); } g.fillStyle = "#3a1c0c"; oval(g, .02, -.62, .075, .05); g.fill(); eye(g, -.13, -.72, .05, s); eye(g, .17, -.72, .05, s);
      g.fillStyle = "#6d3d1a"; for (const q of [-1, 1]) { oval(g, q * .2, -.32 - (s ? .1 : 0), .06, .1, q * .6); g.fill(); }
    },
    ibex(g, k, s) {
      g.lineCap = "round"; g.strokeStyle = "#7a6446"; g.lineWidth = .1; for (const [x, q] of [[-.22, 1], [.16, -1]]) { g.beginPath(); g.moveTo(x, -.2); g.lineTo(x + q * (k ? .07 : -.04), -.05); g.stroke(); } g.fillStyle = "#c8aa7c"; oval(g, -.03, -.29, .33, .19); g.fill(); g.fillStyle = "#f3e6cd"; oval(g, -.03, -.2, .22, .08); g.fill();
      for (const q of [-1, 1]) { g.strokeStyle = "#4a3521"; g.lineWidth = .13; g.beginPath(); g.moveTo(.06 + q * .09, -.72); g.bezierCurveTo(.06 + q * .16, -1.02, .06 + q * .42, -1.06, .06 + q * .43, -.72); g.stroke(); g.strokeStyle = "#a88558"; g.lineWidth = .022; for (const [x, y, a] of [[.13, -.86, .6], [.24, -.96, 1.2], [.35, -.92, 2.2], [.41, -.8, 2.9]]) { g.beginPath(); g.moveTo(.06 + q * (x - Math.cos(a) * .05), y - Math.sin(a) * .05 * 1); g.lineTo(.06 + q * (x + Math.cos(a) * .05), y + Math.sin(a) * .05); g.stroke(); } }
      g.fillStyle = "#a88558"; for (const q of [-1, 1]) { oval(g, .06 + q * .25, -.62, .1, .05, q * .3); g.fill(); } g.fillStyle = "#d8bd92"; g.beginPath(); g.moveTo(-.14, -.72); g.quadraticCurveTo(.06, -.84, .26, -.72); g.quadraticCurveTo(.26, -.5, .17, -.34); g.quadraticCurveTo(.06, -.27, -.05, -.34); g.quadraticCurveTo(-.14, -.5, -.14, -.72); g.fill();
      g.fillStyle = "#8a6d47"; g.beginPath(); g.moveTo(-.01, -.31); g.lineTo(.06, -.12); g.lineTo(.13, -.31); g.fill(); g.fillStyle = "#f6ead4"; oval(g, .06, -.4, .13, .09); g.fill(); g.fillStyle = "#3a2a1a"; oval(g, .01, -.43, .022, .016); g.fill(); oval(g, .11, -.43, .022, .016); g.fill(); mouth(g, .06, -.37, s); eye(g, -.03, -.61, .046, s); eye(g, .15, -.61, .046, s);
    },
    chough(g, k, s) {
      g.strokeStyle = "#ff5a3c"; g.lineWidth = .055; g.lineCap = "round"; for (const x of [-.05, .1]) { g.beginPath(); g.moveTo(x, -.2); g.lineTo(x, -.03); g.lineTo(x + .1, -.02); g.stroke(); }
      g.fillStyle = "#151a2e"; g.beginPath(); g.moveTo(-.2, -.3); g.lineTo(-.56, -.2); g.lineTo(-.5, -.36); g.lineTo(-.2, -.48); g.fill(); g.fillStyle = "#232a47"; oval(g, 0, -.4, .3, .25, .2); g.fill(); disc(g, .16, -.68, .22); g.fill();
      g.fillStyle = "#3c4878"; g.beginPath(); if (k) { g.moveTo(.08, -.48); g.quadraticCurveTo(-.22, -1.08, -.5, -.92); g.quadraticCurveTo(-.36, -.42, .02, -.32); } else { g.moveTo(.08, -.5); g.quadraticCurveTo(-.32, -.56, -.5, -.18); g.quadraticCurveTo(-.2, -.12, .08, -.3); } g.fill();
      g.fillStyle = "#ffc928"; g.strokeStyle = "#b57800"; g.lineWidth = .02; g.beginPath(); g.moveTo(.33, -.78); g.quadraticCurveTo(.54, -.76, .56, -.56); g.quadraticCurveTo(.46, -.62, .33, -.62); g.closePath(); g.fill(); g.stroke(); if (s) { g.fillStyle = "#c98a00"; g.beginPath(); g.moveTo(.32, -.62); g.lineTo(.47, -.5); g.lineTo(.3, -.54); g.fill(); } g.fillStyle = "#fff"; disc(g, .2, -.72, .075); g.fill(); eye(g, .22, -.72, .045, s);
    },
    dog(g, k, s) {
      g.strokeStyle = "#c9651f"; g.lineWidth = .1; g.lineCap = "round"; g.beginPath(); g.moveTo(-.3, -.3); g.quadraticCurveTo(-.5, -.34, -.46, k ? -.6 : -.48); g.stroke(); g.strokeStyle = "#f4e9dc"; g.lineWidth = .14; for (const [x, q] of [[-.2, 1], [.18, -1]]) { g.beginPath(); g.moveTo(x, -.2); g.lineTo(x + q * (k ? .06 : -.03), -.07); g.stroke(); }
      g.fillStyle = "#c9651f"; oval(g, -.04, -.3, .34, .21); g.fill(); g.fillStyle = "#fffaf2"; oval(g, .08, -.26, .19, .19); g.fill(); g.fillStyle = "#c9651f"; oval(g, 0, -.68, .33, .27); g.fill(); g.fillStyle = "#fffaf2"; g.beginPath(); g.moveTo(-.06, -.95); g.quadraticCurveTo(.02, -.97, .1, -.95); g.quadraticCurveTo(.12, -.72, .26, -.56); g.quadraticCurveTo(.2, -.4, .02, -.42); g.quadraticCurveTo(-.18, -.4, -.22, -.56); g.quadraticCurveTo(-.08, -.72, -.06, -.95); g.fill();
      g.fillStyle = "#6b3110"; for (const q of [-1, 1]) { oval(g, .01 + q * .33, -.66, .095, .2, q * -.2); g.fill(); } eye(g, -.12, -.71, .048, s); eye(g, .16, -.71, .048, s); g.fillStyle = "#16233f"; oval(g, .02, -.6, .075, .05); g.fill(); mouth(g, .02, -.51, s); if (!s) { g.fillStyle = "#ff7d92"; oval(g, .06, -.44, .05, .07); g.fill(); }
      g.fillStyle = "#d92d20"; rr(g, -.1, -.36, .27, .18, .06); g.fill(); g.fillStyle = "#fff"; g.fillRect(.013, -.335, .045, .13); g.fillRect(-.03, -.292, .13, .045);
    },
    stan(g, k) {
      g.save(); g.scale(.0074, .0074); g.translate(-76, -150); g.lineCap = "round"; g.lineJoin = "round";
      g.strokeStyle = "#ffcf3f"; g.lineWidth = 9; g.beginPath(); g.moveTo(8, 146); g.lineTo(136, 146); g.quadraticCurveTo(150, 145, 152, 132); g.stroke(); g.strokeStyle = "#c98a00"; g.lineWidth = 3; g.beginPath(); g.moveTo(12, 151); g.lineTo(136, 151); g.stroke();
      g.strokeStyle = "#1e293b"; g.lineWidth = 22; g.beginPath(); g.moveTo(68, 116); g.lineTo(64, 134); g.moveTo(90, 116); g.lineTo(92, 134); g.stroke(); g.fillStyle = "#0e9bbf"; rr(g, 42, 84, 74, 44, 20); g.fill(); g.fillStyle = "#0b6f8b"; g.fillRect(74, 88, 10, 38);
      g.strokeStyle = "#0e9bbf"; g.lineWidth = 16; g.beginPath(); g.moveTo(104, 98); g.lineTo(124, k ? 108 : 100); g.stroke(); g.fillStyle = "#e5383b"; disc(g, 128, k ? 110 : 102, 10); g.fill();
      for (const [d, f, q, w] of FACE) { const p = new Path2D(d); if (f) { g.fillStyle = f; g.fill(p); } if (q) { g.strokeStyle = q; g.lineWidth = w; g.stroke(p); } }
      g.fillStyle = "#22c55e"; g.strokeStyle = "#0f172a"; g.lineWidth = 3; rr(g, 80, 37, 34, 19, 7); g.fill(); g.stroke(); g.fillStyle = "#b8f7cc"; g.beginPath(); g.moveTo(88, 40); g.lineTo(96, 40); g.lineTo(90, 52); g.lineTo(84, 52); g.fill(); g.restore();
    },
  };
  const FACE = [["M54 44C54 25 76 18 92 26c10 5 14 16 14 24l8 8-8 4c1 7-2 15-10 19-9 5-26 5-35-3-7-7-7-22-7-34Z", "#f1c2a5"], ["M76 62c10 1 22-1 29-4 0 10-4 19-12 23-9 4-22 3-28-4 4-5 8-10 11-15Z", "#6b7280"], ["M88 67q8 3 14-1", 0, "#0f172a", 3], ["M46 42C45 18 74 10 100 22c8 4 12 12 12 18Z", "#1e293b", "#38bdf8", 3], ["M48 45l36 1", 0, "#0f172a", 5]];
  const bell = (g) => { g.lineJoin = "round"; g.strokeStyle = "#7a4a10"; g.lineWidth = .1; g.beginPath(); g.arc(0, -.82, .13, Math.PI, 0); g.stroke(); g.fillStyle = "#7a4a10"; disc(g, .02, -.08, .1); g.fill(); g.fillStyle = "#ffc42e"; g.strokeStyle = "#8a5200"; g.lineWidth = .05; g.beginPath(); g.moveTo(-.2, -.76); g.quadraticCurveTo(0, -.84, .2, -.76); g.lineTo(.36, -.14); g.quadraticCurveTo(0, -.04, -.36, -.14); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#fff0a8"; g.beginPath(); g.moveTo(-.14, -.7); g.lineTo(-.03, -.72); g.lineTo(-.09, -.2); g.lineTo(-.25, -.22); g.fill(); g.fillStyle = "#d92d20"; rr(g, 0, -.62, .24, .24, .04); g.fill(); g.fillStyle = "#fff"; g.fillRect(.04, -.525, .16, .05); g.fillRect(.095, -.58, .05, .16); };
  const sandwich = (g) => { g.lineJoin = "round"; g.fillStyle = "#e9a94f"; g.strokeStyle = "#7a4310"; g.lineWidth = .05; g.beginPath(); g.moveTo(-.48, -.32); g.lineTo(0, -.78); g.lineTo(.48, -.32); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#ffe3a8"; g.beginPath(); g.moveTo(-.3, -.36); g.lineTo(0, -.65); g.lineTo(.3, -.36); g.fill(); g.fillStyle = "#4fae3a"; g.beginPath(); g.moveTo(-.5, -.32); for (let i = 0; i < 5; i++) g.quadraticCurveTo(-.4 + i * .2, -.12, -.3 + i * .2, -.3); g.fill(); g.fillStyle = "#ffd23f"; g.beginPath(); g.moveTo(-.46, -.32); g.lineTo(.46, -.32); g.lineTo(.2, -.24); g.lineTo(.08, -.14); g.lineTo(-.05, -.25); g.fill(); g.fillStyle = "#e9a94f"; rr(g, -.48, -.18, .96, .13, .05); g.fill(); g.stroke(); };
  const TREAT = [
    (g) => { for (const [c, w] of [["#5c2a0a", .2], ["#b8691f", .13]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(-.22, -.14); g.bezierCurveTo(.1, -.42, .46, -.5, .34, -.76); g.bezierCurveTo(.2, -.96, .02, -.78, 0, -.62); g.bezierCurveTo(-.02, -.78, -.2, -.96, -.34, -.76); g.bezierCurveTo(-.46, -.5, -.1, -.42, .22, -.14); g.stroke(); } g.fillStyle = "#fff"; for (const [x, y] of [[-.3, -.6], [.3, -.6], [.2, -.8], [-.2, -.8], [0, -.34]]) { disc(g, x, y, .035); g.fill(); } },
    (g) => { g.fillStyle = "#ffcf3a"; g.strokeStyle = "#a86a00"; g.lineWidth = .05; g.lineJoin = "round"; g.beginPath(); g.moveTo(-.46, -.42); g.lineTo(.3, -.8); g.quadraticCurveTo(.5, -.62, .46, -.42); g.lineTo(.46, -.1); g.lineTo(-.46, -.1); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#ffe78c"; g.beginPath(); g.moveTo(-.4, -.44); g.lineTo(.3, -.75); g.quadraticCurveTo(.44, -.6, .42, -.44); g.fill(); g.fillStyle = "#e0a015"; for (const [x, y, r] of [[-.2, -.24, .08], [.14, -.3, .07], [.3, -.18, .05]]) { disc(g, x, y, r); g.fill(); } },
    (g) => { g.fillStyle = "#a65a22"; g.strokeStyle = "#fff"; g.lineWidth = .06; g.beginPath(); g.moveTo(0, -.06); g.bezierCurveTo(-.7, -.5, -.4, -1, 0, -.72); g.bezierCurveTo(.4, -1, .7, -.5, 0, -.06); g.fill(); g.save(); g.translate(0, -.5); g.scale(.78, .78); g.translate(0, .5); g.stroke(); g.restore(); g.fillStyle = "#ff5a70"; disc(g, 0, -.5, .09); g.fill(); },
    (g) => { g.strokeStyle = "#c22a36"; g.lineWidth = .1; g.beginPath(); g.arc(.3, -.36, .15, -1.4, 1.4); g.stroke(); g.fillStyle = "#e5383b"; rr(g, -.36, -.64, .66, .56, .12); g.fill(); g.fillStyle = "#5c2a12"; oval(g, -.03, -.63, .31, .08); g.fill(); g.fillStyle = "#fff"; for (const [x, y] of [[-.16, -.69], [.02, -.74], [.15, -.67]]) { disc(g, x, y, .11); g.fill(); } g.fillRect(-.24, -.4, .42, .07); },
  ];
  // A picture with an edge round it, like a sticker, so it stands out from trees and snow. Kept, because it is drawn many times a second.
  const sticker = (draw, size, edge) => { const S = Math.ceil(size * 1.6), c = canvas(S, S), g = c.getContext("2d"); g.translate(S / 2, S * .84); g.scale(size, size); draw(g); if (!edge) return c; const t = canvas(S, S), q = t.getContext("2d"), o = canvas(S, S), p = o.getContext("2d"), w = Math.max(1.5, size * .045); q.drawImage(c, 0, 0); q.globalCompositeOperation = "source-in"; q.fillStyle = edge; q.fillRect(0, 0, S, S); for (let i = 0; i < 16; i++) p.drawImage(t, Math.cos(i * TAU / 16) * w, Math.sin(i * TAU / 16) * w); p.drawImage(c, 0, 0); return o; };

  const view = (cv, more = {}) => {
    const g = cv.getContext("2d"); let W = 0, H = 0, dpr = 1, s = 24, ox = 0, oy = 0, back = null, bg = null, built = null, pics = {};
    const V = { get s() { return s; }, get W() { return W; }, get H() { return H; }, at: (x, y) => [ox + (x + .5) * s, oy + (y + .5) * s] };
    V.size = (w, h, d) => { W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); const top = more.top ?? 72, foot = more.foot ?? 46; s = more.zoom ? w / more.zoom : Math.min((w - 4) / COLS, (h - top - foot) / ROWS); ox = (w - COLS * s) / 2; oy = more.zoom ? h / 2 - (more.mid + .5) * s : top + (h - top - foot - ROWS * s) / 2; pics = {}; built = null; };
    const pic = (kind, k, scared, edge) => { const id = kind + k + (scared ? "s" : "") + edge; return pics[id] || (pics[id] = sticker((q) => (DRAW[kind] ? DRAW[kind](q, k, scared) : kind === "bell" ? bell(q) : kind === "lunch" ? sandwich(q) : TREAT[+kind](q)), s * dpr * (DRAW[kind] ? 1.42 : kind === "bell" ? 1.05 : kind === "lunch" ? 1 : 1.15), edge)); };
    const stamp = (c, x, y, flip, rot = 0, k = 1) => { const S = c.width / dpr; g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); if (rot) g.rotate(rot); g.scale(k, k); g.drawImage(c, -S / 2, -S * .84, S, S); g.restore(); };
    const build = (m, round) => {
      built = m; const L = LOOK[(round - 1) % LOOK.length], r = rng("trees" + round); back = canvas(W * dpr, H * dpr); bg = back.getContext("2d"); bg.scale(dpr, dpr); bg.fillStyle = L.floor; bg.fillRect(0, 0, W, H);
      const lanes = (q, w, col) => { q.strokeStyle = col; q.lineWidth = s * w; q.lineCap = "round"; q.lineJoin = "round"; q.beginPath(); for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (m.open[y][x]) { const [a, b] = V.at(x, y); if (x + 1 < COLS && m.open[y][x + 1]) { q.moveTo(a, b); q.lineTo(a + s, b); } if (y + 1 < ROWS && m.open[y + 1][x]) { q.moveTo(a, b); q.lineTo(a, b + s); } } const [a, b] = V.at(-1, 9), [c] = V.at(COLS, 9); q.moveTo(a, b); q.lineTo(a + s, b); q.moveTo(c, b); q.lineTo(c - s, b); q.stroke(); };
      lanes(bg, 1.14, "rgba(4,12,34,.55)"); lanes(bg, 1.02, L.bank); const lay = canvas(W * dpr, H * dpr), q = lay.getContext("2d"); q.scale(dpr, dpr); lanes(q, .86, L.lane); q.globalCompositeOperation = "source-atop"; q.strokeStyle = L.cord; q.lineWidth = 1; q.globalAlpha = .55; q.beginPath(); for (let x = -H; x < W; x += Math.max(4, s * .17)) { q.moveTo(x, 0); q.lineTo(x + H * .25, H); } q.stroke(); q.globalAlpha = 1;
      for (const [x, y] of [[1, 3], [13, 3], [1, 17], [13, 17], [7, 12]]) { const [a, b] = V.at(x, y), c = q.createRadialGradient(a, b, 0, a, b, s * 2.6); c.addColorStop(0, "rgba(255,214,120,.5)"); c.addColorStop(1, "rgba(255,214,120,0)"); q.fillStyle = c; q.fillRect(a - s * 3, b - s * 3, s * 6, s * 6); } bg.drawImage(lay, 0, 0, W, H);
      const tree = (x, y, h) => { const w = h * .4; bg.fillStyle = "rgba(4,12,34,.4)"; oval(bg, x + h * .06, y, w * .95, h * .11); bg.fill(); bg.fillStyle = "#4a2d1c"; bg.fillRect(x - h * .05, y - h * .14, h * .1, h * .15); for (let i = 0; i < 3; i++) { const b = y - h * (.1 + i * .24), a = w * (1 - i * .24); bg.fillStyle = L.tree[i]; bg.beginPath(); bg.moveTo(x - a, b); bg.quadraticCurveTo(x, b + h * .07, x + a, b); bg.lineTo(x, b - h * .42); bg.fill(); bg.fillStyle = L.cap; bg.beginPath(); bg.moveTo(x, b - h * .42); bg.lineTo(x + a * .56, b - h * .18); bg.quadraticCurveTo(x + a * .3, b - h * .12, x + a * .14, b - h * .2); bg.quadraticCurveTo(x - a * .1, b - h * .1, x - a * .25, b - h * .21); bg.quadraticCurveTo(x - a * .42, b - h * .13, x - a * .56, b - h * .18); bg.fill(); } };
      const x0 = -Math.ceil(ox / s) - 1, y0 = -Math.ceil(Math.max(0, oy) / s) - 1, x1 = Math.ceil((W - ox) / s) + 1, y1 = Math.ceil((H - oy) / s) + 1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const inside = x >= 0 && x < COLS && y >= 0 && y < ROWS; if (inside && (m.open[y][x] || (x > 3 && x < 11 && y > 7 && y < 11))) { r(); r(); continue; } if (!inside && y === 9) continue; const [a, b] = V.at(x, y); tree(a + (r() - .5) * s * (inside ? .14 : .5), b + s * .42, s * (inside ? 1.02 + r() * .2 : 1.1 + r() * .5)); if (!inside) tree(a + s * .5, b + s * .75, s * (1 + r() * .4)); }
      // The barn in the middle, its door wide open
      { const [a, b] = V.at(7, 9); bg.save(); bg.translate(a, b); bg.scale(s, s); bg.fillStyle = "rgba(4,12,34,.45)"; rr(bg, -3.45, .9, 6.9, .72, .3); bg.fill(); bg.fillStyle = "#7b3f22"; bg.fillRect(-3.05, -.45, 6.1, 1.93); bg.strokeStyle = "#5a2a15"; bg.lineWidth = .05; for (let x = -2.8; x < 3; x += .34) { bg.beginPath(); bg.moveTo(x, -.45); bg.lineTo(x, 1.48); bg.stroke(); } bg.fillStyle = "#2a1410"; rr(bg, -2.05, -.3, 4.1, 1.78, .12); bg.fill(); const w = bg.createRadialGradient(0, .5, .1, 0, .6, 2.1); w.addColorStop(0, "#ffbf5e"); w.addColorStop(1, "rgba(150,70,20,.2)"); bg.fillStyle = w; rr(bg, -2.05, -.3, 4.1, 1.78, .12); bg.fill(); bg.fillStyle = "#e8b64a"; for (let i = 0; i < 9; i++) { oval(bg, -1.9 + i * .47, 1.42, .3, .1); bg.fill(); }
        for (const q of [-1, 1]) { bg.fillStyle = "#a3522b"; bg.fillRect(q > 0 ? 2.1 : -2.95, -.28, .85, 1.76); bg.strokeStyle = "#fff"; bg.lineWidth = .08; bg.strokeRect(q > 0 ? 2.17 : -2.88, -.2, .71, 1.6); bg.beginPath(); bg.moveTo(q * 2.17, -.2); bg.lineTo(q * 2.88, 1.4); bg.moveTo(q * 2.88, -.2); bg.lineTo(q * 2.17, 1.4); bg.stroke(); }
        bg.fillStyle = "#4c2414"; bg.beginPath(); bg.moveTo(-3.5, -.3); bg.lineTo(-2.7, -1.45); bg.lineTo(2.7, -1.45); bg.lineTo(3.5, -.3); bg.fill(); bg.fillStyle = "#fff"; bg.beginPath(); bg.moveTo(-3.5, -.42); bg.lineTo(-2.75, -1.5); bg.quadraticCurveTo(0, -1.72, 2.75, -1.5); bg.lineTo(3.5, -.42); for (let i = 0; i < 9; i++) bg.quadraticCurveTo(3.1 - i * .777, -.12 - (i % 2) * .16, 2.72 - i * .777 + (i === 8 ? 0 : 0), -.42); bg.fill(); bg.fillStyle = "rgba(120,155,215,.35)"; bg.beginPath(); bg.moveTo(-3.1, -.75); bg.quadraticCurveTo(0, -.95, 3.1, -.75); bg.lineTo(3.35, -.5); bg.quadraticCurveTo(0, -.65, -3.35, -.5); bg.fill(); bg.restore(); }
    };
    V.track = (x, y, d) => { if (!bg) return; const [a, b] = V.at(x, y), o = s * .13, l = s * .05; bg.fillStyle = "#c9dcfb"; for (const q of [-1, 1]) { disc(bg, a + (d % 2 ? q * o : 0), b + (d % 2 ? 0 : q * o) + s * .2, l); bg.fill(); } };
    const station = (left) => { const [a, b] = V.at(left ? -.35 : COLS - .65, 9); g.save(); g.translate(a, b); g.scale(left ? s : -s, s); g.fillStyle = "#33405c"; rr(g, -1.3, -1.02, 1.55, 1.6, .12); g.fill(); g.fillStyle = "#e5383b"; rr(g, -1.3, -1.2, 1.7, .34, .1); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(-1.35, -1.14); g.quadraticCurveTo(-.4, -1.52, .42, -1.14); g.quadraticCurveTo(-.4, -1.06, -1.35, -1.14); g.fill(); g.fillStyle = "#ffd978"; rr(g, -.2, -.66, .3, .4, .06); g.fill(); g.restore(); };
    // w: { m, t, pops, bits, calm }
    V.draw = (w) => {
      const { m } = w, M = m.maze; if (built !== M) build(M, m.round); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.drawImage(back, 0, 0, W, H); const beat = w.calm ? 0 : Math.sin(w.t * 6);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const it = M.snow[y][x]; if (it === 1) { const [a, b] = V.at(x, y); g.fillStyle = "rgba(6,16,46,.5)"; disc(g, a, b + s * .05, s * .135); g.fill(); g.fillStyle = "#fff"; disc(g, a, b, s * .125); g.fill(); } }
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (M.snow[y][x] === 2) { const [a, b] = V.at(x, y); stamp(pic("bell", 0, false, "#fff"), a, b + s * .5, false, beat * .16); }
      if (m.treat && (m.treat.t > 2 || Math.floor(w.t * 6) % 2)) { const [a, b] = V.at(m.treat.x, m.treat.y); stamp(pic(String(m.treat.n), 0, false, "#fff"), a, b + s * .5 + beat * s * .04); }
      const late = m.fright < 2 && Math.floor(m.fright * 5) % 2 === 0, step = Math.floor(w.t * 7) % 2;
      const who = (e, kind, scared, alpha = 1) => { const p = m.pos(e), xs = p.x < .5 ? [p.x, p.x + COLS] : p.x > COLS - 1.5 ? [p.x, p.x - COLS] : [p.x]; if (e.d === 0) e.left = false; else if (e.d === 2) e.left = true; for (const x of xs) { const [a, b] = V.at(x + (e.sx || 0), p.y + (e.sy || 0)); g.fillStyle = "rgba(4,10,32,.4)"; oval(g, a, b + s * .52, s * .46, s * .13); g.fill(); if (scared) { g.fillStyle = late ? "rgba(255,255,255,.75)" : "rgba(255,206,64,.8)"; disc(g, a, b - s * .1, s * .84); g.fill(); } g.globalAlpha = alpha; const still = e.stop || m.state === "ready"; stamp(pic(kind, still ? 0 : step, scared, scared ? (late ? "#d92d20" : "#fff3b0") : "#fff"), a + (scared && !w.calm ? Math.sin(w.t * 50 + a) * s * .03 : 0), b + s * .56 - (still || w.calm ? 0 : Math.abs(Math.sin(w.t * 12 + (e.i || 0))) * s * .07), e.left); g.globalAlpha = 1; } };
      if (m.state !== "clear") for (const b of [...m.beasts].reverse()) if (!(m.state === "lost" && b === m.thief)) who(b, b.kind, b.scared, b.mode === "back" ? .6 : 1);
      if (m.state === "lost") { const k = clamp(1.9 - m.wait, 0, 1.9), p = m.pos(m.stan), [a, b] = V.at(p.x, p.y), wob = w.calm ? 0 : Math.sin(k * 16) * .22 * Math.max(0, 1 - k); stamp(pic("stan", 0, false, "#fff"), a, b + s * .56, m.stan.left, wob); const bx = a + (a > W / 2 ? -1 : 1) * s * 1.35 * Math.min(1, k * 4); stamp(pic(m.thief.kind, step, false, "#fff"), bx, b + s * .56, bx > a, 0, 1.15); if (k < 1.5) stamp(pic("lunch", 0, false, "#fff"), bx + (bx > a ? -1 : 1) * s * .45, b + s * .5, false, Math.sin(k * 20) * .12, Math.max(.2, 1.2 - k * .65)); }
      else { who(m.stan, "stan", false); if (m.fright > 0) { const p = m.pos(m.stan), [a, b] = V.at(p.x, p.y); stamp(pic("bell", 0, false, "#fff"), a + (m.stan.left ? -s : s) * .62, b + s * .3, false, w.calm ? 0 : Math.sin(w.t * 30) * .35, .7); } const q = m.stan.want; if (q !== null && m.state === "play") { const p = m.pos(m.stan), [a, b] = V.at(p.x, p.y); g.save(); g.translate(a + DX[q] * s * 1.15, b + DY[q] * s * 1.15); g.rotate(q * Math.PI / 2); g.strokeStyle = "#16233f"; g.lineWidth = s * .26; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(-s * .1, -s * .2); g.lineTo(s * .1, 0); g.lineTo(-s * .1, s * .2); g.stroke(); g.strokeStyle = "#ffe066"; g.lineWidth = s * .14; g.stroke(); g.restore(); } }
      station(true); station(false);
      for (const b of w.bits) { g.globalAlpha = clamp(b.life * 3, 0, 1); g.fillStyle = b.c; disc(g, b.x, b.y, b.r); g.fill(); } g.globalAlpha = 1;
      if (!more.zoom) { const y = Math.min(H - 10, oy + ROWS * s + 40); for (const [n, x, al] of [[m.lives, W / 2 - Math.min(W, COLS * s) / 2 + 24, 1]]) { const c = pics.life || (pics.life = sticker(sandwich, 30 * dpr, "#fff")); for (let i = 0; i < n; i++) stamp(c, x + i * 38, y - 2, false, 0, al); } const c = pics["foot" + m.round] || (pics["foot" + m.round] = sticker(TREAT[Math.min(3, m.round - 1)], 30 * dpr, "#fff")), rx = W / 2 + Math.min(W, COLS * s) / 2; g.font = "900 16px Nunito, system-ui, sans-serif"; g.textAlign = "right"; g.lineJoin = "round"; g.lineWidth = 5; g.strokeStyle = "#0a1a38"; const word = "Round " + m.round; g.strokeText(word, rx - 46, y - 12); g.fillStyle = "#fff"; g.fillText(word, rx - 46, y - 12); stamp(c, rx - 24, y - 2); }
      g.textAlign = "center"; g.lineJoin = "round"; for (const p of w.pops) { g.globalAlpha = clamp(p.life * 3, 0, 1); g.font = "900 23px Nunito, system-ui, sans-serif"; const x = clamp(p.x, 34, W - 34); g.lineWidth = 6; g.strokeStyle = "#16233f"; g.strokeText(p.s, x, p.y); g.fillStyle = "#ffe066"; g.fillText(p.s, x, p.y); } g.globalAlpha = 1;
    };
    return V;
  };
  const poster = (cv, day = "poster") => {      // a still: Stan with the bell gone, two behind him and one in front
    const R = cv.getBoundingClientRect(), w = R.width || 360, h = R.height || 240, zoom = clamp(w / 34, 11, 21), v = view(cv, { zoom, mid: 10.6 }); v.size(w, h, Math.min(2, devicePixelRatio || 1)); const m = game(day); m.state = "play"; const M = m.maze, s = m.stan;
    Object.assign(s, { x: 7, y: 11, d: 0, f: .35, stop: false }); for (const x of [5, 6, 7]) M.snow[11][x] = 0; const [a, b, c, d] = m.beasts; Object.assign(a, { mode: "run", x: 5, y: 11, d: 0, f: .15 }); Object.assign(b, { mode: "run", x: 9, y: 11, d: 2, f: 0, left: true }); if (M.open[13][7]) Object.assign(d, { mode: "run", x: 7, y: 13, d: 0, f: 0 });
    v.draw({ m, t: .1, pops: [], bits: [], calm: true }); for (let x = 4.2; x < 7; x += .04) v.track(x, 11, 0); v.draw({ m, t: .1, pops: [], bits: [], calm: true });
  };
  const badge = (cv, kind) => { const d = Math.min(3, devicePixelRatio || 1), n = +cv.dataset.size || 48; cv.width = cv.height = n * d; const c = sticker((q) => (DRAW[kind] ? DRAW[kind](q, 0, false) : kind === "bell" ? bell(q) : kind === "lunch" ? sandwich(q) : TREAT[+kind](q)), n * d * .8, "#fff"); cv.getContext("2d").drawImage(c, (cv.width - c.width) / 2, cv.height * .95 - c.height * .84); };

  // ---------- The game on the screen ----------
  const CSS = `
  .ft { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #132c57; color: #0b2a45; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .ft canvas.field { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
  .ft button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .ft button:active { transform: scale(.97); }
  .ft :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; } .ft:focus { outline: none; }
  .ft .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(10px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 104px 1fr 104px; gap: 6px; pointer-events: none; }
  .ft .top > div { display: flex; gap: 8px; } .ft .top > div:last-child { justify-content: flex-end; }
  .ft .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(9,30,54,.9); color: #fff; padding: 0; display: grid; place-items: center; } .ft .top .sos { background: #d3291d; font-size: .86rem; } .ft .top svg { width: 24px; height: 24px; }
  .ft .top .clock { display: grid; place-items: center; background: rgba(9,30,54,.9); color: #fff; border-radius: 16px; height: 48px; } .ft .clock b { font-size: 1.6rem; line-height: 1; font-weight: 900; font-variant-numeric: tabular-nums; }
  .ft .shout { position: absolute; z-index: 2; left: 8px; right: 8px; top: 34%; text-align: center; font-weight: 900; font-size: 2rem; line-height: 1.1; pointer-events: none; opacity: 0; color: #fff; -webkit-text-stroke: 7px #16233f; paint-order: stroke fill; }
  .ft .shout.on { animation: ftUp 1.4s ease-out; } @keyframes ftUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 14% { opacity: 1; transform: none; } 78% { opacity: 1; } 100% { opacity: 0; transform: translateY(-16px); } }
  .ft .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(70px + env(safe-area-inset-top, 0px)) 16px 16px; background: rgba(8,18,46,.62); touch-action: pan-y; } .ft .veil[hidden] { display: none; }
  .ft .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(0,8,48,.45); }
  .ft h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; color: inherit; } .ft .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #33536b; }
  .ft .cast { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 5px; } .ft .cast li { display: grid; grid-template-columns: 48px 1fr; align-items: center; gap: 10px; text-align: left; font-weight: 700; line-height: 1.25; padding: 3px 12px 3px 6px; border-radius: 14px; background: #dce8fa; } .ft .cast .gold { background: #ffedb8; } .ft .cast canvas { width: 48px; height: 48px; display: block; } .ft .cast b { display: block; font-weight: 900; }
  .ft .box .beat { font-size: 1.15rem; font-weight: 900; color: #0868a3; overflow-wrap: anywhere; } .ft .box [hidden] { display: none; }
  .ft .time { font-size: 3.4rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .ft .time small { font-size: 1.2rem; letter-spacing: 0; margin-left: 6px; }
  .ft .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .ft .stars svg { width: 40px; height: 40px; fill: #d7e4ee; } .ft .stars .on { fill: #ffb81c; }
  .ft dl { margin: 12px 0 0; display: grid; gap: 6px; } .ft dl:empty { display: none; } .ft dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #eaf4fb; font-weight: 800; text-align: left; } .ft dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ft .acts { display: grid; gap: 8px; margin-top: 14px; } .ft .acts button { min-height: 52px; border-radius: 18px; background: #e3eff8; color: #0b2a45; } .ft .acts .go { background: #0878bd; color: #fff; font-size: 1.12rem; } .ft .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-height: 700px) { .ft .box { padding: 12px; } .ft h2 { font-size: 1.45rem; } .ft .cast { gap: 3px; margin-top: 8px; } .ft .cast li { padding-block: 0; font-size: .92rem; } .ft .cast canvas { width: 42px; height: 42px; } .ft dl { margin-top: 6px; } .ft .acts { margin-top: 8px; } .ft .acts button { min-height: 48px; } }
  @media (prefers-reduced-motion: reduce) { .ft .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.5 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.500 9l5.500 6M22 9l-5.500 6" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>', star: '<path d="M12 1.800l3.100 6.700 7.300.8-5.400 5 1.500 7.200L12 17.900l-6.500 3.600L7 14.300l-5.400-5 7.300-.8z"/>' };
  const NAME = { marmot: "marmot", ibex: "ibex", chough: "chough", dog: "St Bernard" };
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let best = o.best ? o.best.t : null, goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : ""), target = () => (goal ? goal.t : PAR);
    if (!document.getElementById("ftCss")) { const c = document.createElement("style"); c.id = "ftCss"; c.textContent = CSS; document.head.append(c); }
    const el = document.createElement("div"), was = document.activeElement; el.className = "ft game-full"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Fresh Tracks");
    el.innerHTML = `<canvas class="field" aria-label="Lanes of snow through a forest, with Stan and four animals"></canvas><div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="clock"><b>0</b></div><div><button class="snd" type="button"></button></div></div><div class="shout" aria-live="off"></div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("game-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), V = view(cv), clock = $(".clock b"), flash = $(".shout"), veil = $(".veil"), box = $(".box");
    let m, mode = "card", raf = 0, last = 0, acc = 0, T = 0, pops = [], bits = [], seen = -1, slow = 0, dpr = Math.min(2, devicePixelRatio || 1), tone = 0, ended = 0;

    // ----- Sound -----
    let ac = null, out, noise, sound = o.sound !== false; const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, at = 0, len = .16, vol = .14, type = "triangle", to) => { if (!ready()) return; const q = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + at; q.type = type; q.frequency.setValueAtTime(hz, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(v); v.connect(out); q.start(t); q.stop(t + len + .02); };
    const puff = (hz, len, vol) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime; n.buffer = noise; f.type = "bandpass"; f.frequency.value = hz; v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random() * .8); n.stop(t + len); };
    const clang = (at) => { for (const [f, v] of [[560, .13], [845, .1], [1490, .05]]) note(f, at, .3, v, "square"); };
    // Stan keeps ringing for as long as the animals are scared: a steady clonk, higher and faster in the last two seconds, when they start to flash
    let ring = 0, clonk = 0; const ringing = (dt) => { if (m.fright <= 0 || (m.state !== "play" && m.state !== "catch")) { ring = 0; return; } if ((ring -= dt) > 0) return; const late = m.fright < 2, k = (late ? 1.3 : 1) * (clonk++ % 2 ? .84 : 1); ring = late ? .11 : .18; note(560 * k, 0, .26, .07, "square"); note(845 * k, 0, .22, .05, "square"); };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); }, buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    const say = (t) => { flash.textContent = t; flash.className = "shout"; void flash.offsetWidth; flash.classList.add("on"); };
    const burst = (x, y, n, cols, v = 4) => { const [a, b] = V.at(x, y); if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n && bits.length < 160; i++) { const q = Math.random() * TAU, u = Math.random() * V.s * v; bits.push({ x: a, y: b, vx: Math.cos(q) * u, vy: Math.sin(q) * u - V.s, r: V.s * (.04 + Math.random() * .07), life: .3 + Math.random() * .4, c: cols[i % cols.length] }); } };
    const pop = (t, x, y) => { const [a, b] = V.at(x, y); pops.push({ s: t, x: a, y: b - V.s, life: 1 }); };
    const news = (e) => {
      if (e.what === "snow") { tone = (tone + 1) % 2; puff(tone ? 2600 : 1900, .07, .22); note(tone ? 392 : 330, 0, .05, .045, "sine"); burst(e.x, e.y, 3, ["#fff", "#dcebff"], 2); }
      if (e.what === "bell") { ring = .48; clang(0); clang(.16); clang(.32); burst(e.x, e.y, 14, ["#ffd84a", "#fff3b0"]); buzz(25); if (m.round === 1) say("Chase them home!"); }
      if (e.what === "catch") { pop("+" + e.p, e.x, e.y); [523, 659, 784, 1047].slice(0, 1 + CATCH.indexOf(e.p) + 1).forEach((h, i) => note(h, i * .06, .16, .13)); burst(e.x, e.y, 16, ["#fff", "#ffd84a"]); buzz(20); }
      if (e.what === "yum") { pop("+" + e.p, e.x, e.y); [784, 988, 1175].forEach((h, i) => note(h, i * .07, .16, .12)); } if (e.what === "treat") note(1047, 0, .2, .07, "sine", 1319);
      if (e.what === "lost") { say(m.lives ? `The ${NAME[e.kind]} got a sandwich!` : "That was the last sandwich!"); note(420, 0, .5, .16, "sawtooth", 130); for (let i = 0; i < 4; i++) setTimeout(() => puff(900, .09, .4), 550 + i * 210); buzz([60, 40, 90]); }
      if (e.what === "extra") { say("Extra sandwich!"); [659, 784, 1047, 1319].forEach((h, i) => note(h, i * .08, .2, .12)); }
      if (e.what === "clear") { say("All tracked out! +200"); [523, 659, 784, 1047, 1319].forEach((h, i) => note(h, i * .1, .28, .14)); } if (e.what === "round" && m.round > 1) say("Round " + m.round); if (e.what === "over") { mode = "end"; ended = .5; }
    };
    const paint = () => { V.draw({ m, t: T, pops, bits, calm }); if (m.score !== seen) { seen = m.score; clock.textContent = nice(seen); } };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; V.size(el.clientWidth, el.clientHeight, dpr); } }      // a phone that can't keep up gets a slightly less sharp picture
      if (mode === "run") { acc += dt; while (acc >= STEP) { acc -= STEP; m.step(); const s = m.stan; if (m.state === "play" && !s.stop) { s.tr = (s.tr || 0) + STEP * m.h.v; if (s.tr > .04) { s.tr = 0; const p = m.pos(s); V.track(p.x + s.sx, p.y + s.sy, s.d); } } const l = m.ev; m.ev = []; l.forEach(news); if (mode !== "run") break; } if (mode === "run") ringing(dt); } else if (mode === "end" && (ended -= dt) <= 0) { paint(); finish(); return; }
      for (const b of bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += V.s * 9 * dt; } bits = bits.filter((b) => b.life > 0); for (const p of pops) { p.life -= dt; p.y -= dt * 26; } pops = pops.filter((p) => p.life > 0); paint();
    };
    const go = () => { if (!raf) { last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; }, run = () => { veil.hidden = true; mode = "run"; el.focus({ preventScroll: true }); go(); };
    const fresh = () => { askGoal(); m = game(day); m.ev = []; pops = []; bits = []; seen = -1; flash.className = "shout"; }, start = () => { if (o.may && !o.may()) return; wake(); fresh(); run(); say("Swipe to steer"); };
    const card = (h) => { box.innerHTML = h; veil.hidden = false; const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); veil.scrollTop = 0; }, on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const intro = () => { mode = "card"; fresh(); paint(); card(`<h2>Fresh Tracks</h2><p>Ski over all the fresh snow. Four hungry animals want Stan's three sandwiches.</p>
      <ul class="cast"><li><canvas data-k="marmot"></canvas><span><b>Marmot</b>Follows right behind you</span></li><li><canvas data-k="ibex"></canvas><span><b>Ibex</b>Tries to cut you off</span></li><li><canvas data-k="chough"></canvas><span><b>Chough</b>Comes from the other side</span></li><li><canvas data-k="dog"></canvas><span><b>St Bernard</b>Gets bored when close</span></li><li class="gold"><canvas data-k="bell"></canvas><span><b>Cowbell</b>Ring it, chase them home</span></li></ul>
      <dl>${goalRow()}${best != null ? `<div><dt>Your best today</dt><dd>${nice(best)}</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>${matchMedia("(pointer: fine)").matches ? "<p>On a keyboard, steer with the arrow keys.</p>" : ""}`); box.querySelectorAll("[data-k]").forEach((c) => badge(c, c.dataset.k)); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run") return; mode = "pause"; halt(); card(`<h2>Paused</h2><p>The animals are waiting too.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); run(); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); const n = m.score, st = starsFor(n, target()), old = best, isBest = n > (old || 0); if (isBest) best = n; const after = (o.onFinish && o.onFinish({ score: n, round: m.round, caught: m.caught, stars: st, best: isBest })) || {};
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"></p><div class="time">${nice(n)}<small>points</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl><div><dt>Reached</dt><dd>Round ${m.round}</dd></div><div><dt>Chased home</dt><dd>${m.caught}</dd></div>${!isBest && old ? `<div><dt>Your best today</dt><dd>${nice(old)}</dd></div>` : ""}${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Play again">${o.again ? o.again("Play again") : "Play again"}</button><div class="${o.onResults ? "two" : ""}">${o.onResults ? '<button class="res" type="button">Results</button>' : ""}<button class="bye" type="button" style="width:100%">Back to Fun</button></div></div>`);
      const tell = (r) => { if (r.goal) { const q = box.querySelector(".goal"); if (q) q.outerHTML = r.goal; } box.querySelector(".ttl").textContent = r.title || (st === 3 ? "Lunch well earned!" : st === 2 ? "Great skiing!" : "Lunch is gone!"); const b = box.querySelector(".beat"), k = box.querySelector(".rank"); b.textContent = r.beat ? r.beat.filter(Boolean).join(" ") : ""; b.hidden = !r.beat; k.textContent = r.note || ""; k.hidden = !r.note; }; tell(after); if (after.later) after.later.then((r) => { if (r && box.querySelector(".ttl")) tell(r); });
      on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults)); };

    // ----- Fingers and keys: slide anywhere, and keep sliding to turn again without lifting -----
    let from = null; const FAR = 16;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); if (from && from.id !== e.pointerId) return; from = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener("pointermove", (e) => { if (!from || from.id !== e.pointerId || mode !== "run") return; for (const q of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) { const dx = q.clientX - from.x, dy = q.clientY - from.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < FAR) continue; m.turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3); from.x = q.clientX; from.y = q.clientY; } });
    for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, (e) => { if (from && from.id === e.pointerId) from = null; }); cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)");
    const key = (e) => { if (covered() || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), d = { arrowright: 0, d: 0, arrowdown: 1, s: 1, arrowleft: 2, a: 2, arrowup: 3, w: 3 }[k]; if (mode === "run" && d !== undefined) { e.preventDefault(); m.turn(d); } else if (e.repeat) return; else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (mode === "run") pause(); else if (k === "escape" && mode === "card") done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), n = f.indexOf(document.activeElement); if (e.shiftKey ? n <= 0 : n === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause(), onSize = () => { V.size(el.clientWidth, el.clientHeight, dpr); if (!raf) paint(); };
    const shut = () => { live = null; halt(); removeEventListener("popstate", onPop); removeEventListener("keydown", key, true); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("game-on"); el.remove(); };
    let gone = false; const onPop = () => { if (veil.hidden) { history.pushState({ tracks: 1 }, ""); } else { gone = true; done(); } };      // Back and Android's swipe from the edge do nothing during play, and close the game when a card is showing
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); }, done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ tracks: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", key, true); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); }); $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode === "run") el.focus({ preventScroll: true }); });
    live = shut; V.size(el.clientWidth, el.clientHeight, dpr); paintSnd(); intro(); if (o.debug) o.debug({ get m() { return m; }, get mode() { return mode; }, get dpr() { return dpr; } });
  };
  const api = { play, poster, badge, starsFor, PAR, _sim: { maze, game, STEP, DX, DY, COLS, ROWS, wrap } };
  if (typeof window !== "undefined") { window.Tracks = api; if (window.StanGames) StanGames.add({ id: "tracks", name: "Fresh Tracks", emoji: "🐾", engine: () => api, unit: "points", thing: "score", card: "Today's fresh tracks",
    desc: "Ski every lane of the forest to clear the fresh snow, before four hungry animals get Stan's three sandwiches.",
    about: "The same forest for everyone today, a new one tomorrow. Your best score counts.", picture: "Stan skiing through a forest maze between hungry animals", top: "highest scores", target: () => PAR,
    rule: "The highest score wins. Points come from fresh snow, cowbells, snacks, animals chased home, and clearing a round.",
    result: (r) => (r.score > 0 ? { v: Math.min(r.score, 999999), x: Math.min(r.round, 999) } : null), sub: (x) => "Reached round " + x }); }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
