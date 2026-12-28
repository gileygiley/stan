// Compares the villages of one region by weather and reported snow depth, for "Best for weather and snow" under Snow > Where to ski. Browser and node, no page access.
// It never says that lifts are open or that the snow is safe: neither the forecast nor a depth report can know.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ResortPick = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const FIRST = 9, LAST = 15;      // lift hours: the last one is 15:00 to 16:00
  const ALIKE = 0.4;               // resorts whose scores are this close count as equally good
  const POOR = 2.5;                // from here on the weather is poor, however it compares
  const THIN = 20, ENOUGH = 40;    // cm. Under THIN counts as thin, like the route page (THIN_CM in route-checks.js). Above ENOUGH more snow changes nothing.
  const RECENT = 3;                // days, the same as DEPTH_DAYS in route-checks.js. An older depth isn't used: that resort is neither marked down nor up, and the card says so.
  const isRain = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82), isSnow = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86;
  const isFog = (c) => c === 45 || c === 48, isStorm = (c) => c >= 95;
  const mean = (l) => l.reduce((x, y) => x + y, 0) / l.length;
  const median = (l) => { const s = [...l].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // Keeps the few numbers needed from Open-Meteo's answers for mid mountain and the top: {date: {fresh, hours: [[hour, [code, temp, gust, snow] mid, [...] top]]}}
  function summarise(raws, dates) {
    const out = {};
    for (const date of dates) {
      const at = raws.map((r) => r.hourly.time.indexOf(date + "T00:00"));
      if (at.some((x) => x < 0)) continue;
      const hours = [];
      for (let h = FIRST; h <= LAST; h++) {
        const lv = raws.map((r, i) => ["weather_code", "temperature_2m", "wind_gusts_10m", "snowfall"].map((n) => r.hourly[n][at[i] + h]));
        if (lv.every((x) => x[0] != null && x[1] != null && x[2] != null)) hours.push([h, ...lv]);
      }
      let fresh = 0;
      for (let k = Math.max(0, at[0] - 8); k < at[0] + FIRST; k++) fresh += raws[0].hourly.snowfall[k] || 0;      // 16:00 the day before to 09:00
      if (hours.length === LAST - FIRST + 1) out[date] = { fresh, hours };
    }
    return out;
  }

  // How unpleasant one hour is at one height: 0 = calm and clear. Same worries as Stan's "best skiing" tip in snow-data.js, but without steps.
  function trouble([code, temp, gust, snow]) {
    let s = Math.min(5, Math.max(0, (gust - 20) * 0.08));
    if (isStorm(code)) s += 4;
    else if (isFog(code) || isRain(code)) s += 3;
    else if (isSnow(code)) s += 1 + Math.min(1.5, snow || 0);
    else if (code === 3) s += 0.6;
    else if (code === 2) s += 0.2;
    if (temp > 2) s += Math.min(2, (temp - 2) / 3);
    if (temp < -10) s += Math.min(2.5, (-10 - temp) / 4);
    return s;
  }

  const cover = (cm) => (cm >= ENOUGH ? 0 : cm >= THIN ? (ENOUGH - cm) / 20 : 1 + ((THIN - cm) / THIN) * 3);      // 0 = plenty, 1 = 20 cm, 4 = bare

  // The reported depth where people ski: mid mountain and the top, or the bottom and the top when mid mountain isn't given. rep = one entry of snow-depths.json.
  // Judged by each figure's own date (asOf), because the source can repeat an old figure under a new report date. Answers null when there is no recent one.
  function depth(rep, today) {
    if (!rep) return null;
    const at = (k) => (rep.asOf && rep.asOf[k]) || rep.reported, ok = (k) => typeof rep[k] === "number" && at(k) && Date.parse(today) - Date.parse(at(k)) <= RECENT * 864e5;
    const used = [ok("mid") ? "mid" : "lower", "upper"].filter(ok);
    if (!used.length) return null;
    const bad = (k) => rep.unreliable && rep.unreliable[k], low = (k) => (bad(k) && typeof bad(k).old === "number" ? Math.min(rep[k], bad(k).old) : rep[k]);      // a figure that jumped: count on the lower one
    const cms = used.map(low);
    return { at: used.map((k) => [k, rep[k]]), min: Math.min(...cms), cost: mean(cms.map(cover)), date: used.map(at).sort()[0], unsure: used.some((k) => !!bad(k)) };
  }

  function rate(v, day, from, rep, today) {
    const hours = day.hours.filter((x) => x[0] >= from);
    if (!hours.length) return null;
    const count = (test) => hours.filter((x) => x.slice(1).some((l) => test(l[0]))).length;      // at either height
    const r = {
      id: v.id, name: v.name.replace(/ \(by bus\)$/, ""), bus: / \(by bus\)$/.test(v.name), n: hours.length,
      gust: Math.round(Math.max(...hours.flatMap((x) => x.slice(1).map((l) => l[2])))), temp: mean(hours.map((x) => x[1][1])), wind: mean(hours.flatMap((x) => x.slice(1).map((l) => l[2]))),
      sun: hours.filter((x) => x[1][0] <= 1).length, fog: count(isFog), rain: count(isRain), storm: count(isStorm), snowy: count(isSnow),
      snow: hours.reduce((s, x) => s + (x[1][3] || 0), 0), fresh: day.fresh
    };
    r.shut = !!(rep && rep.shut);      // no recent depth from any source: taken to have no snow and to be closed (set by scripts/update-snow.mjs)
    r.depth = r.shut ? null : depth(rep, today);
    r.cost = r.depth ? r.depth.cost : 0;
    r.weather = mean(hours.flatMap((x) => x.slice(1).map(trouble))) - Math.min(0.5, day.fresh / 20);
    r.score = r.weather + r.cost;
    const mid = hours.map((x) => x[1][0]);
    r.icon = r.storm ? "⛈️" : r.fog >= 2 ? "🌫️" : r.rain >= 2 ? "🌧️" : r.snowy >= 2 ? "🌨️" : r.sun * 2 >= r.n ? "☀️" : r.sun || mid.filter((c) => c === 2).length * 2 >= r.n ? "⛅" : "☁️";
    return r;
  }

  const names = (l, word) => (l.length < 2 ? l.map((x) => x.name).join("") : l.slice(0, -1).map((x) => x.name).join(", ") + ` ${word} ` + l[l.length - 1].name);
  const thinOne = (x) => !!x.depth && x.depth.min < THIN;
  const hrs = (n) => `${n} hour${n === 1 ? "" : "s"}`;

  // What the good ones have over the rest, most important first. Judged by the weakest of the good ones, so it is true for each of them.
  function reasons(good, rest) {
    const worst = (k) => Math.max(...good.map((x) => x[k])), least = (k) => Math.min(...good.map((x) => x[k])), usual = (k) => median(rest.map((x) => x[k]));
    const out = [], thinnest = rest.filter((x) => x.depth).sort((a, b) => a.depth.min - b.depth.min)[0];
    if (usual("cost") - worst("cost") >= 0.75 && good.every((x) => x.depth) && thinnest) {
      const cm = Math.min(...good.map((x) => x.depth.min));
      out.push(cm - thinnest.depth.min >= 10 ? `deeper snow (at least ${cm} cm reported, against ${thinnest.depth.min} cm at ${thinnest.name})` : "better snow cover");
    }
    if (!worst("storm") && usual("storm")) out.push("no thunderstorms forecast");
    if (usual("wind") - worst("wind") >= 5) {
      const windiest = rest.reduce((a, b) => (b.gust > a.gust ? b : a));
      out.push("lighter wind" + (windiest.gust - worst("gust") >= 8 ? ` (gusts up to ${worst("gust")} km/h, against ${windiest.gust} km/h at ${windiest.name})` : " for most of the day"));
    }
    if (usual("rain") - worst("rain") >= 1) out.push(worst("rain") ? "less rain" : "no rain");
    if (usual("fog") - worst("fog") >= 1) out.push(worst("fog") ? "less fog" : "no fog");
    if (least("sun") - usual("sun") >= 1) out.push(`more sun (about ${hrs(least("sun"))})`);
    if (usual("snow") - worst("snow") >= 2) out.push("less snow falling");
    if (usual("temp") > 2 && usual("temp") - worst("temp") >= 1.5) out.push("cooler air to keep the snow firmer");
    if (usual("temp") < -10 && least("temp") - usual("temp") >= 1.5) out.push("milder temperatures");
    if (least("fresh") - usual("fresh") >= 4) out.push(`more fresh snow overnight (about ${Math.round(least("fresh"))} cm)`);
    return out.slice(0, 3);
  }

  // villages: [{id, name}], data: {id: summarise(...)}, depths: the `resorts` part of snow-depths.json or null, today: "YYYY-MM-DD" in the resort.
  // Answers {title, text, list: [{..., top}]} or null when fewer than two can be compared.
  function pick(villages, data, date, from, depths, today) {
    const all = villages.map((v) => (data[v.id] && data[v.id][date] ? rate(v, data[v.id][date], from, depths && depths[v.id], today) : null)).filter(Boolean).sort((a, b) => a.score - b.score);
    if (all.length < 2) return null;
    // Resorts taken to be closed are never recommended or compared with. They stand at the bottom of the list.
    const list = all.filter((x) => !x.shut), shut = all.filter((x) => x.shut), last = shut.map((x) => ({ ...x, thin: false, top: false }));
    const left = shut.length ? ` ${shut.length > 3 ? `${shut.length} resorts are` : names(shut, "and") + (shut.length > 1 ? " are" : " is")} left out: no recent snow depth was found, so Stan assumes no snow and closed.` : "";
    if (!list.length) return { title: "Nowhere to recommend", text: "No recent snow depth was found for any resort here, so Stan assumes there is no snow and they are closed. Check the official reports.", poor: false, list: last };
    if (list.length < 2) return { title: list[0].name, text: "It's the only resort here with a recent snow depth report." + (thinOne(list[0]) ? " Snow is reported thin, so expect stones or bare patches." : "") + (list[0].gust >= 60 ? ` Gusts could reach ${list[0].gust} km/h, so some lifts may close.` : "") + left, poor: false, list: [{ ...list[0], thin: thinOne(list[0]), top: true }, ...last] };
    const good = list.filter((x) => x.score - list[0].score < ALIKE), rest = list.slice(good.length);
    const poor = list.every((x) => x.weather >= POOR), thin = thinOne, blind = list.every((x) => !x.depth);
    const why = rest.length ? reasons(good, rest) : [], because = why.length ? why.slice(0, -1).join(", ") + (why.length > 1 ? " and " : "") + why[why.length - 1] : poor ? "slightly better overall" : blind ? "the best mix of wind, sky and temperature" : "the best mix of weather and snow cover";
    const gust = Math.max(...good.map((x) => x.gust)), wet = good.some((x) => x.rain);
    let title, text;
    if (!rest.length) {
      title = poor ? "Poor weather everywhere" : "Little between them";
      text = poor ? "No resort looks better than the others." : `${blind ? "The weather looks" : "Weather and snow cover add up to"} much the same everywhere, so pick the one whose runs you like best.`;
    } else {
      const skip = good.length > 3 && rest.length <= 2;
      title = skip ? `Anywhere but ${names(rest, "or")}` : names(good, "or");
      if (skip) text = `The others look much alike, with ${because}.`;
      else text = poor ? `Poor weather everywhere, but ${good.length > 1 ? "these look" : "this looks"} the least bad: ${because}.` : `Why: ${because}.`;
      if (poor && skip) text = "Poor weather everywhere. " + text;
      if (!poor && good.some((x) => x.weather >= POOR)) text += " The weather there won't be great, though.";      // chosen for its snow
    }
    const allThin = list.every(thin), bare = good.filter(thin), unknown = good.filter((x) => !x.depth);
    if (allThin || bare.length) text += ` Snow is reported thin ${allThin ? "everywhere" : bare.length > 3 ? "at most of them" : "at " + names(bare, "and")}, so expect stones or bare patches.`;
    if (poor && !wet && !bare.length) text += " Lower, sheltered runs will be more comfortable.";
    if (gust >= 60) text += text.includes(`up to ${gust} km/h`) ? " Some lifts may still close." : ` Gusts could reach ${gust} km/h${rest.length ? " even there" : ""}, so some lifts may close.`;
    if (blind) text += " There are no recent snow depth reports, so this goes by the weather only.";
    else if (unknown.length && rest.length) text += ` There's no recent snow depth report for ${unknown.length > 3 ? "some of them" : names(unknown, "or")}, so check the cover first.`;
    const bus = good.filter((x) => x.bus);
    if (rest.length && good.length <= 3 && bus.length) text += ` You need the bus for ${names(bus, "and")}.`;
    return { title, text: text + left, poor, list: [...list.map((x, i) => ({ ...x, thin: thin(x), top: !!rest.length && i < good.length })), ...last] };
  }

  return { summarise, pick, FIRST, LAST };
});
