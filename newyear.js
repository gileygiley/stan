// Stan's New Year's Day celebration. Everything is drawn here in code: no pictures, sounds or fonts to download, so it works with no signal.
// TEMPORARY: Marcus asked for it to be taken out in the first build on or after 4 January 2027. What to delete is under "New Year's Day" in CLAUDE.md.
// NewYear.show({ nick, year, calm, onSos, onClose }) opens it, NewYear.close() shuts it. When it plays by itself is at the end of this file.
(() => {
  "use strict";
  const CSS = `
  .ny { position: fixed; inset: 0; z-index: 95; overflow: hidden; color: #f4fbff; font-family: "Nunito", system-ui, sans-serif; touch-action: manipulation; user-select: none; -webkit-user-select: none;
    background: radial-gradient(120% 46% at 50% 82%, #2a6f9c 0%, rgba(42,111,156,0) 100%), linear-gradient(180deg, #040b1c 0%, #0a2145 48%, #14507c 100%); opacity: 0; transition: opacity .45s; }
  .ny.on { opacity: 1; }
  .ny canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .ny .hills { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 46%; pointer-events: none; }
  .ny .top { position: absolute; z-index: 3; left: 12px; right: 12px; top: calc(10px + env(safe-area-inset-top, 0px)); display: flex; gap: 8px; max-width: 496px; margin: 0 auto; }
  .ny .top button { min-height: 48px; border-radius: 16px; border: 1px solid rgba(255,255,255,.28); background: rgba(9,30,54,.72); color: #f4fbff; font: 800 1rem/1 "Nunito", system-ui, sans-serif; padding: 0 14px; cursor: pointer; }
  .ny .top .sos { background: #d3291d; border-color: transparent; color: #fff; }
  .ny .top .gap { flex: 1; } .ny .top .snd { white-space: nowrap; }
  .ny .top .x { width: 48px; padding: 0; font-size: 1.25rem; }
  .ny .stage { position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; max-width: 520px; margin: 0 auto; padding: 0 16px calc(18px + env(safe-area-inset-bottom, 0px)); pointer-events: none; }
  .ny .stage > * { pointer-events: auto; }
  .ny .say2 { position: relative; background: #fff; color: #0b2a45; border-radius: 24px; padding: 16px 18px 14px; text-align: center; box-shadow: 0 14px 36px rgba(0,8,26,.45); cursor: pointer; width: 100%; border: 0; font: inherit; display: block;
    transform: scale(.4) translateY(60px); opacity: 0; transform-origin: 50% 100%; transition: transform .5s cubic-bezier(.2,1.5,.4,1), opacity .2s; }
  .ny .say2::after { content: ""; position: absolute; left: 50%; bottom: -15px; margin-left: -14px; border: 14px solid transparent; border-top: 17px solid #fff; border-bottom: 0; }
  .ny.talk .say2 { transform: none; opacity: 1; }
  .ny h2 { margin: 0; font-weight: 900; line-height: 1.08; letter-spacing: -.02em; font-size: 2rem; text-wrap: balance; }
  .ny h2 .who2 { color: #0868a3; display: block; white-space: nowrap; }
  .ny .msg { margin: 8px 0 0; font-weight: 700; font-size: 1.06rem; line-height: 1.32; min-height: 2.64em; display: grid; place-items: center; text-wrap: balance; }
  .ny .msg.in span { animation: nyIn .35s ease both; }
  .ny .dots { display: flex; justify-content: center; gap: 7px; margin-top: 8px; }
  .ny .dots i { width: 8px; height: 8px; border-radius: 50%; background: #b9cfdf; } .ny .dots i.on { background: #0878bd; }
  .ny .stan { display: block; width: min(58vw, 236px, 30vh); margin: 12px auto -8px; transform: translateY(170%); transition: transform .8s cubic-bezier(.2,1.35,.4,1); cursor: pointer; pointer-events: none; overflow: visible; }
  .ny.up .stan { transform: none; }
  .ny .stan .bob { animation: nyBob 2.4s ease-in-out infinite; transform-origin: 74px 140px; }
  .ny .stan .arm { animation: nyWave 1.1s ease-in-out infinite alternate; transform-origin: 114px 118px; }
  .ny .stan .fizz { animation: nyFizz .5s steps(2) infinite; transform-origin: 160px 22px; }
  .ny .btns { position: relative; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .ny .btns button { min-height: 54px; border-radius: 18px; border: 0; font: 900 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; white-space: nowrap; padding: 0 8px; }
  .ny .btns .more { background: #0b2a45; color: #fff; } .ny .btns .go { background: #5ee7ff; color: #04263a; }
  .ny .btns button:active { transform: scale(.97); }
  .ny:focus { outline: none; border-radius: 0; }
  .ny :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; }
  @keyframes nyIn { from { opacity: 0; transform: translateY(8px); } }
  @keyframes nyBob { 50% { transform: translateY(-4px) rotate(-1.5deg); } }
  @keyframes nyWave { from { transform: rotate(-9deg); } to { transform: rotate(13deg); } }
  @keyframes nyFizz { 50% { transform: rotate(24deg) scale(.82); } }
  /* Calm version: a still picture with every word on it */
  .ny.calm *, .ny.calm { animation: none !important; transition: none !important; }
  .ny.calm .btns { grid-template-columns: 1fr; }
  .ny .snd[hidden], .ny.calm .more, .ny.calm .snd, .ny.calm .dots { display: none; }
  @media (max-width: 350px) { .ny h2 { font-size: 1.75rem; } .ny .top button { padding: 0 10px; font-size: .9rem; } .ny .btns button { font-size: .92rem; } }
  @media (max-height: 620px) { .ny .stan { width: 21vh; } .ny h2 { font-size: 1.5rem; } .ny .msg { font-size: .95rem; } .ny .say2 { padding: 10px 14px; } }`;

  // Stan's own face (stan.svg, without its square background), plus a party hat, an arm and a sparkler
  const ray = (n, r1, r2) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.283, r = i % 2 ? r2 : r2 * .68; return `M${160 + Math.cos(a) * r1} ${22 + Math.sin(a) * r1}L${160 + Math.cos(a) * r} ${22 + Math.sin(a) * r}`; }).join("");
  const STAN = `<svg class="stan" viewBox="8 -40 178 180" role="img" aria-label="Stan in his green ski goggles and a party hat, waving a sparkler"><g class="bob">
    <g class="arm"><path d="M155 62L160 24" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/><path d="M112 122Q138 112 150 82" stroke="#0e7490" stroke-width="25" stroke-linecap="round" fill="none"/>
      <path d="M143 88l18 5" stroke="#164e63" stroke-width="9" stroke-linecap="round"/><path d="M142 80c-4-13 2-23 13-22 11 1 15 10 12 24Z" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/><path d="M145 74c-7-3-9-9-5-12s9 1 10 6" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
      <g class="fizz"><path d="${ray(16, 4, 20)}" stroke="#ffe08a" stroke-width="2.4" stroke-linecap="round"/><circle cx="160" cy="22" r="5" fill="#fff"/></g></g>
    <path d="M22 140C26 105 52 92 86 92c24 0 38 14 42 48Z" fill="#0e7490"/><path d="M56 92l22 48h16L76 92Z" fill="#164e63"/>
    <g fill="#38bdf8" font-size="16" font-weight="800" text-anchor="middle" font-family="sans-serif"><text x="48" y="122">6</text><text x="104" y="122">7</text></g>
    <path d="M54 44C54 25 76 18 92 26c10 5 14 16 14 24l8 8-8 4c1 7-2 15-10 19-9 5-26 5-35-3-7-7-7-22-7-34Z" fill="#f1c2a5"/>
    <path d="M76 62c10 1 22-1 29-4 0 10-4 19-12 23-9 4-22 3-28-4 4-5 8-10 11-15Z" fill="#6b7280"/><path d="M87 66q9 6 16-1" stroke="#0f172a" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M46 42C45 18 74 10 100 22c8 4 12 12 12 18Z" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
    <g transform="rotate(-9 75 18)"><clipPath id="nyHat"><path d="M53 20Q75 11 97 20L75-28Z"/></clipPath><g clip-path="url(#nyHat)"><path d="M40-30h70v55H40Z" fill="#ff8fb1"/><path d="M40 12L110-10M40-6L110-28M40 30L110 8" stroke="#ffd35c" stroke-width="7"/><path d="M75-30L100 24H84Z" fill="#7a1f45" opacity=".22"/></g><circle cx="75" cy="-29" r="7" fill="#5ee7ff"/></g>
    <rect x="83" y="38" width="29" height="17" rx="6" fill="#22c55e" stroke="#0f172a" stroke-width="2.2"/><path d="M88 50l7-8M95 51l8-9" stroke="#d6ffe4" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>
    <path d="M52 44l31 1" stroke="#0f172a" stroke-width="3"/><rect x="47" y="28" width="44" height="12" rx="3" fill="#0f172a"/><text x="69" y="37" fill="#fff" font-size="8.5" font-weight="800" text-anchor="middle" font-family="sans-serif">STAN</text></g></svg>`;
  const HILLS = `<svg class="hills" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><path fill="#1c4f7c" d="M0 300V120l38-46 26 28 46-70 52 78 34-30 58 64 40-48 56 52 50-56v208z"/><path fill="#cfe6f7" opacity=".75" d="M110 32l-20 31 12-5 9 9 9-10 13 7zM38 74L24 91l10-3 7 6 10-6zM294 96l-13 16 9-3 6 6 11-5zM196 80l-11 10 10-1 8 6 7-1z"/><path fill="#123a61" d="M0 300V176l46-34 34 22 56-50 44 50 40-28 62 52 44-38 74 40v110z"/><path fill="#e6f3fc" d="M0 300V236Q90 196 200 214T400 222V300z"/><path fill="#c3dff2" d="M0 300V262Q120 236 230 256T400 250V300z"/></svg>`;
  const COLOURS = ["#5ee7ff", "#ff8fb1", "#ffd35c", "#5df2b0", "#ffffff", "#ff7a59", "#b9a2ff"];
  const pick = (a) => a[Math.floor(Math.random() * a.length)], R = (a, b) => a + Math.random() * (b - a);
  const lines = (year) => [`It's ${year}! Thanks for skiing with me.`, "My resolution: more snow, fewer falls.", "Yours can start with a hot chocolate."];
  let live = null;

  const show = (o = {}) => {
    close(true);
    const nick = o.nick || "", year = o.year || new Date().getFullYear();
    const calm = o.calm != null ? o.calm : matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.getElementById("nyCss")) { const s = document.createElement("style"); s.id = "nyCss"; s.textContent = CSS; document.head.append(s); }
    const el = document.createElement("div"), was = document.activeElement, timers = [];
    el.className = "ny" + (calm ? " calm" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.tabIndex = -1; el.setAttribute("aria-labelledby", "nyTitle");
    el.innerHTML = `${HILLS}<canvas aria-hidden="true"></canvas>
      <div class="top"><button class="sos" type="button" aria-label="Emergency">🆘 SOS</button><span class="gap"></span><button class="snd" type="button"></button><button class="x" type="button" aria-label="Close">✕</button></div>
      <div class="stage"><button class="say2" type="button"><h2 id="nyTitle">Happy New Year <span class="who2"></span></h2><p class="msg" aria-live="polite"><span></span></p><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></button>${STAN}
      <div class="btns"><button class="more" type="button">🎆 More!</button><button class="go" type="button">Let's ski ⛷️</button></div></div>`;
    document.body.append(el);
    const $ = (s) => el.querySelector(s), later = (f, ms) => timers.push(setTimeout(f, ms));
    const who = $(".who2"), h2 = $("h2");
    if (nick) who.textContent = nick + "!"; else { h2.textContent = "Happy New Year!"; }
    // A long nickname gets smaller letters so that it stays on one line
    const fit = () => { if (!nick) return; who.style.fontSize = ""; const w = who.scrollWidth, max = h2.clientWidth; if (w > max) who.style.fontSize = Math.max(14, Math.floor(parseFloat(getComputedStyle(who).fontSize) * max / w)) + "px"; if (who.scrollWidth > h2.clientWidth) { who.style.whiteSpace = "normal"; who.style.overflowWrap = "anywhere"; } };

    // ----- Stan's messages: they change by themselves, or with a tap on the bubble -----
    const L = lines(year), msg = $(".msg"), dots = [...el.querySelectorAll(".dots i")]; let at = -1, mt = 0;
    const next = () => { at = (at + 1) % L.length; msg.classList.remove("in"); void msg.offsetWidth; msg.classList.add("in"); msg.firstElementChild.textContent = L[at]; dots.forEach((d, i) => d.classList.toggle("on", i === at)); clearTimeout(mt); if (at < L.length - 1) mt = setTimeout(next, 4200); };
    if (calm) msg.firstElementChild.textContent = L[0] + " " + L[1]; else next();
    clearTimeout(mt);

    // ----- Fireworks -----
    const c = $("canvas"), g = c.getContext("2d"); let W = 0, H = 0, sky = 0, sparks = [], rockets = [], glows = [], digits = [], raf = 0, last = 0, auto = 0, began = 0, shown = 0;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2); W = el.clientWidth; H = el.clientHeight; c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
      sky = Math.max(150, $(".say2").offsetTop + $(".stage").offsetTop); fit();
    };
    // The year, as points to fill with sparks
    const yearDots = () => {
      const fs = Math.min(W * .36, 170, Math.max(44, (sky - 80) * .62)), t = document.createElement("canvas"); t.width = Math.ceil(fs * 2.7); t.height = Math.ceil(fs * 1.1);
      const x = t.getContext("2d", { willReadFrequently: true }); x.font = `900 ${fs}px Nunito, system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(year, t.width / 2, t.height / 2);
      const px = x.getImageData(0, 0, t.width, t.height).data, step = Math.max(3.4, fs / 21), out = [], cy = 68 + (sky - 68) / 2 - 4;
      for (let j = step / 2; j < t.height; j += step) for (let i = step / 2; i < t.width; i += step) if (px[(Math.floor(j) * t.width + Math.floor(i)) * 4 + 3] > 130) out.push({ tx: W / 2 - t.width / 2 + i, ty: cy - t.height / 2 + j, r: step * .4, p: R(0, 6.28), col: i / t.width < .27 ? "#5ee7ff" : i / t.width < .5 ? "#ffd35c" : i / t.width < .72 ? "#ff8fb1" : "#5df2b0" });
      out.cy = cy; return out;
    };
    const spark = (x, y, vx, vy, col, life, grav = 60, w = 2.2) => { if (sparks.length < 1300) sparks.push({ x, y, vx, vy, col, life, t: 0, grav, w }); };
    const KINDS = {
      ball: (x, y, k) => { const a = pick(COLOURS), b = pick(COLOURS); for (let i = 0; i < 90; i++) { const q = R(0, 6.283), s = R(.25, 1) ** .5 * 190 * k; spark(x, y, Math.cos(q) * s, Math.sin(q) * s, i % 3 ? a : b, R(1, 1.7)); } },
      ring: (x, y, k) => { const a = pick(COLOURS); for (let i = 0; i < 46; i++) { const q = i / 46 * 6.283; spark(x, y, Math.cos(q) * 185 * k, Math.sin(q) * 185 * k, a, 1.5, 40, 2.6); if (i % 2) spark(x, y, Math.cos(q) * 90 * k, Math.sin(q) * 90 * k, "#fff", 1.2, 40); } },
      willow: (x, y, k) => { for (let i = 0; i < 80; i++) { const q = R(0, 6.283), s = R(.3, 1) * 165 * k; spark(x, y, Math.cos(q) * s, Math.sin(q) * s - 30, pick(["#ffd35c", "#ffb454", "#fff1c2"]), R(1.8, 2.7), 95, 1.8); } },
      // A snowflake: six arms, each with two side branches
      flake: (x, y, k) => { const o = R(0, 1), a = pick(["#ffffff", "#5ee7ff"]); for (let m = 0; m < 6; m++) { const q = o + m * 1.0472, p = (r, side) => { const vx = Math.cos(q) * r + Math.cos(q + side * 1.05) * Math.abs(side) * 58, vy = Math.sin(q) * r + Math.sin(q + side * 1.05) * Math.abs(side) * 58; spark(x, y, vx * k, vy * k, a, 1.9, 24, 2.4); }; for (let r = 25; r <= 205; r += 20) p(r, 0); for (const r of [88, 138]) for (const s of [-1, -.6, .6, 1]) p(r, s); } }
    };
    const burst = (x, y, kind, k = R(.75, 1.1)) => { const s = k * Math.min(1, W / 460 + .1); (KINDS[kind] || KINDS.ball)(x, y, s); glows.push({ x, y, t: 0, r: 120 * s, col: pick(COLOURS) }); boom(); };
    const launch = (x, y, kind) => { if (rockets.length < 10) { rockets.push({ x: x + R(-30, 30), y: H * .72, tx: x, ty: y, sy: H * .72, t: 0, d: R(.55, .8), kind }); whistle(); } };
    const volley = (n) => { for (let i = 0; i < n; i++) later(() => launch(R(W * .1, W * .9), R(80, Math.max(120, sky * .95)), pick(Object.keys(KINDS))), i * 260); };
    const writeYear = () => { digits = yearDots(); shown = 0; const cy = digits.cy; digits.forEach((d) => { d.x = W / 2; d.y = cy; d.d = R(0, .25); }); glows.push({ x: W / 2, y: cy, t: 0, r: 190, col: "#5ee7ff" }); boom(); };
    const drawYear = (dt) => {
      shown += dt;
      for (const d of digits) { const k = calm ? 1 : Math.max(0, Math.min(1, (shown - d.d) / .8)), e = 1 - (1 - k) ** 3; const x = d.x + (d.tx - d.x) * e, y = d.y + (d.ty - d.y) * e; g.globalAlpha = calm ? 1 : .72 + .28 * Math.sin(shown * 3 + d.p); g.fillStyle = d.col; g.beginPath(); g.arc(x, y, d.r, 0, 6.283); g.fill(); }
    };
    const drawSpark = (s) => { const a = 1 - s.t / s.life; g.globalAlpha = Math.min(1, a * 1.6); g.strokeStyle = s.col; g.lineWidth = s.w; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * .075, s.y - s.vy * .075); g.stroke(); };
    const step = (dt) => {
      for (const s of sparks) { s.t += dt; const f = Math.exp(-1.7 * dt); s.vx *= f; s.vy = s.vy * f + s.grav * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
      sparks = sparks.filter((s) => s.t < s.life);
      for (const r of rockets) { r.t += dt; const k = Math.min(1, r.t / r.d), e = 1 - (1 - k) ** 2; r.y = r.sy + (r.ty - r.sy) * e; r.x += (r.tx - r.x) * Math.min(1, dt * 4); if (Math.random() < .8) spark(r.x, r.y, R(-14, 14), R(20, 60), "#ffd9a0", .45, 60, 1.6); if (k >= 1) { r.dead = 1; if (r.kind === "year") writeYear(); else burst(r.x, r.y, r.kind); } }
      rockets = rockets.filter((r) => !r.dead);
      for (const w of glows) w.t += dt; glows = glows.filter((w) => w.t < .9);
    };
    const draw = (dt) => {
      g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
      for (const w of glows) { const q = g.createRadialGradient(w.x, w.y, 0, w.x, w.y, w.r); q.addColorStop(0, w.col); q.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha = .3 * (1 - w.t / .9); g.fillStyle = q; g.fillRect(w.x - w.r, w.y - w.r, w.r * 2, w.r * 2); }   // a soft glow, never a full-screen flash
      sparks.forEach(drawSpark);
      for (const r of rockets) { g.globalAlpha = 1; g.fillStyle = "#fff"; g.beginPath(); g.arc(r.x, r.y, 2.6, 0, 6.283); g.fill(); }
      g.globalCompositeOperation = "source-over"; drawYear(dt); g.globalAlpha = 1;
    };
    const frame = (t) => {
      raf = requestAnimationFrame(frame); const dt = Math.min((t - last) / 1000 || 0, .05); last = t; began += dt;
      step(dt); draw(dt);
      // Busy at first, then one now and again, to be kind to the battery
      if (digits.length && (auto -= dt) <= 0) { launch(R(W * .08, W * .92), R(70, Math.max(110, sky * .95)), pick(Object.keys(KINDS))); auto = began < 14 ? R(.35, .8) : began < 60 ? R(1.6, 3) : 1e9; }
    };
    const run = () => { if (!calm && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, halt = () => { cancelAnimationFrame(raf); raf = 0; };
    const still = () => { digits = yearDots(); digits.forEach((d) => { d.x = d.tx; d.y = d.ty; }); sparks = []; glows = []; [["flake", .15, .3, .55], ["ball", .87, .28, .6], ["ring", .12, .88, .5], ["willow", .88, .9, .5]].forEach(([k, x, y, s]) => burst(x * W, 60 + y * (sky - 60), k, s)); for (let i = 0; i < 22; i++) step(.025); draw(0); };
    const onVis = () => { if (document.hidden) { halt(); if (ac) ac.suspend().catch(() => {}); } else { run(); if (sound) wake(); } };
    const onSize = () => { size(); if (calm) still(); else if (digits.length) { const s = shown; digits = yearDots(); digits.forEach((d) => { d.x = d.tx; d.y = d.ty; d.d = 0; }); shown = s; } };

    // ----- Sound, made in code. On from the start (Marcus's decision), but a browser may hold it back until the first tap -----
    let ac = null, out = null, sound = !calm, noise = null;
    const playing = () => !!ac && ac.state === "running";      // while it is held back, sounds must not be queued: they would all go off together at the first tap
    const wake = () => { if (ac && ac.state !== "running" && ac.state !== "closed") ac.resume().catch(() => {}); };
    const paintSound = () => { const b = $(".snd"); b.textContent = !sound ? "🔇 Sound off" : playing() ? "🔊 Sound on" : "🔊 Tap for sound"; b.setAttribute("aria-label", !sound ? "Sound is off. Tap to turn it on." : playing() ? "Sound is on. Tap to mute." : "Tap to start the sound"); };
    const env = (node, a, d) => { const v = ac.createGain(), t = ac.currentTime; v.gain.setValueAtTime(a, t); v.gain.exponentialRampToValueAtTime(.0008, t + d); node.connect(v); v.connect(out); };
    function boom() { if (!sound || !playing()) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = noise; f.type = "lowpass"; f.frequency.value = R(320, 800); n.connect(f); env(f, .5, R(.6, 1)); n.start(); n.stop(ac.currentTime + 1.1);
      const k = ac.createBufferSource(), h = ac.createBiquadFilter(); k.buffer = noise; h.type = "highpass"; h.frequency.value = 3800; k.connect(h); env(h, .035, .8); k.start(ac.currentTime + .12); k.stop(ac.currentTime + 1); }
    function whistle() { if (!sound || !playing()) return; const q = ac.createOscillator(), t = ac.currentTime; q.type = "sine"; q.frequency.setValueAtTime(500, t); q.frequency.exponentialRampToValueAtTime(1500, t + .55); env(q, .025, .6); q.start(); q.stop(t + .6); }
    const startSound = () => {
      const A = window.AudioContext || window.webkitAudioContext;
      if (calm || !A) { $(".snd").hidden = true; sound = false; return; }
      ac = new A(); noise = ac.createBuffer(1, Math.ceil(ac.sampleRate * 1.2), ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      out = ac.createDynamicsCompressor(); out.connect(ac.destination);      // keeps several bangs at once from distorting
      ac.onstatechange = paintSound; wake(); paintSound();
    };

    // ----- Buttons -----
    const key = (e) => { if (e.key === "Escape") done(); if (e.key === "Tab") { const f = [...el.querySelectorAll("button")].filter((b) => b.offsetParent !== null), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const shut = () => { live = null; halt(); clearTimeout(mt); timers.forEach(clearTimeout); removeEventListener("keydown", key); removeEventListener("resize", onSize); document.removeEventListener("visibilitychange", onVis); if (ac) { ac.onstatechange = null; ac.close().catch(() => {}); } el.remove(); };
    const done = () => { shut(); if (was && was.focus) was.focus({ preventScroll: true }); if (o.onClose) o.onClose(); };
    $(".x").addEventListener("click", done); $(".go").addEventListener("click", done);
    $(".sos").addEventListener("click", () => { shut(); if (o.onSos) o.onSos(); });
    $(".snd").addEventListener("click", () => { if (sound && !playing()) wake(); else { sound = !sound; if (sound) { wake(); volley(2); } else ac.suspend().catch(() => {}); paintSound(); } });
    // The first tap or key anywhere starts sound that was held back (the speaker button does it itself)
    for (const t of ["pointerup", "click", "keydown"]) el.addEventListener(t, (e) => { if (sound && !(e.target.closest && e.target.closest(".snd"))) wake(); }, true);
    $(".more").addEventListener("click", () => { volley(7); began = Math.min(began, 8); auto = Math.min(auto, 1); });
    $(".say2").addEventListener("click", () => { if (!calm) next(); });
    c.addEventListener("pointerdown", (e) => { if (!calm) { const r = c.getBoundingClientRect(); launch(e.clientX - r.left, e.clientY - r.top, pick(Object.keys(KINDS))); } });      // tap the sky for a firework there
    addEventListener("keydown", key); addEventListener("resize", onSize); document.addEventListener("visibilitychange", onVis);
    live = { shut };
    startSound();
    el.focus({ preventScroll: true }); size();
    requestAnimationFrame(() => el.classList.add("on"));
    if (calm) { el.classList.add("up", "talk"); still(); if (document.fonts) document.fonts.ready.then(() => { if (live && live.shut === shut) onSize(); }); }
    else {
      run();
      later(() => { rockets.push({ x: W / 2, y: H * .72, tx: W / 2, ty: 68 + (sky - 68) / 2 - 4, sy: H * .72, t: 0, d: .8, kind: "year" }); }, 350);
      later(() => { el.classList.add("up"); auto = .3; }, 1500);
      later(() => { el.classList.add("talk"); mt = setTimeout(next, 5000); }, 2100);
    }
  };
  const close = () => { if (live) live.shut(); };
  window.NewYear = { show, close };

  // ---------- When it plays ----------
  // Only on Home, the first time it is opened (or come back to) on 1 January by the phone's own date: once a year on each phone.
  // It waits for the region, nickname, PIN and SOS boxes, and stays away when a link leads to a part of the page, such as #Emergency.
  // index.html?newyear=1 (the button on the Admin page) plays it at any time and doesn't count.
  if (!document.body || !window.Stan || !Stan.area) return;
  const dayTitle = document.getElementById("dayTitle"), timeline = document.getElementById("timeline");      // only on Plan > Itinerary
  if (dayTitle && timeline) {
    // A button under 1 January that plays the fireworks again. Only from 1 January on, so that it doesn't give the surprise away.
    const b = document.createElement("button");
    b.id = "nyReplay"; b.type = "button"; b.className = "btn btn-block"; b.style.marginTop = "14px"; b.hidden = true; b.textContent = "🎆 Replay Stan's fireworks";
    b.addEventListener("click", () => {
      const d = new Date(); if (live || d.getMonth()) return;
      if (d.getDate() === 1) { try { localStorage.setItem("stans-newyear", d.getFullYear()); } catch (_) {} }      // so Home doesn't play them once more by itself
      show({ nick: Stan.nickShown(), year: d.getFullYear(), onSos: () => { const s = document.querySelector("[data-sos]"); if (s) s.click(); } });
    });
    timeline.after(b);
    const paint = () => { b.hidden = new Date().getMonth() !== 0 || !/\b01\/01\b/.test(dayTitle.textContent); };
    new MutationObserver(paint).observe(dayTitle, { childList: true, characterData: true, subtree: true }); paint();
    return;
  }
  if (document.body.dataset.page !== "home") return;
  const KEY = "stans-newyear", BUSY = "#welcome, #nickAsk, #pinAsk, #pinClaim, .modal-backdrop.open, .confirm-overlay:not(.hidden)";
  const preview = /[?&]newyear=1\b/.test(location.search); let played = 0, wait = 0;
  const sos = () => { const b = document.querySelector("[data-sos]"); if (b) b.click(); };      // the usual emergency box (sos.js)
  const isFirst = (d = new Date()) => d.getMonth() === 0 && d.getDate() === 1;
  const mark = (y) => { played = y; try { localStorage.setItem(KEY, y); } catch (_) {} };
  const check = () => {
    clearTimeout(wait);
    const d = new Date(), y = d.getFullYear(), first = isFirst(d), test = preview && !played;
    if (live || document.hidden || !(test || first)) return;
    if (!test) { let seen = ""; try { seen = localStorage.getItem(KEY); } catch (_) {} if (played === y || seen === String(y) || location.hash) return; }
    if (document.querySelector(BUSY)) { wait = setTimeout(check, 700); return; }
    if (test) { played = y; history.replaceState(null, "", location.pathname); } else { mark(y); dispatchEvent(new Event("stans-newyear")); }
    show({ nick: Stan.nickShown(), year: first ? y : y + 1, onSos: sos });
  };
  // "Play again" under Stan's greeting: there for everyone, all of 1 January, and gone the next day
  const again = document.getElementById("nyAgain");
  const paintAgain = () => { if (again) again.hidden = !isFirst(); };
  if (again) again.addEventListener("click", () => {
    paintAgain(); if (again.hidden || live) return;
    const y = new Date().getFullYear(); clearTimeout(wait); mark(y); Stan.buzz(15);
    show({ nick: Stan.nickShown(), year: y, onSos: sos });
  });
  paintAgain(); setInterval(paintAgain, 60000);
  wait = setTimeout(check, 600);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { paintAgain(); clearTimeout(wait); wait = setTimeout(check, 600); } });
})();
