// Builds the A4 route PDF by hand, with no libraries: Helvetica text, drawn shapes and one JPEG map, all on one page.
// RoutePdf.build(model) returns a Uint8Array. See route.html (pdfModel) for the model, and test with `node` (no DOM needed).
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.RoutePdf = factory(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // Helvetica and Helvetica-Bold advance widths (1000 units per em) for WinAnsi codes 32..255, from the standard font metrics
  const WH = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
  const WB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
  const PW = 595.28, PH = 841.89, MARGIN = 20;                              // A4 in points; 20 pt is about 7 mm
  const CP = { 8364: 128, 8218: 130, 402: 131, 8222: 132, 8230: 133, 8224: 134, 8225: 135, 710: 136, 8240: 137, 352: 138, 8249: 139, 338: 140, 381: 142, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149, 8211: 150, 8212: 151, 732: 152, 8482: 153, 353: 154, 8250: 155, 339: 156, 382: 158, 376: 159 };
  // text to WinAnsi bytes, one character per byte; anything the standard font can't draw is dropped
  const win = (s) => { let o = ""; for (const ch of String(s == null ? "" : s).replace(/[\u00a0\u2009\u202f]/g, " ")) { const c = ch.codePointAt(0); if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) o += String.fromCharCode(c); else if (CP[c]) o += String.fromCharCode(CP[c]); else if (c === 8594) o += "->"; } return o; };
  const tw = (s, size, bold) => { const T = bold ? WB : WH; let w = 0; for (let i = 0; i < s.length; i++) w += T[s.charCodeAt(i) - 32] || 0; return (w * size) / 1000; };
  const num = (n) => String(Math.round(n * 100) / 100);
  const pesc = (s) => s.replace(/[\\()]/g, "\\$&");
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => num(v / 255)).join(" "); };
  const isSpace = (t) => /^ +$/.test(t);

  // wrap [[text, bold], ...] into lines of runs [[text, bold, width], ...]
  const wrapRich = (segs, size, maxW) => {
    const lines = []; let cur = [], w = 0;
    const trim = () => { while (cur.length && isSpace(cur[cur.length - 1][0])) cur.pop(); };
    for (const [text, bold] of segs) for (const p of text.split(/( +)/)) {
      if (!p) continue;
      const pw = tw(p, size, bold);
      if (isSpace(p)) { if (cur.length) { cur.push([p, bold, pw]); w += pw; } continue; }
      if (w + pw > maxW && cur.length) { trim(); lines.push(cur); cur = []; w = 0; }
      cur.push([p, bold, pw]); w += pw;
    }
    trim(); if (cur.length || !lines.length) lines.push(cur);
    return lines;
  };

  // drawing: every call appends PDF operators; y is measured from the top of the page
  const txt = (o, x, y, s, size, bold, hex) => o.push(`BT /${bold ? "F2" : "F1"} ${num(size)} Tf ${rgb(hex)} rg ${num(x)} ${num(PH - y)} Td (${pesc(s)}) Tj ET`);
  const runs = (o, line, x, y, size, hex) => { let cx = x; for (const [t, b, w] of line) { if (!isSpace(t)) txt(o, cx, y, t, size, b, hex); cx += w; } };
  const rrPath = (x, y, w, h, r) => { const Y = PH - y - h, k = r * 0.5523, n = num; return `${n(x + r)} ${n(Y)} m ${n(x + w - r)} ${n(Y)} l ${n(x + w - r + k)} ${n(Y)} ${n(x + w)} ${n(Y + r - k)} ${n(x + w)} ${n(Y + r)} c ${n(x + w)} ${n(Y + h - r)} l ${n(x + w)} ${n(Y + h - r + k)} ${n(x + w - r + k)} ${n(Y + h)} ${n(x + w - r)} ${n(Y + h)} c ${n(x + r)} ${n(Y + h)} l ${n(x + r - k)} ${n(Y + h)} ${n(x)} ${n(Y + h - r + k)} ${n(x)} ${n(Y + h - r)} c ${n(x)} ${n(Y + r)} l ${n(x)} ${n(Y + r - k)} ${n(x + r - k)} ${n(Y)} ${n(x + r)} ${n(Y)} c h`; };
  const box = (o, x, y, w, h, r, fill, stroke, lw) => o.push(`q ${fill ? rgb(fill) + " rg " : ""}${stroke ? rgb(stroke) + " RG " + num(lw) + " w " : ""}${rrPath(x, y, w, h, r)} ${fill && stroke ? "B" : fill ? "f" : "S"} Q`);
  const hline = (o, x1, x2, y, hex, lw) => o.push(`q ${rgb(hex)} RG ${num(lw)} w ${num(x1)} ${num(PH - y)} m ${num(x2)} ${num(PH - y)} l S Q`);
  const dot = (o, cx, cy, r, fill, stroke) => { const k = r * 0.5523, X = cx, Y = PH - cy, n = num; o.push(`q ${rgb(fill)} rg ${rgb(stroke)} RG 0.6 w ${n(X + r)} ${n(Y)} m ${n(X + r)} ${n(Y + k)} ${n(X + k)} ${n(Y + r)} ${n(X)} ${n(Y + r)} c ${n(X - k)} ${n(Y + r)} ${n(X - r)} ${n(Y + k)} ${n(X - r)} ${n(Y)} c ${n(X - r)} ${n(Y - k)} ${n(X - k)} ${n(Y - r)} ${n(X)} ${n(Y - r)} c ${n(X + k)} ${n(Y - r)} ${n(X + r)} ${n(Y - k)} ${n(X + r)} ${n(Y)} c B Q`); };
  const sq = (o, cx, cy, r, fill) => box(o, cx - r, cy - r, 2 * r, 2 * r, r * 0.35, fill, null, 0);
  const tick = (o, x, y, s) => o.push(`q ${rgb("#111111")} RG ${num(1.6 * s)} w 1 J 1 j ${num(x)} ${num(PH - y + 3.4 * s)} m ${num(x + 3.2 * s)} ${num(PH - y)} l ${num(x + 9 * s)} ${num(PH - y + 7 * s)} l S Q`);
  const image = (o, name, x, y, w, h) => o.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(PH - y - h)} cm /${name} Do Q`);
  const DOT = { g: "#22b35e", b: "#2f8bff", r: "#ff4040", k: "#111111", i: "#ff8a00" };

  // lay the whole page out at scale s; returns the operators and where the content ended
  const layout = (m, s, mapCap) => {
    const o = [], L = MARGIN, R = PW - MARGIN, CW = R - L;
    let y = MARGIN;
    // header: Stan, app name, heading, area line
    const sh = 40 * s, tx = L + (m.stan ? sh + 10 * s : 0), tcw = R - tx;
    if (m.stan) image(o, "Im2", L, y, sh, sh);
    let ty = y + 8 * s; txt(o, tx, ty, win("SKI WITH STAN"), 8 * s, true, "#0a6fb8");
    const tl = wrapRich([[m.title, true]], 15 * s, tcw);
    tl.forEach((line) => { ty += 15 * s * 1.2; runs(o, line, tx, ty, 15 * s, "#111111"); });
    ty += 8.5 * s * 1.35; txt(o, tx, ty, m.sub, 8.5 * s, false, "#444444");
    y = Math.max(y + sh, ty) + 8 * s;
    // summary
    y += 11.5 * s; txt(o, L, y, m.summary, 11.5 * s, true, "#111111"); y += 7 * s;
    // warnings
    if (m.warnings.length) {
      const pad = 7 * s, ws = 8.5 * s, ind = 9 * s, bl = m.warnings.map((w) => wrapRich([[w, false]], ws, CW - 2 * pad - ind));
      const bh = 2 * pad + ws * 1.3 + bl.reduce((a, l) => a + l.length * ws * 1.25 + 2 * s, 0);
      box(o, L, y, CW, bh, 5, "#fff6e5", "#c77700", 1.4);
      let wy = y + pad + ws; txt(o, L + pad, wy, win("Take care"), ws, true, "#111111"); wy += ws * 0.3;
      bl.forEach((lines) => { lines.forEach((line, i) => { wy += ws * 1.25; if (!i) txt(o, L + pad, wy, win("\u2022"), ws, false, "#111111"); runs(o, line, L + pad + ind, wy, ws, "#111111"); }); wy += 2 * s; });
      y += bh + 7 * s;
    }
    // map
    if (m.map) {
      const ratio = m.map.h / m.map.w, mh0 = Math.min(CW * ratio, mapCap * s), mw = mh0 / ratio, mx = L + (CW - mw) / 2;
      image(o, "Im1", mx, y, mw, mh0); box(o, mx, y, mw, mh0, 4, null, "#999999", 0.8);
      y += mh0 + 3 * s;
      wrapRich([[m.mapCaption, false]], 6.8 * s, CW).forEach((line) => { y += 6.8 * s * 1.25; runs(o, line, L, y, 6.8 * s, "#444444"); });
      y += 7 * s;
    }
    // steps, in two columns when there are many
    y += 11 * s; txt(o, L, y, win("Step by step"), 11 * s, true, "#111111"); y += 5 * s;
    const two = m.steps.length > 11, gap = 14 * s, cw = two ? (CW - gap) / 2 : CW, ts = 9.3 * s, ds = 7.3 * s, nW = 15 * s, tW = 34 * s, tX = nW + 11 * s, pad = 3 * s;
    const textW = cw - tX - tW - 4 * s;
    const prep = (st) => ({ st, main: wrapRich(st.segs, ts, textW), det: st.detail ? wrapRich([[st.detail, false]], ds, textW) : [] });
    const rowH = (r) => 2 * pad + r.main.length * ts * 1.2 + r.det.length * ds * 1.2 + (r.det.length ? 1 * s : 0);
    const rows = m.steps.map(prep), half = two ? Math.ceil(rows.length / 2) : rows.length;
    const drawCol = (list, x0, y0) => {
      let cy = y0;
      list.forEach((r) => {
        const st = r.st, h = rowH(r), base = cy + pad + ts * 0.95;
        hline(o, x0, x0 + cw, cy, "#cccccc", 0.5);
        if (st.n === "check") tick(o, x0 + 1 * s, base - 0.5 * s, s); else txt(o, x0, base, st.n, ts, true, "#111111");
        const dy = base - ts * 0.33, dx = x0 + nW + 3.6 * s;
        if (st.kind === "lift") sq(o, dx, dy, 3.1 * s, "#0a6fb8"); else if (st.kind === "piste") dot(o, dx, dy, 3.1 * s, DOT[st.colour] || "#2f8bff", "#333333"); else if (st.kind === "walk") dot(o, dx, dy, 3.1 * s, "#dddddd", "#333333");
        let ly = base; r.main.forEach((line, i) => { if (i) ly += ts * 1.2; runs(o, line, x0 + tX, ly, ts, "#111111"); });
        r.det.forEach((line) => { ly += ds * 1.2 + (ly === base ? 1 * s : 0); runs(o, line, x0 + tX, ly, ds, "#444444"); });
        if (st.mins) txt(o, x0 + cw - tw(st.mins, ts, false), base, st.mins, ts, false, "#111111");
        cy += h;
      });
      return cy;
    };
    const e1 = drawCol(rows.slice(0, half), L, y), e2 = two ? drawCol(rows.slice(half), L + cw + gap, y) : e1;
    y = Math.max(e1, e2); hline(o, L, L + cw, y, "#cccccc", 0.5); if (two) hline(o, L + cw + gap, R, y, "#cccccc", 0.5);
    // lifts used
    if (m.lifts.length) {
      y += 12 * s; txt(o, L, y, win("Lifts on this route"), 10.5 * s, true, "#111111"); y += 3 * s;
      const ls = 7.8 * s, lcw = (CW - gap) / 2, lh = Math.ceil(m.lifts.length / 2);
      const items = m.lifts.map((it, i) => wrapRich([[i + 1 + ". ", false], ...it], ls, lcw - 2));
      const drawL = (list, x0) => { let cy = y; list.forEach((lines) => { lines.forEach((line) => { cy += ls * 1.25; runs(o, line, x0, cy, ls, "#111111"); }); cy += 1.5 * s; }); return cy; };
      const a = drawL(items.slice(0, lh), L), b = drawL(items.slice(lh), L + lcw + gap); y = Math.max(a, b);
    }
    // fine print
    y += 5 * s; wrapRich([[m.fine, false]], 7 * s, CW).forEach((line) => { y += 7 * s * 1.28; runs(o, line, L, y, 7 * s, "#444444"); });
    return { o, y };
  };

  const b2s = (b) => { let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return s; };
  const s2b = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
  const dataBytes = (uri) => { const b64 = String(uri).split(",")[1] || "", bin = typeof atob === "function" ? atob(b64) : Buffer.from(b64, "base64").toString("latin1"); return s2b(bin); };

  const build = (model) => {
    const m = { title: win(model.title), sub: win(model.sub), summary: win(model.summary), mapCaption: win(model.mapCaption || ""), fine: win(model.fine),
      warnings: (model.warnings || []).map(win), map: model.map || null, stan: model.stan || null,
      steps: model.steps.map((st) => ({ n: st.n === "check" ? "check" : win(st.n), kind: st.kind, colour: st.colour, segs: st.segs.map(([t, b]) => [win(t), !!b]), detail: win(st.detail || ""), mins: win(st.mins || "") })),
      lifts: (model.lifts || []).map((it) => it.map(([t, b]) => [win(t), !!b])) };
    const bottom = PH - MARGIN - 18;
    // biggest map and text that still fit on the one page: shrink the map first, then everything
    let s = 1, cap = 340, res = layout(m, s, cap);
    while (res.y > bottom && s > 0.5) { if (cap > 235) cap -= 35; else { s = Math.round((s - 0.03) * 100) / 100; cap = 235; } res = layout(m, s, cap); }
    const o = res.o;
    // footer
    hline(o, MARGIN, PW - MARGIN, PH - MARGIN - 11, "#999999", 0.6);
    const fs = 7.8, right = win("\u00a9 2026 Marcus Giles \u00b7 Ski with Stan");
    txt(o, MARGIN, PH - MARGIN, win("Generated " + model.stamp), fs, false, "#333333");
    txt(o, PW - MARGIN - tw(right, fs, false), PH - MARGIN, right, fs, false, "#333333");
    // assemble the file
    const chunks = [], offs = []; let pos = 0;
    const add = (x) => { const b = typeof x === "string" ? s2b(x) : x; chunks.push(b); pos += b.length; };
    const obj = (n, dict, stream) => { offs[n] = pos; add(n + " 0 obj\n"); if (stream) { add("<< " + dict + " /Length " + stream.length + " >>\nstream\n"); add(stream); add("\nendstream\nendobj\n"); } else add(dict + "\nendobj\n"); };
    let next = 7; const mapId = m.map ? next++ : 0, stanId = m.stan ? next++ : 0, infoId = next++;
    add("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> /XObject << ${mapId ? "/Im1 " + mapId + " 0 R " : ""}${stanId ? "/Im2 " + stanId + " 0 R " : ""}>> >> /Contents 4 0 R >>`);
    obj(4, "", s2b(o.join("\n")));
    obj(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    obj(6, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const jpg = (id, im) => obj(id, `/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, dataBytes(im.data));
    if (mapId) jpg(mapId, m.map); if (stanId) jpg(stanId, m.stan);
    obj(infoId, `<< /Title (${pesc(m.title)}) /Author (Marcus Giles) /Creator (Ski with Stan) /Producer (Ski with Stan) >>`);
    const xref = pos, N = infoId + 1;
    add("xref\n0 " + N + "\n0000000000 65535 f \n");
    for (let i = 1; i < N; i++) add(String(offs[i]).padStart(10, "0") + " 00000 n \n");
    add(`trailer\n<< /Size ${N} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(pos); let p = 0; for (const c of chunks) { out.set(c, p); p += c.length; }
    out.scale = s; out.overflow = res.y > bottom;
    return out;
  };
  return { build, win, PW, PH };
});
