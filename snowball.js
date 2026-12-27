// Stan's Snowball Fight. Everything is drawn and sounded here in code: nothing to download, so it works with no signal.
// Snowball.play({ day, best, sound, onSound, onFinish, onSos, onResults, onClose }) opens it. Snowball.par(day) is Stan's target, Snowball.poster(canvas, day) a still picture.
// Everyone gets the same snowmen in the same places on the same day: it is worked out from the date alone.
(() => {
  "use strict";
  // Changing the plan or the points makes scores unfair for that day, and may need the limits for this game on the results server changed too.
  const LEN = 45, POP = .16, STAN = 30, QUICK = 5, FAR = [10, 5, 0], BASE = { man: 10, tin: 20, thrower: 15, gold: 50, sled: 40 }, STEPS = [[12, 3], [5, 2]];
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const rng = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const times = (streak) => { for (const [n, m] of STEPS) if (streak >= n) return m; return 1; };

  // ---------- The day's plan: who pops up where and when ----------
  const plan = (day) => {
    const r = rng("stan-snowball-" + day), list = [], free = Array(9).fill(0), bag = []; let t = .5, last = -1, stanTill = 0;
    const draw = () => { if (!bag.length) { bag.push("stan", "stan", "gold", "tin", "tin", "thrower", "thrower", "man", "man", "man", "man", "man"); for (let i = bag.length - 1; i; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } } return bag.pop(); };
    for (let n = 0; ; n++) {
      const p = t / LEN; let kind = n < 4 ? "man" : n === 4 ? "stan" : draw();                  // four easy ones first, then Stan, so everybody meets him early
      if ((kind === "tin" && t < 7) || (kind === "thrower" && t < 11) || (kind === "stan" && t < stanTill)) kind = "man";
      const up = lerp(1.75, 1.05, p) * { man: 1, tin: 1.45, thrower: 1.2, gold: .8, stan: 1 }[kind]; if (t + up > LEN - .1) break;
      const open = free.map((f, i) => i).filter((i) => free[i] < t && i !== last), spot = open[Math.floor(r() * open.length)];
      if (spot !== undefined) { list.push({ t, up, spot, kind, r: r() }); free[spot] = t + up + .35; last = spot; if (kind === "stan") stanTill = t + up + .6; }
      t += lerp(.98, .5, p) * (.8 + r() * .4);
    }
    for (const at of [12, 24, 36]) list.push({ t: at + r() * 3, up: 3 - at / 36, spot: -1, kind: "sled", dir: r() < .5 ? -1 : 1, r: r() });
    return list.sort((a, b) => a.t - b.t);
  };
  // ---------- The rules, apart from the picture, so they can be checked without one ----------
  const game = (day) => {
    const list = plan(day).map((x, i) => ({ ...x, i, balls: 0, got: 0, dead: 0 }));
    const g = { T: 0, score: 0, streak: 0, best: 0, hits: 0, stans: 0, list, men: list.filter((x) => x.kind !== "stan").length };
    const need = (x) => (x.kind === "tin" ? 2 : 1);
    g.up = (x) => { if (x.dead) return x.kind === "stan" ? clamp((x.dead + .9 - g.T) / POP, 0, 1) : 0; const k = g.T - x.t; return k <= 0 ? 0 : Math.min(clamp(k / POP, 0, 1), x.balls ? 1 : clamp((x.t + x.up - g.T) / POP, 0, 1)); };
    g.live = (x) => !x.dead && g.up(x) > .12;                              // something you can still hit
    g.sure = (x) => x.balls >= need(x) - x.got;                          // enough snowballs are already on their way to it
    g.miss = () => { g.streak = 0; };
    // A snowball reaches it. Answers what happened: "clang" (the bucket), "stan" or "hit" with the points
    g.land = (x) => {
      x.balls = Math.max(0, x.balls - 1); if (x.dead) return { what: "none" };
      if (x.kind === "stan") { x.dead = g.T; const lost = Math.min(STAN, g.score); g.score -= lost; g.stans++; g.streak = 0; return { what: "stan", lost }; }
      x.got++; if (x.got < need(x)) { x.t2 = g.T; return { what: "clang" }; }
      x.dead = g.T; g.hits++; const was = times(g.streak); g.streak++; g.best = Math.max(g.best, g.streak);
      const m = times(g.streak), pts = (BASE[x.kind] + (x.spot < 0 ? 0 : FAR[Math.floor(x.spot / 3)]) + Math.round(QUICK * clamp((x.t + x.up - g.T) / x.up, 0, 1))) * m; g.score += pts;
      return { what: "hit", pts, m, more: m > was };
    };
    return g;
  };
  // Stan's target: a share of what a player who never misses would get that day
  const pars = {}, top = (day) => { const g = game(day); for (const x of g.list) if (x.kind !== "stan") { g.T = x.t; while (!x.dead) g.land(x); } return g.score; };
  const par = (day) => pars[day] || (pars[day] = Math.round(top(day) * .65 / 10) * 10);
  const nice = (n) => n.toLocaleString("en-GB");
  const starsFor = (n, day, p = par(day)) => { return n >= p ? 3 : n >= p * .5 ? 2 : 1; };

  // ---------- Pictures ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }, disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  // Everyone is drawn from the waist up, about 1.3 units tall, with 0,0 at the bottom in the middle
  const HATS = ["#1769d6", "#8b3fc7", "#0f8a6b"];
  const snowman = (g, x, t) => {
    const gold = x.kind === "gold", lit = gold ? "#ffd84a" : "#ffffff", dark = gold ? "#e09a10" : "#b4c5ea", ink = gold ? "#7a4a00" : "#5b6fa8", k = x.kind === "thrower", wob = Math.sin(t * 7 + x.r * 9) * .03;
    g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = .035;
    const twig = (s, hx, hy) => { g.strokeStyle = "#5b4636"; g.lineWidth = .055; g.beginPath(); g.moveTo(s * .28, -.6); g.lineTo(hx, hy); g.moveTo(hx - s * .07, hy + .07); g.lineTo(hx + s * .05, hy + .02); g.stroke(); };
    twig(-1, -.58, -.82 + wob * 2);
    if (k) { const u = clamp((t - x.t) / x.up, 0, 1), a = lerp(.1, -.55, u) + wob * (u > .6 ? 3 : 1), hx = .5 - a * .22, hy = -.86 - u * .28; twig(1, hx, hy); g.fillStyle = "#fff"; g.strokeStyle = ink; g.lineWidth = .03; disc(g, hx + .02, hy - .1, .13); g.fill(); g.stroke(); } else twig(1, .58, -.86 - wob * 2);
    for (const [y, r] of [[-.36, .38], [-.88, .275]]) { g.fillStyle = dark; g.strokeStyle = ink; g.lineWidth = .035; disc(g, 0, y, r); g.fill(); g.stroke(); g.fillStyle = lit; disc(g, -r * .1, y - r * .1, r * .83); g.fill(); }
    g.fillStyle = k ? "#d92d20" : gold ? "#a3123c" : "#e8590c"; rr(g, -.26, -.7, .52, .12, .06); g.fill(); rr(g, .08, -.66, .13, .3, .04); g.fill();
    g.fillStyle = "#16233f"; for (const s of [-1, 1]) { disc(g, s * .1, -.94, .04); g.fill(); } disc(g, 0, -.42, .035); g.fill();
    g.strokeStyle = "#16233f"; g.lineWidth = .04; g.beginPath(); if (k) { g.moveTo(-.17, -1.05); g.lineTo(-.05, -1); g.moveTo(.17, -1.05); g.lineTo(.05, -1); } g.moveTo(-.1, -.77); g.quadraticCurveTo(0, k ? -.81 : -.7, .1, -.77); g.stroke();
    g.fillStyle = "#ff7a1a"; g.strokeStyle = "#b84a00"; g.lineWidth = .02; g.beginPath(); g.moveTo(-.02, -.91); g.lineTo(.24, -.85); g.lineTo(-.01, -.81); g.closePath(); g.fill(); g.stroke();
    if (x.kind === "tin" && !x.got) { g.fillStyle = "#8492a8"; g.strokeStyle = "#3c4960"; g.lineWidth = .035; g.beginPath(); g.moveTo(-.29, -1.02); g.lineTo(-.21, -1.38); g.lineTo(.21, -1.38); g.lineTo(.29, -1.02); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#b9c4d4"; g.fillRect(-.17, -1.34, .1, .29); g.strokeStyle = "#3c4960"; g.beginPath(); g.moveTo(-.26, -1.14); g.lineTo(.26, -1.14); g.stroke(); }
    else if (gold) { g.fillStyle = "#fff3b0"; g.strokeStyle = "#a86a00"; g.lineWidth = .03; g.beginPath(); g.moveTo(-.22, -1.08); g.lineTo(-.27, -1.36); g.lineTo(-.12, -1.23); g.lineTo(0, -1.42); g.lineTo(.12, -1.23); g.lineTo(.27, -1.36); g.lineTo(.22, -1.08); g.closePath(); g.fill(); g.stroke(); }
    else if (k) { g.fillStyle = "#16233f"; rr(g, -.31, -1.13, .62, .08, .03); g.fill(); rr(g, -.2, -1.42, .4, .32, .04); g.fill(); g.fillStyle = "#d92d20"; g.fillRect(-.2, -1.2, .4, .07); }
    else if (x.kind !== "tin") { g.fillStyle = HATS[Math.floor(x.r * 3)]; g.beginPath(); g.moveTo(-.26, -1.02); g.bezierCurveTo(-.28, -1.4, .28, -1.4, .26, -1.02); g.closePath(); g.fill(); g.fillStyle = "#fff"; g.strokeStyle = ink; g.lineWidth = .025; rr(g, -.29, -1.09, .58, .1, .05); g.fill(); g.stroke(); disc(g, 0, -1.35, .075); g.fill(); g.stroke(); }
  };
  let FACE = null;
  const face = () => FACE || (FACE = [["M22 140C26 105 52 92 86 92c24 0 38 14 42 48Z", "#0e7490"], ["M56 92l22 48h16L76 92Z", "#164e63"], ["M54 44C54 25 76 18 92 26c10 5 14 16 14 24l8 8-8 4c1 7-2 15-10 19-9 5-26 5-35-3-7-7-7-22-7-34Z", "#f1c2a5"], ["M76 62c10 1 22-1 29-4 0 10-4 19-12 23-9 4-22 3-28-4 4-5 8-10 11-15Z", "#6b7280"], ["M88 67q8 3 14-1", 0, "#0f172a", 2], ["M46 42C45 18 74 10 100 22c8 4 12 12 12 18Z", "#1e293b", "#38bdf8", 2], ["M52 44l31 1", 0, "#0f172a", 3]].map(([d, f, s, w]) => [new Path2D(d), f, s, w]));
  const stan = (g, splat, wave) => {      // the same face as stan.svg, with an arm up: don't shoot
    g.save(); g.scale(.0105, .0105); g.translate(-78, -132); g.lineCap = "round"; const a = Math.sin(wave * 9) * 6;
    g.strokeStyle = "#0e7490"; g.lineWidth = 17; g.beginPath(); g.moveTo(38, 118); g.quadraticCurveTo(14, 104, 18 + a, 70); g.stroke(); g.fillStyle = "#16233f"; disc(g, 18 + a, 62, 11); g.fill();
    face().forEach(([p, f, s, w], i) => { if (f) { g.fillStyle = f; g.fill(p); } if (s) { g.strokeStyle = s; g.lineWidth = w; g.stroke(p); } if (i === 5) { g.fillStyle = "#22c55e"; g.strokeStyle = "#0f172a"; g.lineWidth = 2.2; rr(g, 83, 38, 29, 17, 6); g.fill(); g.stroke(); } });
    g.fillStyle = "#0f172a"; rr(g, 47, 28, 44, 12, 3); g.fill(); g.fillStyle = "#fff"; g.font = "900 11px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("STAN", 69, 38);
    if (splat) { g.fillStyle = "#fff"; g.strokeStyle = "#9db4e0"; g.lineWidth = 2; for (const [x, y, r] of [[92, 52, 15], [78, 60, 11], [103, 64, 9], [84, 42, 9], [100, 40, 7]]) { disc(g, x, y, r); g.stroke(); } for (const [x, y, r] of [[92, 52, 15], [78, 60, 11], [103, 64, 9], [84, 42, 9], [100, 40, 7]]) { disc(g, x, y, r); g.fill(); } }
    g.restore();
  };
  const sledge = (g, x, t) => { g.save(); g.scale(x.dir, 1); g.lineCap = "round"; g.strokeStyle = "#7a3b12"; g.lineWidth = .08; g.beginPath(); g.moveTo(-.6, .02); g.lineTo(.5, .02); g.quadraticCurveTo(.74, 0, .7, -.2); g.stroke(); g.lineWidth = .06; g.beginPath(); g.moveTo(-.4, 0); g.lineTo(-.4, -.14); g.moveTo(.35, 0); g.lineTo(.35, -.14); g.stroke(); g.fillStyle = "#c2571a"; rr(g, -.6, -.22, 1.14, .1, .04); g.fill(); g.restore(); g.save(); g.translate(0, -.14); g.rotate(-x.dir * .1); g.scale(.86, .86); snowman(g, { ...x, kind: "man" }, t); g.restore(); };
  const who = (g, x, t) => (x.kind === "stan" ? stan(g, x.dead, t) : x.kind === "sled" ? sledge(g, x, t) : snowman(g, x, t));

  const view = (cv) => {
    const g = cv.getContext("2d"); let W = 0, H = 0, dpr = 1, U = 1, back = null, wall = [], rows = [], lane = null;
    const V = { g, get W() { return W; }, get H() { return H; }, get U() { return U; } };
    V.spot = (i) => { const q = rows[Math.floor(i / 3)]; return { x: W / 2 + U * [[-.29, .01, .31], [-.33, -.01, .32], [-.32, .0, .32]][Math.floor(i / 3)][i % 3], y: q.y, S: q.S }; };
    V.at = (x, T) => { if (x.spot >= 0) return V.spot(x.spot); const k = clamp((T - x.t) / x.up, 0, 1), far = Math.min(W / 2, U * .62) + lane.S; return { x: W / 2 + x.dir * lerp(-far, far, k), y: lane.y + Math.sin(k * 26) * lane.S * .05, S: lane.S }; };
    V.size = (w, h, d) => {
      W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); U = Math.min(W, H * 1.75);
      rows = [[.5, .195, .19], [.69, .23, .22], [.895, .252, .25]].map(([y, a, b]) => ({ y: H * y, S: Math.min(U * a, H * b) })); lane = { y: lerp(rows[0].y, rows[1].y, .4), S: rows[0].S * .92 };
      const hor = rows[0].y - rows[0].S * .75, r = rng("dusk"); back = canvas(W * d, H * d); const b = back.getContext("2d"); b.scale(d, d);
      // The evening sky, mountains, village and snow never change, so they are painted once
      const sky = b.createLinearGradient(0, 0, 0, hor); sky.addColorStop(0, "#1d2260"); sky.addColorStop(.45, "#6a4a9c"); sky.addColorStop(.8, "#f08a7c"); sky.addColorStop(1, "#ffcf9a"); b.fillStyle = sky; b.fillRect(0, 0, W, hor + 40);
      for (let i = 0; i < W / 9; i++) { b.fillStyle = `rgba(255,255,255,${.25 + r() * .6})`; disc(b, r() * W, r() * r() * hor * .7, .5 + r() * .9); b.fill(); }
      const range = (n, hi, body, lit, snow) => { for (let i = 0; i <= n; i++) { const x = W * (i + (r() - .5) * .5) / n, hh = hor * hi * (.6 + r() * .4), w = hh * (1 + r() * .3), y = hor - hh; b.fillStyle = body; b.beginPath(); b.moveTo(x - w, hor + 9); b.lineTo(x - w * .4, y + hh * .5); b.lineTo(x, y); b.lineTo(x + w * .42, y + hh * .42); b.lineTo(x + w, hor + 9); b.fill(); b.fillStyle = lit; b.beginPath(); b.moveTo(x, y); b.lineTo(x + w * .42, y + hh * .42); b.lineTo(x + w, hor + 9); b.lineTo(x + w * .12, hor + 9); b.lineTo(x - w * .04, y + hh * .5); b.fill(); b.fillStyle = snow; b.beginPath(); b.moveTo(x, y); b.lineTo(x + w * .3, y + hh * .3); b.lineTo(x + w * .13, y + hh * .26); b.lineTo(x + w * .04, y + hh * .4); b.lineTo(x - w * .08, y + hh * .27); b.lineTo(x - w * .24, y + hh * .3); b.fill(); } };
      const m = Math.max(4, Math.round(W / 110)); range(m, .58, "#7a5a9e", "#c47f9c", "#ffd9c9"); range(m - 1, .38, "#4c4684", "#7f5f9a", "#f3c6d2");
      const tree = (x, y, h) => { b.fillStyle = "#1f2f5c"; b.fillRect(x - h * .04, y - h * .12, h * .08, h * .14); for (let i = 0; i < 3; i++) { const yy = y - h * (.08 + i * .25), ww = h * (.3 - i * .07); b.fillStyle = ["#1f3d66", "#24476f", "#2a5278"][i]; b.beginPath(); b.moveTo(x - ww, yy); b.lineTo(x, yy - h * .42); b.lineTo(x + ww, yy); b.fill(); b.fillStyle = "#cfd8f5"; b.beginPath(); b.moveTo(x, yy - h * .42); b.lineTo(x + ww * .5, yy - h * .2); b.lineTo(x + ww * .1, yy - h * .25); b.lineTo(x - ww * .45, yy - h * .2); b.fill(); } };
      const s0 = rows[0].S; for (let x = -5; x < W + 20; x += s0 * (.24 + r() * .2)) tree(x, hor + s0 * .12, s0 * (.55 + r() * .5));
      const hill = (y, amp, top, bot, end, seed) => { const q = b.createLinearGradient(0, y - amp, 0, end); q.addColorStop(0, top); q.addColorStop(1, bot); b.fillStyle = q; b.beginPath(); b.moveTo(0, H); b.lineTo(0, y); for (let x = 0; x <= W + 12; x += 12) b.lineTo(x, y + Math.sin(x / U * 5 + seed) * amp * .6 + Math.sin(x / U * 11 + seed * 2) * amp * .3); b.lineTo(W, H); b.fill(); };
      hill(hor + s0 * .08, s0 * .1, "#d9c9e8", "#a9b2e2", rows[0].y, 1);
      const hut = (x, y, w) => { const h = w * .5; b.save(); b.translate(x, y); b.fillStyle = "#5a2f22"; b.fillRect(-w * .42, -h, w * .84, h); b.fillStyle = "#74402c"; for (let i = 0; i < 5; i++) b.fillRect(-w * .42, -h + i * h / 5, w * .84, h * .11); b.fillStyle = "#74402c"; b.beginPath(); b.moveTo(-w * .42, -h); b.lineTo(0, -h * 1.72); b.lineTo(w * .42, -h); b.fill(); b.shadowColor = "#ffb648"; b.shadowBlur = w * .09 * d; b.fillStyle = "#ffd978"; for (const q of [-.28, .13]) b.fillRect(w * q, -h * .72, w * .15, h * .34); b.fillRect(-w * .06, -h * 1.27, w * .12, h * .24); b.shadowBlur = 0; b.fillStyle = "#3b1d16"; b.fillRect(-w * .08, -h * .62, w * .14, h * .62); b.strokeStyle = "#f4f1ff"; b.lineWidth = w * .085; b.lineCap = "round"; b.lineJoin = "round"; b.beginPath(); b.moveTo(-w * .54, -h * .83); b.lineTo(0, -h * 1.8); b.lineTo(w * .54, -h * .83); b.stroke(); b.restore(); };
      hut(W / 2 - U * .15, hor + s0 * .34, s0 * 1.05); hut(W / 2 + U * .17, hor + s0 * .28, s0 * .8);
      b.strokeStyle = "#2b2a5c"; b.lineWidth = 1.2; const x1 = W / 2 - U * .15, x2 = W / 2 + U * .17, yy = hor - s0 * .28; b.beginPath(); b.moveTo(x1, yy); b.quadraticCurveTo((x1 + x2) / 2, yy + s0 * .5, x2, yy); b.stroke(); for (let i = 1; i < 8; i++) { const k = i / 8; b.fillStyle = ["#ffd35c", "#ff6b5f", "#5df2b0", "#7ad7ff"][i % 4]; disc(b, lerp(x1, x2, k), yy + s0 * .5 * 2 * k * (1 - k) + 2, Math.max(1.8, s0 * .03)); b.fill(); }
      hill(rows[0].y - s0 * .16, s0 * .07, "#c3c9f0", "#a3aee2", rows[1].y, 4); hill(lerp(rows[0].y, rows[1].y, .55), s0 * .1, "#cdd5f6", "#aab8ea", rows[2].y, 2); hill(lerp(rows[1].y, rows[2].y, .5), s0 * .12, "#dbe2fb", "#bccaf3", H, 6);
      b.fillStyle = "rgba(255,255,255,.55)"; for (let i = 0; i < 70; i++) disc(b, r() * W, lerp(rows[0].y, H, r()), .6 + r()), b.fill();
      for (let i = 0; i < 9; i++) { const { x, y, S } = V.spot(i); b.fillStyle = "rgba(52,64,130,.55)"; b.beginPath(); b.ellipse(x, y - S * .2, S * .52, S * .16, 0, 0, TAU); b.fill(); b.fillStyle = "rgba(60,75,145,.3)"; b.beginPath(); b.ellipse(x + S * .08, y + S * .09, S * .72, S * .12, 0, 0, TAU); b.fill(); }
      // The snow walls, one size for each row
      wall = rows.map(({ S }, n) => { const c = canvas(S * 1.5 * d, S * .6 * d), q = c.getContext("2d"), k = rng("wall" + n); q.scale(S * d, S * d); q.translate(.75, .48); q.lineWidth = .025; q.strokeStyle = "#6f82bd";
        for (let row = 0; row < 2; row++) for (let i = 0; i < 4 + row; i++) { const w = 1.16 / 4, x = -.58 + (i - row * .5) * w, a = Math.max(x, -.64), e = Math.min(x + w, .64), y = -.18 - row * -.19 - .02; q.fillStyle = ["#eef2ff", "#e0e8fd", "#f8faff"][Math.floor(k() * 3)]; rr(q, a, y - .02 - k() * .02, e - a, .2, .055); q.fill(); q.stroke(); q.fillStyle = "rgba(150,168,222,.45)"; q.fillRect(a + .03, y + .115, e - a - .06, .035); }
        q.fillStyle = "#fff"; q.strokeStyle = "#8fa2d8"; q.beginPath(); q.moveTo(-.62, -.17); q.bezierCurveTo(-.66, -.3, -.4, -.33, -.28, -.27); q.bezierCurveTo(-.12, -.35, .1, -.34, .2, -.27); q.bezierCurveTo(.4, -.35, .68, -.3, .62, -.17); q.quadraticCurveTo(.4, -.13, .2, -.18); q.quadraticCurveTo(-.05, -.12, -.3, -.18); q.quadraticCurveTo(-.45, -.13, -.62, -.17); q.fill(); q.stroke(); return c; });
    };
    // Where a tap counts: a little bigger than the picture, and never smaller than a fingertip
    V.near = (x, T, px, py) => { const p = V.at(x, T), rx = Math.max(30, p.S * .5 + 6), ry = Math.max(32, p.S * .62 + 6), dx = (px - p.x) / rx, dy = (py - (p.y - p.S * .72)) / ry; return dx * dx + dy * dy; };
    const flat = (x) => ["#ffffff", "#dfe8ff", "#c9d6fa"][x % 3];
    // w: { m rules, balls, bits, pops, splats, t clock, calm, aim, hand, flakes, host }
    V.draw = (w) => {
      const { m } = w; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.drawImage(back, 0, 0, W, H);
      const L = m.list.filter((x) => m.up(x) > 0 || (x.spot < 0 && m.live(x)));
      const ball = (b) => { const k = clamp(b.k, 0, 1), x = lerp(b.x0, b.x1, k), y = lerp(b.y0, b.y1, k) - Math.sin(k * Math.PI) * H * .06, r = lerp(U * .05, b.r1, k); g.fillStyle = "#8ea2da"; disc(g, x, y, r); g.fill(); g.fillStyle = "#fff"; disc(g, x - r * .12, y - r * .14, r * .84); g.fill(); };
      for (let row = 0; row < 3; row++) {
        for (const x of L) if (x.spot >= row * 3 && x.spot < row * 3 + 3) { const { x: px, y, S } = V.spot(x.spot), e = m.up(x); g.save(); g.beginPath(); g.rect(px - S, y - S * 2, S * 2, S * 1.98); g.clip(); const shake = x.t2 && w.t - x.t2 < .3 && !w.calm ? Math.sin(w.t * 70) * .04 : 0; g.translate(px + shake * S, y + (1 - e) * S * 1.15); g.scale(S, S); who(g, x, w.t); g.restore(); }
        if (w.host && row === 2) { const { x, y, S } = V.spot(7); g.save(); g.beginPath(); g.rect(x - S * 1.5, y - S * 3, S * 3, S * 2.98); g.clip(); g.translate(x, y + (1 - clamp(w.host * 4, 0, 1)) * S * 1.6); g.scale(S * 1.25, S * 1.25); stan(g, 0, w.t); g.restore(); }
        for (let c = 0; c < 3; c++) { const { x, y, S } = V.spot(row * 3 + c); g.drawImage(wall[row], x - S * .75, y - S * .48, S * 1.5, S * .6); }
        if (row === 0) for (const x of L) if (x.spot < 0) { const p = V.at(x, m.T); g.save(); g.translate(p.x, p.y); g.fillStyle = "rgba(52,64,130,.3)"; g.beginPath(); g.ellipse(0, p.S * .06, p.S * .7, p.S * .07, 0, 0, TAU); g.fill(); g.scale(p.S, p.S); who(g, x, w.t); g.restore(); }
      }
      if (w.aim >= 0) { const p = V.spot(w.aim); g.strokeStyle = "#fff"; g.lineWidth = 6; g.beginPath(); g.ellipse(p.x, p.y - p.S * .55, p.S * .66, p.S * .84, 0, 0, TAU); g.stroke(); g.strokeStyle = "#d92d20"; g.lineWidth = 3; g.stroke(); }
      for (const b of w.bits) { g.globalAlpha = clamp(b.life * 3, 0, 1); g.fillStyle = b.c || flat(b.n); if (b.c) { g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillRect(-b.r, -b.r * .6, b.r * 2, b.r * 1.2); g.restore(); } else { disc(g, b.x, b.y, b.r); g.fill(); } } g.globalAlpha = 1;
      // The thrower's mitten, then the snowballs in the air
      if (w.hand) { const s = U * .12, k = w.hand.k; g.save(); g.translate(W / 2 + clamp(w.hand.x - W / 2, -U / 2, U / 2) * .3, H + s * .25 - Math.sin(clamp(k, 0, 1) * Math.PI) * s * 1.1); g.rotate(clamp((w.hand.x - W / 2) / U, -.5, .5) * .7); g.scale(s, s); if (k >= 1) { g.fillStyle = "#8ea2da"; disc(g, 0, -.72, .42); g.fill(); g.fillStyle = "#fff"; disc(g, -.05, -.77, .36); g.fill(); } g.fillStyle = "#c81e4b"; g.strokeStyle = "#7d0f2d"; g.lineWidth = .06; rr(g, -.4, -.62, .8, .8, .34); g.fill(); g.stroke(); g.beginPath(); g.ellipse(-.42, -.38, .17, .28, -.5, 0, TAU); g.fill(); g.stroke(); g.fillStyle = "#fff"; rr(g, -.46, -.08, .92, .3, .12); g.fill(); g.restore(); }
      for (const b of w.balls) ball(b);
      for (const f of w.flakes) { g.fillStyle = "rgba(255,255,255,.75)"; disc(g, ((f.x * W + Math.sin(w.t * f.v + f.y * 9) * 14) % W + W) % W, ((f.y + w.t * .05 * f.v) % 1) * H, f.r); g.fill(); }
      for (const s of w.splats) { const a = clamp((s.till - w.t) / .5, 0, 1), k = w.calm ? 1 : clamp((w.t - s.at) / .08, .2, 1), R = U * .15 * k; g.globalAlpha = a * .95; const drop = (w.t - s.at) * R * .16; for (const col of ["#a9bbea", "#ffffff"]) { g.fillStyle = col; const o = col === "#ffffff" ? 0 : 3; for (const [x, y, r] of s.blobs) { disc(g, s.x * W + x * R, s.y * H + y * R + drop * (r < .5 ? 1.5 : 1), r * R + o); g.fill(); } } g.globalAlpha = 1; }
      g.textAlign = "center"; g.lineJoin = "round"; for (const p of w.pops) { g.globalAlpha = clamp(p.life * 3, 0, 1); g.font = `900 ${p.big ? 30 : 24}px Nunito, system-ui, sans-serif`; const x = clamp(p.x, 34, W - 34); g.lineWidth = 6; g.strokeStyle = p.bad ? "#fff" : "#16233f"; g.strokeText(p.s, x, p.y); g.fillStyle = p.bad ? "#b42318" : p.big ? "#ffe066" : "#fff"; g.fillText(p.s, x, p.y); } g.globalAlpha = 1;
    };
    return V;
  };
  const still = (m, more) => ({ m, balls: [], bits: [], pops: [], splats: [], flakes: [], t: m.T, calm: true, aim: -1, hand: null, ...more });
  const flakes = () => Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), r: .8 + Math.random() * 1.6, v: .6 + Math.random() }));
  const poster = (cv) => {      // a still: the cast, one of them just hit
    const v = view(cv), R = cv.getBoundingClientRect(); v.size(R.width || 360, R.height || 260, Math.min(2, devicePixelRatio || 1));
    const m = game("poster"); m.T = 5; m.list = [["man", 0, .1], ["thrower", 4, .5], ["gold", 2, .3], ["stan", 3, .4], ["tin", 8, .6], ["man", 6, .9]].map(([kind, spot, r]) => ({ kind, spot, r, t: 4.2, up: 1.6, balls: 0, got: 0, dead: 0 }));
    const r = rng("bits"), p = v.spot(5), bits = Array.from({ length: 34 }, (_, i) => ({ n: i, x: p.x + (r() - .5) * p.S * 1.3, y: p.y - p.S * (.3 + r() * .9), r: 1.5 + r() * p.S * .06, life: 1 })), h = v.spot(1);
    v.draw(still(m, { bits, flakes: Array.from({ length: 16 }, () => ({ x: r(), y: r(), r: .8 + r() * 1.4, v: 1 })), balls: [{ k: .72, x0: v.W / 2, y0: v.H, x1: h.x, y1: h.y - h.S * .6, r1: h.S * .12 }] }));
  };
  const badge = (cv, kind) => { const d = Math.min(3, devicePixelRatio || 1); cv.width = 52 * d; cv.height = 56 * d; const g = cv.getContext("2d"); g.scale(d, d); g.translate(26, 55); g.scale(kind === "stan" ? 38 : 37, 37); who(g, { kind, r: .1, t: 0, up: 2, got: 0, dead: 0 }, .9); };

  // ---------- The game ----------
  const CSS = `
  .sb { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #1d2260; color: #0b2a45; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .sb canvas.field { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair; }
  .sb button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .sb button:active { transform: scale(.97); }
  .sb :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; } .sb:focus { outline: none; }
  .sb .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(10px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 104px 1fr 104px; gap: 6px; align-items: start; pointer-events: none; }
  .sb .top > div { display: flex; gap: 8px; } .sb .top > div:last-child { justify-content: flex-end; }
  .sb .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(9,30,54,.86); color: #fff; padding: 0; display: grid; place-items: center; } .sb .top .sos { background: #d92d20; font-size: .86rem; } .sb .top svg { width: 24px; height: 24px; }
  .sb .top .clock { position: relative; display: block; text-align: center; background: rgba(9,30,54,.86); color: #fff; border-radius: 16px; padding: 5px 4px 10px; min-width: 0; overflow: hidden; }
  .sb .clock b { display: block; font-size: 1.5rem; line-height: 1.05; font-weight: 900; font-variant-numeric: tabular-nums; } .sb .clock span { font-size: .82rem; font-weight: 800; white-space: nowrap; font-variant-numeric: tabular-nums; } .sb .clock i { position: absolute; left: 0; bottom: 0; height: 5px; width: 100%; background: #ffd35c; transform-origin: left; } .sb .clock.late i { background: #ff6b5f; }
  .sb .shout { position: absolute; z-index: 2; left: 0; right: 0; top: 24%; text-align: center; font-weight: 900; font-size: 1.7rem; pointer-events: none; opacity: 0; color: #fff; text-shadow: 0 0 8px #16233f, 0 0 3px #16233f, 0 2px 0 #16233f; }
  .sb .shout.on { animation: sbUp .9s ease-out; } .sb .shout.big { font-size: 5.5rem; top: 30%; }
  @keyframes sbUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 18% { opacity: 1; transform: none; } 65% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px); } }
  .sb .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(84px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(10,16,54,.5); touch-action: pan-y; } .sb .veil[hidden] { display: none; }
  .sb .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(0,8,48,.45); }
  .sb .box img { width: 84px; height: 84px; border-radius: 24px; border: 3px solid #0878bd; display: block; margin: -40px auto 8px; background: #0b2239; }
  .sb h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; } .sb .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #33536b; }
  .sb .box .beat { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 6px; font-size: 1.15rem; font-weight: 900; color: #0868a3; overflow-wrap: anywhere; } .sb .beat b { font-variant-numeric: tabular-nums; white-space: nowrap; } .sb .box [hidden] { display: none; }
  .sb .cast { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 5px; } .sb .cast li { display: grid; grid-template-columns: 42px 1fr auto; align-items: center; gap: 10px; text-align: left; font-weight: 800; line-height: 1.2; padding: 2px 12px 0 6px; border-radius: 14px; background: #dfe7fa; overflow: hidden; } .sb .cast canvas { width: 40px; height: 43px; display: block; } .sb .cast b { font-weight: 900; font-variant-numeric: tabular-nums; } .sb .cast .no { background: #fde4e1; } .sb .cast .no b { color: #b42318; }
  .sb .time { font-size: 3.4rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .sb .time small { font-size: 1.2rem; letter-spacing: 0; margin-left: 6px; }
  .sb .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .sb .stars svg { width: 40px; height: 40px; fill: #d7e4ee; } .sb .stars .on { fill: #ffb81c; }
  .sb dl { margin: 12px 0 0; display: grid; gap: 6px; } .sb dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #eaf4fb; font-weight: 800; text-align: left; } .sb dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .sb .acts { display: grid; gap: 8px; margin-top: 14px; } .sb .acts button { min-height: 54px; border-radius: 18px; background: #e3eff8; color: #0b2a45; } .sb .acts .go { background: #0878bd; color: #fff; font-size: 1.12rem; } .sb .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-width: 350px) { .sb .clock span { font-size: .72rem; } }
  @media (max-height: 700px) { .sb .box img { display: none; } .sb .box { padding: 12px; } .sb .cast { gap: 3px; } .sb .cast + dl { margin-top: 6px; } .sb .cast ~ .acts { margin-top: 8px; } }
  @media (prefers-reduced-motion: reduce) { .sb .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.500 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.500 9l5.500 6M22 9l-5.500 6" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>', star: '<path d="M12 1.800l3.100 6.700 7.300.8-5.400 5 1.500 7.200L12 17.900l-6.500 3.600L7 14.300l-5.400-5 7.300-.8z"/>' };
  const OUCH = ["Oi! That's me!", "Wrong target!", "Not the goggles!", "I'm on your side!"];
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, target = () => (goal ? goal.t : par(day)); let best = o.best ? o.best.t : null;      // best: today's best score so far
    if (!document.getElementById("sbCss")) { const s = document.createElement("style"); s.id = "sbCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : "");      // the score to beat, asked again before every go
    const el = document.createElement("div"), was = document.activeElement; el.className = "sb game-full"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Stan's Snowball Fight");
    el.innerHTML = `<canvas class="field" aria-label="Snowmen popping up behind walls of snow"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="clock"><b>0</b><span></span><i></i></div><div><button class="snd" type="button"></button></div></div>
      <div class="shout" aria-live="off"></div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("game-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), V = view(cv), clock = $(".clock b"), sub = $(".clock span"), bar = $(".clock i"), flash = $(".shout"), veil = $(".veil"), box = $(".box"), snow = calm ? [] : flakes();
    let m, mode = "card", raf = 0, last = 0, balls = [], bits = [], pops = [], splats = [], T = 0, count = 0, lastN = 0, ended = 0, aim = -1, spot = 4, hand, seen = "", slow = 0, dpr = Math.min(2, devicePixelRatio || 1);

    // ----- Sound -----
    let ac = null, out, noise, sound = o.sound !== false;
    const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, at = 0, len = .16, vol = .16, type = "triangle", to) => { if (!ready()) return; const q = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + at; q.type = type; q.frequency.setValueAtTime(hz, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(v); v.connect(out); q.start(t); q.stop(t + len + .02); };
    const puff = (hz, len, vol, to) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime; n.buffer = noise; f.type = "lowpass"; f.frequency.setValueAtTime(hz, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0008, t + len); n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random()); n.stop(t + len); };
    const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    // ----- Throwing -----
    const say = (text, cls = "") => { flash.textContent = text; flash.className = "shout " + cls; void flash.offsetWidth; flash.classList.add("on"); };
    const burst = (x, y, S, n, cols) => { if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n && bits.length < 240; i++) { const a = Math.random() * TAU, v = Math.random() * S * 3.2; bits.push({ n: i, x: x + (Math.random() - .5) * S * .4, y: y + (Math.random() - .5) * S * .6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - S * 1.6, r: S * (.03 + Math.random() * .08), a: a, life: .35 + Math.random() * .45, g: S * 9, c: cols ? cols[i % cols.length] : null }); } };
    const pop = (s, x, y, more) => pops.push({ s, x, y, life: .9, ...more });
    const throwAt = (px, py, only) => {
      if (mode !== "run") return; hand = { x: px, k: 0 }; puff(1500, .14, .12, 500);
      let hit = only || null, near = 1; if (only === undefined) for (const x of m.list) if (m.live(x)) { const d = V.near(x, m.T, px, py); if (d < near) { near = d; hit = x; } }
      // A second tap on someone who is already being hit is not a miss
      const spare = (hit && m.sure(hit)) || (!hit && m.list.some((x) => x.dead && m.T - x.dead < .45 && V.near(x, m.T, px, py) < 1)); if (hit && m.sure(hit)) hit = null;
      const p = hit && V.at(hit, m.T), S = p ? p.S : V.U * .2, b = { t: hit, spare, k: 0, dur: hit ? lerp(.13, .2, hit.spot < 0 ? .8 : 1 - Math.floor(hit.spot / 3) / 2) : .18, x0: V.W / 2 + (px - V.W / 2) * .3, y0: V.H - 10, x1: px, y1: py, r1: S * .13 };
      if (hit) { hit.balls++; if (Math.abs(px - p.x) > p.S * .3) b.x1 = p.x + Math.sign(px - p.x) * p.S * .3; b.y1 = clamp(py, p.y - p.S * 1.15, p.y - p.S * .4); b.dx = b.x1 - p.x; } balls.push(b);
    };
    const landed = (b) => {
      const x = b.t; if (!x) { burst(b.x1, b.y1, V.U * .16, 9); puff(700, .12, .2); if (!b.spare) { if (m.streak >= 5) say("Streak lost"); m.miss(); } return; }
      const p = V.at(x, m.T), y = p.y - p.S * .75, r = m.land(x); burst(b.x1, b.y1, p.S, 10); puff(1000, .2, .5, 200);
      if (r.what === "clang") { for (const [f, v] of [[1180, .12], [1770, .08], [2490, .05]]) note(f, 0, .4, v, "square"); pop("Clang!", p.x, p.y - p.S * 1.4); burst(p.x, p.y - p.S * 1.2, p.S, 5, ["#8492a8", "#b9c4d4"]); }
      if (r.what === "stan") { say(OUCH[(m.stans - 1) % 4]); if (r.lost) pop("−" + r.lost, p.x, p.y - p.S * 1.4, { bad: 1, big: 1 }); note(300, 0, .35, .2, "sawtooth", 120); buzz([60, 40, 90]); }
      if (r.what === "hit") { burst(p.x, y, p.S, x.kind === "gold" ? 34 : 24, x.kind === "gold" ? ["#ffd84a", "#fff3b0", "#e09a10"] : null); burst(p.x, y - p.S * .3, p.S, 5, ["#ff7a1a", "#16233f", "#5b4636"]); pop("+" + r.pts, p.x, p.y - p.S * 1.35, { big: r.pts >= 60 }); const n = SCALE[Math.min(9, (m.streak - 1) % 12)]; note(n, 0, .2, .14); note(n * 1.5, .05, .22, .07); if (x.kind === "gold") [1047, 1319, 1568, 2093].forEach((h, i) => note(h, .08 + i * .06, .2, .1)); if (r.more) say(r.m === 3 ? "Triple points!" : "Double points!"); buzz(12); }
    };
    const paint = () => {
      V.draw({ m, balls, bits, pops, splats, t: T, calm, aim, hand, flakes: snow, host: mode === "end" ? ended : 0 }); const left = Math.max(0, LEN - m.T), k = times(m.streak), line = Math.ceil(left) + " s" + (k > 1 ? " · ×" + k : "") + "|" + m.score; if (line !== seen) { seen = line; clock.textContent = nice(m.score); sub.textContent = line.split("|")[0]; $(".clock").classList.toggle("late", left <= 5); } bar.style.transform = "scaleX(" + left / LEN + ")";
    };
    const step = (dt) => {
      const before = m.T; m.T = Math.min(m.T + dt, mode === "end" ? 1e9 : LEN);
      if (mode === "run") { const a = Math.ceil(LEN - before), b = Math.ceil(LEN - m.T); if (a !== b && b > 0 && b <= 5) note(b === 1 ? 990 : 740, 0, .1, .1, "sine");
        for (const x of m.list) if (x.kind === "thrower" && !x.dead && !x.balls && !x.sent && m.T >= x.t + x.up - POP) { x.sent = 1; const p = V.at(x, m.T), r = rng(day + x.i), tx = .24 + r() * .52, ty = .46 + r() * .34; balls.push({ foe: 1, k: 0, dur: .42, x0: p.x + p.S * .5, y0: p.y - p.S, x1: tx * V.W, y1: ty * V.H, r1: V.U * .15, tx, ty, r }); note(500, 0, .3, .08, "sine", 900); } }
      for (const b of balls) { b.k += dt / b.dur; if (b.t && b.t.spot < 0) b.x1 = V.at(b.t, m.T).x + b.dx; }
      const down = balls.filter((b) => b.k >= 1); balls = balls.filter((b) => b.k < 1);
      for (const b of down) if (b.foe) { splats.push({ at: T, till: T + 1.9, x: b.tx, y: b.ty, blobs: [[0, 0, 1], [-.8, .3, .55], [.85, -.2, .6], [.3, .9, .5], [-.3, -.85, .5], [1.35, .5, .25], [-1.3, -.5, .22], [.1, 1.5, .2]].map(([x, y, r]) => [x + (b.r() - .5) * .3, y + (b.r() - .5) * .3, r]) }); puff(600, .35, .6, 150); say("Splat!"); buzz(50); } else landed(b);
      if (mode === "run" && m.T >= LEN && !balls.some((b) => !b.foe)) over();
    };
    const over = () => { mode = "end"; ended = 0; balls = []; splats = []; say("Time!"); [523, 659, 784, 1047].forEach((h, i) => note(h, i * .11, .3, .15)); if (!calm) for (let i = 0; i < 90; i++) bits.push({ n: i, x: Math.random() * V.W, y: -Math.random() * V.H * .4, vx: 0, vy: V.H * .35, r: 4, a: Math.random() * TAU, life: 2.4, g: 0, c: ["#e5383b", "#ffd35c", "#1769d6", "#5df2b0", "#ff8fb1"][i % 5] }); };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      // A phone that can't keep up gets a slightly less sharp picture instead of a jerky one
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; V.size(el.clientWidth, el.clientHeight, dpr); } }
      if (mode === "count") { count -= dt; const n = Math.ceil(count / .7); if (n > 0 && n !== lastN) { lastN = n; say(String(n), "big"); note(440, 0, .18, .16, "sine"); } if (count <= 0) { mode = "run"; say("Go!", "big"); note(880, 0, .4, .18, "sine"); } }
      else if (mode === "run") step(dt); else if (mode === "end") ended += dt;
      hand.k = Math.min(1, hand.k + dt / .22);
      for (const b of bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; b.a += dt * 6; } bits = bits.filter((b) => b.life > 0);
      for (const p of pops) { p.life -= dt; p.y -= dt * 34; } pops = pops.filter((p) => p.life > 0); splats = splats.filter((s) => s.till > T);
      paint(); if (mode === "end" && ended > 1.7) finish();
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; };
    const fresh = () => { askGoal(); m = game(day); balls = []; bits = []; pops = []; splats = []; T = 0; hand = { x: V.W / 2, k: 1 }; seen = ""; };
    const countIn = () => { veil.hidden = true; mode = "count"; count = 2.1; lastN = 0; el.focus({ preventScroll: true }); go(); };
    const start = () => { if (o.may && !o.may()) return; wake(); fresh(); countIn(); };
    const card = (html2) => { box.innerHTML = html2; veil.hidden = false; const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); veil.scrollTop = 0; };
    const on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const intro = () => { mode = "card"; fresh(); paint();
      card(`<img src="stan.svg" alt=""><h2>Snowball fight</h2><p>Tap the snowmen before they duck. 5 hits in a row double your points, 12 triple them.</p>
        <ul class="cast"><li><canvas data-k="man"></canvas><span>Snowman</span><b>10+</b></li><li><canvas data-k="tin"></canvas><span>Bucket: hit it twice</span><b>20+</b></li><li><canvas data-k="thrower"></canvas><span>Top hat: throws back</span><b>15+</b></li><li><canvas data-k="gold"></canvas><span>Gold: be quick</span><b>50+</b></li><li class="no"><canvas data-k="stan"></canvas><span>Not Stan!</span><b>−${STAN}</b></li></ul>
        <dl>${goalRow()}${best != null ? `<div><dt>Your best today</dt><dd>${nice(best)}</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>${matchMedia("(pointer: fine)").matches ? "<p>On a keyboard, use the arrow keys to aim and the space bar to throw.</p>" : ""}`);
      box.querySelectorAll("[data-k]").forEach((c) => badge(c, c.dataset.k)); on(".go", start); on(".bye", done); };
    const pause = () => { if (mode !== "run" && mode !== "count") return; mode = "pause"; halt(); card(`<img src="stan.svg" alt=""><h2>Paused</h2><p>The snowmen are frozen. Obviously.</p><div class="acts"><button class="go" type="button">Carry on</button><div class="two"><button class="re" type="button">Start again</button><button class="bye" type="button">Back to Fun</button></div></div>`); on(".go", () => { wake(); countIn(); }); on(".re", start); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); const n = m.score, st = starsFor(n, day, target()), old = best, isBest = n > (old || 0); if (isBest) best = n;
      // The page answers { title, beat: [words, score], note } for the top of the card, `later` = a promise of a newer one, `button` + `press` = saving, which answers the same with `saved`
      const after = (o.onFinish && o.onFinish({ score: n, hits: m.hits, men: m.men, streak: m.best, stans: m.stans, stars: st, best: isBest })) || {};
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"><span></span><b></b></p><div class="time">${nice(n)}<small>points</small></div><div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div><dl>${!isBest && old ? `<div><dt>Your best today</dt><dd>${nice(old)}</dd></div>` : ""}<div><dt>Snowmen hit</dt><dd>${m.hits} of ${m.men}</dd></div><div><dt>Longest streak</dt><dd>${m.best}</dd></div>${m.stans ? `<div><dt>Hits on Stan</dt><dd>${m.stans}</dd></div>` : ""}${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Play again">${o.again ? o.again("Play again") : "Play again"}</button>${after.button ? '<button class="sav" type="button"></button>' : ""}<div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const ttl = box.querySelector(".ttl"), beat = box.querySelector(".beat"), line = box.querySelector(".rank"), sav = box.querySelector(".sav"); let news = 0;
      const tell = (r) => { if (r.goal && box.querySelector("dl")) { const q = box.querySelector(".goal"); if (q) q.outerHTML = r.goal; else box.querySelector("dl").insertAdjacentHTML("beforeend", r.goal); } ttl.textContent = r.title || (st === 3 ? "Snowmen beaten!" : st === 2 ? "Good throwing!" : "The snowmen won!"); beat.firstChild.textContent = r.beat ? r.beat[0] : ""; beat.lastChild.textContent = r.beat && r.beat[1] ? r.beat[1] : ""; beat.hidden = !r.beat; line.textContent = r.note || ""; line.hidden = !r.note; };
      tell(after); if (after.later) after.later.then((r) => { if (r && !news) tell(r); });
      if (sav) { sav.textContent = after.button; sav.addEventListener("click", async () => { sav.disabled = true; const r = await after.press(); news = 1; tell(r); if (r.saved) sav.remove(); else sav.disabled = false; }); } on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults)); };

    // ----- Fingers and keys -----
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); aim = -1; const R = cv.getBoundingClientRect(); throwAt(e.clientX - R.left, e.clientY - R.top); });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)");      // the SOS or nickname box is on top
    // From the keyboard a snowball goes to one of the nine walls, or to a sledge passing it
    const keyThrow = () => { const p = V.spot(spot), here = m.list.find((x) => x.spot === spot && m.live(x)) || (spot < 6 && m.list.find((x) => x.spot < 0 && m.live(x) && Math.abs(V.at(x, m.T).x - p.x) < V.U * .17)); const q = here ? V.at(here, m.T) : p; throwAt(q.x, q.y - q.S * .7, here || undefined); };
    const key = (e) => { if (covered() || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), i = ["arrowleft", "arrowright", "arrowup", "arrowdown"].indexOf(k), playing = mode === "run" || mode === "count", onBtn = document.activeElement && document.activeElement.tagName === "BUTTON";
      if (playing && i >= 0) { e.preventDefault(); if (aim >= 0) { const c = spot % 3, r = Math.floor(spot / 3); spot = clamp(r + [0, 0, -1, 1][i], 0, 2) * 3 + clamp(c + [-1, 1, 0, 0][i], 0, 2); } aim = spot; }
      else if (playing && (k === " " || k === "enter") && !onBtn) { e.preventDefault(); aim = spot; if (!e.repeat) keyThrow(); }
      else if (e.repeat) return; else if (playing && /^[1-9]$/.test(k)) { aim = spot = +k - 1; keyThrow(); }
      else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (playing) pause(); else if (k === "escape" && mode === "card") done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), n = f.indexOf(document.activeElement); if (e.shiftKey ? n <= 0 : n === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause();
    const onSize = () => { V.size(el.clientWidth, el.clientHeight, dpr); if (!raf) paint(); };
    const shut = () => { live = null; halt(); removeEventListener("popstate", onPop); removeEventListener("keydown", key, true); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("game-on"); el.remove(); };
    // The phone's Back button and Android's swipe from the edge do nothing during play (only the pause button pauses), and close the game when a card is showing
    const onPop = () => { if (veil.hidden) { history.pushState({ snowball: 1 }, ""); } else { gone = true; done(); } }; let gone = false;
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); };
    const done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ snowball: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", key, true); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode !== "card" && mode !== "pause") el.focus({ preventScroll: true }); });
    live = shut; V.size(el.clientWidth, el.clientHeight, dpr); paintSnd(); intro();
    if (o.debug) o.debug({ get m() { return m; }, get mode() { return mode; }, get V() { return V; }, get dpr() { return dpr; }, get splats() { return splats; } });
  };
  const api = { play, par, poster, starsFor, LEN, _sim: { plan, game, top } };
  if (typeof window !== "undefined") { window.Snowball = api; if (window.StanGames) StanGames.add({ id: "snowball", name: "Snowball fight", emoji: "❄️", engine: () => api, thing: "score", unit: "points",
    desc: "Snowmen pop up from behind the snow walls. Hit as many as you can in 45 seconds, but never Stan.",
    about: "The same snowmen for everyone today, new ones tomorrow. Your best score counts.", picture: "Snowmen and Stan peeping over walls of snow", top: "highest scores", target: par, rule: "The highest score wins, not the most snowmen: some are worth more, and hitting Stan costs 30 points.",
    result: (r) => (r.score > 0 ? { v: r.score, x: r.hits } : null), sub: (x) => (x === 1 ? "1 snowman hit" : x + " snowmen hit") }); }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
