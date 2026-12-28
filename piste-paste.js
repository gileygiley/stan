// Finds pistes in a pasted text, such as the day's list from Carv, for the Piste Passport. No page access, also runs in node. The text never leaves the phone.
// It only recognises pistes that are in the passport, by number ("piste 3", "68 bassa", "27bis"), name ("Baby dx") or the code on the map ("KA").
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(); else root.PistePaste = make(); })(this, () => {
  const END = "alta|bassa|media|superiore|inferiore|dx|sx|bis|tris|stadio|upper|lower|mid|top|bottom";
  const ENDING = new RegExp(`(?:\\s+(?:${END}))+$`), LEAD = "piste|pista|run|slope|trail|nr\\.?|no\\.?|n\\.|#";
  const NUM = new RegExp(`^(?:(?:${LEAD})\\s*)*(\\d{1,4})\\s*(?:[a-z]|(?:\\s*(?:${END}))+)?$`);
  // Lower case, no accents, plain quotes, single spaces
  const plain = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ß/g, "ss").replace(/[\u2018\u2019`´]/g, "'").replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ").trim();
  const bare = (t) => plain(t).replace(ENDING, "");
  const tidy = (t) => t.replace(/^[\s\-•*·:;"'“”✓✔]+|[\s\-•*·:;.!"'“”]+$/g, "");

  // pistes: the passport's entries {key, num, name, v, zone, names: [every name on the map], codes: [letter codes on the map]}
  // villages: [{id, name, zone}]. Answers {found: [{p, sure}], missed: [text]}; sure = false when the same number or name exists in several places and the text doesn't say which.
  function read(text, pistes, villages) {
    const nums = new Map(), names = new Map(), put = (m, k, p) => { if (!k) return; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(p); };
    for (const p of pistes) {
      if (p.num) put(nums, String(+p.num), p);
      for (const n of [p.name, ...(p.names || [])]) { put(names, plain(n), p); put(names, bare(n), p); }
      for (const c of p.codes || []) put(names, plain(c), p);
    }
    const look = (raw) => {
      const t = tidy(plain(raw)).replace(/\s*(?:[x×]\s*\d+|\d+\s*[x×])$/, ""); if (!t) return null;
      if (names.has(t)) return names.get(t);
      const m = NUM.exec(t); if (m) return nums.get(String(+m[1])) || null;
      const u = t.replace(new RegExp(`^(?:(?:${LEAD})\\s+)+`), "");
      return names.get(u) || names.get(bare(u)) || null;
    };
    // A piece as it stands, then without what is in brackets, then its parts: "KA - Kandahar Agnelli", "5 Kandahar", "Kandahar (5)"
    const match = (raw) => {
      const whole = look(raw); if (whole) return whole;
      const end = /^(.*\S)\s*\(([^()]*)\)\s*$/.exec(raw), name = end && look(end[1]), num = end && look(end[2]);
      if (name && num) { const both = [...name].filter((p) => num.has(p)); if (both.length) return new Set(both); }
      if (name) return name;
      const noBr = raw.replace(/\([^)]*\)/g, " "), a = look(noBr); if (a) return a;
      const parts = noBr.split(/\s+[-\u2010-\u2015/|]\s+|:\s+/).filter((x) => x.trim()), hits = parts.length > 1 ? parts.map(look).filter(Boolean) : [];
      if (hits.length) { const both = [...hits[0]].filter((p) => hits.every((h) => h.has(p))); return both.length ? new Set(both) : hits[hits.length - 1]; }
      const lead = /^\s*(?:(?:piste|pista|run)\s+)?(\d{1,4}[a-z]?)\s+(\D.*)$/i.exec(noBr);
      return lead ? look(lead[2]) : null;
    };
    const near = (villages || []).map((v) => ({ ...v, t: plain(v.name).replace(/\s*\(.*$/, "") })).filter((v) => v.t);
    const found = new Map(), missed = []; let zone = "";
    const take = (set) => {
      let c = [...set]; if (c.length > 1 && zone) { const z = c.filter((p) => p.zone === zone); if (z.length) c = z; }
      for (const p of c) found.set(p, found.get(p) || c.length === 1);
    };
    // "Today's recorded pistes at Sestriere were Jolly": only what comes after the verb is a list
    const VERB = /^.*\b(?:were|was|included|skied|rode|recorded|did)\b:?\s+(?:on\s+)?/i;
    const lines = String(text || "").slice(0, 20000).replace(/(\S{3,})\.(?=\s|$)/g, "$1\n").split(/[\r\n]+/);
    for (const line of lines) {
      if (/\b(?:unnamed|unmapped|unknown)\b/i.test(line)) continue;
      const said = plain(line), v = near.filter((x) => said.includes(x.t)).sort((a, b) => b.t.length - a.t.length)[0]; if (v) zone = v.zone || "";
      const verb = VERB.test(line), list = line.replace(VERB, "");
      for (const piece of list.split(/[,;\t•]+/)) {
        const s = tidy(piece.replace(/^\s*(?:and|&|then|also)\s+/i, "")); if (!s) continue;
        const hit = match(s); if (hit) { take(hit); continue; }
        const bits = s.split(/\s+(?:and|then|&|\+)\s+/i);
        for (const b0 of bits) {
          const b = tidy(b0), h = bits.length > 1 && b ? match(b) : null; if (h) { take(h); continue; }
          const pl = plain(b);      // what is worth telling: short pieces of a list, not headings, village names or sentences
          if (pl && (verb || /[,;]/.test(line) || lines.length > 1) && pl.split(" ").length <= 4 && !/:\s*$/.test(piece) && !/^(?:at|in|on|today|yesterday|also)\b/.test(pl) && !near.some((x) => x.t === pl)
            && !/^[\d:.,\s]*(?:km\/?h?|mph|mi|miles?|m|min|h|hrs?|hours?|runs?|lifts?|days?|%)?$/.test(pl) && !missed.some((x) => plain(x) === pl)) missed.push(b);
        }
      }
    }
    return { found: [...found].map(([p, sure]) => ({ p, sure })), missed: missed.slice(0, 20) };
  }
  return { read };
});
