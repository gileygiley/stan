// Live snow + weather for the villages of the chosen ski area, from Open-Meteo (https://open-meteo.com, CC BY 4.0).
// Weather/snowfall come from the model. Snow DEPTH comes from snow-depths.json (resort-reported, refreshed by a GitHub Action);
// the model's own snow_depth returned 0 m in the Alps so it is not used.
(() => {
  "use strict";

  // Villages of the chosen resort (see resorts.js). elev = [village, mid, top] in metres; Open-Meteo downscales the forecast to each height.
  const AREA = window.Stan && Stan.area;
  const RESORTS = AREA ? AREA.villages : [];
  const LEVEL_NAMES = ["Village", "Mid", "Top"];
  const FRESH_MS = 20 * 60 * 1000;
  const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);

  const WMO = (code) => {
    const t = [
      [[0], "☀️", "Clear sky"], [[1], "🌤️", "Mostly clear"], [[2], "⛅", "Partly cloudy"], [[3], "☁️", "Overcast"],
      [[45, 48], "🌫️", "Fog"], [[51, 53, 55, 56, 57], "🌦️", "Drizzle"], [[61, 63, 65, 66, 67], "🌧️", "Rain"],
      [[71], "🌨️", "Light snow"], [[73], "🌨️", "Snow"], [[75], "❄️", "Heavy snow"], [[77], "🌨️", "Snow grains"],
      [[80, 81, 82], "🌦️", "Rain showers"], [[85, 86], "🌨️", "Snow showers"], [[95, 96, 99], "⛈️", "Thunderstorm"]
    ].find(([codes]) => codes.includes(code));
    return t ? { icon: t[1], text: t[2], snow: SNOW_CODES.has(code) } : { icon: "🌡️", text: "—", snow: false };
  };

  const sum = (arr, a, b) => {
    let s = 0;
    for (let i = Math.max(0, a); i <= Math.min(arr.length - 1, b); i++) s += arr[i] || 0;
    return Math.round(s * 10) / 10;
  };

  function buildUrl(r) {
    const lat = r.elev.map(() => r.lat).join(",");
    const lon = r.elev.map(() => r.lon).join(",");
    return "https://api.open-meteo.com/v1/forecast" +
      `?latitude=${lat}&longitude=${lon}&elevation=${r.elev.join(",")}` +
      "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,snowfall,is_day" +
      "&hourly=snowfall,freezing_level_height,temperature_2m,wind_gusts_10m,weather_code" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_speed_10m_max" +
      "&timezone=Europe%2FRome&forecast_days=7&past_days=2&wind_speed_unit=kmh";
  }

  function normalise(resort, raw) {
    const list = Array.isArray(raw) ? raw : [raw];
    const levels = list.map((r, k) => {
      const hourKey = r.current.time.slice(0, 13);
      let i = r.hourly.time.findIndex((t) => t.startsWith(hourKey));
      if (i < 0) i = Math.min(r.hourly.time.length - 1, 48 + new Date().getHours());
      return { r, i, name: LEVEL_NAMES[k], elev: resort.elev[k], temp: Math.round(r.current.temperature_2m) };
    });
    const mid = levels[1] || levels[0];
    const { r, i } = mid;
    const code = r.current.weather_code;
    const info = WMO(code);

    const today = r.current.time.slice(0, 10);
    let d0 = r.daily.time.indexOf(today);
    if (d0 < 0) d0 = 2;
    const daily = r.daily.time.slice(d0).map((date, j) => ({
      date,
      code: r.daily.weather_code[d0 + j],
      max: Math.round(r.daily.temperature_2m_max[d0 + j]),
      min: Math.round(r.daily.temperature_2m_min[d0 + j]),
      snow: Math.round((r.daily.snowfall_sum[d0 + j] || 0) * 10) / 10,
      wind: Math.round(r.daily.wind_speed_10m_max[d0 + j])
    }));

    const fl = r.hourly.freezing_level_height ? r.hourly.freezing_level_height[i] : null;
    return {
      id: resort.id,
      name: resort.name,
      levels: levels.map((l) => ({ name: l.name, elev: l.elev, temp: l.temp })),
      now: {
        code, icon: info.icon, text: info.text, snowing: info.snow || (r.current.snowfall || 0) > 0,
        temp: Math.round(r.current.temperature_2m), feels: Math.round(r.current.apparent_temperature),
        wind: Math.round(r.current.wind_speed_10m), gust: Math.round(r.current.wind_gusts_10m), isDay: !!r.current.is_day
      },
      snow: {
        past24: sum(r.hourly.snowfall, i - 23, i),
        next24: sum(r.hourly.snowfall, i + 1, i + 24),
        next72: sum(r.hourly.snowfall, i + 1, i + 72)
      },
      freezing: fl == null ? null : Math.round(fl / 10) * 10,
      tip: tipFor(r),
      kit: kitFor(r),
      daily
    };
  }


  // Best-time-to-ski tip from the mid-mountain hourly forecast for lift hours (09:00–16:00 resort time).
  // After 15:00 it looks at tomorrow instead.
  const pad = (n) => String(n).padStart(2, "0");
  function tipFor(r) {
    const nowH = +r.current.time.slice(11, 13);
    let date = r.current.time.slice(0, 10), label = "Today";
    if (nowH >= 15) {
      const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1);
      date = d.toISOString().slice(0, 10); label = "Tomorrow";
    }
    const h = r.hourly, base = h.time.findIndex((t) => t === date + "T00:00");
    if (base < 0 || !h.wind_gusts_10m || !h.weather_code) return null;
    const hours = [];
    for (let hr = 9; hr <= 16; hr++) {
      const k = base + hr;
      const gust = Math.round(h.wind_gusts_10m[k] || 0), code = h.weather_code[k], temp = h.temperature_2m[k], snow = h.snowfall[k] || 0;
      const fog = code === 45 || code === 48, rain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82), storm = code >= 95;
      let score = 0, why = null;
      if (storm) { score += 4; why = "thunderstorms"; }
      if (gust >= 60) { score += 4; why = `gusts up to ${gust} km/h`; } else if (gust >= 45) { score += 2; why = why || `gusts up to ${gust} km/h`; } else if (gust >= 30) score += 1;
      if (fog) { score += 3; why = why || "fog"; }
      if (rain) { score += 3; why = why || "rain"; }
      if (snow >= 1) { score += 1.5; why = why || "heavy snow"; } else if (snow >= 0.2) score += .5;
      if (temp >= 3) { score += 1; why = why || "mild, soft snow"; }
      if (temp <= -15) { score += 1; why = why || "very cold"; }
      hours.push({ hr, score, why, code, snow, temp, gust });
    }
    const W = 3;
    let best = 0, bestSum = Infinity;
    for (let a = 0; a + W <= hours.length; a++) {
      const sum = hours.slice(a, a + W).reduce((x, y) => x + y.score, 0);
      if (sum < bestSum) { bestSum = sum; best = a; }
    }
    const win = hours.slice(best, best + W), start = win[0].hr, end = win[W - 1].hr + 1;
    const calm = hours.every((x) => x.score < 1);
    const sunny = win.filter((x) => x.code <= 1).length >= 2;
    const fresh = hours.reduce((x, y) => x + y.snow, 0) >= 1;
    let text;
    if (calm) text = `${label}: good skiing all day${sunny ? " — bluebird" : ""}${fresh ? ", with fresh snow falling" : ""}.`;
    else {
      const trouble = hours.find((x, i) => (i < best || i >= best + W) && x.score >= 2 && x.why);
      text = `${label}: best skiing ${pad(start)}:00–${pad(end)}:00${sunny ? " (sunny)" : ""}.`;
      if (trouble) text += ` ${trouble.hr > end - 1 ? "Watch for" : "Earlier:"} ${trouble.why} ${trouble.hr > end - 1 ? "from" : "around"} ${pad(trouble.hr)}:00.`;
    }
    return { label, text, start, end };
  }

  // What to wear: from the mid-mountain forecast for lift hours (09:00–16:00; tomorrow's after 15:00)
  function kitFor(r) {
    const nowH = +r.current.time.slice(11, 13);
    let date = r.current.time.slice(0, 10), label = "Today";
    if (nowH >= 15) { const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); date = d.toISOString().slice(0, 10); label = "Tomorrow"; }
    const h = r.hourly, base = h.time.findIndex((t) => t === date + "T00:00");
    if (base < 0 || !h.temperature_2m || !h.weather_code) return null;
    let n = 0, tSum = 0, tMin = 99, tMax = -99, gust = 0, snowHrs = 0, sunHrs = 0;
    for (let hr = 9; hr <= 16; hr++) {
      const k = base + hr, t = h.temperature_2m[k], c = h.weather_code[k];
      if (t == null) continue;
      n++; tSum += t; tMin = Math.min(tMin, t); tMax = Math.max(tMax, t);
      gust = Math.max(gust, h.wind_gusts_10m ? h.wind_gusts_10m[k] || 0 : 0);
      if ((h.snowfall && h.snowfall[k] >= 0.1) || (c >= 71 && c <= 77) || c === 85 || c === 86) snowHrs++;
      if (c <= 1) sunHrs++;
    }
    if (!n) return null;
    const avg = tSum / n, cold = avg < -4, warm = avg > 0, windy = gust >= 35, snowing = snowHrs >= 1, sunny = sunHrs >= 3;
    const items = [];
    if (cold) items.push({ icon: "🥶", text: `Cold one. Wear base layers, pack a spare top and wear a fleece snood${windy ? " — the wind will make it feel colder" : ""}.` });
    else if (warm) items.push({ icon: "😎", text: "Mild. Go lighter: fewer layers, and zip tops you can open up." });
    else items.push({ icon: "🧥", text: "Typical winter day. A base layer, a warm mid layer and your shell will do." });
    if (windy && !cold) items.push({ icon: "💨", text: `Windy up top (gusts to ${Math.round(gust)} km/h). Bring a snood.` });
    if (snowing) items.push({ icon: "❄️", text: "Snow expected. Pack a spare snood in case one gets damp." });
    if (sunny) items.push({ icon: "☀️", text: "Sunny. Factor 50+ suncream. The sun is strong at altitude and bounces off the snow." });
    return { label, items, avg: Math.round(avg), min: Math.round(tMin), max: Math.round(tMax), gust: Math.round(gust) };
  }

  // One-line "Stan says" summary
  function vibe(d) {
    if (d.snow.next24 >= 15) return "Powder alert! Set the alarm for first lift 🤩";
    if (d.now.snowing) return "It's snowing — goggles on, smile on ❄️";
    if (d.snow.next24 >= 5) return "Fresh snow on the way. Save some legs for it!";
    if (d.now.gust >= 60) return "Gusty up top — check which lifts are running 💨";
    if ((d.now.code === 0 || d.now.code === 1) && d.now.isDay) return "Bluebird skies. Sunnies and suncream 😎";
    if (d.now.temp >= 2) return "Mild out there — expect soft, slushy snow 🍦";
    if (d.now.temp <= -12) return "Properly cold. Layer up and keep moving 🥶";
    return "Decent conditions. Get out there!";
  }

  const key = (id) => `stans-snow-v5:${id}`;
  function readCache(id) {
    try { return JSON.parse(localStorage.getItem(key(id)) || "null"); } catch (_) { return null; }
  }
  function writeCache(id, data) {
    try { localStorage.setItem(key(id), JSON.stringify({ t: Date.now(), data })); } catch (_) {}
  }

  async function fetchResort(resort) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch(buildUrl(resort), { signal: ctrl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return normalise(resort, await res.json());
    } finally {
      clearTimeout(timer);
    }
  }

  // Returns { data, t, source: "live" | "cache" | "stale" } — "stale" means the network failed and old data is shown.
  async function get(id, fresh) {
    const r = await getRaw(id, fresh);
    // Auto mode for the falling-snow animation follows the chosen resort's weather
    if (r.data && AREA && r.data.id === AREA.villages[0].id && window.Stan && Stan.setWeatherSnowing) Stan.setWeatherSnowing(r.source !== "stale" && r.data.now.snowing);
    return r;
  }
  // Forecast saved by the "Update weather" job (weather-<area>.json): a head start on a first visit, and a fallback when Open-Meteo can't be reached.
  const BUNDLE_MAX_MS = 8 * 3600 * 1000;
  let bundle;   // undefined = not tried, null = unavailable
  async function loadBundle() {
    if (bundle !== undefined || !AREA) return bundle || null;
    try {
      const res = await fetch(`weather-${AREA.id}.json`, { cache: "no-cache" });
      if (!res.ok) throw 0;
      bundle = (await res.json()).villages || null;
    } catch (_) { bundle = null; }
    return bundle;
  }
  async function fromBundle(resort) {
    const b = await loadBundle(), e = b && b[resort.id];
    if (!e || !e.raw || Date.now() - e.t > BUNDLE_MAX_MS) return null;
    try { return { data: normalise(resort, e.raw), t: e.t }; } catch (_) { return null; }
  }
  async function getRaw(id, fresh) {
    const resort = RESORTS.find((r) => r.id === id) || RESORTS[0];
    const cached = readCache(resort.id);
    if (!fresh && cached && Date.now() - cached.t < FRESH_MS) return { data: cached.data, t: cached.t, source: "cache" };
    // Very first visit on this phone: show the server-saved forecast at once, and fetch the live one in the background
    if (!fresh && !cached) {
      const b = await fromBundle(resort);
      if (b) {
        fetchResort(resort).then((data) => writeCache(resort.id, data)).catch(() => {});
        return { data: b.data, t: b.t, source: "cache" };
      }
    }
    try {
      const data = await fetchResort(resort);
      writeCache(resort.id, data);
      return { data, t: Date.now(), source: "live" };
    } catch (e) {
      if (cached) return { data: cached.data, t: cached.t, source: "stale" };
      const b = await fromBundle(resort);
      if (b) return { data: b.data, t: b.t, source: "stale" };
      throw e;
    }
  }

  // Resort-reported depths, saved by scripts/update-snow.mjs. Same-origin, so it works offline via the service worker.
  async function report(id) {
    try {
      const res = await fetch("snow-depths.json", { cache: "no-store" });
      if (!res.ok) return null;
      const j = await res.json();
      const r = j.resorts && j.resorts[id];
      if (!r || (r.lower == null && r.upper == null)) return null;
      return { ...r, source: r.source || j.source, fetched: j.updated };
    } catch (_) { return null; }
  }
  const age = (iso) => (iso ? Math.max(0, Math.round((Date.now() - new Date(iso + "T12:00:00")) / 864e5)) : null);

  const peek = (id) => readCache(id);
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 2) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
  };

  window.SnowData = { RESORTS, WMO, get, peek, vibe, ago, report, age };
})();
