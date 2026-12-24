// The emergency box, shared by every page (its button is at the top right). Any link with data-sos opens it.
// Those links keep href="tel:112", so they still dial if this script fails to load.
// It asks first and unlocks the call buttons after 5 seconds, so a stray tap (kids using the phone) can't ring anyone.
// It shows where the phone is, to read out on the call. That comes from the phone's own GPS, so it needs no signal, and it is never stored or sent.
(() => {
  "use strict";
  const links = [...document.querySelectorAll("[data-sos]")];
  if (!links.length) return;
  const area = (window.ResortData && ResortData.current()) || null;
  const nums = area && area.emergency && area.emergency.length ? area.emergency : [{ label: "112 (EU emergency)", tel: "112" }];
  const multi = nums.length > 1;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const WAIT = 5;              // seconds before the call buttons work
  const OLD_S = 60;            // a position older than this is called old
  const ROUGH_M = 100;         // less accurate than this is called rough
  const GIVE_UP_MS = 20000;    // say so if there is still no position by then (it keeps trying)

  // The what3words app works out the three words itself, also with no signal. Showing them in this box would need a paid key and a connection.
  // On Android, Chrome opens the app's Play Store page when it isn't installed. Not offered on a computer.
  const ua = navigator.userAgent || "";
  const w3w = /Android/i.test(ua) ? "intent://show?currentlocation#Intent;scheme=w3w;package=com.what3words.android;end" : /iPhone|iPad|iPod/.test(ua) ? "w3w://show?currentlocation" : "";

  const ov = document.createElement("div");
  ov.className = "confirm-overlay hidden"; ov.id = "sosOv";
  ov.setAttribute("role", "alertdialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "sosTitle"); ov.setAttribute("aria-describedby", "sosText");
  ov.innerHTML = `<div class="confirm-box">
    <h2 id="sosTitle">${multi ? "Who do you need to call?" : "Call for help?"}</h2>
    <p id="sosText">${multi ? "Tapping a number phones it." : "This phones <b>112</b>."} Only for a real emergency.</p>
    <section class="sos-pos" aria-label="Your position">
      <div id="sosPos"></div>
      <button id="sosFind" class="btn btn-sm btn-block" type="button" hidden>📍 Show my GPS position</button>
    </section>
    <p id="sosNet" class="sos-net" hidden>No internet. Try the call anyway: 112 can use any mobile network in reach.</p>
    <div id="sosWait" class="sos-wait" aria-live="polite"></div>
    <button id="sosCancel" class="btn btn-block" type="button">Cancel, it was a mistake</button>
    ${nums.map((n) => `<a class="btn btn-sos btn-block sosGo" href="tel:${esc(n.tel)}" aria-disabled="true"><span class="sos-name">📞 ${esc(n.label)}</span>${n.show || n.note ? `<span class="sos-num">${esc(n.show || n.note)}</span>` : ""}</a>`).join("")}
    ${w3w ? `<a id="sosW3w" class="btn btn-sm btn-block" href="${w3w}"><span class="sos-name">Show my what3words</span><span class="sos-num">Opens their app, if you have it</span></a>` : ""}
  </div>`;
  document.body.append(ov);
  const $ = (s) => ov.querySelector(s);
  const gos = [...ov.querySelectorAll(".sosGo")], cancel = $("#sosCancel"), wait = $("#sosWait"), posBox = $("#sosPos"), find = $("#sosFind");

  // ---------- Where am I ----------
  let fix = null, state = "", watchId = null, giveUp = null, ticker = null, drawn = "";
  const DIRS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  const dist = (m) => (m < 950 ? Math.max(50, Math.round(m / 50) * 50) + " m" : (m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000).toLocaleString("en-GB")) + " km");
  const accText = (m) => (m < 1000 ? Math.max(1, Math.round(m)) + " m" : (m / 1000).toFixed(1) + " km");
  const agoText = (s) => (s < 3600 ? Math.max(1, Math.floor(s / 60)) + " min" : Math.floor(s / 3600) + " h " + Math.floor((s % 3600) / 60) + " min");
  // "About 1.2 km north-east of Sestriere"
  function nearText(lat, lon) {
    let best = null;
    ((area && area.villages) || []).forEach((v) => {
      const e = (lon - v.lon) * 111320 * Math.cos(v.lat * Math.PI / 180), n = (lat - v.lat) * 110574, d = Math.hypot(e, n);
      if (!best || d < best.d) best = { d, e, n, name: v.name.replace(/ \(by bus\)/, "") };
    });
    if (!best || best.d > 30000) return "";
    if (best.d < 300) return `In or next to ${best.name}`;
    return `About ${dist(best.d)} ${DIRS[Math.round(Math.atan2(best.e, best.n) / (Math.PI / 4) + 8) % 8]} of ${best.name}`;
  }
  // Compass words instead of a minus sign, which is easy to miss on a phone call. The digits after the point are spaced 3 + 2.
  const row = (word, v) => {
    const [a, b] = Math.abs(v).toFixed(5).split(".");
    return `<div class="sos-ll"><span>${word}</span><b>${a}.${b.slice(0, 3)}<i>${b.slice(3)}</i></b></div>`;
  };
  const DESCRIBE = "Tell them the piste name or number, the last lift you took and any signs near you.";
  function paint() {
    let html;
    if (fix) {
      const age = Math.max(0, (Date.now() - fix.t) / 1000), old = age >= OLD_S, rough = !(fix.acc <= ROUGH_M), near = nearText(fix.lat, fix.lon);
      const warn = [];
      if (old) warn.push(`⚠️ Old position, from ${agoText(age)} ago. You may have moved. Tell them it is old.`);
      if (rough) warn.push(fix.acc ? `⚠️ Rough position, could be ${accText(fix.acc)} out. ${DESCRIBE}` : `⚠️ Your phone doesn't say how accurate this is. ${DESCRIBE}`);
      if (old && state === "blocked") warn.push("Location is now blocked, so it can't update.");
      html = `<div class="sos-head">GPS coordinates</div><div class="sos-cap">Read them out one digit at a time</div>${row(fix.lat < 0 ? "South" : "North", fix.lat)}${row(fix.lon < 0 ? "West" : "East", fix.lon)}
        ${near ? `<div class="sos-near">${esc(near)}</div>` : ""}
        ${rough ? "" : `<div class="sos-acc">Accurate to about ${accText(fix.acc)}${old ? " at the time" : ", up to date"}</div>`}
        ${warn.map((w) => `<div class="sos-warn">${esc(w)}</div>`).join("")}`;
    } else if (state === "ask") html = `<div class="sos-cap">Your GPS position isn't showing yet</div>`;
    else if (state === "finding") html = `<div class="sos-cap">Finding your GPS position…</div><div class="sos-near">Don't wait for it. Call as soon as you're ready.</div>`;
    else html = `<div class="sos-warn">⚠️ ${state === "blocked" ? "No GPS position: location is blocked for this app." : state === "none" ? "No GPS position: this phone can't share it here." : "No GPS position yet. Still trying. Open sky helps."}</div><div class="sos-near">${DESCRIBE}</div>`;
    if (html !== drawn) { posBox.innerHTML = html; drawn = html; }
    find.hidden = state !== "ask" || !!fix;
  }
  const got = (p) => {
    const f = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp || Date.now() };
    // Keep the better of two recent fixes, so a rough reading doesn't replace a good one from seconds ago.
    if (!fix || f.t - fix.t > 30000 || (f.acc <= fix.acc && f.t >= fix.t)) fix = f;
    if (state !== "blocked") state = "ok";
    paint();
  };
  const failed = (e) => {
    if (e && e.code === 1) { state = "blocked"; stopFind(); }
    else if (!fix) state = "failed";
    paint();
  };
  function stopFind() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; clearTimeout(giveUp); }
  function startFind() {
    stopFind();
    if (!navigator.geolocation) { state = "none"; paint(); return; }
    state = "finding"; paint();
    // First whatever the phone already has, however old (it is labelled with its age), then a fresh one.
    navigator.geolocation.getCurrentPosition(got, () => {}, { enableHighAccuracy: false, maximumAge: Infinity, timeout: 5000 });
    watchId = navigator.geolocation.watchPosition(got, failed, { enableHighAccuracy: true, maximumAge: 0, timeout: 60000 });
    giveUp = setTimeout(() => { if (!fix && state === "finding") { state = "failed"; paint(); } }, GIVE_UP_MS);
  }
  // Never put the browser's permission question on top of the call buttons: if it hasn't been answered yet, offer a button instead.
  async function begin() {
    let p = "";
    try { p = (await navigator.permissions.query({ name: "geolocation" })).state; } catch (_) {}
    if (ov.classList.contains("hidden")) return;
    if (p === "prompt" && navigator.geolocation) { state = "ask"; paint(); } else startFind();
  }
  find.addEventListener("click", () => { startFind(); cancel.focus({ preventScroll: true }); });

  // ---------- Open, count down, close ----------
  let timer = null, from = null;
  const net = () => { $("#sosNet").hidden = navigator.onLine !== false; };
  addEventListener("online", net); addEventListener("offline", net);
  const stop = () => { clearInterval(timer); timer = null; };
  const lock = (on) => gos.forEach((g) => (on ? g.setAttribute("aria-disabled", "true") : g.removeAttribute("aria-disabled")));
  const close = () => {
    ov.classList.add("hidden"); stop(); lock(true); wait.textContent = "";
    stopFind(); clearInterval(ticker);
    if (from) from.focus({ preventScroll: true });
  };
  const open = (link) => {
    try { navigator.vibrate && navigator.vibrate(25); } catch (_) {}
    from = link; ov.classList.remove("hidden"); ov.scrollTop = 0; cancel.focus({ preventScroll: true });
    net(); state = "finding"; paint(); begin();
    clearInterval(ticker); ticker = setInterval(paint, 5000);     // keeps the age of the position right
    lock(true); stop();
    let left = WAIT;
    wait.textContent = `Call buttons unlock in ${left}…`;
    timer = setInterval(() => {
      left -= 1;
      if (left > 0) { wait.textContent = `Call buttons unlock in ${left}…`; return; }
      stop(); wait.textContent = multi ? "Ready, choose a number" : "Ready to call"; lock(false);
    }, 1000);
  };
  links.forEach((l) => l.addEventListener("click", (e) => { e.preventDefault(); open(l); }));
  // The box stays open after a call starts, so the position can be read out during it.
  gos.forEach((g) => g.addEventListener("click", (e) => { if (g.getAttribute("aria-disabled") === "true") e.preventDefault(); else cancel.textContent = "Close"; }));
  cancel.addEventListener("click", () => { close(); cancel.textContent = "Cancel, it was a mistake"; });
  ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !ov.classList.contains("hidden")) close(); });
})();
