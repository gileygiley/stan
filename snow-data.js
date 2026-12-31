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
      "&hourly=snowfall,freezing_level_height,temperature_2m,wind_speed_10m,wind_gusts_10m,weather_code" +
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
    // Strongest gust of a day, from the hourly numbers (null when there are none).
    const gustOn = (date) => {
      const g = (r.hourly.wind_gusts_10m || []).filter((v, k) => v != null && r.hourly.time[k].startsWith(date));
      return g.length ? Math.round(Math.max(...g)) : null;
    };
    // Hour by hour for one day, from the same numbers: [hour, weather code, temperature, snow in cm, wind, gust]. A gap is null; forecasts saved before v320 have no wind.
    const hoursOn = (date) => {
      const h = r.hourly, at = (name, k, d = 0) => { const v = h[name] && h[name][k]; return v == null ? null : +v.toFixed(d); };
      return h.time.flatMap((t, k) => (t.startsWith(date) ? [[+t.slice(11, 13), at("weather_code", k), at("temperature_2m", k), at("snowfall", k, 2), at("wind_speed_10m", k), at("wind_gusts_10m", k)]] : []))
        .filter((x) => x.slice(1).some((v) => v != null));
    };
    const daily = r.daily.time.slice(d0).map((date, j) => ({
      date,
      code: r.daily.weather_code[d0 + j],
      max: Math.round(r.daily.temperature_2m_max[d0 + j]),
      min: Math.round(r.daily.temperature_2m_min[d0 + j]),
      snow: Math.round((r.daily.snowfall_sum[d0 + j] || 0) * 10) / 10,
      wind: r.daily.wind_speed_10m_max[d0 + j] == null ? null : Math.round(r.daily.wind_speed_10m_max[d0 + j]),
      gust: gustOn(date),
      hours: hoursOn(date)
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
      alerts: alertsFor(r, i),
      sky: skyFor(r),
      // Stan's advice for today and for tomorrow. withTip puts the one to show in tip, kit and extra.
      day: r.current.time.slice(0, 10),
      days: [0, 1].map((next) => ({ tip: tipFor(r, next), kit: kitFor(r, next), extra: extraFor(levels.map((l) => l.r), next) })),
      daily
    };
  }


  // Best-time-to-ski tip from the mid-mountain hourly forecast for lift hours (09:00–16:00 resort time). next: 0 = today, 1 = tomorrow.
  const plusDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const pad = (n) => String(n).padStart(2, "0");
  // Weather alerts at mid mountain, for today and for tomorrow. Thresholds are deliberately high so the banner means something.
  // Marcus: nobody needs to know about tomorrow until today's ski day has ended. So each day is judged by itself (tomorrow's gale must not hide
  // today's wind), both are saved, and alertState decides which show. `until` = the last hour a warning is about.
  const DAY_STARTS = 7, DAY_ENDS = 17;      // the ski day, resort time. The latest lifts close before 17:00 in most regions.
  function alertsFor(r, i) {
    const h = r.hourly;
    if (!h || !h.time || i < 0) return [];
    const first = h.time.indexOf(h.time[i].slice(0, 10) + "T00:00");
    if (first < 0) return [];
    // Storms and ice count for the whole day, the rest for the ski day. "from" is where snow and cooling are counted from: now, or for tomorrow the end of today's ski day.
    return [
      ...dayAlerts(h, { from: i, start: Math.max(i, first + DAY_STARTS), end: first + DAY_ENDS, all: i, last: first + 23 }),
      ...dayAlerts(h, { from: Math.max(i, first + DAY_ENDS), start: first + 24 + DAY_STARTS, end: first + 24 + DAY_ENDS, all: first + 24, last: first + 47 })
    ];
  }
  function dayAlerts(h, w) {
    const out = [], at = (arr, k) => (arr && arr[k] != null ? arr[k] : null);
    if (!h.time[w.last]) return out;
    const date = h.time[w.last].slice(0, 10), add = (level, icon, text, more) => out.push({ level, icon, date, until: DAY_ENDS, ...more, text });
    let gust = 0, gustK = w.start, tMin = 99, snow = 0, drop = 0, thunder = false, ice = false;
    for (let k = w.start; k <= w.end; k++) {
      const g = at(h.wind_gusts_10m, k); if (g != null && g > gust) { gust = g; gustK = k; }
      const t = at(h.temperature_2m, k); if (t != null && t < tMin) tMin = t;
    }
    for (let k = w.from; k <= w.end; k++) {
      if (k > w.from) snow += at(h.snowfall, k) || 0;      // each figure is the snow of the hour before
      const a = at(h.temperature_2m, k);
      for (let n = k + 1; a != null && n <= Math.min(k + 12, w.end); n++) { const b = at(h.temperature_2m, n); if (b != null && a - b > drop) drop = a - b; }
    }
    for (let k = w.all; k <= w.last; k++) {
      const c = at(h.weather_code, k);
      if (c === 95 || c === 96 || c === 99) thunder = k;
      if (c === 56 || c === 57 || c === 66 || c === 67) ice = k;
    }
    const hour = (k) => +h.time[k].slice(11, 13);
    gust = Math.round(gust); snow = Math.round(snow);
    if (gust >= 80) add("danger", "🌬️", `very strong gusts up to ${gust} km/h. Exposed lifts may close.`, { at: h.time[gustK].slice(11, 16) });
    else if (gust >= 60) add("warn", "🌬️", `strong gusts up to ${gust} km/h. Expect some lift closures up high.`, { at: h.time[gustK].slice(11, 16) });
    if (snow >= 20) add(snow >= 40 ? "danger" : "warn", "❄️", `heavy snow, about ${snow} cm by ${DAY_ENDS}:00. Poor visibility is likely.`);
    if (tMin <= -15) add("warn", "🥶", `very cold, down to ${Math.round(tMin)}°C. Cover exposed skin.`);
    if (drop >= 8) add("warn", "📉", `temperature set to drop by about ${Math.round(drop)}°C within 12 hours.`);
    if (thunder !== false) add("danger", "⛈️", "thunderstorms possible. Stay off exposed ridges and lifts.", { until: hour(thunder) });
    if (ice !== false) add("warn", "🧊", "freezing rain or drizzle possible. Slopes and paths may turn icy.", { until: hour(ice) });
    return out;
  }

  // Sky and temperature for the ski day, used by the sun guide. After 15:00 it looks at tomorrow.
  function skyFor(r) {
    const nowH = +r.current.time.slice(11, 13);
    let date = r.current.time.slice(0, 10), label = "Today";
    if (nowH >= 15) { const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); date = d.toISOString().slice(0, 10); label = "Tomorrow"; }
    const h = r.hourly, base = h.time.findIndex((t) => t === date + "T00:00");
    if (base < 0 || !h.temperature_2m || !h.weather_code) return null;
    const hours = [9, 11, 13, 15].map((hr) => ({ h: hr, code: h.weather_code[base + hr], temp: h.temperature_2m[base + hr] == null ? null : Math.round(h.temperature_2m[base + hr]) }));
    return { date, label, hours };
  }

  // The hourly scores are kept in the tip, so freshTip can choose again later from the hours that are left.
  function tipFor(r, next) {
    const date = plusDays(r.current.time.slice(0, 10), next), label = next ? "Tomorrow" : "Today";
    const h = r.hourly, base = h.time.findIndex((t) => t === date + "T00:00");
    if (base < 0 || !h.wind_gusts_10m || !h.weather_code) return null;
    const hours = [];
    for (let hr = 9; hr < 16; hr++) {      // the last one is 15:00 to 16:00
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
    return { label, hours };
  }
  const hourNow = () => +new Intl.DateTimeFormat("en-GB", { timeZone: (AREA && AREA.tz) || "Europe/Rome", hour: "2-digit", hourCycle: "h23" }).format(new Date());
  // Writes the tip from the hours still to come: at 13:00 it never recommends the morning. Null when today's skiing is over.
  function freshTip(tip) {
    if (!tip) return null;
    const { label } = tip, all = tip.hours, today = label === "Today", nowH = hourNow();
    if (!all) return today && tip.end <= nowH ? null : tip;      // saved by an older version of the app
    const hours = today ? all.filter((x) => x.hr >= nowH) : all, part = hours.length < all.length;
    if (!hours.length) return null;
    const W = Math.min(3, hours.length), rest = part && hours.length <= 3;      // rest: too little left to choose from
    let best = 0, bestSum = Infinity;
    for (let a = 0; a + W <= hours.length; a++) {
      const sum = hours.slice(a, a + W).reduce((x, y) => x + y.score, 0);
      if (sum < bestSum) { bestSum = sum; best = a; }
    }
    const win = hours.slice(best, best + W), start = win[0].hr, from = today && start === nowH ? "now" : pad(start) + ":00", end = win[W - 1].hr + 1;
    const calm = hours.every((x) => x.score < 1);
    const sunny = win.filter((x) => x.code <= 1).length >= 2;
    const fresh = hours.reduce((x, y) => x + y.snow, 0) >= 1;
    let text;
    if (calm) text = `${label}: good skiing ${part ? "for the rest of the day" : "all day"}${sunny ? " — bluebird" : ""}${fresh ? ", with fresh snow falling" : ""}.`;
    else {
      const trouble = hours.find((x, i) => (rest || i < best || i >= best + W) && x.score >= 2 && x.why);
      text = `${label}: best skiing ${from === "now" ? `from now until ${pad(end)}:00` : `${from}–${pad(end)}:00`}${sunny ? " (sunny)" : ""}.`;
      if (trouble && !rest) text += ` ${trouble.hr > end - 1 ? "Watch for" : "Earlier:"} ${trouble.why} ${trouble.hr > end - 1 ? "from" : "around"} ${pad(trouble.hr)}:00.`;
      // Why this window: say what is good about it, in the order it matters, from the same hourly numbers used to pick it.
      const gMax = Math.max(...win.map((x) => x.gust)), tAvg = win.reduce((x, y) => x + (y.temp == null ? 0 : y.temp), 0) / W;
      const clearHrs = win.filter((x) => x.code <= 2).length, noSnow = win.every((x) => x.snow < 0.2);
      const why = [];
      why.push(gMax < 30 ? `light winds (gusts up to ${gMax} km/h)` : rest ? `gusts up to ${gMax} km/h` : `the lightest winds ${part ? "left today" : "of the day"} (gusts up to ${gMax} km/h)`);
      if (win.every((x) => !(x.code === 45 || x.code === 48) && !((x.code >= 51 && x.code <= 67) || (x.code >= 80 && x.code <= 82)))) why.push(clearHrs >= 2 ? "clear skies and good visibility" : "no fog or rain");
      if (noSnow) why.push("no snowfall");
      if (tAvg <= -1 && tAvg > -15) why.push(`about ${Math.round(tAvg)}°C, cold enough to keep the snow firm`);
      else if (tAvg > -1 && tAvg < 3) why.push(`around ${Math.round(tAvg)}°C, before the snow turns soft`);
      if (rest) text = `${label}, ${from === "now" ? "until" : from + " to"} ${pad(end)}:00${sunny ? " (sunny)" : ""}: ${why.join(", ")}.${trouble ? ` Watch for ${trouble.why}${trouble.hr > nowH ? ` from ${pad(trouble.hr)}:00` : ""}.` : ""}`;
      else text += ` Why: ${why.join(", ")}.`;
    }
    return { label, text, start, end, hours: all };
  }

  // What to wear: from the mid-mountain forecast for lift hours (09:00–16:00). next: 0 = today, 1 = tomorrow
  function kitFor(r, next) {
    const date = plusDays(r.current.time.slice(0, 10), next), label = next ? "Tomorrow" : "Today";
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

  // Pistes that really do run through trees, for days when you can't see much. Worked out with scripts/find-tree-runs.py from the ESA WorldCover 2021
  // satellite tree map (10 m) and our own piste lines: trees on both sides for at least 60% of the run. Sierra Nevada came out at 0%, so it has none.
  // Marked green, blue and red pistes only. Montafon has one because the others found are around separate ski areas or share a number with another run.
  const TREE_RUNS = {
    sestriere: "Gran Pista (red) at Sauze d'Oulx, or La Vallon (blue) at Montgenèvre",
    lech: "208 Waldabfahrt (red) at Oberlech, or the Rendl valley run (red) at St. Anton",
    montafon: "20d (blue) at St. Gallenkirch",
    solden: "7a, 8 and 10 (all blue) above Sölden, or 9 (blue) at Hochoetz by bus",
    ischgl: "1 and 1a (both red), the valley runs down to Ischgl",
    meribel: "Raffort (blue) at Méribel, Folyères (blue) at La Tania or Ours (blue) at Mottaret",
    sierranevada: ""
  };

  // Stan's day plan for the ski day (same day as kitFor): what to pack, lunch inside or outside and which runs to pick, then extra tips.
  // Each extra tip appears only when the forecast calls for it. Several wordings take turns day by day.
  // Rules: never say "today" or "tomorrow" (a saved forecast is moved to the next day, see aged()), no nickname, nothing that rewards speed,
  // and don't repeat what kitFor or alertsFor already say. `night` marks tips for the evening before.
  function extraFor(raws, next) {
    const mid = raws[1] || raws[0], vil = raws[0], top = raws[raws.length - 1];
    const h = mid.hourly, eve = !!next;
    const date = plusDays(mid.current.time.slice(0, 10), next), label = eve ? "Tomorrow" : "Today";
    const base = h.time.indexOf(date + "T00:00");
    if (base < 0 || !h.temperature_2m || !h.weather_code) return null;
    // Values of one hourly series from hour a to hour b of the ski day (negative = the day before), gaps left out
    const span = (r, name, a, b) => ((r.hourly && r.hourly[name]) || []).slice(Math.max(0, base + a), base + b + 1).filter((x) => x != null);
    const total = (l) => l.reduce((x, y) => x + y, 0), mean = (l) => (l.length ? total(l) / l.length : null);
    const hrs = (l, test) => l.filter(test).length;
    const isRain = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82), isSnow = (c) => SNOW_CODES.has(c), isFog = (c) => c === 45 || c === 48;

    const code = span(mid, "weather_code", 9, 16), temp = span(mid, "temperature_2m", 9, 16);
    if (!code.length || !temp.length) return null;
    const lo = Math.min(...temp), hi = Math.max(...temp), gust = Math.max(0, ...span(mid, "wind_gusts_10m", 9, 16));
    const fresh = Math.round(total(span(mid, "snowfall", -6, 8))), falling = total(span(mid, "snowfall", 9, 16));
    const sun = hrs(code, (c) => c <= 1), fog = hrs(code, isFog), grey = hrs(code, (c) => c === 3 || isSnow(c)), rain = hrs(code, isRain), storm = code.some((c) => c >= 95);
    const before = span(mid, "temperature_2m", -12, -7), night = span(mid, "temperature_2m", -4, 8);
    const refrozen = before.length && night.length && Math.max(...before) >= 2 && Math.min(...night) <= -2 && fresh < 3;
    const low = mean(span(vil, "temperature_2m", 9, 11)), high = mean(span(top, "temperature_2m", 9, 11));
    const wetBelow = !rain && hrs(span(vil, "weather_code", 9, 16), isRain) >= 2;

    const day = Math.round(Date.parse(date) / 864e5), pick = (...words) => words[day % words.length];
    const items = [], add = (icon, ...words) => items.push({ icon, text: pick(...words) });
    const snowy = hrs(code, isSnow), murky = fog >= 2 || snowy >= 3 || falling >= 3, flat = !murky && grey >= 5, windy = gust >= 45;

    // In the bag: the useful things first, five at most, always ending with a drink and a snack
    const bag = [];
    if (rain >= 1 || wetBelow || storm) bag.push("a light waterproof");
    if (rain >= 1 || snowy >= 2 || falling >= 1) bag.push("dry spare gloves");
    if (lo <= -8) bag.push("hand warmers");
    if (murky || flat) bag.push("a low-light goggle lens");
    if (sun >= 2) bag.push("sunglasses", "suncream and lip balm");
    if (low != null && high != null && low - high >= 8) bag.push("a thin extra layer for the top");
    const pack = [...bag.slice(0, 4), "water and a snack"];

    // Lunch: the weather from 12:00 to 14:00
    const lc = span(mid, "weather_code", 12, 14), lt = mean(span(mid, "temperature_2m", 12, 14)), lg = Math.max(0, ...span(mid, "wind_gusts_10m", 12, 14));
    const wetLunch = lc.some((c) => isRain(c) || isSnow(c) || c >= 95) || total(span(mid, "snowfall", 12, 14)) >= 0.3, about = lt == null ? "" : `about ${Math.round(lt) || 0}°C`;
    let lunch;
    if (wetLunch) lunch = `Inside. ${lc.some((c) => c >= 95) ? "Thunder is possible" : lc.some(isRain) ? "Rain is likely" : "Snow is likely"} around midday. Huts fill up on days like this, so go early or book.`;
    else if (lg >= 40) lunch = `Inside. Gusts of about ${Math.round(lg)} km/h around midday would soon cool your soup.`;
    else if (lc.some(isFog)) lunch = "Inside. There's no view to miss in the fog, so find somewhere cosy.";
    else if (lt != null && lt <= -8) lunch = `Inside. At ${about}, a warm hut is the better choice.`;
    else if (hrs(lc, (c) => c <= 1) >= 2) lunch = lt != null && lt < -2 ? `Outside if you find a sheltered, sunny terrace. It's ${about}, so keep your jacket on.` : `Outside. Sunny and ${about} around midday, so grab a terrace table early.`;
    else if (lt != null && lt >= 3) lunch = `Outside could work. It's cloudy but mild, ${about}. Keep a jacket handy.`;
    else lunch = "Inside is the safer bet. There's not enough sun around midday to keep a terrace warm.";

    // Where to ski: the one thing that matters most
    const named = AREA && TREE_RUNS[AREA.id], bare = named === "";
    const trees = bare ? "There are hardly any trees here, so pick lower pistes you already know and follow the markers." :
      `Choose tree-lined runs, where the slope is easier to see.${named ? ` Try ${named}. Check it's open and right for your level.` : ""}`;
    let where;
    if (storm) where = "Thunder is possible, so stay low, near a hut or a lift station, and head in early if the sky turns dark.";
    else if (murky) where = `Poor visibility is likely. ${trees} Keep your group close.`;
    else if (windy) where = bare ? "It's windy up high. Lower, sheltered pistes will be more comfortable." : `It's windy up high. Lower runs between trees are more sheltered.${named ? ` Try ${named}. Check it's open and right for your level.` : ""}`;
    else if (flat) where = `Flat light is likely, which hides the bumps. ${trees}`;
    else if (fresh >= 15) where = "Lots of fresh snow, so stay on the marked pistes. Start on easy ones, because deep snow tires legs quickly.";
    else if (refrozen) where = "Yesterday's soft snow froze overnight. Start on easy, sunny slopes and leave steeper ones until they soften.";
    else if (hi >= 4) where = "Ski the lower runs early, then move to higher, shadier slopes as the snow turns heavy.";
    else if (sun >= 3) where = pick("Go high for the views, and follow the sun: the Snow tab shows which slopes catch it, hour by hour.", "Clear up top, so it's a good day for the high runs. The Snow tab shows which slopes get the sun.");
    else where = pick("Nothing in the forecast rules anything out. A nice chance to try a run you haven't skied yet.", "Steady weather, so go wherever you like. Take the first run gently while your legs warm up.");

    const plan = [
      { icon: "🎒", head: "In your bag", text: pack.join(", ").replace(/^./, (x) => x.toUpperCase()) + "." },
      { icon: "🍽️", head: "Lunch", text: lunch },
      { icon: "⛷️", head: "Where to ski", text: where }
    ];

    if (wetBelow) add("⛰️",
      "Rain is likely down in the village, but it looks better higher up. Don't let the drizzle put you off.");
    if (fresh >= 15 && gust < 60 && !storm) add("🤩",
      `About ${fresh} cm overnight! Take wide, relaxed turns and rest often. Read the avalanche bulletin before any ski route.`,
      `About ${fresh} cm overnight! The pistes may turn bumpy by lunch, so enjoy them early. Read the avalanche bulletin before any ski route.`);
    else if (fresh >= 4 && gust < 60 && !storm) add("❄️",
      `About ${fresh} cm of fresh snow overnight. Worth an early start, before it gets carved up.`,
      `A fresh ${fresh} cm or so overnight. Lovely soft pistes first thing, with little piles to dodge later on.`);
    if (refrozen && where.indexOf("Yesterday") < 0) add("🧊", "It thawed yesterday, then froze overnight. The first runs could be icy, so start gently.");
    if (gust >= 35) add("🌬️",
      "Wind chills you most on open chairlifts. Gondolas are the cosier choice.",
      "Check which lifts are running before you cross to another valley, so the wind can't leave you stuck there.");
    if (lo <= -10) add("🧤",
      "Check each other's noses, cheeks and ears on the lift. If skin goes numb or pale, go indoors and warm up.",
      "Keep your phone in an inside pocket. The cold drains batteries, and you'll want it for the way home.",
      "Plan a hot chocolate stop every couple of hours. Warm fingers and toes make happier skiers.");
    if (low != null && high != null && high - low >= 2) add("🔄",
      `It's warmer up high than in the village by about ${Math.round(high - low)}°C. Don't judge the day from your balcony.`);
    if (falling >= 1) add("🥽",
      "Snow in your goggles? Shake it out, and don't rub the inside of the lens while it's wet. That can spoil the anti-fog coating.",
      "Brush the snow off before you go into a hut. It melts fast indoors and leaves you damp for the afternoon.");
    if (sun >= 3) add("😎",
      "Put suncream under your nose and chin too. Fresh snow bounces the sun right back up at you.",
      "Take the group photo while the sky is clear. The big views are at their best.");
    if (sun >= 3 && hi < 3) add("🌇",
      "It gets chilly fast once the sun slips behind the ridge. Keep a warm layer handy for the last runs.",
      "Shady slopes can turn hard and icy late in the day. Save an easy run for the way home.");

    // Looking further ahead, by weekday name so it stays right when the forecast is a day old
    const D = mid.daily, on = D.time.indexOf(date);
    if (on >= 0) {
      const next = [1, 2, 3].map((n) => on + n).filter((k) => D.time[k] && D.weather_code[k] != null);
      const name = (k) => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(D.time[k] + "T12:00:00Z"));
      const dump = next.find((k) => (D.snowfall_sum[k] || 0) >= 8), clear = next.find((k) => D.weather_code[k] <= 1);
      if (dump != null) add("📅", `More snow is on the way: about ${Math.round(D.snowfall_sum[dump])} cm forecast for ${name(dump)}. Save some legs!`);
      else if (clear != null && sun < 3) add("📅", `${name(clear)} looks sunnier. A good one to save for the big views.`);
    }
    if (eve) {
      const n = span(mid, "weather_code", -5, -1), v = span(vil, "temperature_2m", -5, 8);
      if (n.length && hrs(n, (c) => c <= 1) >= 4) items.push({ icon: "✨", night: true, text: "Clear skies this evening. Wrap up, step outside and look for the stars." });
      if (v.length && Math.min(...v) <= -8) items.push({ icon: "🥾", night: true, text: "A cold night is coming. Bring your boots indoors, because warm boots are much easier to get on." });
    }
    return { label, plan, items };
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

  // Puts the nickname into the opening words of one of Stan's lines: "Powder alert! Set…" becomes "Powder alert, Alex! Set…".
  // Only these openings are touched, so weather alerts and safety text always stay plain.
  const OPENINGS = /^(Powder alert|Bluebird skies|Properly cold|Cold one|Mild|Typical winter day)([.!])/;
  const personal = (text, nick) => (nick ? text.replace(OPENINGS, (_, a, b) => `${a}, ${nick}${b}`).replace(/^(Decent conditions)\. Get out there!$/, (_, a) => `${a}. Get out there, ${nick}!`) : text);

  const key = (id) => `stans-snow-v5:${id}`;
  function readCache(id) {
    try { return JSON.parse(localStorage.getItem(key(id)) || "null"); } catch (_) { return null; }
  }
  function writeCache(id, data) {
    try { localStorage.setItem(key(id), JSON.stringify({ t: Date.now(), data })); } catch (_) {}
  }

  // A forecast saved earlier says "Today" and "Tomorrow" as they were then. Move those words to the real day, and drop advice for days that have gone.
  const resortDay = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: (AREA && AREA.tz) || "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
  // The weather warnings as HTML. Which ones show, and "Today" or "Tomorrow", go by the resort's clock now: today's until they are over,
  // tomorrow's only from the end of today's ski day. The hidden ones are in the page too, so redate can bring them out on a page that stays open.
  const alertState = (date, until) => {
    const now = Date.now(), hour = hourNow();
    if (date === resortDay(now)) return hour <= until && !(until === DAY_ENDS && hour >= DAY_ENDS) ? "Today" : "";
    return date === resortDay(now + 864e5) && hour >= DAY_ENDS ? "Tomorrow" : "";
  };
  const safe = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  // The box round them needs the class "alerts": call redate() once it is in the page, to show or hide it.
  const alertsHtml = (list) => (list || []).filter((a) => a.date).map((a) => {
    const w = alertState(a.date, a.until == null ? 23 : a.until);
    return `<div class="alert ${safe(a.level)}${w ? "" : " hidden"}" data-date="${safe(a.date)}" data-until="${a.until == null ? 23 : +a.until}"><span aria-hidden="true">${a.icon}</span><span><b data-day>${w}</b>${a.at ? ` around ${safe(a.at)}` : ""}: ${safe(Stan.units.text(a.text))}</span></div>`;
  }).join("");
  function redate() {
    document.querySelectorAll(".alert[data-date]").forEach((el) => {
      const w = alertState(el.dataset.date, +el.dataset.until), b = el.querySelector("[data-day]");
      if (w && b.textContent !== w) b.textContent = w;
      el.classList.toggle("hidden", !w);
    });
    document.querySelectorAll(".alerts").forEach((box) => box.classList.toggle("hidden", !box.querySelector(".alert:not(.hidden)")));
  }
  setInterval(redate, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) redate(); });

  function aged(d, t) {
    if (!d) return d;
    const today = resortDay(Date.now()), then = resortDay(t);
    const out = { ...d, alerts: Date.now() - t > 6 * 3600e3 ? [] : d.alerts };   // alerts cover the 24 hours after the forecast, so old ones mislead
    if (today === then) return out;
    const days = Math.round((Date.parse(today) - Date.parse(then)) / 864e5);
    const move = (x) => (x && x.label === "Tomorrow" && days === 1 ? { ...x, label: "Today", ...(x.text ? { text: x.text.replace(/^Tomorrow/, "Today") } : {}) } : null);
    out.tip = move(d.tip); out.kit = move(d.kit); out.sky = move(d.sky);
    out.extra = move(d.extra);
    if (out.extra) out.extra.items = out.extra.items.filter((x) => !x.night);
    out.daily = (d.daily || []).filter((x) => x.date >= today);
    return out;
  }

  // What is said about the hours of the day, for the time it is now rather than when the forecast was fetched
  // Marcus: nothing about tomorrow until today's ski day has ended (DAY_ENDS, as for the weather warnings).
  // Goes by the resort's clock now, so a forecast from this morning, or from yesterday, still gives the right day's advice.
  function forNow(d) {
    if (!d.days) return d;      // saved by an older version of the app
    const now = Date.now(), late = hourNow() >= DAY_ENDS, none = { tip: null, kit: null, extra: null };
    if (d.day === resortDay(now)) return { ...d, ...d.days[late ? 1 : 0] };
    if (late || plusDays(d.day, 1) !== resortDay(now)) return { ...d, ...none };
    const { tip, kit, extra } = d.days[1], today = (x) => x && { ...x, label: "Today" };
    return { ...d, tip: today(tip), kit: today(kit), extra: extra && { ...today(extra), items: extra.items.filter((x) => !x.night) } };
  }
  const withTip = (saved) => {
    if (!saved) return saved;
    const d = forNow(saved);
    const x = d.extra, past = x && x.label === "Today" && hourNow() >= 14;      // the lunch advice is for 12:00 to 14:00
    // The units chosen in settings go in here, last of all: everything saved is metric
    const say = (o, ...lists) => { if (!o) return o; const out = { ...o }; lists.forEach((l) => { if (out[l]) out[l] = out[l].map((y) => ({ ...y, text: Stan.units.text(y.text) })); }); return out; };
    const tip = freshTip(d.tip);
    return { ...d, tip: tip && { ...tip, text: Stan.units.text(tip.text) }, kit: say(d.kit, "items"), extra: say(past ? { ...x, plan: x.plan.filter((p) => p.head !== "Lunch") } : x, "plan", "items") };
  };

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
    if (r.data) r.data = withTip(r.data);
    // Auto mode for the falling-snow animation follows the chosen resort's weather
    if (r.data && AREA && r.data.id === AREA.villages[0].id && window.Stan && Stan.setWeatherSnowing) Stan.setWeatherSnowing(r.source !== "stale" && r.data.now.snowing);
    return r;
  }
  // Forecast saved by the "Update weather" job (weather-<area>.json): a head start on a first visit, and a fallback when Open-Meteo can't be reached.
  const BUNDLE_MAX_MS = 8 * 3600 * 1000, BUNDLE_OFFLINE_MS = 48 * 3600 * 1000;   // with no signal an older one beats nothing, and the page says how old it is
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
  async function fromBundle(resort, maxAge = BUNDLE_MAX_MS) {
    const b = await loadBundle(), e = b && b[resort.id];
    if (!e || !e.raw || Date.now() - e.t > maxAge) return null;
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
      // Whichever saved copy is newer: the last one this phone fetched, or the one saved automatically
      const b = await fromBundle(resort, BUNDLE_OFFLINE_MS);
      const best = cached && (!b || cached.t >= b.t) ? cached : b;
      if (best) return { data: aged(best.data, best.t), t: best.t, source: "stale" };
      throw e;
    }
  }

  // Resort-reported depths, saved by scripts/update-snow.mjs. Same-origin, so it works offline via the service worker.
  // `shut` on a village: no source had a recent depth, so it is taken to have no snow and to be closed. Only believed while the sources were asked in the last 36 hours:
  // an old saved copy, or a job that has stopped, says nothing about the resort.
  const SHUT_MS = 36 * 36e5, isShut = (r) => !!(r && r.shut && r.tried && Date.now() - Date.parse(r.tried) < SHUT_MS);
  async function depthFile() {
    try {
      const res = await fetch("snow-depths.json", { cache: "no-store" });
      if (!res.ok) return null;
      const j = await res.json();
      for (const r of Object.values(j.resorts || {})) if (r.shut && !isShut(r)) delete r.shut;
      return j;
    } catch (_) { return null; }
  }
  async function report(id) {
    try {
      const j = await depthFile();
      const r = j.resorts && j.resorts[id];
      if (!r || (r.lower == null && r.upper == null && !r.shut)) return null;
      return { ...r, source: r.source || j.source, fetched: j.updated };
    } catch (_) { return null; }
  }

  // ---- The region's villages side by side, for "Best for weather and snow" (resort-pick.js). One request for all of them, so every number comes from the same forecast. ----
  const PICK_KEY = AREA ? `stans-pick:${AREA.id}` : "", DAY = 864e5;
  const shrink = (raws) => ResortPick.summarise(raws, [0, 1, 2].map((n) => resortDay(Date.now() + n * DAY)));
  async function fetchAll() {
    const spots = RESORTS.flatMap((v) => v.elev.slice(1).map((e) => ({ lat: v.lat, lon: v.lon, e })));      // mid mountain and top
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch("https://api.open-meteo.com/v1/forecast" +
        `?latitude=${spots.map((s) => s.lat).join(",")}&longitude=${spots.map((s) => s.lon).join(",")}&elevation=${spots.map((s) => s.e).join(",")}` +
        "&hourly=snowfall,temperature_2m,wind_gusts_10m,weather_code&timezone=Europe%2FRome&forecast_days=3&past_days=1&wind_speed_unit=kmh", { signal: ctrl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const raw = await res.json();
      if (!Array.isArray(raw) || raw.length !== spots.length) throw new Error("unexpected answer");
      let i = 0;
      const data = {};
      for (const v of RESORTS) data[v.id] = shrink(raw.slice(i, i += v.elev.length - 1));
      return data;
    } finally { clearTimeout(timer); }
  }
  // The newest saved comparison: the last one this phone fetched, or the forecast file saved by the "Update weather" job
  async function savedCompare() {
    let own = null, file = null;
    try { own = JSON.parse(localStorage.getItem(PICK_KEY) || "null"); } catch (_) {}
    const b = await loadBundle();
    if (b) {
      const newest = Math.max(...RESORTS.map((v) => (b[v.id] && b[v.id].t) || 0)), data = {};
      let t = newest;
      for (const v of RESORTS) {
        const e = b[v.id];
        if (!e || !e.raw || newest - e.t > 2 * 3600e3) continue;      // the job kept an older forecast for this one: not a fair comparison
        try { data[v.id] = shrink(e.raw.slice(1)); t = Math.min(t, e.t); } catch (_) {}
      }
      if (Object.keys(data).length > 1) file = { t, data };
    }
    const best = own && own.data && (!file || own.t >= file.t) ? own : file;
    return best && Date.now() - best.t < BUNDLE_OFFLINE_MS ? best : null;
  }
  // `show(result)` is called with the saved comparison first, if there is one, and again with a fresh one. result = {t, day, from, date, pick, stale}
  // The day is today until 15:00 (only the hours that are left), then tomorrow, with too few lift hours left to compare after that.
  async function compare(fresh, show) {
    if (RESORTS.length < 2) return;
    const shape = (s, stale) => {
      const h = hourNow(), late = h >= 15, date = resortDay(Date.now() + (late ? DAY : 0)), from = late ? ResortPick.FIRST : Math.max(ResortPick.FIRST, h);
      return { t: s.t, day: late ? "Tomorrow" : "Today", date, from, stale, pick: ResortPick.pick(RESORTS, s.data, date, from, depths && depths.resorts, resortDay(Date.now())) };
    };
    const [saved, depths] = await Promise.all([savedCompare(), depthFile()]);
    if (saved) show(shape(saved, false));
    if (!fresh && saved && Date.now() - saved.t < FRESH_MS) return;
    try {
      const s = { t: Date.now(), data: await fetchAll() };
      try { localStorage.setItem(PICK_KEY, JSON.stringify(s)); } catch (_) {}
      show(shape(s, false));
    } catch (_) { show(saved ? shape(saved, true) : null); }
  }
  const age = (iso) => (iso ? Math.max(0, Math.round((Date.now() - new Date(iso + "T12:00:00")) / 864e5)) : null);

  const peek = (id) => { const c = readCache(id); return c && { ...c, data: withTip(aged(c.data, c.t)) }; };
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 2) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
  };

  // How many snowflakes to draw on the cloud for a day's snowfall in cm: 0 = none, 1 = a dusting ... 5 = 20 cm or more.
  const flakes = (cm) => (!(cm > 0) ? 0 : cm < 2 ? 1 : cm < 5 ? 2 : cm < 10 ? 3 : cm < 20 ? 4 : 5);
  // The hours of a day that are still to come: all of them, except today, by the resort's clock
  const hoursLeft = (x) => { const now = x.date === resortDay(Date.now()) ? hourNow() : 0; return (x.hours || []).filter((h) => h[0] >= now); };
  window.SnowData = { hoursLeft, flakes, RESORTS, WMO, get, peek, alertsHtml, redate, current: withTip, hourNow, compare, vibe, personal, ago, report, age };
})();
