// Shared bits for every page: chosen resort, theme, bottom tab bar, snowfall, haptics, confetti, offline worker.
(() => {
  "use strict";
  const root = document.documentElement;
  const page = document.body.dataset.page || "home";
  const Stan = (window.Stan = {});
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (sel, el = document) => el.querySelector(sel);

  // ---------- Chosen ski area (set on first launch or in Settings) ----------
  const area = ResortData.current();
  Stan.area = area;
  if (area) document.documentElement.dataset.area = area.id;
  Stan.chooseArea = (id) => {
    const a = ResortData.get(id);
    if (!a) return;
    try {
      localStorage.setItem(ResortData.KEY, id);
      localStorage.setItem("stans-area-geo", a.centre.lat + "," + a.centre.lon);   // theme.js reads this for sunrise/sunset
      localStorage.removeItem("stans-lang");                                         // Lingo goes back to the local language
      localStorage.removeItem("stans-resort");                                       // snow/cams village filter
    } catch (_) {}
  };
  if (!area && page !== "settings") { location.replace("settings.html?first=1"); return; }

  // ---------- Tiny helpers ----------
  Stan.$ = $;
  Stan.buzz = (ms = 12) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} };
  Stan.wiggle = (el) => {
    if (!el || reduceMotion) return;
    el.classList.remove("wiggle");
    void el.offsetWidth;
    el.classList.add("wiggle");
    el.addEventListener("animationend", () => el.classList.remove("wiggle"), { once: true });
  };
  let toastTimer;
  Stan.toast = (msg) => {
    let t = $(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  };
  Stan.fetchText = async (url, fresh) => {
    const res = await fetch(url, fresh ? { cache: "reload" } : undefined);
    if (!res.ok) throw new Error(res.status);
    return res.text();
  };
  Stan.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- Theme: Auto (sunrise/sunset at your resort) / Light / Dark. theme.js sets the first value in <head>. ----------
  const THEME_COLOR = { dark: "#071426", light: "#a9dcff" };
  const THEME_MODES = ["auto", "light", "dark"];
  const THEME_LABEL = { auto: "Auto (follows sunrise and sunset)", light: "Sun mode", dark: "Night mode" };
  const modeTag = (btn, on) => { let s = btn.querySelector(".mode-tag"); if (on && !s) { s = document.createElement("span"); s.className = "mode-tag"; s.textContent = "A"; btn.append(s); } else if (!on && s) s.remove(); };
  function applyTheme() {
    const mode = StanTheme.mode(), t = StanTheme.resolve(mode);
    root.dataset.theme = t;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = THEME_COLOR[t];
    const btn = $("#themeBtn");
    if (btn) {
      btn.firstChild && btn.firstChild.nodeType === 3 ? (btn.firstChild.nodeValue = t === "dark" ? "🌙" : "☀️") : btn.prepend(document.createTextNode(t === "dark" ? "🌙" : "☀️"));
      modeTag(btn, mode === "auto");
      btn.setAttribute("aria-label", "Theme: " + THEME_LABEL[mode] + ". Tap to change.");
      btn.title = "Theme: " + THEME_LABEL[mode];
    }
  }

  // ---------- App bar + bottom tab bar ----------
  const TABS_ALL = [
    { id: "home", href: "index.html", label: "Home", icon: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
    { id: "plan", href: "itinerary.html", label: "Plan", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
    { id: "snow", href: "snow.html", label: "Snow", icon: "M12 2v20M4.5 7l15 10M19.5 7l-15 10M9 4l3 2.5L15 4M9 20l3-2.5 3 2.5" },
    { id: "lifts", href: "lifts.html", label: "Lifts", icon: "M2 6l20 3M7 7.5v5h5v-4M16 8.5v5h5v-4" },
    { id: "eat", href: "eat.html", label: "Eat", icon: "M6 3v7a2 2 0 002 2v9M10 3v7a2 2 0 01-2 2M8 3v6M17 21V3c-2.2 1.4-3.5 4-3.5 7.5H17" },
    { id: "drink", href: "drink.html", label: "Drink", icon: "M4 4h16l-8 9zM12 13v7M8 20h8" },
    { id: "cams", href: "webcam.html", label: "Cams", icon: "M3 8h4l2-3h6l2 3h4v11H3zM12 17.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z" },
    { id: "lingo", href: "language.html", label: "Lingo", icon: "M4 5h16v11H9l-5 4z" }
  ];
  // The trip plan exists only for the Sestriere trip
  const TABS = TABS_ALL.filter((t) => t.id !== "plan" || (area && area.id === "sestriere"));
  const app = $(".app");
  if (app) {
    const bar = document.createElement("header");
    bar.className = "appbar";
    bar.innerHTML = `<a class="brand" href="index.html"><img src="stan.svg" alt="" width="38" height="38"><span>Ski with Stan</span></a>
      <div class="row"><button id="snowBtn" class="icon-btn" type="button"></button>
      <button id="themeBtn" class="icon-btn" type="button"></button>
      <a id="settingsBtn" class="icon-btn" href="settings.html" aria-label="Settings: change resort" title="Settings">⚙️</a></div>`;
    app.prepend(bar);
    $("#themeBtn").addEventListener("click", () => {
      Stan.buzz(10);
      const next = THEME_MODES[(THEME_MODES.indexOf(StanTheme.mode()) + 1) % THEME_MODES.length];
      try { localStorage.setItem("stans-theme-mode", next); } catch (_) {}
      applyTheme();
      Stan.toast("Theme: " + THEME_LABEL[next]);
    });
  }
  const tabbar = document.createElement("div");
  tabbar.className = "tabbar";
  tabbar.innerHTML = `<nav aria-label="Main">${TABS.map((t) =>
    `<a class="tab" href="${t.href}" ${t.id === page ? 'aria-current="page"' : ""}>
       <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${t.icon}"/></svg><span>${t.label}</span></a>`).join("")}</nav>`;
  document.body.append(tabbar);
  tabbar.addEventListener("click", (e) => { if (e.target.closest(".tab")) Stan.buzz(8); });
  applyTheme();
  setInterval(() => { if (StanTheme.mode() === "auto") applyTheme(); }, 60000);   // flips at sunrise/sunset while the app is open

  // ---------- Snowfall (optional: toggle in the top bar; off by default for reduced-motion users) ----------
  Stan.setSnow = () => {};
  // Modes: "auto" (on while it is snowing at your resort), "on", "off". Default auto.
  const SNOW_MODES = ["auto", "on", "off"];
  const snowMode = () => { try { const m = localStorage.getItem("stans-snow-mode"); return SNOW_MODES.includes(m) ? m : "auto"; } catch (_) { return "auto"; } };
  const WEATHER_MAX_AGE = 3 * 36e5;
  const savedSnowing = () => {   // last known weather, saved by snow-data.js
    try { const c = JSON.parse(localStorage.getItem("stans-snow-v5:" + (area ? area.villages[0].id : "")) || "null"); return !!(c && Date.now() - c.t < WEATHER_MAX_AGE && c.data && c.data.now && c.data.now.snowing); } catch (_) { return false; }
  };
  let weatherSnowing = savedSnowing();
  const wantSnow = () => { const m = snowMode(); return m === "on" || (m === "auto" && weatherSnowing && !reduceMotion); };
  let snowOn = wantSnow();
  Stan.setSnowEnabled = () => {};
  {
    const c = document.createElement("canvas");
    c.className = "snow-canvas";
    c.setAttribute("aria-hidden", "true");
    document.body.prepend(c);
    const ctx = c.getContext("2d");
    let w = 0, h = 0, flakes = [], target = 34, raf = 0, last = 0, wind = 0;
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = innerWidth; h = innerHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const make = (top) => ({ x: Math.random() * w, y: top ? -6 : Math.random() * h, r: .9 + Math.random() * 2.6, s: 18 + Math.random() * 36, p: Math.random() * 6.28, a: .35 + Math.random() * .55 });
    const frame = (t) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((t - last) / 1000 || 0, .05);
      last = t;
      ctx.clearRect(0, 0, w, h);
      while (flakes.length < target) flakes.push(make(true));
      if (flakes.length > target) flakes.length = target;
      const light = root.dataset.theme === "light";
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "rgba(70,130,185,.45)";
      ctx.lineWidth = 1;
      for (const f of flakes) {
        f.y += f.s * dt;
        f.p += dt;
        f.x += Math.sin(f.p) * 14 * dt + wind * dt;
        if (f.y > h + 6) Object.assign(f, make(true));
        if (f.x > w + 6) f.x = -6; else if (f.x < -6) f.x = w + 6;
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.2832);
        ctx.fill();
        if (light) ctx.stroke();
      }
    };
    const start = () => { if (snowOn && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    Stan.setSnowEnabled = (on) => {
      snowOn = on;
      c.style.display = on ? "" : "none";
      if (on) start(); else { stop(); ctx.clearRect(0, 0, w, h); }
    };
    Stan.setSnow = (n, windPush = 0) => { target = Math.max(0, Math.min(140, n)); wind = windPush; };
    resize();
    addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
    Stan.setSnowEnabled(snowOn);
  }
  // Called by snow-data.js whenever fresh weather arrives: in Auto mode the snow follows the sky.
  Stan.setWeatherSnowing = (b) => { weatherSnowing = !!b; if (wantSnow() !== snowOn) { Stan.setSnowEnabled(wantSnow()); paintSnowBtn(); } };
  let paintSnowBtn = () => {};
  // Toggle button (top bar)
  const snowBtn = $("#snowBtn");
  if (snowBtn) {
    const LABEL = { auto: "Automatic (on while it is snowing)", on: "Always on", off: "Always off" };
    paintSnowBtn = () => {
      const m = snowMode();
      snowBtn.textContent = "❄️";
      modeTag(snowBtn, m === "auto");
      snowBtn.style.opacity = snowOn ? "1" : ".45";
      snowBtn.setAttribute("aria-label", "Falling snow: " + LABEL[m] + ". Tap to change.");
      snowBtn.title = "Falling snow: " + LABEL[m] + (m === "auto" ? (snowOn ? " — snowing now" : " — not snowing now") : "");
    };
    paintSnowBtn();
    snowBtn.addEventListener("click", () => {
      Stan.buzz(10);
      const next = SNOW_MODES[(SNOW_MODES.indexOf(snowMode()) + 1) % SNOW_MODES.length];
      try { localStorage.setItem("stans-snow-mode", next); } catch (_) {}
      Stan.setSnowEnabled(wantSnow());
      paintSnowBtn();
      Stan.toast("Falling snow: " + LABEL[next]);
    });
  }

  // ---------- Confetti ----------
  Stan.confetti = (x = innerWidth / 2, y = innerHeight / 3, n = 70) => {
    if (reduceMotion) return;
    const c = document.createElement("canvas");
    c.className = "confetti-canvas";
    const dpr = Math.min(devicePixelRatio || 1, 2);
    c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    document.body.append(c);
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    const colors = ["#5ee7ff", "#ffb454", "#ff8fb1", "#5df2b0", "#ffffff", "#ffe066"];
    const ps = Array.from({ length: n }, () => {
      const a = Math.random() * 6.28, v = 180 + Math.random() * 360;
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, w: 6 + Math.random() * 6, h: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * 14, c: colors[(Math.random() * colors.length) | 0] };
    });
    let prev = performance.now(), t0 = prev;
    const tick = (now) => {
      const dt = Math.min((now - prev) / 1000, .05);
      prev = now;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of ps) {
        p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.vx *= .99;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        ctx.globalAlpha = Math.max(0, 1 - (now - t0) / 1800);
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      if (now - t0 < 1800) requestAnimationFrame(tick); else c.remove();
    };
    requestAnimationFrame(tick);
  };

  // ---------- Trip helpers (shared by Home + Plan) ----------
  Stan.TRIP_DAYS = [
    { label: "Sat 26 Dec", month: 11, day: 26 }, { label: "Sun 27 Dec", month: 11, day: 27 },
    { label: "Mon 28 Dec", month: 11, day: 28 }, { label: "Tue 29 Dec", month: 11, day: 29 },
    { label: "Wed 30 Dec", month: 11, day: 30 }, { label: "Thu 31 Dec", month: 11, day: 31 },
    { label: "Fri 1 Jan", month: 0, day: 1 }, { label: "Sat 2 Jan", month: 0, day: 2 },
    { label: "Sun 3 Jan", month: 0, day: 3 }
  ];
  // "26/12" style date for a trip day, and "Sat 26/12" labels
  Stan.dm = (d) => `${String(d.day).padStart(2, "0")}/${String(d.month + 1).padStart(2, "0")}`;
  Stan.dayLabel = (d) => `${d.label.split(" ")[0]} ${Stan.dm(d)}`;
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  Stan.tripDate = (d) => {
    const now = new Date();
    const startYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    return new Date(d.month === 11 ? startYear : startYear + 1, d.month, d.day);
  };
  Stan.dayState = (d) => {
    const today = dayStart(new Date()), t = dayStart(Stan.tripDate(d));
    return t < today ? "past" : t === today ? "today" : "future";
  };
  Stan.tripStatus = () => {
    const days = Stan.TRIP_DAYS, today = dayStart(new Date());
    const first = dayStart(Stan.tripDate(days[0])), last = dayStart(Stan.tripDate(days[days.length - 1]));
    if (today < first) return { state: "before", daysToGo: Math.round((first - today) / 864e5) };
    if (today > last) return { state: "after" };
    const index = days.findIndex((d) => Stan.dayState(d) === "today");
    return { state: "during", index, day: days[index], total: days.length };
  };
  Stan.parseItinerary = (raw) => {
    const map = Object.fromEntries(Stan.TRIP_DAYS.map((d) => [d.label.toLowerCase(), []]));
    String(raw || "").split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t || t.startsWith("#")) return;
      const parts = t.split("|").map((p) => p.trim());
      const list = map[parts[0].toLowerCase()];
      if (parts.length < 2 || !list) return;
      list.push(parts.length >= 3 ? { time: parts[1], activity: parts.slice(2).join(" | ") } : { time: "Schedule", activity: parts[1] });
    });
    return map;
  };
  Stan.loadItinerary = async (fresh) => {
    try { return Stan.parseItinerary(await Stan.fetchText("itinerary.txt", fresh)); }
    catch (_) { return Stan.parseItinerary(""); }
  };
  // Is this part of the day happening right now?
  Stan.isNow = (time) => {
    const h = new Date().getHours(), t = time.toLowerCase();
    if (t.includes("all day") || t.includes("daytime")) return h >= 7 && h < 18;
    if (t.includes("morning")) return h < 12;
    if (t.includes("afternoon")) return h >= 12 && h < 18;
    if (t.includes("evening")) return h >= 18;
    return false;
  };

  // ---------- Speech (voices load late on Android Chrome, so wait for them instead of failing the first tap) ----------
  Stan.voices = () => new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve([]);
    const have = speechSynthesis.getVoices();
    if (have && have.length) return resolve(have);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      speechSynthesis.removeEventListener("voiceschanged", finish);
      resolve(speechSynthesis.getVoices() || []);
    };
    speechSynthesis.addEventListener("voiceschanged", finish);
    setTimeout(finish, 2000);
  });
  Stan.say = async (text, prefix, fallbackLang) => {
    if (!text || !("speechSynthesis" in window)) return false;
    const voice = (await Stan.voices()).find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
    if (!voice) return false;
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang || fallbackLang;
    speechSynthesis.speak(u);
    return true;
  };
  Stan.voices(); // start loading voices as soon as any page opens

  // ---------- Offline ----------
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
