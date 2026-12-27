// Stan's Ski Jump. Everything is drawn and sounded here in code: nothing to download, so it works with no signal.
// SkiJump.play({ day, best, sound, onFinish, onSound, onSos, onResults, onClose }) opens it. SkiJump.par(day) is Stan's own distance, SkiJump.poster(canvas, day) a still picture.
// Everyone gets the same hill and the same gusts on the same day: they are worked out from the date alone. Distances are in metres with one decimal, and only a jump that is landed counts.
(() => {
  "use strict";
  // Changing the hill, the flying or the landing changes everyone's distances for that day: old and new app copies then differ until midnight.
  const DT = 1 / 120, G = 9.81, RAD = Math.PI / 180, TAU = Math.PI * 2, READY = .28, SAFE = .12, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const rng = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- The day's hill ----------
  // Metres: x along, y DOWN from the edge of the take-off table at 0,0. k = the hill's K-point, measured along the snow as in the real sport.
  const STEP = .25, hills = {};
  const hill = (day) => {
    if (hills[day]) return hills[day];
    const r = rng("stan-jump-" + day), k = 90 + 5 * Math.floor(r() * 11), X = k * .84, ys = [3], ss = [3], run = [[0, 0]], gusts = [];
    const slope = (x) => (x < X * .5 ? mix(9, 35, ease(x / (X * .5))) : x < X ? 35 : mix(35, 0, ease((x - X) / (X * .72)))) * RAD;
    for (let x = 0; x < X * 1.72 + 160; x += STEP) { const a = slope(x); ys.push(ys[ys.length - 1] + Math.tan(a) * STEP); ss.push(ss[ss.length - 1] + STEP / Math.cos(a)); }
    // The run-in, from the edge back up to the start bar: [x, y] every quarter of a metre along the snow
    const len = k * .5 + 14, lean = (l) => mix(10.5, 35, ease((l - 7) / 24)) * RAD;
    for (let l = STEP; l <= len; l += STEP) { const [x, y] = run[run.length - 1], a = lean(l); run.push([x - Math.cos(a) * STEP, y - Math.sin(a) * STEP]); }
    // Gusts: [starts, lasts, push]. A push above 0 tips Stan forward
    let t = .55 + r() * .35, side = r() < .5 ? -1 : 1; while (t < 8) { const d = .55 + r() * .5; gusts.push([t, d, side * (.55 + r() * .75)]); t += d + .12 + r() * .45; if (r() < .7) side = -side; }
    const at = (list, x) => { const q = clamp(x / STEP, 0, list.length - 1.001), i = Math.floor(q); return mix(list[i], list[i + 1], q - i); };
    const h = { day, k, X, len, lean, slope, gusts, y: (x) => at(ys, x), s: (x) => at(ss, x), xAt: (s) => { let a = 0, b = ss.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (ss[m] < s) a = m; else b = m; } return (a + (s - ss[a]) / (ss[b] - ss[a])) * STEP; },
      run: (l) => { const q = clamp(l / STEP, 0, run.length - 1.001), i = Math.floor(q), a = run[i], b = run[i + 1]; return [mix(a[0], b[0], q - i), mix(a[1], b[1], q - i)]; }, wind: (t) => { for (const [a, d, p] of gusts) if (t > a && t < a + d) return p * Math.sin((t - a) / d * Math.PI); return 0; } };
    return (hills[day] = h);
  };

  // ---------- The jump: fixed small steps, so it is the same on a slow and a fast phone ----------
  // on = "run" (down the run-in), "air", "snow" (landed) or "fall". l = metres still to go to the edge, b = balance (-1 falling back, 0 perfect, 1 falling forward)
  const jumper = (h) => { const [x, y] = h.run(h.len); return { on: "run", l: h.len, x, y, v: 2, vx: 0, vy: 0, t: 0, air: 0, b: 0, u: 0, q: 0, off: null, set: 0, setting: false, dist: 0, how: "", top: 0, sum: 0 }; };
  // The take-off is best right at the edge: off = seconds early (below 0) or late
  const spring = (s, off) => { const q = Math.exp(-((off / .14) ** 2)), a = 10.5 * RAD; s.q = q; s.off = off; s.vx += Math.sin(a) * 5 * q; s.vy -= Math.cos(a) * 5 * q; s.b += clamp(-off * 1.2, -.18, .18); };
  const step = (s, h, i, ev) => {      // i: { tap (this step), lean -1..1, land (this step) }
    s.t += DT;
    if (s.on === "run") {
      if (i.tap && s.off == null && s.l / s.v < .45) { s.off = -s.l / s.v; s.crouch = 1; if (ev) ev("tap"); }
      s.v += (G * Math.sin(h.lean(s.l)) * .97 - .0011 * s.v * s.v) * DT; s.l -= s.v * DT;
      if (s.l > 0) { [s.x, s.y] = h.run(s.l); return; }
      const a = 10.5 * RAD; s.on = "air"; s.x = -s.l * Math.cos(a); s.y = -s.l * Math.sin(a); s.vx = s.v * Math.cos(a); s.vy = s.v * Math.sin(a); if (ev) ev("edge"); if (s.off != null) { spring(s, s.off); if (ev) ev("off"); }
      return;
    }
    if (s.on === "air") {
      s.air += DT;
      if (i.tap && s.off == null && s.air < .22) { spring(s, s.air); if (ev) ev("off"); }
      if (i.land && !s.setting && s.air > .7) { s.setting = true; if (ev) ev("set"); }
      if (s.setting) s.set += DT;
      s.u += (clamp(i.lean, -1, 1) - s.u) * (1 - Math.exp(-8 * DT)); const w = h.wind(s.air), hold = s.setting ? .5 : 1;
      if (s.air > .3) s.b += (.55 * s.b + w * .66 + s.u * 1.1) * hold * DT; s.sum += Math.abs(s.b) * DT;
      if (Math.abs(s.b) >= 1 && !s.lost) { s.lost = true; if (ev) ev("lost"); }
      const v2 = s.vx * s.vx + s.vy * s.vy, v = Math.sqrt(v2), form = s.lost ? .1 : Math.max(.2, 1 - 1.15 * s.b * s.b) * ease(s.air / .5) * (s.setting ? mix(1, .45, ease(s.set / .3)) : 1), L = .005 * v * form, D = .003 * v * (1 + .9 * Math.abs(s.b) + (s.setting ? 1.2 : 0) + (s.lost ? 1.5 : 0));
      s.vx += (L * s.vy - D * s.vx) * DT; s.vy += (G - L * s.vx - D * s.vy) * DT; s.x += s.vx * DT; s.y += s.vy * DT; const gy = h.y(s.x); s.top = Math.max(s.top, gy - s.y);
      if (s.y >= gy) {
        s.y = gy; const a = h.slope(s.x); s.hit = s.vy * Math.cos(a) - s.vx * Math.sin(a); s.v = s.vx * Math.cos(a) + s.vy * Math.sin(a); s.dist = Math.floor(h.s(s.x) * 10) / 10;
        s.how = s.lost ? "lost" : !s.setting || s.set < SAFE ? (s.setting ? "late" : "none") : Math.abs(s.b) > .8 ? "tilt" : s.set < READY || Math.abs(s.b) > .45 ? "ok" : "good";
        s.on = s.how === "good" || s.how === "ok" ? "snow" : "fall"; s.since = 0; if (ev) ev("land");
      }
      return;
    }
    s.since += DT; const a = h.slope(s.x), flat = clamp((s.x - h.X * 1.15) / 20, 0, 1); s.b *= 1 - 3 * DT;
    s.v = Math.max(0, s.v + (G * Math.sin(a) - (s.on === "fall" ? 9 : 1 + flat * 11)) * DT); s.x += s.v * Math.cos(a) * DT; s.y = h.y(s.x);
  };
  // Seconds until he touches the snow if nothing changes
  const left = (s, h) => { let x = s.x, y = s.y, vy = s.vy, t = 0; while (t < 3 && y < h.y(x)) { t += .02; vy += (G - .005 * Math.hypot(s.vx, s.vy) * s.vx * .8) * .02; x += s.vx * .02; y += vy * .02; } return t; };
  // Stan's own jump: a good one, but not perfect. `early` = how soon he springs, `ready` = how long he gives himself to land
  const autopilot = (h, early = .075, ready = .5, skill = 1.6) => { const s = jumper(h); let n = 0; while ((s.on === "run" || s.on === "air") && n++ < 4000) step(s, h, { tap: s.on === "run" && s.l / s.v <= early, lean: -s.b * skill, land: s.on === "air" && s.air > 1 && left(s, h) < ready }); return s; };
  const pars = {}, par = (day) => pars[day] || (pars[day] = autopilot(hill(day)).dist);
  const starsFor = (d, day, p = par(day)) => { return d >= p ? 3 : d >= p * .8 ? 2 : 1; };
  const fmt = (d) => d.toFixed(1);

  // ---------- Pictures ----------
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  const FONT = "Nunito, system-ui, sans-serif", LANE = 4.4, MID = 1.9, BIG = 4;      // LANE = how deep the snow lane is drawn, BIG = Stan is drawn larger than life
  let ART = null;
  const art = () => {
    if (ART) return ART;
    const trees = [0, 1].map((v) => { const c = canvas(120, 200), g = c.getContext("2d"); g.fillStyle = "#33304a"; g.fillRect(55, 170, 10, 30);
      [[52, 178, 74], [43, 134, 66], [32, 94, 58], [21, 58, 48]].forEach(([w, y, h]) => { for (const [col, a, b] of [[v ? "#1d3f5e" : "#1a3754", -1, 1], [v ? "#28536f" : "#244a68", 0, 1]]) { g.fillStyle = col; g.beginPath(); g.moveTo(60, y - h); g.lineTo(60 + w * b, y); g.quadraticCurveTo(60, y + 9, 60 + w * a, y); g.fill(); }
        g.fillStyle = "#dfe9ff"; g.beginPath(); g.moveTo(60, y - h); g.lineTo(60 + w * .5, y - h * .5); g.lineTo(60 + w * .2, y - h * .56); g.lineTo(60, y - h * .42); g.lineTo(60 - w * .2, y - h * .56); g.lineTo(60 - w * .5, y - h * .5); g.fill(); }); return c; });
    const glow = canvas(256, 256), q = glow.getContext("2d"), l = q.createRadialGradient(128, 128, 0, 128, 128, 128); l.addColorStop(0, "rgba(255,250,225,1)"); l.addColorStop(.08, "rgba(255,246,210,.75)"); l.addColorStop(.3, "rgba(255,236,190,.2)"); l.addColorStop(1, "rgba(255,230,180,0)"); q.fillStyle = l; q.fillRect(0, 0, 256, 256);
    // Stan's head, the same one as stan.svg
    const head = canvas(420, 330), e = head.getContext("2d"); e.scale(4, 4); e.translate(-30, -12); const P = (d, f, s, w) => { const p = new Path2D(d); if (f) { e.fillStyle = f; e.fill(p); } if (s) { e.strokeStyle = s; e.lineWidth = w; e.lineCap = "round"; e.stroke(p); } };
    P("M54 44C54 25 76 18 92 26c10 5 14 16 14 24l8 8-8 4c1 7-2 15-10 19-9 5-26 5-35-3-7-7-7-22-7-34Z", "#f1c2a5"); P("M76 62c10 1 22-1 29-4 0 10-4 19-12 23-9 4-22 3-28-4 4-5 8-10 11-15Z", "#6b7280"); P("M88 67q8 3 14-1", null, "#0f172a", 2); P("M46 42C45 18 74 10 100 22c8 4 12 12 12 18Z", "#1e293b", "#38bdf8", 2.6);
    e.fillStyle = "#22c55e"; e.strokeStyle = "#0f172a"; e.lineWidth = 2.4; e.beginPath(); e.roundRect(83, 38, 29, 17, 6); e.fill(); e.stroke(); P("M52 44l31 1", null, "#0f172a", 3); e.fillStyle = "#0f172a"; e.beginPath(); e.roundRect(47, 28, 44, 12, 3); e.fill(); e.fillStyle = "#fff"; e.font = "900 10px " + FONT; e.textAlign = "center"; e.fillText("STAN", 69, 37.6);
    return (ART = { trees, glow, head });
  };
  // Stan from the side, in metres, his feet at 0,0. A pose: hip x, hip y, back, head, front arm, back arm, front foot, back foot (angles from straight up, forwards is above 0)
  const POSE = { crouch: [-.24, -.5, 80, 6, -98, -92, 0, 0], spring: [.24, -.88, 32, 4, -160, -150, 0, 0], fly: [.62, -.7, 60, 30, -128, -118, .02, -.02], tele: [0, -.7, 8, 0, 78, -78, .4, -.42], both: [-.2, -.62, 44, 8, 60, -70, .06, -.06], cheer: [0, -.9, 0, -8, 48, -50, .08, -.08], flail: [.1, -.7, 20, 10, 60, -140, .2, -.2] };
  const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const drawStan = (g, p, vee) => {
    const [hx, hy, back, look, a1, a2, f1, f2] = p, dir = (deg, len) => [Math.sin(deg * RAD) * len, -Math.cos(deg * RAD) * len], ank = -.14; g.lineCap = "round"; g.lineJoin = "round";
    const line = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    const leg = (f) => { const dx = hx - f, dy = hy - ank, d = Math.min(.93, Math.hypot(dx, dy)), up = Math.sqrt(Math.max(0, .47 * .47 - d * d / 4)), n = Math.hypot(dx, dy) || 1; return [[hx, hy], [f + dx / 2 - dy / n * up, ank + dy / 2 + dx / n * up], [f, ank]]; };
    const [sx, sy] = dir(back, .56), sh = [hx + sx, hy + sy], arm = (a) => { const [x, y] = dir(a, .3), [u, w] = dir(a + 14, .28); return [sh, [sh[0] + x, sh[1] + y], [sh[0] + x + u, sh[1] + y + w]]; };
    const ski = (f, turn, col) => { g.save(); g.translate(f, 0); g.rotate(turn); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = .125; g.beginPath(); g.moveTo(-.95, -.02); g.lineTo(1.05, -.02); g.quadraticCurveTo(1.25, -.03, 1.36, -.16); g.stroke(); g.strokeStyle = col; g.lineWidth = .085; g.stroke(); g.restore(); };
    ski(f2, -vee, "#c81e4a"); ski(f1, vee, "#ff3d68");
    const L2 = leg(f2), L1 = leg(f1), A2 = arm(a2), A1 = arm(a1), rim = "rgba(235,244,255,.85)";
    for (const [q, w] of [[L2, .24], [L1, .26], [A2, .19], [A1, .19], [[[hx, hy], sh], .4]]) line(q, w + .07, rim);
    line(A2, .17, "#0c5a70"); line(L2, .22, "#162033"); line(L1, .24, "#22304a");
    for (const f of [f2, f1]) { g.fillStyle = "#e8eef4"; g.beginPath(); g.roundRect(f - .13, -.24, .31, .23, .07); g.fill(); g.fillStyle = "#0e7490"; g.fillRect(f - .13, -.09, .31, .05); }
    line([[hx, hy], sh], .38, "#0e7490"); g.save(); g.translate((hx + sh[0]) / 2, (hy + sh[1]) / 2); g.rotate(back * RAD); g.fillStyle = "#5ee7ff"; g.scale(.01, .01); g.font = "900 30px " + FONT; g.textAlign = "center"; g.fillText("67", 0, 10); g.restore();
    line(A1, .165, "#1391b3"); for (const q of [A2, A1]) { g.fillStyle = "#0f172a"; g.beginPath(); g.arc(q[2][0], q[2][1], .11, 0, TAU); g.fill(); }
    const [nx, ny] = dir(back * .75, .12); g.save(); g.translate(sh[0] + nx, sh[1] + ny); g.rotate(look * RAD); g.drawImage(art().head, -.42, -.56, .945, .7425); g.restore();
  };

  // The view: metres to pixels, with Stan held at one spot of the screen
  const view = (cv) => {
    const g = cv.getContext("2d"); let W = 0, H = 0, sc = 9, dpr = 1, back = null, cx = 0, cy = 0;
    const size = (w, h, d, zoom) => {
      W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); sc = zoom || clamp(Math.min(W / 43, H / 62), 6.5, 17);
      // The evening sky and the mountains hardly move, so they are painted once
      const bw = W * 1.4, hor = H * .66; back = canvas(bw * d, H * d); const b = back.getContext("2d"), r = rng("evening"); b.scale(d, d);
      const sky = b.createLinearGradient(0, 0, 0, hor); sky.addColorStop(0, "#1b2558"); sky.addColorStop(.42, "#4a4f9c"); sky.addColorStop(.74, "#c07fa8"); sky.addColorStop(1, "#ffbf94"); b.fillStyle = sky; b.fillRect(0, 0, bw, H);
      for (let i = 0; i < 70; i++) { b.globalAlpha = .25 + r() * .65; b.fillStyle = "#fff"; b.beginPath(); b.arc(r() * bw, r() * H * .3, .5 + r() * .9, 0, TAU); b.fill(); } b.globalAlpha = 1;
      const range = (n, top, base, body, lit, snow) => { for (let i = 0; i <= n; i++) { const x = bw * (i + (r() - .5) * .5) / n, h = (base - top) * (.55 + r() * .45), w = h * (.8 + r() * .35), y = base - h, k = (r() - .5) * w * .2;
        b.fillStyle = body; b.beginPath(); b.moveTo(x - w, base); b.lineTo(x - w * .42, y + h * .5); b.lineTo(x - w * .3, y + h * .42); b.lineTo(x, y); b.lineTo(x + w * .36, y + h * .38); b.lineTo(x + w * .5, y + h * .45); b.lineTo(x + w, base); b.fill();
        b.fillStyle = lit; b.beginPath(); b.moveTo(x, y); b.lineTo(x + w * .36, y + h * .38); b.lineTo(x + w * .5, y + h * .45); b.lineTo(x + w, base); b.lineTo(x + k + w * .1, base); b.lineTo(x + k, y + h * .55); b.closePath(); b.fill();
        b.fillStyle = snow; b.beginPath(); b.moveTo(x, y); b.lineTo(x + w * .3, y + h * .32); b.lineTo(x + w * .15, y + h * .27); b.lineTo(x + w * .06, y + h * .42); b.lineTo(x - w * .05, y + h * .28); b.lineTo(x - w * .14, y + h * .36); b.lineTo(x - w * .22, y + h * .31); b.closePath(); b.fill(); } };
      const n = Math.max(3, Math.round(bw / 150)); range(n + 1, H * .3, hor, "#8a74b0", "#a987b8", "#ffdcd0"); range(n, H * .42, hor + H * .04, "#5a5a9e", "#7168a8", "#f3d3e2");
      const val = b.createLinearGradient(0, hor, 0, H); val.addColorStop(0, "#5f5fa2"); val.addColorStop(.2, "#474a88"); val.addColorStop(1, "#2c3568"); b.fillStyle = val; b.fillRect(0, hor, bw, H); for (let i = 0; i < 60; i++) { b.fillStyle = r() < .7 ? "#ffd98a" : "#ffb06b"; b.globalAlpha = .4 + r() * .6; b.fillRect(r() * bw, hor + 6 + r() * r() * H * .16, 1.8, 1.8); } b.globalAlpha = 1;
    };
    const X = (x) => (x - cx) * sc, Y = (y) => (y - cy) * sc;
    const flag = (h, d, col, ink, text, high = 5.2) => { const x = h.xAt(d), sx = X(x), sy = Y(h.y(x)), up = high * sc; if (sx < -90 || sx > W + 90) return; g.fillStyle = "#e8eef4"; g.fillRect(sx - 1.2, sy - up, 2.4, up + 3); g.font = "900 13px " + FONT; const w = g.measureText(text).width + 14; g.fillStyle = col; g.beginPath(); g.roundRect(sx, sy - up, w, 21, [0, 7, 7, 0]); g.fill(); g.fillStyle = ink; g.textAlign = "left"; g.fillText(text, sx + 6, sy - up + 15); };
    // w: { s jumper, h hill, target, best, bits, t clock, calm, pose, turn, vee, cue 0..1, mark, look [x, y] where Stan stands on the screen, streaks, gauge, lights }
    const draw = (w) => {
      const { s, h } = w, A = art(); cx = s.x - W * w.look[0] / sc; cy = s.y + MID - H * w.look[1] / sc + w.drop;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; const go = w.calm ? 0 : clamp((s.x + 70) / 330, 0, 1); g.drawImage(back, -W * .4 * go, 0, W * 1.4, H);
      const x0 = cx - 2, x1 = cx + W / sc + 2, dx = Math.max(.5, 7 / sc), earth = (x) => (x < 0 ? 5 + x * .42 * ease(-x / 40) : h.y(x)), path = (from, to, f) => { let first = true; for (let x = from; ; x += dx) { x = Math.min(x, to); const y = Y(f(x)); if (first) g.moveTo(X(x), y); else g.lineTo(X(x), y); first = false; if (x >= to) break; } };
      // Floodlights, the judges' tower and the trees stand behind the hill
      const near = (x, m) => x > x0 - m && x < x1 + m;
      const lamp = (x, high) => { if (!near(x, 22)) return; const sx = X(x), sy = Y(earth(x)), up = high * sc; g.strokeStyle = "#232a52"; g.lineWidth = .5 * sc; g.beginPath(); g.moveTo(sx, sy + 4); g.lineTo(sx, sy - up); g.stroke(); g.fillStyle = "#232a52"; g.fillRect(sx - 1.9 * sc, sy - up - 1.7 * sc, 3.8 * sc, 2 * sc); g.fillStyle = "#fffbe6"; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) g.fillRect(sx + (-1.55 + i * 1.1) * sc, sy - up + (-1.4 + j * .8) * sc, .85 * sc, .6 * sc); g.globalAlpha = .8; const q = 17 * sc; g.drawImage(A.glow, sx - q, sy - up - q - .5 * sc, q * 2, q * 2); g.globalAlpha = 1; };
      for (let i = Math.floor(x0 / 2.6) - 2; i * 2.6 < x1 + 4; i++) { const q = ((i * 7919) % 97 + 97) % 97 / 97, u = ((i * 104729) % 89 + 89) % 89 / 89, x = i * 2.6 + q * 1.8, flat = clamp((x - h.X * 1.25) / 30, 0, 1); if (u < flat * .75) continue; const hh = (8 + q * 6.5) * sc, sy = Y(earth(x)) + 1.6 * sc; g.drawImage(A.trees[i & 1], X(x) - hh * .3, sy - hh, hh * .6, hh); }
      for (const x of [-38, 14, h.X * .55, h.X * 1.02, h.X * 1.5]) lamp(x, 19);
      const tw = h.X * .72; if (near(tw, 12)) { const sx = X(tw), sy = Y(h.y(tw)); g.fillStyle = "#3b2f4a"; g.fillRect(sx - 3 * sc, sy - 12 * sc, 6 * sc, 14 * sc); for (let i = 0; i < 4; i++) { const yy = sy - (11 - i * 2.6) * sc; g.fillStyle = "#574464"; g.fillRect(sx - 4 * sc, yy - .3 * sc, 8 * sc, 2.1 * sc); g.fillStyle = "#ffdf9b"; for (let j = 0; j < 3; j++) g.fillRect(sx + (-3.4 + j * 2.4) * sc, yy + .1 * sc, 1.9 * sc, 1.3 * sc); } g.fillStyle = "#f3f6ff"; g.beginPath(); g.moveTo(sx - 5 * sc, sy - 11.2 * sc); g.lineTo(sx, sy - 14 * sc); g.lineTo(sx + 5 * sc, sy - 11.2 * sc); g.fill(); }
      const CO = ["#ff5a4f", "#ffd35c", "#5ee7ff", "#ff8fb1", "#5df2b0", "#b9a2ff"], wild = w.cheer ? 1 : .25; for (let i = Math.max(0, Math.floor((x0 - h.X * .8) / 1.15)); i < 90 && h.X * .8 + i * 1.15 < x1; i++) { const x = h.X * .8 + i * 1.15, u = ((i * 7919) % 31) / 31, hop = w.calm ? 0 : Math.max(0, Math.sin(w.t * 9 + i * 2.3)) * wild, sx = X(x), sy = Y(h.y(x) - hop * .9 - u * .5); g.fillStyle = CO[(i * 5) % 6]; g.beginPath(); g.roundRect(sx - .55 * sc, sy - 2.2 * sc, 1.1 * sc, 2.6 * sc, .4 * sc); g.fill(); g.fillStyle = "#f1c2a5"; g.beginPath(); g.arc(sx, sy - 2.7 * sc, .5 * sc, 0, TAU); g.fill(); g.fillStyle = CO[(i * 5 + 3) % 6]; g.beginPath(); g.arc(sx, sy - 2.85 * sc, .52 * sc, Math.PI, 0); g.fill(); }
      // The snow, with a lane that has lines every ten metres
      const sn = g.createLinearGradient(0, Y(s.x > 0 ? h.y(s.x) : 5) - 8 * sc, 0, H + 10); sn.addColorStop(0, "#f4f7ff"); sn.addColorStop(.45, "#cfdcfb"); sn.addColorStop(1, "#8fa3dd"); g.fillStyle = sn; g.beginPath(); path(x0, x1, earth); g.lineTo(X(x1), H + 10); g.lineTo(X(x0), H + 10); g.fill();
      if (x1 > 0) {
        const a = Math.max(0, x0); g.fillStyle = "#ffffff"; g.beginPath(); path(a, x1, h.y); g.lineTo(X(x1), Y(h.y(x1) + LANE)); for (let x = x1; ; x -= dx) { x = Math.max(x, a); g.lineTo(X(x), Y(h.y(x) + LANE)); if (x <= a) break; } g.fill();
        g.fillStyle = "rgba(96,130,214,.13)"; for (let d = 5; d < h.k * 1.9; d += 10) { const p = h.xAt(d), q = h.xAt(d + 5); if (q < x0 || p > x1) continue; g.beginPath(); g.moveTo(X(p), Y(h.y(p))); g.lineTo(X(q), Y(h.y(q))); g.lineTo(X(q) - sc, Y(h.y(q) + LANE)); g.lineTo(X(p) - sc, Y(h.y(p) + LANE)); g.fill(); }
        g.textAlign = "center"; for (let d = 20; d < h.k * 1.7; d += 10) { const p = h.xAt(d); if (!near(p, 5)) continue; const kk = d === h.k, y = h.y(p); g.strokeStyle = "rgba(38,72,170,.6)"; g.lineWidth = Math.max(1.5, .16 * sc); g.beginPath(); g.moveTo(X(p), Y(y)); g.lineTo(X(p) - sc, Y(y + LANE)); g.stroke(); if (!kk) { g.fillStyle = "#26408f"; g.font = `900 ${Math.max(13, 1.7 * sc)}px ${FONT}`; g.fillText(d, X(p) - 1.4 * sc, Y(y + LANE) + 1.9 * sc); } }
        const p = h.xAt(h.k); if (near(p, 5)) { const y = h.y(p); g.strokeStyle = "#e11d48"; g.lineWidth = .5 * sc; g.beginPath(); g.moveTo(X(p), Y(y)); g.lineTo(X(p) - sc, Y(y + LANE)); g.stroke(); g.fillStyle = "#be123c"; g.font = `900 ${Math.max(14, 1.9 * sc)}px ${FONT}`; g.fillText("K" + h.k, X(p) - 1.4 * sc, Y(y + LANE) + 2 * sc); }
        g.strokeStyle = "rgba(38,72,170,.4)"; g.lineWidth = 1.5; g.beginPath(); path(a, x1, (x) => h.y(x) + LANE); g.stroke();
        if (w.target) flag(h, w.target, "#22c55e", "#052e16", "Stan"); if (w.top) flag(h, w.top.t, "#5ee7ff", "#06283d", w.top.nick.length > 14 ? w.top.nick.slice(0, 13) + "…" : w.top.nick, 10.6); if (w.best) flag(h, w.best, "#ffd35c", "#3b2600", "You", 7.9); if (w.mark) flag(h, w.mark, "#ffffff", "#0b2a45", fmt(w.mark) + " m");
      }
      // The run-in: a ramp on legs, with posts that light up one after the other before the edge
      if (x0 < 1) {
        const rise = (l) => h.run(l), top = Math.min(h.len, h.len); g.strokeStyle = "#30356b"; g.lineWidth = .7 * sc; for (let l = 12; l < top; l += 11) { const [x, y] = rise(l); if (near(x, 2)) { g.beginPath(); g.moveTo(X(x), Y(y + 2)); g.lineTo(X(x), Y(earth(x) + 1)); g.stroke(); } }
        const strip = (a, b, col) => { g.fillStyle = col; g.beginPath(); for (let l = 0; l <= top; l += 1.5) { const [x, y] = rise(l); g.lineTo(X(x), Y(y + a)); } const [ex, ey] = rise(top); g.lineTo(X(ex - 5), Y(ey + a)); g.lineTo(X(ex - 5), Y(ey + b)); for (let l = Math.floor(top / 1.5) * 1.5; l >= 0; l -= 1.5) { const [x, y] = rise(l); g.lineTo(X(x), Y(y + b)); } g.fill(); };
        strip(LANE - 1.2, LANE + .9, "#4b4f94"); strip(0, LANE - 1, "#ffffff"); strip(MID - .25, MID - .05, "rgba(96,130,214,.45)"); strip(MID + .3, MID + .5, "rgba(96,130,214,.45)");
        g.fillStyle = "#4b4f94"; g.beginPath(); g.moveTo(X(0), Y(LANE - 1)); g.lineTo(X(0), Y(6)); g.lineTo(X(-7), Y(6)); g.lineTo(X(-7), Y(LANE - 2)); g.fill();
        const spot = (l, col, wide) => { const [x, y] = rise(l), [u, v] = rise(l + wide); g.fillStyle = col; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x), Y(y + LANE - 1)); g.lineTo(X(u), Y(v + LANE - 1)); g.lineTo(X(u), Y(v)); g.fill(); };
        spot(0, "#e11d48", 1.6); w.lights.forEach(([l, on], i) => { const [x, y] = rise(l), sx = X(x), sy = Y(y); g.fillStyle = "#30356b"; g.fillRect(sx - 1.2, sy - 3.4 * sc, 2.4, 3.6 * sc); const col = i === 3 ? "#22c55e" : "#ffb81c"; if (on) { g.globalAlpha = .9; g.drawImage(A.glow, sx - 4 * sc, sy - 7.6 * sc, 8 * sc, 8 * sc); g.globalAlpha = 1; } g.fillStyle = on ? col : "#4b4f94"; g.beginPath(); g.arc(sx, sy - 3.6 * sc, (i === 3 ? 1 : .75) * sc, 0, TAU); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.stroke(); });
        const [bx, by] = rise(h.len); if (near(bx, 4)) { g.fillStyle = "#ffb81c"; g.fillRect(X(bx - 1.6), Y(by - .2), 1.1 * sc, .8 * sc); }
      }
      // His shadow, and a line down to the snow that turns green when it is time to land
      if (s.x > 0) { const gy = h.y(s.x) + MID, a = h.slope(s.x), up = Math.max(0, h.y(s.x) - s.y); g.save(); g.translate(X(s.x), Y(gy)); g.rotate(a); g.fillStyle = `rgba(30,45,110,${.42 - Math.min(.22, up * .02)})`; g.beginPath(); g.ellipse(0, .3 * sc, 3.4 * sc, .75 * sc, 0, 0, TAU); g.fill(); if (w.cue) { g.strokeStyle = "#16a34a"; g.lineWidth = 4; g.beginPath(); g.ellipse(0, .3 * sc, 4.4 * sc, 1.25 * sc, 0, 0, TAU); g.stroke(); } g.restore();
        if (s.on === "air" && up > .6) { g.setLineDash([5, 5]); g.strokeStyle = w.cue ? "#16a34a" : "rgba(30,45,110,.5)"; g.lineWidth = w.cue ? 4 : 2; g.beginPath(); g.moveTo(X(s.x), Y(s.y + MID)); g.lineTo(X(s.x), Y(gy)); g.stroke(); g.setLineDash([]); } }
      const [px, py] = [X(s.x), Y(s.y + MID)];
      // Fir tops close to the camera, which rush past at the bottom
      if (w.front) for (let i = Math.floor(cx * 1.7 * sc / 74) - 1, e = i + W / 74 + 4; i < e; i++) { const u = ((i * 7919) % 97 + 97) % 97 / 97, hh = Math.min(150, H * .2) * (1 + u * .6), sx = i * 74 + u * 40 - cx * 1.7 * sc; g.drawImage(A.trees[i & 1], sx, H - hh * (.5 + u * .12), hh * .6, hh); }
      if (w.streaks) { g.lineCap = "round"; for (const q of w.streaks) { g.strokeStyle = `rgba(255,255,255,${.75 * Math.min(1, q.life * 4)})`; g.lineWidth = 2.5; g.beginPath(); g.moveTo(px + q.x, py + q.y); g.lineTo(px + q.x - q.d * q.n, py + q.y); g.stroke(); } }
      g.save(); g.translate(px, py); g.scale(sc * BIG, sc * BIG); if (w.spin) { g.translate(0, -.7); g.rotate(w.spin); g.translate(0, .7); } g.rotate(w.turn); drawStan(g, w.pose, w.vee); g.restore();
      for (const b of w.bits) { g.globalAlpha = clamp(b.life * 2.2, 0, 1); g.fillStyle = b.c || "#ffffff"; const sx = X(b.x), sy = Y(b.y); if (b.c) g.fillRect(sx, sy, b.r * sc, b.r * sc * 1.6); else { g.beginPath(); g.arc(sx, sy, b.r * sc, 0, TAU); g.fill(); } } g.globalAlpha = 1;
      if (w.gauge != null) {      // the balance bar, always in the same place above him
        const bw = Math.min(210, W * .52), x = clamp(px, bw / 2 + 34, W - bw / 2 - 34), y = clamp(py - 9.6 * sc, 84, H * .42); g.fillStyle = "rgba(9,20,48,.88)"; g.beginPath(); g.roundRect(x - bw / 2 - 6, y - 14, bw + 12, 28, 14); g.fill();
        const seg = (a, b, c) => { g.fillStyle = c; g.fillRect(x + a * bw / 2, y - 6, (b - a) * bw / 2, 12); }; seg(-1, -.8, "#ff5a4f"); seg(-.8, -.45, "#ffb81c"); seg(-.45, .45, "#22c55e"); seg(.45, .8, "#ffb81c"); seg(.8, 1, "#ff5a4f");
        const kx = x + clamp(w.gauge, -1, 1) * bw / 2; g.fillStyle = "#fff"; g.strokeStyle = "#0b1430"; g.lineWidth = 3; g.beginPath(); g.arc(kx, y, 12, 0, TAU); g.fill(); g.stroke();
        if (Math.abs(w.wind) > .12) { const d = Math.sign(w.wind), ox = x - d * (bw / 2 + 20); g.strokeStyle = "#fff"; g.lineWidth = 4; g.lineJoin = g.lineCap = "round"; g.globalAlpha = clamp(Math.abs(w.wind) * 1.6, .35, 1); for (const i of [-1, 0]) { g.beginPath(); g.moveTo(ox + d * (i * 8 - 3), y - 8); g.lineTo(ox + d * (i * 8 + 4), y); g.lineTo(ox + d * (i * 8 - 3), y + 8); g.stroke(); } g.globalAlpha = 1; }
      }
    };
    return { size, draw, get sc() { return sc; }, get W() { return W; }, get H() { return H; } };
  };
  const poster = (cv, day) => {      // a still of Stan in the air above today's hill
    const h = hill(day), s = jumper(h), v = view(cv); while (s.on === "run" || s.air < 1.35) step(s, h, { tap: s.l / s.v <= .045, lean: -s.b * 1.6 });
    const R = cv.getBoundingClientRect(), W = R.width || 360, H = R.height || 200; v.size(W, H, Math.min(2, devicePixelRatio || 1), clamp(Math.min(W / 46, H / 25), 6, 13));
    v.draw({ s, h, target: par(day), bits: [], t: 0, calm: false, pose: POSE.fly, turn: -.02, vee: .07, look: [.36, .56], drop: 0, lights: [], wind: 0 });
  };

  // ---------- The game ----------
  const CSS = `
  .jp { position: fixed; inset: 0; z-index: 95; overflow: hidden; background: #1b2558; color: #0b2a45; font-family: "Nunito", system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overscroll-behavior: contain; }
  .jp canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
  .jp button { font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; touch-action: manipulation; } .jp button:active { transform: scale(.97); }
  .jp :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; } .jp:focus { outline: none; }
  .jp .top { position: absolute; z-index: 4; left: 10px; right: 10px; top: calc(10px + env(safe-area-inset-top, 0px)); max-width: 560px; margin: 0 auto; display: grid; grid-template-columns: 104px 1fr 104px; gap: 6px; align-items: start; pointer-events: none; }
  .jp .top > div { display: flex; gap: 8px; } .jp .top > div:last-child { justify-content: flex-end; }
  .jp .top button { pointer-events: auto; width: 48px; height: 48px; border-radius: 16px; background: rgba(9,20,48,.88); color: #fff; padding: 0; display: grid; place-items: center; } .jp .top .sos { background: #d92d20; font-size: .86rem; } .jp .top svg { width: 24px; height: 24px; }
  .jp .top .clock { display: block; text-align: center; background: rgba(9,20,48,.88); color: #fff; border-radius: 16px; padding: 5px 4px 6px; min-width: 0; }
  .jp .clock b { display: block; font-size: 1.45rem; line-height: 1.05; font-weight: 900; font-variant-numeric: tabular-nums; white-space: nowrap; } .jp .clock span { font-size: .82rem; font-weight: 800; white-space: nowrap; }
  .jp .shout { position: absolute; z-index: 2; left: 8px; right: 8px; top: 70%; text-align: center; font-weight: 900; font-size: 1.7rem; line-height: 1.1; pointer-events: none; opacity: 0; color: #0b2a45; text-shadow: 0 0 8px #fff, 0 0 3px #fff, 0 2px 0 #fff; }
  .jp .shout.on { animation: jpUp 1s ease-out; } .jp .shout.bad { color: #b42318; } .jp .shout.big { font-size: 3.6rem; }
  @keyframes jpUp { 0% { opacity: 0; transform: translateY(14px) scale(.8); } 14% { opacity: 1; transform: none; } 70% { opacity: 1; } 100% { opacity: 0; transform: translateY(-20px); } }
  .jp .hint { position: absolute; z-index: 1; left: 50%; transform: translateX(-50%); bottom: calc(26px + env(safe-area-inset-bottom, 0px)); background: rgba(9,20,48,.88); color: #fff; border-radius: 999px; padding: 12px 20px; text-align: center; font-weight: 900; white-space: nowrap; pointer-events: none; } .jp .hint.now { background: #15803d; font-size: 1.25rem; } .jp .hint:empty { display: none; }
  .jp .veil { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; overflow-y: auto; padding: calc(84px + env(safe-area-inset-top, 0px)) 16px 20px; background: rgba(12,18,54,.45); touch-action: pan-y; } .jp .veil[hidden] { display: none; }
  .jp .box { width: 100%; max-width: 372px; background: #fff; border-radius: 28px; padding: 18px; text-align: center; box-shadow: 0 18px 44px rgba(0,10,48,.45); }
  .jp .box img { width: 84px; height: 84px; border-radius: 24px; border: 3px solid #0878bd; display: block; margin: -40px auto 8px; background: #0b2239; }
  .jp h2 { margin: 0; font-size: 1.75rem; line-height: 1.08; font-weight: 900; letter-spacing: -.02em; color: #0b2a45; } .jp .box p { margin: 8px 0 0; font-weight: 700; line-height: 1.35; color: #33536b; }
  .jp ol { margin: 12px 0 0; padding: 0; list-style: none; display: grid; gap: 6px; text-align: left; counter-reset: n; } .jp li { counter-increment: n; display: grid; grid-template-columns: 30px 1fr; gap: 10px; align-items: center; font-weight: 700; line-height: 1.25; color: #33536b; } .jp li::before { content: counter(n); display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: #0878bd; color: #fff; font-weight: 900; } .jp li b { color: #0b2a45; }
  .jp .box .beat { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 6px; font-size: 1.15rem; font-weight: 900; color: #0868a3; overflow-wrap: anywhere; } .jp .beat b { font-variant-numeric: tabular-nums; white-space: nowrap; } .jp .box [hidden] { display: none; }
  .jp .dist { font-size: 3.4rem; font-weight: 900; line-height: 1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; margin-top: 10px; } .jp .dist small { font-size: 1.2rem; letter-spacing: 0; margin-left: 4px; }
  .jp .stars { display: flex; justify-content: center; gap: 6px; margin-top: 8px; } .jp .stars svg { width: 40px; height: 40px; fill: #d7e4ee; } .jp .stars .on { fill: #ffb81c; }
  .jp dl { margin: 12px 0 0; display: grid; gap: 6px; } .jp dl div { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 12px; background: #eaf4fb; font-weight: 800; text-align: left; } .jp dd { margin: 0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .jp .acts { display: grid; gap: 8px; margin-top: 14px; } .jp .acts button { min-height: 54px; border-radius: 18px; background: #e3eff8; color: #0b2a45; } .jp .acts .go { background: #0878bd; color: #fff; font-size: 1.12rem; } .jp .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  @media (max-width: 350px) { .jp .clock span { font-size: .7rem; } .jp .clock b { font-size: 1.2rem; } .jp dl div { font-size: .92rem; } }
  @media (max-height: 640px) { .jp .box img { display: none; } .jp .box { padding: 14px; } }
  @media (prefers-reduced-motion: reduce) { .jp .shout.on { animation-timing-function: steps(1); } }`;
  const IC = { pause: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5q3 3.5 0 7M18.6 5.5q5.4 6.500 0 13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16.500 9l5.500 6M22 9l-5.500 6" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>', star: '<path d="M12 1.800l3.100 6.700 7.300.8-5.400 5 1.500 7.200L12 17.900l-6.500 3.600L7 14.300l-5.400-5 7.300-.8z"/>' };
  const POSTS = [.75, .5, .25, 0];      // seconds before the edge at which the posts light up: three beeps, then jump
  const WHY = { lost: "Stan tipped over in the air. Keep the white ball in the green.", tilt: "Stan was leaning too far to land. Get the ball back to green first.", none: "Stan wasn't ready to land. Let go just before he touches the snow.", late: "So close! Let go a moment sooner to land it." };
  let live = null;

  const play = (o) => {
    if (live) live(); const day = o.day, h = hill(day), calm = matchMedia("(prefers-reduced-motion: reduce)").matches, target = () => (goal ? goal.t : par(day)); let best = o.best && o.best.t ? o.best.t : null, first = best == null, lead = null;      // best = today's longest so far, in metres
    if (!document.getElementById("jpCss")) { const s = document.createElement("style"); s.id = "jpCss"; s.textContent = CSS; document.head.append(s); }
    let goal = null; const askGoal = () => { goal = o.goal ? o.goal() : null; }, goalRow = () => (goal ? goal.row : "");      // the score to beat, asked again before every go
    const el = document.createElement("div"), was = document.activeElement; el.className = "jp game-full"; el.tabIndex = -1; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Stan's Ski Jump");
    el.innerHTML = `<canvas aria-label="A ski jump on a floodlit evening"></canvas>
      <div class="top"><div><button class="sos" type="button" aria-label="Emergency">SOS</button><button class="pau" type="button" aria-label="Pause">${IC.pause}</button></div><div class="clock"><b></b><span></span></div><div><button class="snd" type="button"></button></div></div>
      <div class="shout" aria-live="off"></div><div class="hint"></div><div class="veil"><div class="box"></div></div>`;
    document.body.append(el); const html = document.documentElement, oldOver = html.style.overflow; html.style.overflow = "hidden"; html.classList.add("game-on");
    const $ = (q) => el.querySelector(q), cv = $("canvas"), V = view(cv), clock = $(".clock b"), sub = $(".clock span"), flash = $(".shout"), hint = $(".hint"), veil = $(".veil"), box = $(".box");
    // The last run-in from every post, worked out once: metres to go when `POSTS` seconds are left
    const marks = (() => { const s = jumper(h), seen = []; while (s.on === "run") { seen.push(s.l); step(s, h, { lean: 0 }); } return POSTS.map((t) => (t ? seen[seen.length - 1 - Math.round(t / DT)] : 0)); })();
    let s, mode = "card", raf = 0, last = 0, acc = 0, bits = [], streaks = [], count = 0, lastN = 0, ended = 0, pid = null, mouse = false, from = 0, at = 0, keys = { l: 0, r: 0 }, tap = false, land = false, lit = 0, slow = 0, dpr = Math.min(2, devicePixelRatio || 1), T = 0, pose = POSE.crouch, turn = 0, spin = 0, look = [.28, .48], drop = 0, sent = "", told = "", soon = 9;

    // ----- Sound -----
    let ac = null, out, noise, hiss, hissG, hissF, sound = o.sound !== false;
    const ready = () => sound && ac && ac.state === "running";
    const wake = () => { if (!sound) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!ac) { ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; hiss = ac.createBufferSource(); hiss.buffer = noise; hiss.loop = true; hissF = ac.createBiquadFilter(); hissF.type = "bandpass"; hissF.Q.value = .7; hissG = ac.createGain(); hissG.gain.value = 0; hiss.connect(hissF); hissF.connect(hissG); hissG.connect(out); hiss.start(); } if (ac.state !== "running") ac.resume().catch(() => {}); };
    const note = (hz, when = 0, len = .16, vol = .16, type = "triangle", to) => { if (!ready()) return; const q = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + when; q.type = type; q.frequency.setValueAtTime(hz, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len); q.connect(v); v.connect(out); q.start(t); q.stop(t + len + .02); };
    const puff = (hz, len, vol, type = "lowpass", swell = 0) => { if (!ready()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime; n.buffer = noise; n.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = .8; v.gain.setValueAtTime(swell ? .001 : vol, t); if (swell) v.gain.exponentialRampToValueAtTime(vol, t + swell); v.gain.exponentialRampToValueAtTime(.0008, t + swell + len); n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random()); n.stop(t + swell + len); };
    const wind = () => { if (!ac) return; const on = ready() && mode === "run", t = ac.currentTime, w = s.on === "air" ? Math.abs(h.wind(s.air)) : 0, speed = s.on === "air" ? 28 : s.v; hissG.gain.setTargetAtTime(on ? clamp(speed / 30, 0, 1) * .07 + w * .09 : 0, t, .06); hissF.frequency.setTargetAtTime((s.on === "air" ? 500 : 900) + speed * 26 + w * 700, t, .07); };
    const paintSnd = () => { $(".snd").innerHTML = sound ? IC.on : IC.off; $(".snd").setAttribute("aria-label", sound ? "Sound is on. Tap to mute." : "Sound is off. Tap to turn it on."); };
    const buzz = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (_) {} };

    // ----- What happens on the way down -----
    const say = (text, cls = "") => { flash.textContent = text; flash.className = "shout " + cls; void flash.offsetWidth; flash.classList.add("on"); };
    const guide = (text, now) => { const k = text + (now ? "!" : ""); if (k === told) return; told = k; hint.textContent = text; hint.classList.toggle("now", !!now); };
    const spray = (n, up, spread) => { for (let i = 0; i < n && bits.length < 240; i++) bits.push({ x: s.x + (Math.random() - .5) * 2, y: s.y + MID, vx: (s.vx || s.v) * .45 + (Math.random() - .5) * spread, vy: -Math.random() * up, r: .12 + Math.random() * .38, life: .3 + Math.random() * .5 }); };
    const event = (what) => {
      if (what === "off") { const e = Math.abs(s.off); say(e < .04 ? "Perfect take-off!" : e < .11 ? "Good take-off" : s.off < 0 ? "Too early" : "Too late", e < .11 ? "" : "bad"); puff(1400, .45, .3, "bandpass"); note(330, 0, .3, .14, "sine", 330 + s.q * 520); buzz(25); }
      if (what === "edge" && s.off == null) note(180, 0, .2, .1, "square", 110);
      if (what === "lost") { say("Whoa!", "bad"); note(520, 0, .7, .12, "sine", 130); buzz(50); }
      if (what === "land") {
        mode = "end"; ended = 0; guide(""); spray(s.on === "fall" ? 90 : 45, s.on === "fall" ? 11 : 7, 12); puff(s.on === "fall" ? 420 : 700, .5, .55);
        if (s.on === "snow") { say(fmt(s.dist) + " m!", "big"); puff(1100, 2.4, .16, "bandpass", .25); [523, 659, 784, 1047].forEach((hz, i) => note(hz, .1 + i * .11, .3, .13)); if (s.dist >= h.k * .8) for (let i = 0; i < 12; i++) { note(562, .3 + i * .13, .11, .045, "square"); note(845, .3 + i * .13, .11, .035, "square"); }
          buzz(30); if (!calm && s.dist >= target()) for (let i = 0; i < 90; i++) bits.push({ x: s.x + 6 + Math.random() * 40, y: s.y - 14 - Math.random() * 20, vx: 2, vy: 1, r: .3, life: 2.4, slow: 1, c: ["#ff5a4f", "#ffd35c", "#5ee7ff", "#5df2b0", "#ff8fb1"][i % 5] }); }
        else { say("Ouch!", "bad big"); note(300, 0, .5, .12, "triangle", 70); puff(700, 1.2, .1, "bandpass", .15); buzz([60, 40, 90]); }
      }
    };
    // Small slips of the thumb do almost nothing (the curve is flat in the middle), and an arrow key builds up instead of pushing at once
    let press = 0;
    const lean = () => { const k = keys.r - keys.l; press = k ? clamp((Math.sign(press) === k ? press : 0) + k * DT * 2.6, -1, 1) : 0; if (k) return press; if (pid == null && !mouse) return 0; const R = clamp(V.W * .3, 95, 150); if (at - from > R) from = at - R; if (from - at > R) from = at + R; const q = (at - from) / R; return Math.sign(q) * Math.max(0, Math.abs(q) - .06) ** 1.35 * 1.09; };      // the middle follows a thumb that slides further
    const paint = () => {
      const lights = marks.map((l, i) => [l, s.on === "run" ? s.l <= l && mode !== "card" : i < 3 || s.off != null]);
      V.draw({ s, h, target: !goal || goal.stan ? target() : 0, best, top: lead, bits, t: T, calm, pose, turn, spin, look, drop, vee: s.on === "air" ? .08 * ease(s.air / .5) : 0, cue: s.on === "air" && !s.setting && soon < .62, mark: s.on === "snow" ? s.dist : 0, front: true, cheer: s.on === "snow", streaks, lights, gauge: s.on === "air" && !s.lost ? s.b : null, wind: s.on === "air" ? h.wind(s.air) : 0 });
      const a = s.on === "run" ? Math.round(s.v * 3.6) + " km/h" : s.on === "air" ? fmt(Math.floor(h.s(s.x) * 10) / 10) + " m" : fmt(s.dist) + " m", b = (!goal || goal.stan ? "Stan: " : "To beat: ") + fmt(target()) + " m"; if (a + b !== sent) { sent = a + b; clock.textContent = a; sub.textContent = b; }
    };
    const animate = (dt) => {      // his body follows what he is doing
      const a = s.on === "run" ? h.lean(s.l) : s.on === "air" ? Math.atan2(s.vy, s.vx) : h.slope(s.x); let to = POSE.crouch, aim = a, quick = 9;
      if (s.on === "run") { if (s.off != null) { to = POSE.spring; quick = 16; } }
      else if (s.on === "air") { to = s.lost ? POSE.flail : s.setting ? blend(POSE.fly, POSE.tele, ease(s.set / READY)) : s.off != null && s.air < .22 ? POSE.spring : s.off == null && s.air < .3 ? POSE.crouch : POSE.fly; aim = a - (s.setting ? mix(.38, .04, ease(s.set / READY)) : .38 * ease(s.air / .45)) + s.b * .55; quick = s.setting ? 22 : 10; }
      else { to = s.on === "fall" ? POSE.flail : ended > .9 ? POSE.cheer : s.how === "good" ? POSE.tele : POSE.both; quick = s.on === "fall" ? 14 : 8; }
      const k = 1 - Math.exp(-quick * dt); pose = blend(pose, to, k); turn += (aim - turn) * (1 - Math.exp(-18 * dt));
      if (s.lost && s.on === "air") spin += dt * (calm ? 1 : 6) * Math.sign(s.b); if (s.on === "fall") { const v = s.v * dt * .16; if (ended < 1.5) spin += (calm ? .15 : 1) * v * (Math.sign(s.b) || 1); if (s.v > 2 && Math.random() < .7) spray(3, 6, 6); }
      if (s.on === "snow" && s.v > 4 && Math.random() < .6) spray(2, 3, 4);
      const air = s.on === "air", high = Math.max(0, h.y(Math.max(0, s.x)) - s.y), want = air ? [.36, .5] : s.on === "run" ? [.28, .48] : [.42, .55], q = 1 - Math.exp(-2.2 * dt); look = [look[0] + (want[0] - look[0]) * q, look[1] + (want[1] - look[1]) * q]; drop += ((air ? Math.min(6, high * .35) : 0) - drop) * q;
      const w = air && !s.lost ? h.wind(s.air) : 0; if (Math.abs(w) > .1 && Math.random() < dt * 40) streaks.push({ x: (Math.random() - .5) * V.W * .7 - Math.sign(w) * 60, y: -Math.random() * V.sc * 13 + 20, d: Math.sign(w), n: 26 + Math.abs(w) * 34, life: .4 }); for (const p of streaks) { p.life -= dt; p.x += p.d * 520 * dt; } streaks = streaks.filter((p) => p.life > 0);
      for (const b of bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += (b.slow ? 3 : 16) * dt; b.vx *= 1 - 1.2 * dt; } bits = bits.filter((b) => b.life > 0);
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); const real = (now - last) / 1000 || 0, dt = Math.min(real, .05); last = now; T += dt;
      // A phone that can't keep up gets a slightly less sharp picture instead of a jerky one
      if (mode === "run" && real < .2) { slow = slow * .97 + real * .03; if (slow > .023 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .016; V.size(el.clientWidth, el.clientHeight, dpr); } }
      if (mode === "count") { count -= dt; const n = Math.ceil(count / .6); if (n > 0 && n !== lastN) { lastN = n; say(n === 2 ? "Ready" : "Set", "big"); note(440, 0, .18, .14, "sine"); } if (count <= 0) { mode = "run"; if (s.on === "run" && s.t < .1) { say("Go!", "big"); note(880, 0, .35, .15, "sine"); } acc = 0; } }
      if (mode === "run" || mode === "end") {
        acc += dt; while (acc >= DT) { acc -= DT; const i = { tap, land, lean: mode === "run" ? lean() : 0 }; tap = land = false; step(s, h, i, event); if (mode === "end") ended += DT; }
        if (s.on === "run") while (lit < marks.length && s.l <= marks[lit]) { if (lit < 3) note([587, 659, 784][lit], 0, .12, .17, "square"); lit++; }
        if (s.on === "air") { soon = left(s, h); const go = !s.setting && soon < .62; if (first) guide(s.lost || s.setting ? "" : go ? (pid != null ? "Let go!" : "Tap to land!") : "Slide to keep the ball in the green", go); }
        else if (s.on === "run" && first) guide(s.off != null ? "" : s.l <= marks[2] ? "Tap now!" : "Tap when he reaches the red edge", s.l <= marks[2]);
      }
      animate(dt); wind(); paint();
      if (mode === "end" && ended > (s.on === "fall" ? 2 : 2.5)) finish();
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; wind(); };
    const fresh = () => { askGoal(); s = jumper(h); lead = o.others ? o.others()[0] : null; bits = []; streaks = []; T = 0; pose = POSE.crouch; turn = h.lean(s.l); spin = 0; look = [.28, .48]; drop = 0; lit = 0; soon = 9; pid = null; mouse = false; keys = { l: 0, r: 0 }; tap = land = false; sent = ""; told = ""; guide(""); };
    const begin = () => { wake(); veil.hidden = true; mode = "count"; count = 1.2; lastN = 0; el.focus({ preventScroll: true }); go(); }, anew = () => { fresh(); begin(); }, start = () => { if (o.may && !o.may()) return; anew(); };      // `may` = without logging in, one go only
    const card = (html2) => { box.innerHTML = html2; veil.hidden = false; veil.scrollTop = 0; const b = box.querySelector(".go"); if (b) b.focus({ preventScroll: true }); };
    const on = (q, f) => { const b = box.querySelector(q); if (b) b.addEventListener("click", f); };
    const windy = () => { const m = h.gusts.slice(0, 4).reduce((a, q) => a + Math.abs(q[2]), 0) / 4; return m < .85 ? "Breezy" : m < 1 ? "Gusty" : "Very gusty"; };
    const intro = () => { mode = "card"; fresh(); paint();
      card(`<img src="stan.svg" alt=""><h2>Today's ski jump</h2><ol><li><span><b>Tap</b> at the red edge to take off. Three beeps count you in.</span></li><li><span><b>Slide</b> your thumb to keep the ball in the green.</span></li><li><span><b>Let go</b> just before he touches the snow to land.</span></li></ol><p>On a computer: click, move the mouse, click. Or space, arrow keys, space.</p><dl><div><dt>Hill and wind</dt><dd>K${h.k}, ${windy().toLowerCase()}</dd></div>${goalRow()}${best ? `<div><dt>Your best today</dt><dd>${fmt(best)} m</dd></div>` : ""}</dl><div class="acts"><button class="go" type="button">Start</button><button class="bye" type="button">Back to Fun</button></div>`); on(".go", start); on(".bye", done); };
    // A jump can't be picked up halfway through the air, so after a break it starts again from the top
    const pause = () => { if (mode !== "run" && mode !== "count") return; mode = "pause"; halt(); fresh(); paint(); card(`<img src="stan.svg" alt=""><h2>Paused</h2><p>Stan is back at the top of the ramp, with a hot chocolate.</p><div class="acts"><button class="go" type="button">Jump</button><button class="bye" type="button">Back to Fun</button></div>`); on(".go", anew); on(".bye", done); };
    const finish = () => { mode = "card"; halt(); const fell = s.on === "fall", d = s.dist, st = fell ? 0 : starsFor(d, day, target()), old = best, isBest = !fell && (old == null || d > old); if (isBest) { best = d; first = false; }
      // The page answers { title, beat: [words, distance], note } for the top of the card, `later` = a promise of a newer one, `button` + `press` = saving, which answers the same with `saved`. A fall has no distance (t: null) and never counts
      const after = (o.onFinish && o.onFinish({ t: fell ? null : d, fell, stars: st, best: isBest })) || {}, ms = s.off == null ? "Missed" : Math.abs(s.off) < .04 ? "Perfect" : Math.abs(s.off).toFixed(2) + " s " + (s.off < 0 ? "early" : "late");
      card(`<h2 class="ttl" role="status"></h2><p class="beat" role="status"><span></span><b></b></p><div class="dist">${fmt(d)}<small>m</small></div>${fell ? `<p>${WHY[s.how]}</p>` : `<div class="stars" role="img" aria-label="${st} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= st ? "on" : ""}">${IC.star}</svg>`).join("")}</div>`}<dl>${old != null && !isBest ? `<div><dt>Your best today</dt><dd>${fmt(old)} m</dd></div>` : ""}<div><dt>Take-off</dt><dd>${ms}</dd></div><div><dt>Landing</dt><dd>${fell ? "Fell, doesn't count" : s.how === "good" ? "Telemark" : "Wobbly"}</dd></div>${goalRow()}</dl><p class="rank" role="status"></p><div class="acts"><button class="go" type="button" data-label="Jump again">${o.again ? o.again("Jump again") : "Jump again"}</button>${after.button ? '<button class="sav" type="button"></button>' : ""}<div class="two"><button class="res" type="button">Results</button><button class="bye" type="button">Back to Fun</button></div></div>`);
      const ttl = box.querySelector(".ttl"), beat = box.querySelector(".beat"), line = box.querySelector(".rank"), sav = box.querySelector(".sav"); let news = 0;
      const tell = (r) => { if (r.goal && box.querySelector("dl")) { const q = box.querySelector(".goal"); if (q) q.outerHTML = r.goal; else box.querySelector("dl").insertAdjacentHTML("beforeend", r.goal); } if (fell) r = { ...r, title: "", beat: r.title ? [r.title] : r.later ? r.beat : null };      // after a fall it says where the best jump still stands
        ttl.textContent = r.title || (fell ? "Ouch!" : st === 3 ? "What a jump!" : "Good jump!"); beat.firstChild.textContent = r.beat ? r.beat[0] : ""; beat.lastChild.textContent = r.beat && r.beat[1] ? r.beat[1] : ""; beat.hidden = !r.beat; line.textContent = r.note || ""; line.hidden = !r.note; };
      tell(after); if (after.later) after.later.then((r) => { if (r && !news) tell(r); });
      if (sav) { sav.textContent = after.button; sav.addEventListener("click", async () => { sav.disabled = true; const r = await after.press(); news = 1; tell(r); if (r.saved) sav.remove(); else sav.disabled = false; }); } on(".go", start); on(".bye", done); on(".res", () => leave(o.onResults)); };

    // ----- Fingers and keys -----
    // One press can do the whole jump: down = take off, slide = balance, up = land. Letting go high in the air does nothing, and then a tap lands him.
    const x = (e) => e.clientX - cv.getBoundingClientRect().left, close = () => s.on === "air" && s.air > .7 && left(s, h) < 1;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); if (pid != null || mode !== "run") return; from = at = x(e); if (s.on === "run" || s.off == null) tap = true; else if (close()) { land = true; return; } pid = e.pointerId; mouse = e.pointerType === "mouse";      // a mouse also steers after a click, with no button held
       try { cv.setPointerCapture(pid); } catch (_) {} });
    cv.addEventListener("pointermove", (e) => { if (e.pointerId === pid || (mouse && e.pointerType === "mouse")) at = x(e); });
    for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, (e) => { if (e.pointerId !== pid) return; pid = null; if (mode === "run" && close()) land = true; });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const covered = () => !!document.querySelector(".modal-backdrop.open, .confirm-overlay:not(.hidden)");      // the SOS or nickname box is on top
    const key = (e, down) => { if (covered()) return; const k = e.key.toLowerCase(), busy = mode === "run" || mode === "count" || mode === "end";
      if (k === "arrowleft" || k === "a") { keys.l = down; if (busy) e.preventDefault(); } else if (k === "arrowright" || k === "d") { keys.r = down; if (busy) e.preventDefault(); }
      else if ((k === " " || k === "enter" || k === "arrowup" || k === "arrowdown") && busy && !(e.target.closest && e.target.closest("button"))) { e.preventDefault(); if (down && !e.repeat && mode === "run") { if (s.on === "run" || s.off == null) tap = true; else if (close()) land = true; } }
      else if (!down || e.repeat) return; else if (k === "m") $(".snd").click(); else if (k === "escape" || k === "p") { if (mode === "run" || mode === "count") pause(); else if (k === "escape" && (mode === "card" || mode === "pause")) done(); }
      else if (k === "tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const kd = (e) => key(e, 1), ku = (e) => key(e, 0), onVis = () => { if (document.hidden) { pause(); if (ac) ac.suspend().catch(() => {}); } else wake(); }, onBlur = () => pause();
    const onSize = () => { V.size(el.clientWidth, el.clientHeight, dpr); if (!raf) paint(); };
    const shut = () => { live = null; halt(); removeEventListener("popstate", onPop); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("resize", onSize); removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onVis); if (ac) ac.close().catch(() => {}); ac = null; html.style.overflow = oldOver; html.classList.remove("game-on"); el.remove(); };
    // The phone's Back button and Android's swipe from the edge do nothing during play (only the pause button pauses), and close the game when a card is showing
    const onPop = () => { if (veil.hidden) { history.pushState({ jump: 1 }, ""); } else { gone = true; done(); } }; let gone = false;
    const leave = (then) => { shut(); if (gone) { if (then) then(); return; } addEventListener("popstate", () => { if (then) then(); }, { once: true }); history.back(); };
    const done = () => leave(() => { if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); });
    history.pushState({ jump: 1 }, ""); addEventListener("popstate", onPop); addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("resize", onSize); addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onVis);
    $(".pau").addEventListener("click", pause); $(".sos").addEventListener("click", () => { pause(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { sound = !sound; paintSnd(); if (sound) wake(); else if (ac) ac.suspend().catch(() => {}); if (o.onSound) o.onSound(sound); if (mode !== "card" && mode !== "pause") el.focus({ preventScroll: true }); });
    live = shut; fresh(); V.size(el.clientWidth, el.clientHeight, dpr); paintSnd(); intro();
    if (o.debug) o.debug({ get s() { return s; }, h, get mode() { return mode; }, left: () => left(s, h), get soon() { return soon; }, get dpr() { return dpr; }, frame, halt });
  };
  window.SkiJump = { play, par, poster, starsFor, fmt, _draw: { drawStan, POSE }, _sim: { hill, jumper, step, left, autopilot } };
})();

// Its card, saving and Results are in scores.js. A jump that ends in a fall counts as a go, but has no score.
if (window.StanGames) StanGames.add({
  id: "jump", name: "Ski jump", emoji: "🎿", engine: () => window.SkiJump, scale: 10, unit: "m", thing: "jump", top: "longest",
  desc: "Take off at the edge, keep your balance in the air and land it. The longest jump wins.",
  about: "A new hill every day, the same for everyone. Your longest landed jump counts.", picture: "Stan flying through the air above a ski jumping hill",
  rule: "The longest landed jump wins.", play: "Jump", again: "Jump again", goes: "Jumps today", first: "First one down!",
  target: (day) => SkiJump.par(day), result: (r) => (r.fell ? null : { v: Math.round(r.t * 10) })
});
