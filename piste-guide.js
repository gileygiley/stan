// The Pistes page: joins the mapped pistes (pistes-lines-<region>.json) with the reviews in piste-notes.json. No page access, also runs in node.
// piste-notes.json, for each region:
//   src       id: [name, address] of every guide or review used
//   villages  village id: [summary, [src ids]]
//   move      village id: [piste keys] where the nearest village isn't the one a piste belongs to
//   out       areas to leave out because they aren't part of the region: [south, west, north, east]
//   parts     ski areas in the region that number their pistes separately: id: [[south, west, north, east], village id or "", name to show or nothing], id goes in front of the key
//   pistes    piste key: [summary, who it suits, levels (b, i, a), [src ids]]
//   codes     name in lower case: code on the official map, where the map data doesn't have it ("Z-1")
//   names     piste key: name that the sources give a piste the map only has a number for
// A piste's key is "#12" for its number, else "n:" and its name in lower case. Regions with several `zones` put the zone in front ("gurgl:#22").
// The same number or name used again more than FAR away is another piste: it gets "@" and its nearest village at the end ("#1@stuben").
// Never write a summary without a source: pistes without one describe themselves from their colour and steepness.
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(); else root.PisteGuide = make(); })(this, () => {
  const RANK = "gbrk";
  const PART = "alta|bassa|media|bis|tris|stadio|superiore|inferiore|dx|sx|golf|variante|bassa variante|alta variante|upper|lower|top|bottom";
  const BARE = new RegExp(`^(?:piste|pista|p\\.?)?\\s*(\\d{1,4})[a-z]?(?:\\s*(?:${PART}))*(?:\\s+(?:${PART}))*$`, "i");
  const ENDING = new RegExp(`(?:\\s+(?:${PART}))+$`, "i");
  const FAR = 4000;
  const metres = (a, b) => Math.hypot((b[1] - a[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180), (b[0] - a[0]) * 110574);
  const length = (p) => { let m = 0; for (let i = 1; i < p.length; i++) m += metres(p[i - 1], p[i]); return m; };
  // The number from the map's own number field, else from a name that is only a number. "3 Fournéous" and "4 Vents" are names, not numbers 3 and 4.
  const numOf = (r) => { const f = String(r.f || "").trim().match(/^(\d{1,4})(?!\d)/), n = String(r.n || "").trim(), m = n.match(BARE) || n.match(/^(\d{2,4})[\s-]/); return f ? f[1] : m ? m[1] : ""; };
  // Codes with letters in the map's number field: "KN alta" is KN, "t 26" is T 26
  const codeOf = (r) => { const m = String(r.f || "").trim().match(/^([a-z]{1,2})(?:\s?0?(\d{1,3}))?(?![a-z\d])/i); return m ? m[1].toUpperCase() + (m[2] ? " " + m[2] : "") : ""; };
  const nameOf = (r) => {
    let n = String(r.n || "").trim().replace(ENDING, "").trim();
    const f = String(r.f || "").trim(), own = f && n.match(/^(\d{1,4})[a-z]?[\s/-]+(?=\S)/);      // "1 Idalp - Mittelstation" for piste 1
    if (own && f.startsWith(own[1])) n = n.slice(own[0].length);
    return BARE.test(n) || /^\d{2,4}[a-z]?[\s-]/.test(n) ? "" : n;
  };

  const plain = (n) => n.toLowerCase().replace(/[^\p{L}\d]/gu, "");
  const inside = (b, at) => at[0] > b[0] && at[1] > b[1] && at[0] < b[2] && at[1] < b[3];
  const nearest = (area, at) => area.villages.map((t) => [metres(at, [t.lat, t.lon]), t.id]).sort((a, b) => a[0] - b[0])[0][1];

  function build(area, runs, notes, zoneOf) {
    const N = { src: {}, villages: {}, move: {}, pistes: {}, ...(notes || {}) }, by = new Map(), main = area.zones && area.zones[0].id;
    for (const r of runs || []) {
      if (!r || !RANK.includes(r.c || "-") || !(r.p || []).length || /skiroute|ski route/i.test(r.n || "")) continue;
      const mid = r.p[r.p.length >> 1], num = numOf(r), name = nameOf(r);
      if ((N.out || []).some((b) => inside(b, mid))) continue;
      if (!num && !name) continue;
      const part = Object.keys(N.parts || {}).find((k) => inside(N.parts[k][0], mid)) || "";
      const zone = area.zones && zoneOf ? zoneOf(area, mid[0], mid[1]) : "", pre = part ? part + ":" : zone && zone !== main ? zone + ":" : "";
      let key = pre + (num ? "#" + num : "n:" + name.toLowerCase());
      const apart = (k) => { const o = by.get(k); return o && metres([o.y / o.len, o.x / o.len], mid) > FAR; };
      if (apart(key)) key += "@" + nearest(area, mid);
      const e = by.get(key) || { key, pre, home: part && N.parts[part][1], part: (part && N.parts[part][2]) || "", num, code: "", name: "", names: {}, len: 0, by: {}, y: 0, x: 0, hi: 0, lo: 0, steep: 0 };
      const l = length(r.p) || 1;
      // The plain number's own name comes before those of its branches ("Schwefeltobel" on 6a), and "Variante Olga" on 13b isn't the name of 13
      if (name) e.names[name] = (e.names[name] || 0) + (num && /[a-z]/i.test(r.f || "") ? (/^variante /i.test(name) ? 0 : l / 1e6) : l);
      if (!num) e.code = (N.codes || {})[name.toLowerCase()] || e.code || codeOf(r);
      e.len += l; e.by[r.c] = (e.by[r.c] || 0) + l; e.y += mid[0] * l; e.x += mid[1] * l;
      if (r.e && r.e[0] > r.e[1]) {
        e.hi = Math.max(e.hi, r.e[0]); e.lo = e.lo ? Math.min(e.lo, r.e[1]) : r.e[1];
        if (l > 250) e.steep = Math.max(e.steep, (r.e[0] - r.e[1]) / l);       // short pieces give silly figures
      }
      by.set(key, e);
    }
    for (const e of by.values()) e.name = Object.keys(e.names).filter((n) => e.names[n]).sort((a, b) => e.names[b] - e.names[a])[0] || (N.names || {})[e.key] || "";
    // A code on more than one piste says nothing about which one it is, and one that is in the name already isn't said twice
    const all = [...by.values()], shared = all.filter((e) => e.code && (all.some((o) => o !== e && o.code === e.code) || e.name.replace(/\s/g, "").includes(e.code.replace(/\s/g, ""))));
    for (const e of shared) e.code = "";
    // One piste mapped partly with and partly without its number
    for (const e of [...by.values()]) {
      if (e.num) continue;
      const twin = [...by.values()].find((o) => o.num && o.pre === e.pre && Object.keys(o.names).some((n) => n.toLowerCase() === e.name.toLowerCase()) && metres([o.y / o.len, o.x / o.len], [e.y / e.len, e.x / e.len]) < 2500);
      if (!twin) continue;
      for (const c in e.by) twin.by[c] = (twin.by[c] || 0) + e.by[c];
      twin.len += e.len; twin.y += e.y; twin.x += e.x; twin.steep = Math.max(twin.steep, e.steep);
      if (e.hi) { twin.hi = Math.max(twin.hi, e.hi); twin.lo = twin.lo ? Math.min(twin.lo, e.lo) : e.lo; }
      by.delete(e.key);
    }
    const moved = {}; for (const v in N.move) for (const k of N.move[v]) moved[k] = v;
    const pistes = [...by.values()].map((e) => {
      const cols = Object.keys(e.by).sort((a, b) => e.by[b] - e.by[a]), c = cols[0], hard = Math.max(...cols.map((x) => RANK.indexOf(x))), s = e.steep;
      const v = moved[e.key] || e.home || nearest(area, [e.y / e.len, e.x / e.len]);
      // Without a review: by colour and steepness. Anything with a harder part counts as that harder colour's level too, so a beginner is never sent there.
      let who, level;
      if (hard === 3) { who = c === "k" ? "advanced skiers" : "confident intermediates, and advanced on the black parts"; level = c === "k" ? "a" : "ia"; }
      else if (hard === 2) { who = s >= 0.27 ? "confident intermediates" : c === "r" ? "intermediates" : "early intermediates, and confident ones on the red parts"; level = s >= 0.27 ? "ia" : "i"; }
      else if (hard === 1) { who = s >= 0.2 ? "beginners who are confident on blues" : "beginners who can link turns"; level = s >= 0.2 ? "i" : "bi"; if (s >= 0.2) who = "early intermediates"; }
      else { who = "beginners"; level = "b"; }
      const feel = !s ? "" : s < 0.12 ? "gentle" : s < 0.2 ? "easy slope" : s < 0.27 ? "medium steep" : s < 0.36 ? "steep in places" : "very steep in places";
      const n = N.pistes[e.key];
      return { key: e.key, part: e.part, num: e.num, code: e.code, name: e.name, title: e.name && (e.num || e.code) ? `${e.name} (${e.num || e.code})` : e.name || "Piste " + e.num, cols, v, hi: e.hi, lo: e.lo, feel, also: e.num ? Object.keys(e.names).filter((n) => e.names[n] && plain(n) !== plain(e.name)) : [],
        who: n ? n[1] : who, level: n ? n[2] : level, note: n ? { text: n[0], src: n[3] } : null };
    });
    pistes.sort((a, b) => (a.num && b.num ? a.num - b.num : a.num ? -1 : b.num ? 1 : a.name.localeCompare(b.name, "en")));
    return { src: N.src, villages: N.villages, pistes, unused: Object.keys(N.pistes).concat(Object.keys(moved), Object.keys(N.names || {})).filter((k) => !by.has(k)) };
  }
  return { build };
});
