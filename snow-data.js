// Live snow + weather for the Via Lattea resorts, from Open-Meteo (https://open-meteo.com, CC BY 4.0).
// Weather/snowfall come from the model. Snow DEPTH comes from snow-depths.json (resort-reported, refreshed by a GitHub Action);
// the model's own snow_depth returned 0 m in the Alps so it is not used.
(() => {
  "use strict";

  // elev = [village, mid, top] in metres (approximate; Open-Meteo downscales the forecast to each height)
  const RESORTS = [
    { id: "sestriere", name: "Sestriere", lat: 44.9578, lon: 6.8794, elev: [2035, 2400, 2700] },
    { id: "sauze", name: "Sauze d'Oulx", lat: 45.0289, lon: 6.8631, elev: [1510, 2000, 2500] },
    { id: "sansicario", name: "Sansicario", lat: 44.9546, lon: 6.8083, elev: [1700, 2000, 2350] },
    { id: "cesana", name: "Cesana", lat: 44.9578, lon: 6.7994, elev: [1350, 1800, 2300] },
    { id: "claviere", name: "Claviere", lat: 44.9333, lon: 6.7500, elev: [1760, 2000, 2300] },
    { id: "montgenevre", name: "Montgenèvre", lat: 44.9333, lon: 6.7167, elev: [1860, 2250, 2650] },
    { id: "pragelato", name: "Pragelato", lat: 44.9833, lon: 6.9333, elev: [1520, 2000, 2300] }
  ];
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
      "&hourly=snowfall,freezing_level_height" +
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
      daily
    };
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

  const key = (id) => `stans-snow-v3:${id}`;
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
    const resort = RESORTS.find((r) => r.id === id) || RESORTS[0];
    const cached = readCache(resort.id);
    if (!fresh && cached && Date.now() - cached.t < FRESH_MS) return { data: cached.data, t: cached.t, source: "cache" };
    try {
      const data = await fetchResort(resort);
      writeCache(resort.id, data);
      return { data, t: Date.now(), source: "live" };
    } catch (e) {
      if (cached) return { data: cached.data, t: cached.t, source: "stale" };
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
      return { ...r, source: j.source, fetched: j.updated };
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
