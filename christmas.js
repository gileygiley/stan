// Stan's Christmas Day 2026 message. TEMPORARY: Marcus asked for it to be taken out in the first build on or after 4 January 2027.
// To remove it: delete this file, its script lines in index.html and itinerary.html, "christmas.js" in sw.js and "Christmas Day" in CLAUDE.md. Nothing else uses it.
// Silent, drawn here in code, nothing to download, so it works with no signal. The New Year fireworks (newyear.js) are separate and come out in the same build.
(() => {
  "use strict";
  // Only on Home, the first time it is opened (or come back to) on 25 December 2026 by the phone's own date: once on each phone.
  // index.html?christmas=1 shows it at any time and doesn't count.
  const dayTitle = document.getElementById("dayTitle"), timeline = document.getElementById("timeline");      // only on Plan > Itinerary
  if (!document.body || !window.Stan || !Stan.area || (document.body.dataset.page !== "home" && !(dayTitle && timeline))) return;
  const KEY = "stans-christmas", BUSY = "#welcome, #nickAsk, #pinAsk, #pinClaim, .ny, .modal-backdrop.open, .confirm-overlay:not(.hidden)";
  let preview = /[?&]christmas=1\b/.test(location.search), wait = 0, live = false;

  // The class "ny" as well, because app.js already keeps its own questions back while something with that class is open
  const CSS = `
  .xm { position: fixed; inset: 0; z-index: 95; overflow: hidden; color: #f4fbff; font-family: "Nunito", system-ui, sans-serif; touch-action: manipulation; user-select: none; -webkit-user-select: none;
    background: radial-gradient(90% 40% at 50% 88%, #2f7a9f 0%, rgba(47,122,159,0) 100%), linear-gradient(180deg, #06122a 0%, #0c2a4d 52%, #17567f 100%); opacity: 0; transition: opacity .45s; }
  .xm.on { opacity: 1; } .xm:focus { outline: none; border-radius: 0; } .xm :focus-visible { outline: 3px solid #ffd35c; outline-offset: 2px; }
  .xm canvas, .xm .hills { position: absolute; left: 0; bottom: 0; width: 100%; pointer-events: none; }
  .xm canvas { height: 100%; } .xm .hills { height: 38%; }
  .xm .in { position: relative; z-index: 2; height: 100%; max-width: 520px; margin: 0 auto; box-sizing: border-box; display: flex; flex-direction: column; padding: calc(10px + env(safe-area-inset-top, 0px)) 16px calc(18px + env(safe-area-inset-bottom, 0px)); }
  .xm .top { display: flex; justify-content: space-between; }
  .xm button { font: 800 1rem/1.1 "Nunito", system-ui, sans-serif; cursor: pointer; border: 0; border-radius: 16px; min-height: 48px; padding: 0 14px; color: #fff; }
  .xm .sos { background: #d3291d; } .xm .x { width: 48px; padding: 0; font-size: 1.25rem; background: rgba(9,30,54,.72); border: 1px solid rgba(255,255,255,.28); }
  .xm .garland { display: block; width: calc(100% + 32px); margin: 6px -16px 0; flex: none; }
  .xm .words { position: relative; flex: none; margin-top: 8px; background: #fff; color: #0b2a45; border-radius: 24px; padding: 18px 18px 16px; text-align: center; box-shadow: 0 14px 36px rgba(0,8,26,.45); transform: scale(.4) translateY(60px); opacity: 0; transform-origin: 30% 100%; transition: transform .5s cubic-bezier(.2,1.5,.4,1) .9s, opacity .2s .9s; }
  .xm .words::after { content: ""; position: absolute; left: 30%; bottom: -15px; margin-left: -14px; border: 14px solid transparent; border-top: 17px solid #fff; border-bottom: 0; }
  .xm.on .words { transform: none; opacity: 1; }
  .xm h2 { margin: 0; font-weight: 900; line-height: 1.1; letter-spacing: -.02em; font-size: 2rem; color: #b3201a; }
  .xm h2 span { display: block; white-space: nowrap; color: #146c43; }
  .xm p { margin: 8px 0 0; font-weight: 700; font-size: 1.06rem; line-height: 1.35; text-wrap: balance; }
  .xm .scene { flex: 1 1 0; min-height: 0; width: 100%; margin-top: 18px; overflow: visible; }
  .xm .stan { transform: translateY(130%); transition: transform .8s cubic-bezier(.2,1.35,.4,1) .3s; } .xm.on .stan { transform: none; }
  .xm .bob { animation: xmBob 2.4s ease-in-out infinite; transform-origin: 74px 140px; }
  .xm .arm { animation: xmWave 1.3s ease-in-out infinite alternate; transform-origin: 114px 118px; }
  .xm .lit { animation: xmLit 1.8s ease-in-out infinite; } .xm .lit.b { animation-delay: -.9s; }
  .xm .go { flex: none; min-height: 54px; border-radius: 18px; background: #5ee7ff; color: #04263a; font-weight: 900; }
  .xm .go:active { transform: scale(.98); }
  @keyframes xmBob { 50% { transform: translateY(-4px) rotate(-1.5deg); } }
  @keyframes xmWave { from { transform: rotate(-7deg); } to { transform: rotate(9deg); } }
  @keyframes xmLit { 50% { opacity: .35; } }
  .xm.calm, .xm.calm * { animation: none !important; transition: none !important; }
  @media (max-width: 350px) { .xm h2 { font-size: 1.75rem; } }
  @media (max-height: 560px) { .xm .garland { display: none; } .xm .words { padding: 10px 14px; } .xm h2 { font-size: 1.4rem; } .xm p { font-size: .95rem; margin-top: 4px; } }`;

  const COL = ["#ff5a4f", "#ffd35c", "#5ee7ff", "#5df2b0", "#ff8fb1"];
  const bulbs = (pts, r) => pts.map(([x, y], i) => `<circle class="lit${i % 2 ? " b" : ""}" cx="${x}" cy="${y}" r="${r}" fill="${COL[i % COL.length]}"/>`).join("");
  const GARLAND = `<svg class="garland" viewBox="0 -6 400 44" aria-hidden="true"><path d="M0 6Q50 44 100 12T200 12T300 12T400 6" fill="none" stroke="#0a3b2a" stroke-width="3"/>${bulbs([[14, 15], [38, 25], [64, 26], [88, 19], [112, 8], [138, 3], [164, 3], [188, 8], [212, 18], [238, 25], [264, 24], [288, 18], [312, 7], [338, 1.5], [364, 1], [388, 4]].map(([x, y]) => [x, y + 5]), 5.5)}</svg>`;
  const HILLS = `<svg class="hills" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><path fill="#1c4f7c" d="M0 300V120l38-46 26 28 46-70 52 78 34-30 58 64 40-48 56 52 50-56v208z"/><path fill="#cfe6f7" opacity=".75" d="M110 32l-20 31 12-5 9 9 9-10 13 7zM38 74L24 91l10-3 7 6 10-6zM294 96l-13 16 9-3 6 6 11-5zM196 80l-11 10 10-1 8 6 7-1z"/><path fill="#e6f3fc" d="M0 300V176Q90 146 200 160T400 166V300z"/><path fill="#cfe4f4" d="M0 300V232Q120 200 230 222T400 214V300z"/></svg>`;
  const TREE = `<g transform="translate(262 0)"><ellipse cy="296" rx="92" ry="9" fill="#0b2a45" opacity=".18"/><rect x="-11" y="262" width="22" height="34" fill="#6b4226"/>
    <path d="M0 122L88 266Q0 286-88 266Z" fill="#0f5a3c"/><path d="M0 78L70 198Q0 216-70 198Z" fill="#14704a"/><path d="M0 34L50 130Q0 146-50 130Z" fill="#1a8558"/>
    <path d="M-50 130Q0 146 50 130L46 122Q0 136-46 122ZM-70 198Q0 216 70 198L65 189Q0 206-65 189ZM-88 266Q0 286 88 266L82 256Q0 275-82 256Z" fill="#f4fbff" opacity=".9"/>
    <path d="M0 8l7 15 17 2-12 12 3 17-15-8-15 8 3-17-12-12 17-2Z" fill="#ffd35c"/>
    ${bulbs([[-14, 82], [12, 96], [-26, 116], [30, 118], [2, 114], [-32, 160], [-4, 158], [28, 164], [-50, 184], [50, 184], [8, 188], [-42, 228], [-10, 224], [24, 230], [54, 238], [-66, 250], [2, 254]], 5)}
    <g><rect x="-84" y="270" width="42" height="32" rx="3" fill="#d3291d"/><path d="M-67 270h8v32h-8ZM-84 282h42v7h-42Z" fill="#ffd35c"/><path d="M-63 270q-14-15-17-5 2 6 17 5 15 1 17-5-3-10-17 5Z" fill="#ffd35c"/></g>
    <g><rect x="38" y="278" width="46" height="25" rx="3" fill="#0878bd"/><path d="M57 278h8v25h-8Z" fill="#fff"/><path d="M61 278q-14-15-17-5 2 6 17 5 15 1 17-5-3-10-17 5Z" fill="#fff"/></g></g>`;
  // Stan's own face (stan.svg, without its square background), with a Christmas hat and a bauble for the tree
  const STAN = `<g class="stan"><g transform="translate(-16 112) scale(1.36)"><g class="bob">
    <g class="arm"><path d="M112 122Q138 112 150 82" stroke="#0e7490" stroke-width="25" stroke-linecap="round" fill="none"/><path d="M143 88l18 5" stroke="#164e63" stroke-width="9" stroke-linecap="round"/>
      <g transform="translate(-2 21)"><path d="M158 14v-7q0-4 4-3" stroke="#ffd35c" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="158" cy="28" r="12" fill="#d3291d"/><path d="M146.500 25q11 6 23 0v6q-12 6-23 0Z" fill="#ffd35c"/><circle cx="154" cy="21" r="2.6" fill="#fff" opacity=".8"/><rect x="155" y="13" width="6" height="5" rx="1" fill="#ffd35c"/></g>
      <path d="M142 80c-4-13 2-23 13-22 11 1 15 10 12 24Z" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/><path d="M145 74c-7-3-9-9-5-12s9 1 10 6" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/></g>
    <path d="M22 140C26 105 52 92 86 92c24 0 38 14 42 48Z" fill="#0e7490"/><path d="M56 92l22 48h16L76 92Z" fill="#164e63"/>
    <g fill="#38bdf8" font-size="16" font-weight="800" text-anchor="middle" font-family="sans-serif"><text x="48" y="122">6</text><text x="104" y="122">7</text></g>
    <path d="M54 44C54 25 76 18 92 26c10 5 14 16 14 24l8 8-8 4c1 7-2 15-10 19-9 5-26 5-35-3-7-7-7-22-7-34Z" fill="#f1c2a5"/>
    <path d="M76 62c10 1 22-1 29-4 0 10-4 19-12 23-9 4-22 3-28-4 4-5 8-10 11-15Z" fill="#6b7280"/><path d="M87 66q9 6 16-1" stroke="#0f172a" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M48 24C50 8 48-2 42-2 36-2 31 5 29 12 18-12 40-34 66-32 94-30 108-4 110 24Z" fill="#d3291d"/><path d="M48 24C50 8 48-2 42-2 56-10 64 4 62 24Z" fill="#8f1710" opacity=".55"/><circle cx="29" cy="15" r="9" fill="#fff"/>
    <rect x="83" y="38" width="29" height="17" rx="6" fill="#22c55e" stroke="#0f172a" stroke-width="2.2"/><path d="M88 50l7-8M95 51l8-9" stroke="#d6ffe4" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>
    <path d="M52 44l31 1" stroke="#0f172a" stroke-width="3"/><rect x="47" y="28" width="44" height="12" rx="3" fill="#0f172a"/><text x="69" y="37" fill="#fff" font-size="8.5" font-weight="800" text-anchor="middle" font-family="sans-serif">STAN</text>
    <rect x="41" y="14" width="75" height="14" rx="7" fill="#fff"/></g></g></g>`;

  const show = () => {
    live = true;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, nick = Stan.nickShown(), was = document.activeElement;
    const css = document.createElement("style"); css.textContent = CSS; document.head.append(css);
    const el = document.createElement("div");
    el.className = "ny xm" + (calm ? " calm" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "xmTitle"); el.tabIndex = -1;
    el.innerHTML = `${HILLS}<canvas aria-hidden="true"></canvas><div class="in">
      <div class="top"><button class="sos" type="button" aria-label="Emergency">🆘 SOS</button><button class="x" type="button" aria-label="Close">✕</button></div>${GARLAND}
      <div class="words"><h2 id="xmTitle">Happy Christmas${nick ? " <span></span>" : "!"}</h2><p>Thanks for skiing with me. Have a lovely, snowy day!</p></div>
      <svg class="scene" viewBox="0 0 360 304" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Stan in a Christmas hat, holding up a bauble beside a Christmas tree with lights">${TREE}${STAN}</svg>
      <button class="go" type="button">Let's ski ⛷️</button></div>`;
    document.body.append(el);
    const $ = (s) => el.querySelector(s), who = $("h2 span"), c = $("canvas"), g = c.getContext("2d");
    if (who) who.textContent = nick + "!";
    let W = 0, H = 0, raf = 0, last = 0;
    const flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.4, p: Math.random() * 6.283 }));
    const draw = (dt) => {
      g.clearRect(0, 0, W, H); g.fillStyle = "#fff";
      for (const f of flakes) { f.y += (14 + f.r * 14) * dt / H; f.p += dt; if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); } g.globalAlpha = .35 + f.r * .15; g.beginPath(); g.arc(f.x * W + Math.sin(f.p) * 9, f.y * H, f.r, 0, 6.283); g.fill(); }
    };
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2); W = el.clientWidth; H = el.clientHeight; c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw(0);
      // A long nickname gets smaller letters so that it stays on one line
      if (who) { who.style.fontSize = ""; const w = who.scrollWidth, max = who.clientWidth; if (w > max) who.style.fontSize = Math.floor(parseFloat(getComputedStyle(who).fontSize) * max / w) + "px"; }
    };
    const frame = (t) => { raf = requestAnimationFrame(frame); draw(Math.min((t - last) / 1000 || 0, .05)); last = t; };
    const shut = () => { live = false; cancelAnimationFrame(raf); removeEventListener("keydown", key); removeEventListener("resize", size); el.remove(); css.remove(); };
    const done = () => { shut(); if (was && was.focus) was.focus({ preventScroll: true }); };
    const key = (e) => {
      if (e.key === "Escape") done();
      if (e.key === "Tab") { const f = [...el.querySelectorAll("button")], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
    };
    $(".x").addEventListener("click", done); $(".go").addEventListener("click", done);
    $(".sos").addEventListener("click", () => { shut(); const b = document.querySelector("[data-sos]"); if (b) b.click(); });      // the usual emergency box (sos.js)
    addEventListener("keydown", key); addEventListener("resize", size);
    el.focus({ preventScroll: true }); size(); if (document.fonts) document.fonts.ready.then(() => { if (el.isConnected) size(); });
    if (!calm) raf = requestAnimationFrame(frame);
    requestAnimationFrame(() => el.classList.add("on"));
  };

  // On the Itinerary: a button under 25 December that plays the message again, on any date. It is made here, so it goes when this file goes.
  if (dayTitle && timeline) {
    const b = document.createElement("button");
    b.id = "xmAgain"; b.type = "button"; b.className = "btn btn-block"; b.style.marginTop = "14px"; b.hidden = true; b.textContent = "🎄 Replay Stan's message";
    b.addEventListener("click", () => { if (!live) show(); });
    timeline.after(b);
    const paint = () => { b.hidden = !/\b25\/12\b/.test(dayTitle.textContent); };
    new MutationObserver(paint).observe(dayTitle, { childList: true, characterData: true, subtree: true }); paint();
    return;
  }

  const check = () => {
    clearTimeout(wait);
    const d = new Date(), today = d.getFullYear() === 2026 && d.getMonth() === 11 && d.getDate() === 25;
    if (live || document.hidden || !(preview || today)) return;
    if (!preview) { let seen = ""; try { seen = localStorage.getItem(KEY); } catch (_) {} if (seen || location.hash) return; }
    if (document.querySelector(BUSY)) { wait = setTimeout(check, 700); return; }
    if (preview) { preview = false; history.replaceState(null, "", location.pathname); }
    if (today) { try { localStorage.setItem(KEY, "1"); } catch (_) {} }
    show();
  };
  wait = setTimeout(check, 600);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { clearTimeout(wait); wait = setTimeout(check, 600); } });
})();
