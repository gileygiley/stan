// Turns a trip's costs into an Excel file (.xlsx), which Google Sheets, Excel, Numbers and LibreOffice open. No libraries, nothing is sent anywhere. Runs in the browser and in node.
// An .xlsx is a zip of small XML files. Text goes in as text, never as a formula, so nothing somebody typed as the name of a cost can do anything in the spreadsheet.
(function (root, make) { const x = make(); if (typeof module === "object" && module.exports) module.exports = x; else root.CostsSheet = x; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TEXT = 0, HEAD = 1, DAY = 2, GBP = 3, NUM = 4, TOTAL = 5, BOLD = 6, COUNT = 7;      // the styles in STYLES, in this order
  const esc = (s) => String(s).replace(/[^\t\n\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const col = (n) => { let s = ""; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const pounds = (p) => (p / 100).toFixed(2);

  // A cell is null, or [style, value]. Values are text for TEXT, HEAD and BOLD, a day like "2026-01-31" for DAY, a whole number for COUNT, pence for the rest; { sum: [first row, last row], v } is a total.
  const cell = (c, x, y) => {
    if (!c) return "";
    const [s, v] = c, at = `r="${col(x)}${y}" s="${s}"`;
    if (s === TEXT || s === HEAD || s === BOLD) return v === "" ? "" : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    if (s === COUNT) return `<c ${at}><v>${v}</v></c>`;
    if (s === DAY) return `<c ${at}><v>${Math.round(Date.parse(v + "T00:00:00Z") / 864e5) + 25569}</v></c>`;
    return v && v.sum ? `<c ${at}><f>SUM(${col(x)}${v.sum[0]}:${col(x)}${v.sum[1]})</f><v>${pounds(v.v)}</v></c>` : `<c ${at}><v>${pounds(v)}</v></c>`;
  };
  // The first row stays in view while scrolling
  const sheet = (rows, widths) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => cell(c, x, y + 1)).join("")}</row>`).join("")}</sheetData></worksheet>`;
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="d mmm yyyy"/><numFmt numFmtId="165" formatCode="&quot;£&quot;#,##0.00;\\-&quot;£&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">${[[0, 0], [0, 1], [164, 0], [165, 0], [4, 0], [165, 1], [0, 1], [1, 0]].map(([n, f]) => `<xf numFmtId="${n}" fontId="${f}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  // ---------- The zip, without compression ----------
  const crc = (b) => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0); } return (c ^ -1) >>> 0; };
  const zip = (files) => {
    const enc = new TextEncoder(), parts = [], list = []; let at = 0;
    const put = (to, ...f) => { const b = new Uint8Array(f.reduce((s, [n]) => s + n, 0)), v = new DataView(b.buffer); let p = 0; for (const [n, x] of f) { if (n === 2) v.setUint16(p, x, true); else v.setUint32(p, x, true); p += n; } to.push(b); return b.length; };
    for (const [name, text] of files) {
      const n = enc.encode(name), d = enc.encode(text), same = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];      // 33 = 1 January 1980, the earliest date a zip knows
      put(list, [4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]); list.push(n);
      at += put(parts, [4, 0x04034b50], ...same) + n.length + d.length; parts.push(n, d);
    }
    const size = list.reduce((s, b) => s + b.length, 0);
    put(list, [4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]);
    const all = [...parts, ...list], out = new Uint8Array(at + size + 22); let p = 0; for (const b of all) { out.set(b, p); p += b.length; } return out;
  };

  // T = the trip and L = its costs, as in costs.js; C = costs.js. Deleted costs are left out, those not sent yet are in and marked.
  const make = (C, T, L) => {
    const on = L.filter((e) => !e.del).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t || Infinity) - (b.t || Infinity) || 0)), exp = on.filter((e) => e.k === "e"), pay = on.filter((e) => e.k === "p");
    const bal = C.balances(T.g, on), gs = T.g.filter((g) => !g.x || Object.values(bal[g.i]).some(Boolean));
    const group = (i) => (T.g.find((g) => g.i === i) || { n: "Someone" }).n, who = new Map([...(T.gone || []), ...T.g.flatMap((g) => g.p)]), person = (i) => who.get(i) || (i ? "Someone" : who.get(T.me) || "");
    const head = (...n) => n.map((x) => [HEAD, x]), wait = (e) => [TEXT, e.wait || e.bad ? "Not sent yet" : ""];
    const total = (rows, v) => [TOTAL, { sum: [2, rows], v }], sum = (l, f) => l.reduce((s, e) => s + f(e), 0);
    const cut = new Map(exp.map((e) => [e, C.parts(e)]));

    const one = [[...head("Date", "What", "Paid by", "Amount", "Currency", "In pounds", "Who it was for"), ...gs.map((g) => [HEAD, `Share: ${g.n}`]), ...head("Added by", "Receipts", "Note")],
      ...exp.map((e) => [[DAY, e.d], [TEXT, e.n], [TEXT, group(e.f)], [NUM, e.a], [TEXT, e.c], [GBP, e.g], [TEXT, (e.m || []).map((i) => { const o = Object.values(e.o || {}).find((x) => i in x); return person(i) + (o ? ` (${(o[i] / 100).toFixed(2)})` : ""); }).join(", ")], ...gs.map((g) => { const s = cut.get(e)[g.i]; return s ? [GBP, s] : null; }), [TEXT, person(e.b)], e.r && e.r.length ? [COUNT, e.r.length] : null, wait(e)])];
    if (exp.length) { const n = one.length; one.push([[BOLD, "Total"], null, null, null, null, total(n, sum(exp, (e) => e.g)), null, ...gs.map((g) => total(n, sum(exp, (e) => cut.get(e)[g.i] || 0)))]); }
    const two = [head("Date", "From", "To", "Amount", "Currency", "In pounds", "Added by", "Receipts", "Note"),
      ...pay.map((e) => [[DAY, e.d], [TEXT, group(e.f)], [TEXT, group(Object.keys(e.w)[0])], [NUM, e.a], [TEXT, e.c], [GBP, e.g], [TEXT, person(e.b)], e.r && e.r.length ? [COUNT, e.r.length] : null, wait(e)])];
    const three = [head("Who", "Paid", "Share", "Payments made", "Payments received", "Balance", ""),
      ...gs.map((g) => { const b = bal[g.i]; return [[TEXT, g.n], [GBP, b.paid], [GBP, b.share], [GBP, b.sent], [GBP, b.got], [TOTAL, b.net], [TEXT, b.net > 0 ? "is owed" : b.net < 0 ? "owes" : "all square"]]; }),
      ...((p) => (p.length ? [[], head("To settle up", "", "", "", "", "In pounds"), ...p.map((x) => [[TEXT, `${group(x.f)} to ${group(x.t)}`], null, null, null, null, [GBP, x.g]])] : []))(C.settle(Object.fromEntries(Object.entries(bal).map(([k, x]) => [k, x.net]))))];
    const wide = (g) => Math.min(30, Math.max(12, g.n.length + 9));
    const sheets = [["Expenses", sheet(one, [13, 28, 20, 12, 10, 12, 32, ...gs.map(wide), 14, 10, 14])], ["Payments", sheet(two, [13, 20, 20, 12, 10, 12, 14, 10, 14])], ["Balances", sheet(three, [34, 12, 12, 16, 18, 12, 12])]];
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', O = "http://schemas.openxmlformats.org/", R = O + "officeDocument/2006/relationships", M = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    return zip([
      ["[Content_Types].xml", `${X}<Types xmlns="${O}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${M}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${M}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${M}worksheet+xml"/>`).join("")}</Types>`],
      ["_rels/.rels", `${X}<Relationships xmlns="${O}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `${X}<workbook xmlns="${O}spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${O}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId9" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", STYLES], ...sheets.map(([, x], i) => [`xl/worksheets/sheet${i + 1}.xml`, x])
    ]);
  };
  // "Ski trip: Sauze/Oulx" -> "Ski trip Sauze Oulx costs 2026-01-31.xlsx"
  const fileName = (trip, day) => `${String(trip).replace(/[\\/:*?"<>|\u0000-\u001f.]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40).trim() || "Trip"} costs ${day}.xlsx`;
  return { make, fileName, TYPE: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
});
