// "Meet here": pick a place and a time, and share a link that opens a route to it (route.html#m=1&a=…).
// The link holds only the region, the place (name and point), the day and the time. Whoever opens it may have been sent anything,
// so parse() checks every part and returns null unless all of it makes sense. Load it after resorts.js and before app.js (browser and node).
(function (root) {
  "use strict";
  const RD = root.ResortData || (typeof require === "function" ? require("./resorts.js") : null);
  const KEY = "stans-meet", MAX_KM = 15, MAX_NAME = 60, KEEP_MIN = 180;      // a point this far from every village isn't in the region; a passed meeting is forgotten after 3 hours

  // ---------- times: always the resort's clock ----------
  const two = (n) => String(n).padStart(2, "0");
  const hhmm = (m) => two(Math.floor(m / 60)) + ":" + two(m % 60);
  function nowAt(area, t) {
    const p = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: area.tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(t || new Date()).forEach((x) => { p[x.type] = x.value; });
    return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
  }
  const utc = (day) => Date.parse(day + "T00:00:00Z");
  const addDays = (day, n) => new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);
  const realDay = (d) => /^20\d\d-\d\d-\d\d$/.test(d) && !isNaN(utc(d)) && new Date(utc(d)).toISOString().slice(0, 10) === d;
  const dayText = (day) => new Date(utc(day)).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  const minsUntil = (m, now) => (utc(m.day) - utc(now.day)) / 6e4 + m.min - now.min;      // below 0 = passed
  const whenText = (m, now) => (m.day === now.day ? "today" : m.day === addDays(now.day, 1) ? "tomorrow" : dayText(m.day)) + " at " + hhmm(m.min);

  // ---------- the link ----------
  // One line of plain text: no control or text-direction characters, no pictures at the front (the lists put one before each name).
  const cleanName = (s) => [...String(s == null ? "" : s).replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, " ").replace(/\s+/g, " ").trim().replace(/^(?:\p{Extended_Pictographic}\s*)+/u, "")].slice(0, MAX_NAME).join("").trim();
  const metres = (a, b) => Math.hypot((a.lon - b.lon) * 111320 * Math.cos((b.lat * Math.PI) / 180), (a.lat - b.lat) * 110574);
  const inRegion = (area, p) => area.villages.some((v) => metres(p, v) <= MAX_KM * 1000);
  function check(o) {
    const area = o && RD.ORDER.includes(o.a) ? RD.get(o.a) : null, name = area && cleanName(o.name);
    if (!name || !Number.isFinite(o.lat) || !Number.isFinite(o.lon) || !inRegion(area, o)) return null;
    if (typeof o.day !== "string" || !realDay(o.day) || !Number.isInteger(o.min) || o.min < 0 || o.min > 1439) return null;
    return { a: area.id, name, lat: o.lat, lon: o.lon, day: o.day, min: o.min };
  }
  const isLink = (hash) => /^#m=/.test(hash || "");
  function parse(hash) {
    if (!isLink(hash) || hash.length > 1500) return null;
    const q = new URLSearchParams(hash.slice(1)), p = /^(-?\d{1,2}\.\d{1,7}),(-?\d{1,3}\.\d{1,7})$/.exec(q.get("p") || ""), t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(q.get("t") || "");
    return p && t ? check({ a: q.get("a"), name: q.get("n"), lat: +p[1], lon: +p[2], day: q.get("d"), min: +t[1] * 60 + +t[2] }) : null;
  }
  const hashOf = (m) => "#" + new URLSearchParams({ m: "1", a: m.a, n: m.name, p: m.lat.toFixed(5) + "," + m.lon.toFixed(5), d: m.day, t: hhmm(m.min) });
  const url = (m) => new URL("route.html", root.location.href.split("#")[0]).href.split("?")[0] + hashOf(m);
  const text = (m) => `Meet at ${m.name}, ${dayText(m.day)} at ${hhmm(m.min)} (${RD.get(m.a).name}). Open for the way there:`;

  // ---------- the meeting this phone knows about: the last one sent or opened ----------
  const store = (fn) => { try { return fn(root.localStorage); } catch (_) { return null; } };
  const save = (m) => { store((s) => s.setItem(KEY, JSON.stringify(m))); };
  const forget = () => { store((s) => s.removeItem(KEY)); };
  function saved(area) {
    const m = check(store((s) => JSON.parse(s.getItem(KEY) || "null")));
    if (!m) return null;
    if (minsUntil(m, nowAt(RD.get(m.a))) < -KEEP_MIN) { forget(); return null; }
    return m.a === area.id ? m : null;
  }

  // ---------- the box: name, day, time, share ----------
  // place: { name, lat, lon, mine, day, min, ends: [{ label, name, lat, lon }] }. `ends` offers a choice, such as the bottom or top of a lift; `mine` = where this phone is.
  function open(place) {
    const Stan = root.Stan, area = Stan.area, esc = Stan.esc, doc = root.document, back = doc.activeElement, now = nowAt(area);
    if (!inRegion(area, place.ends ? place.ends[0] : place)) { Stan.toast(`That's outside ${area.name}`); return; }
    let first = Math.ceil((now.min + 45) / 30) * 30, day0 = now.day;             // the next half hour that gives everyone 45 minutes
    if (first > 22 * 60) { first = 12 * 60 + 30; day0 = addDays(now.day, 1); }
    if (place.day && minsUntil(place, now) > 0 && place.day <= addDays(now.day, 7)) { first = place.min; day0 = place.day; }      // passing on a meeting that's already set
    const ov = doc.createElement("div");
    ov.id = "meetOv"; ov.className = "modal-backdrop open"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "meetTitle");
    ov.innerHTML = `<div class="modal meet-box">
      <h2 id="meetTitle">Meet here</h2>
      ${place.ends ? `<div class="meet-ends" role="group" aria-label="Which end">${place.ends.map((e, i) => `<button type="button" class="btn btn-sm" data-end="${i}" aria-pressed="${!i}">${esc(e.label)}</button>`).join("")}</div>` : ""}
      <label for="meetName">Place</label><input id="meetName" class="meet-in" maxlength="${MAX_NAME}" autocomplete="off" enterkeyhint="done">
      <div class="meet-when"><div><label for="meetDay">Day</label><select id="meetDay" class="meet-in">${[0, 1, 2, 3, 4, 5, 6, 7].map((n) => { const d = addDays(now.day, n); return `<option value="${d}"${d === day0 ? " selected" : ""}>${n === 0 ? "Today" : n === 1 ? "Tomorrow" : dayText(d)}</option>`; }).join("")}</select></div>
      <div><label for="meetTime">Time</label><input id="meetTime" type="time" class="meet-in" value="${hhmm(first)}"></div></div>
      <p id="meetMsg" class="meet-msg" role="status" aria-live="polite"></p>
      <a id="meetWa" class="btn btn-primary btn-block" target="_blank" rel="noopener noreferrer">💬 Send on WhatsApp</a>
      <button id="meetShare" class="btn btn-block" type="button">📤 Share another way</button>
      <button id="meetClose" class="btn btn-block" type="button">Close</button>
      <p class="fine">${place.mine ? "This is where you are now. " : ""}The link holds only this place, the region, the day and the time${place.mine ? "" : ", not where you are"}. Anyone who has it can see them.</p></div>`;
    const $ = (id) => ov.querySelector("#" + id);
    let spot = place.ends ? place.ends[0] : place;
    $("meetName").value = cleanName(spot.name);
    // Either a meeting that can be sent, or what's wrong with it
    const read = () => {
      const t = /^(\d\d):(\d\d)/.exec($("meetTime").value), name = cleanName($("meetName").value);
      if (!name) return { err: "Give the place a name." };
      if (!t) return { err: "Pick a time." };
      const m = check({ a: area.id, name, lat: +spot.lat.toFixed(5), lon: +spot.lon.toFixed(5), day: $("meetDay").value, min: +t[1] * 60 + +t[2] });
      if (!m) return { err: "That place can't be shared." };
      return minsUntil(m, nowAt(area)) < 0 ? { err: "That time has passed. Pick a later one." } : { m };
    };
    const paint = () => {
      const r = read(), wa = $("meetWa"), msg = $("meetMsg");
      msg.classList.toggle("bad", !!r.err);
      msg.textContent = r.err || text(r.m).replace(/ Open for.*$/, "");
      if (r.m) wa.href = "https://wa.me/?text=" + encodeURIComponent(text(r.m) + "\n" + url(r.m)); else wa.removeAttribute("href");
      wa.setAttribute("aria-disabled", String(!r.m)); $("meetShare").disabled = !r.m;
      return r.m;
    };
    const close = () => { root.removeEventListener("keydown", onKey, true); ov.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    root.addEventListener("keydown", onKey, true);
    const sent = (m) => { save(m); root.dispatchEvent(new Event("stans-meet")); };
    ov.addEventListener("input", paint);
    ov.addEventListener("click", async (e) => {
      const end = e.target.closest("[data-end]");
      if (e.target === ov || e.target.closest("#meetClose")) close();
      else if (end) {
        const typed = $("meetName").value !== cleanName(spot.name);                // keep a name the person typed
        spot = place.ends[+end.dataset.end]; if (!typed) $("meetName").value = cleanName(spot.name);
        ov.querySelectorAll("[data-end]").forEach((b) => b.setAttribute("aria-pressed", String(b === end))); paint();
      } else if (e.target.closest("#meetWa")) { const m = paint(); if (m) sent(m); else e.preventDefault(); }
      else if (e.target.closest("#meetShare")) {
        const m = paint(); if (!m) return;
        if (root.navigator.share) { try { await root.navigator.share({ title: "Meet here", text: text(m), url: url(m) }); sent(m); return; } catch (err) { if (err && err.name === "AbortError") return; } }
        try { await root.navigator.clipboard.writeText(text(m) + "\n" + url(m)); sent(m); Stan.toast("Copied. Paste it into a message"); } catch (_) { Stan.toast("Couldn't copy the link"); }
      }
    });
    paint(); doc.body.append(ov); $("meetClose").focus({ preventScroll: true }); ov.querySelector(".modal").scrollTop = 0;
  }
  // The two ends of a lift, from a saved lift with its line (`path`, bottom to top). Without a line there is only its middle.
  function liftPlace(l) {
    const n = l.name || "the lift", p = l.path;
    if (!Array.isArray(p) || p.length < 2) return { name: n, lat: l.lat, lon: l.lon };
    const end = (label, word, q) => ({ label, name: `${word} of ${n}`, lat: q[0], lon: q[1] });
    return { ends: [end("Bottom station", "Bottom", p[0]), end("Top station", "Top", p[p.length - 1])] };
  }

  const api = { isLink, parse, check, cleanName, hashOf, url, text, nowAt, minsUntil, whenText, dayText, hhmm, metres, save, saved, forget, open, liftPlace };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Meet = api;
})(typeof self !== "undefined" ? self : globalThis);
