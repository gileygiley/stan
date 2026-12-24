// Route finder: given the lifts and piste lines we already save for a resort, find a way from a start point to a village.
// It builds a small graph (lift stations and piste ends are the nodes; lifts go up, pistes go down, short walks join them)
// and runs Dijkstra over it. Pure functions, no page access, so it can be tested on its own.
// Honest limits: it only knows what OpenStreetMap knows. Gaps in the map, pistes that start mid-way along another piste,
// and closed lifts it can't see all mean the answer is a suggestion, not a guarantee.
(function (root) {
  "use strict";

  const JOIN_M = 90;          // piste ends and lift stations closer than this are treated as the same place
  const WALK_LINK_M = 300;    // short walks/skates between places that don't quite touch
  const START_NODE_M = 900;   // how far from you we look for a lift station or piste end (then you walk)
  const ON_PISTE_M = 70;      // if your GPS is this close to a piste, you are on it
  const DEST_M = 1000;        // how far from the village centre a route may end (then you walk)
  const WALK_MPS = 1.1;
  const GATE_M = 200;         // lift stations and piste ends this close to a village's "gate" (the lift it is reached by) count as being at the gate
  const DISUSED = /\b(in disuso|dismess[ao]|ferm[ée]|disused|abandoned)(?![a-zà-ÿ])/i;   // lifts the map itself names as out of use
  const isDisused = (l) => DISUSED.test(l.name || "") || [l.from, l.to].some((s) => s && /^ex\s/i.test(s.n || ""));   // "Ex partenza skilift …" = former station

  // ---- lift types: how fast, how long you wait, and how much we like it ----
  // mult scales the whole ride so the finder prefers good lifts; extra is a flat "avoid if you can" penalty.
  function liftClass(l) {
    const t = l.type, bits = (l.bits || []).join(" ");
    const seats = +((/(\d+)-seater/.exec(bits) || [])[1] || 0);
    const detachable = /detachable/.test(bits);
    if (t === "gondola" || t === "mixed_lift") return { cls: "gondola", label: "Gondola", icon: "🚡", speed: 5, wait: 150, mult: 1.05, extra: 0, hs: true };
    if (t === "cable_car") return { cls: "cable", label: "Cable car", icon: "🚠", speed: 6, wait: 300, mult: 3, extra: 1200, hs: false };
    if (t === "chair_lift") {
      if (detachable || seats >= 4) return { cls: "hschair", label: "Chairlift", icon: "🪑", speed: 5, wait: 110, mult: 0.85, extra: 0, hs: true, hsGuess: !detachable };
      return { cls: "chair", label: "Chairlift", icon: "🪑", speed: 2.3, wait: 220, mult: 1.5, extra: 0, hs: false };
    }
    if (t === "magic_carpet") return { cls: "carpet", label: "Magic carpet", icon: "🟫", speed: 0.9, wait: 60, mult: 4, extra: 1500, hs: false };
    return { cls: "drag", label: "Drag lift", icon: "🎿", speed: 2.8, wait: 120, mult: 1.8, extra: 0, hs: false };
  }
  // piste colours: speed in m/s, and how much we like it (blue and red preferred, green a little less, black and itineraries only as a last resort)
  const PISTE = {
    g: { label: "green", speed: 3.2, mult: 1.5 },
    b: { label: "blue", speed: 5.0, mult: 1.0 },
    r: { label: "red", speed: 5.5, mult: 1.05 },
    k: { label: "black", speed: 5.0, mult: 1.7 },
    i: { label: "ski route", speed: 3.0, mult: 2.5 }     // ski routes and itineraries (ungroomed, unpatrolled): a last resort only
  };
  // The five stops of the route slider, gentlest first. mu: how much each colour costs. walk: how much worse a walk is than its time. hop: the price of changing piste.
  // easiest: each colour costs about three times the one below it, so green beats blue beats red beats black beats ski routes whatever the time saved.
  // harder (shown as "Hardest", and saved under this name since before the slider): the reverse, black first. Ski routes (ungroomed, unpatrolled) stay last, so they are never chosen just for being "hard".
  // easier and hard ("Harder") lie in between. In easiest and harder a walk must cost more than skiing any colour, or the finder would rather walk than ski a red;
  // in between it costs only a little more, because the full price sent people 45 minutes round to save a short walk (Arlberg). Numbers chosen by trying all village pairs.
  const WAYS = {
    easiest:  { mu: { g: 1, b: 3, r: 9, k: 27, i: 81 }, walk: 40, hop: 90 },
    easier:   { mu: { g: 1, b: 2, r: 4.5, k: 10, i: 25 }, walk: 2.5, hop: 60 },
    quickest: { mu: Object.fromEntries(Object.keys(PISTE).map((k) => [k, PISTE[k].mult])), walk: 1, hop: 30 },
    hard:     { mu: { k: 1, r: 1.6, b: 3.5, g: 5, i: 8 }, walk: 2.5, hop: 45 },
    harder:   { mu: { k: 1, r: 2, b: 6, g: 10, i: 14 }, walk: 40, hop: 60 }
  };
  // The same graph (same lifts, pistes and places) with another stop's weights.
  const steer = (g, way) => Object.assign({}, g, WAYS[way] || WAYS.quickest);
  const costOf = (g, e) => (e.kind === "piste" ? e.secs * g.mu[e.piste.k] + e.fixed : e.kind === "walk" ? e.slog * g.walk + 25 : e.cost);

  const make = (c) => {
    const kx = 111320 * Math.cos((c.lat * Math.PI) / 180), ky = 110574;
    return { xy: (lat, lon) => [(lon - c.lon) * kx, (lat - c.lat) * ky], ll: (x, y) => [c.lat + y / ky, c.lon + x / kx] };
  };
  const pathLen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };
  function nearestOnPath(pts, x, y) {             // distance to a path, plus how far along it the nearest point is
    let best = { d: Infinity, along: 0, seg: 0 }, run = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, seg = Math.sqrt(l2);
      let u = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0; u = Math.max(0, Math.min(1, u));
      const d = Math.hypot(x - (ax + u * dx), y - (ay + u * dy));
      if (d < best.d) best = { d, along: run + u * seg, seg: i - 1 };
      run += seg;
    }
    best.total = run; return best;
  }

  // ---- tiny binary heap ----
  class Heap {
    constructor() { this.a = []; }
    get size() { return this.a.length; }
    push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
    pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  }

  // lifts: items from lifts.json (with .path bottom -> top). pistes: runs from pistes-lines-<id>.json (.p top -> bottom).
  // opts: { centre:{lat,lon}, allowBlack, allowItinerary, colours (string of enabled run colours, e.g. "gbr"; omit for all), allowDownLift (default true), notRunning (regex strings: lift names never used), downOk (regex strings: lifts that are the normal way down, ridden down whatever allowDownLift says), way (a name from WAYS, default quickest), liftOpen(l) -> true | false | null }
  function buildGraph(lifts, pistes, opts) {
    const o = opts || {}, P = make(o.centre);
    const pts = [];                                  // every end point, to be merged into nodes
    const addPt = (xy, name, e, own) => { pts.push({ x: xy[0], y: xy[1], name: name || "", e: typeof e === "number" ? e : null, own: own || "" }); return pts.length - 1; };
    const res = (a) => (a || []).map((x) => new RegExp(x, "i")), offRe = res(o.notRunning), downRe = res(o.downOk);
    const L = [], S = [], skipped = { disused: 0, closed: 0, noPath: 0, black: 0, itinerary: 0, flat: 0 };

    for (const l of lifts || []) {
      if (!Array.isArray(l.path) || l.path.length < 2) { skipped.noPath++; continue; }
      if (isDisused(l) || offRe.some((x) => x.test(l.name || ""))) { skipped.disused++; continue; }
      if (o.liftOpen && o.liftOpen(l) === false) { skipped.closed++; continue; }
      const path = l.path.map((p) => P.xy(p[0], p[1])), len = pathLen(path), cls = liftClass(l);
      const mins = +((/(\d+(?:\.\d+)?)\s*min ride/.exec((l.bits || []).join(" ")) || [])[1] || 0);
      const ride = mins > 0 ? mins * 60 : len / cls.speed;
      const own = "L" + L.length, a = addPt(path[0], l.from && l.from.n, l.from && l.from.e, own), b = addPt(path[path.length - 1], l.to && l.to.n, l.to && l.to.e, own);
      L.push({ l, cls, path, len, ride, a, b, link: downRe.some((x) => x.test(l.name || "")) });
    }
    for (const r of pistes || []) {
      const k = r.c;
      if (!PISTE[k]) continue;                      // unknown colours are never used (itineraries are gated below)
      if (typeof o.colours === "string" && !o.colours.includes(k)) { skipped.disabled = (skipped.disabled || 0) + 1; continue; }   // colour switched off by the skier
      if (k === "k" && !o.allowBlack) { skipped.black++; continue; }
      if (k === "i" && !o.allowItinerary) { skipped.itinerary++; continue; }
      if (!Array.isArray(r.p) || r.p.length < 2 || !r.e || typeof r.e[0] !== "number" || typeof r.e[1] !== "number" || r.e[0] - r.e[1] < 5) { skipped.flat++; continue; }
      const path = r.p.map((p) => P.xy(p[0], p[1])), len = pathLen(path);
      // every vertex is a place you can join or leave the piste (pistes often meet other pistes part-way down)
      const el = [0]; for (let i = 1; i < path.length; i++) el.push(el[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
      const elev = el.map((c) => r.e[0] - (r.e[0] - r.e[1]) * (len ? c / len : 0));
      const own = "P" + S.length, v = path.map((p, i) => addPt(p, "", elev[i], own));
      S.push({ r, k, path, len, secs: len / PISTE[k].speed, v, elev });
    }

    // merge nearby points into nodes (grid + union-find)
    const parent = pts.map((_, i) => i), find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const grid = new Map(), key = (cx, cy) => cx + "," + cy;
    pts.forEach((p, i) => { const cx = Math.floor(p.x / JOIN_M), cy = Math.floor(p.y / JOIN_M); const k2 = key(cx, cy); (grid.get(k2) || grid.set(k2, []).get(k2)).push(i); });
    // Two places are the same node only if they are different lifts or pistes. A cluster may never hold two points of the SAME lift or piste:
    // without that rule the closely spaced points of one piste chain together and "teleport" you between places that are hundreds of metres apart.
    const owns = pts.map((p) => new Set([p.own]));
    const union = (i, j) => {
      const ri = find(i), rj = find(j); if (ri === rj) return;
      const a = owns[ri], b = owns[rj], [s, t] = a.size < b.size ? [a, b] : [b, a];
      for (const x of s) if (t.has(x)) return;                  // would put one piste or lift in the same place twice
      parent[rj] = ri; for (const x of b) a.add(x);
    };
    pts.forEach((p, i) => {
      const cx = Math.floor(p.x / JOIN_M), cy = Math.floor(p.y / JOIN_M);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(key(cx + dx, cy + dy)) || []) if (j > i && Math.hypot(p.x - pts[j].x, p.y - pts[j].y) <= JOIN_M) union(i, j);
    });
    const ids = new Map(), nodes = [];
    pts.forEach((p, i) => {
      const r = find(i); if (!ids.has(r)) { ids.set(r, nodes.length); nodes.push({ id: nodes.length, sx: 0, sy: 0, n: 0, names: [], es: [] }); }
      const n = nodes[ids.get(r)]; n.sx += p.x; n.sy += p.y; n.n++; if (p.name) n.names.push(p.name); if (p.e != null) n.es.push(p.e);
    });
    nodes.forEach((n) => { n.x = n.sx / n.n; n.y = n.sy / n.n; n.e = n.es.length ? n.es.reduce((s, v) => s + v, 0) / n.es.length : null; const c = {}; n.names.forEach((s) => (c[s] = (c[s] || 0) + 1)); n.name = Object.keys(c).sort((p, q) => c[q] - c[p])[0] || ""; const ll = P.ll(n.x, n.y); n.lat = ll[0]; n.lon = ll[1]; delete n.sx; delete n.sy; delete n.es; });
    const nid = (i) => ids.get(find(i));

    const adj = nodes.map(() => []);
    for (const e of L) {
      const from = nid(e.a), to = nid(e.b); if (from === to) continue;
      adj[from].push({ to, kind: "lift", cost: e.cls.wait + e.ride * e.cls.mult + e.cls.extra + 20, secs: e.cls.wait + e.ride, lift: e });
      // Gondolas and cable cars usually carry skiers down too. The map often has no piste back to the valley, so allow it, at a price.
      if (e.link || (o.allowDownLift !== false && (e.cls.cls === "gondola" || e.cls.cls === "cable"))) adj[to].push({ to: from, kind: "lift", down: true, cost: e.cls.wait + e.ride * e.cls.mult * 1.5 + e.cls.extra + 20 + 600, secs: e.cls.wait + e.ride, lift: e });
    }
    const pkIds = new Map(); let pkN = 0;
    for (const e of S) { const k = runKey(e.r.f, e.r.n, ""); e.pk = k ? (pkIds.get(k) || pkIds.set(k, ++pkN).get(k)) : ++pkN; }   // runs of the same number share a key
    for (const e of S) {
      e.vn = e.v.map(nid);
      for (let i = 0; i + 1 < e.vn.length; i++) {
        const from = e.vn[i], to = e.vn[i + 1]; if (from === to) continue;
        const sl = Math.hypot(e.path[i + 1][0] - e.path[i][0], e.path[i + 1][1] - e.path[i][1]), ss = sl / PISTE[e.k].speed;
        adj[from].push({ to, kind: "piste", fixed: 3 + (i === 0 ? 12 : 0), secs: ss, len: sl, piste: e, seg: i });
      }
    }
    // short links where things almost touch (never more than a small climb)
    const ng = new Map(); nodes.forEach((n, i) => { const k = Math.floor(n.x / WALK_LINK_M) + "," + Math.floor(n.y / WALK_LINK_M); (ng.get(k) || ng.set(k, []).get(k)).push(i); });
    nodes.forEach((n, i) => {
      const cx = Math.floor(n.x / WALK_LINK_M), cy = Math.floor(n.y / WALK_LINK_M);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j2 of ng.get((cx + dx) + "," + (cy + dy)) || []) {
        if (j2 <= i) continue;
        const d = Math.hypot(n.x - nodes[j2].x, n.y - nodes[j2].y); if (d > WALK_LINK_M) continue;
        const dz = n.e != null && nodes[j2].e != null ? nodes[j2].e - n.e : 0;
        const climb = 15 + 0.2 * d;                    // a little uphill is fine on foot or skating, a real climb is not
        const slog = d / WALK_MPS * (d > 120 ? 1.4 : 1);
        if (dz <= climb) adj[i].push({ to: j2, kind: "walk", slog, secs: d / WALK_MPS, len: d });
        if (-dz <= climb) adj[j2].push({ to: i, kind: "walk", slog, secs: d / WALK_MPS, len: d });
      }
    });
    return steer({ nodes, adj, lifts: L, pistes: S, skipped, P, centre: o.centre, endWalk: o.endWalk || 0, pkN }, o.way);
  }

  // start: { lat, lon }. dest: { lat, lon, name }. Either may carry gate: { lat, lon, name }: the lift a village is reached by when it is further away than a normal walk.
  // With g.endWalk (the region's route.endWalk, in metres) the first and last walks are kept that short if any route allows it; only then the usual limits apply.
  function findRoute(g, start, dest) {
    const w = g.endWalk; let r = null;
    for (const [a, b] of w ? [[w, w], [START_NODE_M, w], [w, DEST_M], [START_NODE_M, DEST_M]] : [[START_NODE_M, DEST_M]]) { r = search(g, start, dest, a, b); if (r.ok) break; }
    return r;
  }
  function search(g, start, dest, startMax, destMax) {
    const { nodes, adj, P } = g, s = P.xy(start.lat, start.lon), d = P.xy(dest.lat, dest.lon);
    if (!nodes.length) return { ok: false, reason: "empty" };
    // how you get onto the network. A search state is (place, piste you are on): changing from one piste to a different one costs g.hop,
    // so the route stays on one piste where it reasonably can instead of swapping between neighbouring runs.
    const PK = (g.pkN || 0) + 1, dist = new Map(), prev = new Map(), heap = new Heap();
    const pkOf = (edge) => (edge && edge.kind === "piste" && edge.piste ? edge.piste.pk : 0);
    const seed = (node, cost, edge) => { const sk = node * PK + pkOf(edge); if (cost < (dist.has(sk) ? dist.get(sk) : Infinity)) { dist.set(sk, cost); prev.set(sk, { from: -1, edge }); heap.push(cost, sk); } };
    let onPiste = null;
    for (const e of g.pistes) {
      const m = nearestOnPath(e.path, s[0], s[1]);
      if (m.d <= ON_PISTE_M && (m.total - m.along) > 40 && m.seg + 1 < e.path.length) {
        const nx = e.path[m.seg + 1], part = [[s[0], s[1]], nx], len = Math.hypot(nx[0] - s[0], nx[1] - s[1]);
        const edge = { kind: "piste", piste: e, partial: true, part, len, secs: len / PISTE[e.k].speed, cost: len / PISTE[e.k].speed * g.mu[e.k], seg: m.seg, first: true };
        seed(e.vn[m.seg + 1], edge.cost, edge); if (!onPiste || m.d < onPiste.d) onPiste = { d: m.d, e };
      }
    }
    let nearest = Infinity;
    nodes.forEach((n, i) => {
      const dd = Math.hypot(n.x - s[0], n.y - s[1]); nearest = Math.min(nearest, dd);
      if (dd <= startMax) seed(i, dd / WALK_MPS + 20, { kind: "walk", len: dd, secs: dd / WALK_MPS, from: s, to: [n.x, n.y], cost: dd / WALK_MPS + 20 });
    });
    if (start.gate && startMax >= START_NODE_M) {
      const gp = P.xy(start.gate.lat, start.gate.lon), gd = Math.hypot(gp[0] - s[0], gp[1] - s[1]);
      nodes.forEach((n, i) => {
        if (Math.hypot(n.x - gp[0], n.y - gp[1]) > GATE_M) return;
        seed(i, gd / WALK_MPS + 20, { kind: "walk", len: gd, secs: gd / WALK_MPS, from: s, to: [n.x, n.y], cost: gd / WALK_MPS + 20, gate: start.gate.name });
      });
    }
    if (!heap.size) return { ok: false, reason: "start-far", nearestM: Math.round(nearest) };

    while (heap.size) {
      const [c, sk] = heap.pop(); if (c > dist.get(sk)) continue;
      const u = Math.floor(sk / PK), cp = sk % PK;
      for (const e of adj[u]) {
        const np = e.kind === "piste" ? e.piste.pk : 0;
        const nc = c + costOf(g, e) + (cp && np && np !== cp ? g.hop : 0), nk = e.to * PK + np;
        if (nc < (dist.has(nk) ? dist.get(nk) : Infinity)) { dist.set(nk, nc); prev.set(nk, { from: sk, edge: e }); heap.push(nc, nk); }
      }
    }
    const nodeDist = new Array(nodes.length).fill(Infinity), nodeState = new Array(nodes.length).fill(-1);
    for (const [sk, c] of dist) { const nIdx = Math.floor(sk / PK); if (c < nodeDist[nIdx]) { nodeDist[nIdx] = c; nodeState[nIdx] = sk; } }
    // where it ends: a node near the village, then a short walk
    let best = null;
    const dg = dest.gate && destMax >= DEST_M ? P.xy(dest.gate.lat, dest.gate.lon) : null;
    nodes.forEach((n, i) => {
      if (!isFinite(nodeDist[i])) return; const dd = Math.hypot(n.x - d[0], n.y - d[1]); if (dd > destMax && !(dg && Math.hypot(n.x - dg[0], n.y - dg[1]) <= GATE_M)) return;
      const t = nodeDist[i] + dd / WALK_MPS * 1.5; if (!best || t < best.t) best = { i, t, walk: dd, sk: nodeState[i] };
    });
    if (!best) {
      let near = Infinity, reach = Infinity, nReach = 0;
      nodes.forEach((n, i) => { const dd = Math.hypot(n.x - d[0], n.y - d[1]); near = Math.min(near, dd); if (isFinite(nodeDist[i])) { nReach++; reach = Math.min(reach, dd); } });
      return { ok: false, reason: "no-route", destNearestM: Math.round(near), reachNearestM: isFinite(reach) ? Math.round(reach) : null, reachNodes: nReach };
    }
    // walk back through the choices
    const edges = []; let cur = best.sk;
    while (cur !== -1 && prev.has(cur)) { const p = prev.get(cur); edges.push({ edge: p.edge, node: Math.floor(cur / PK), from: p.from < 0 ? -1 : Math.floor(p.from / PK) }); cur = p.from; }
    edges.reverse();
    const legs = edges.map(({ edge, node, from }) => {
      const nd = nodes[node], fr = from >= 0 ? nodes[from] : null;
      if (edge.kind === "lift") {
        const e = edge.lift, a = P.ll, up = e.l.to && typeof e.l.to.e === "number" && e.l.from && typeof e.l.from.e === "number" ? e.l.to.e - e.l.from.e : null;
        const lleg = { kind: "lift", id: e.l.id, hours: e.l.hours || "", name: e.l.name || "Lift", cls: e.cls, label: e.cls.label, icon: e.cls.icon, hs: e.cls.hs, hsGuess: !!e.cls.hsGuess, lenM: Math.round(e.len), secs: Math.round(edge.secs), fromName: (e.l.from && e.l.from.n) || (fr && fr.name) || "", toName: (e.l.to && e.l.to.n) || nd.name || "", fromE: e.l.from && e.l.from.e, toE: e.l.to && e.l.to.e, gain: up, bits: e.l.bits || [], path: e.path.map((p) => a(p[0], p[1])) };
        if (edge.down) { Object.assign(lleg, { down: true, link: !!e.link, hs: false, hsGuess: false, gain: up == null ? null : -up, fromName: lleg.toName, toName: lleg.fromName, fromE: lleg.toE, toE: lleg.fromE, path: lleg.path.slice().reverse() }); }
        return lleg;
      }
      if (edge.kind === "piste") {
        const e = edge.piste, i0 = edge.partial ? edge.seg : edge.seg, pts2 = edge.partial ? edge.part : [e.path[edge.seg], e.path[edge.seg + 1]];
        const ie = Math.min(e.elev.length - 1, edge.seg + 1);
        return { kind: "piste", _e: e, colour: e.k, colourName: PISTE[e.k].label, name: e.r.f ? "Piste " + e.r.f : e.r.n || "Piste", number: e.r.f || "", fullName: e.r.n || "", lenM: edge.len, secs: edge.secs, fromE: Math.round(e.elev[Math.min(i0, e.elev.length - 1)]), toE: Math.round(e.elev[ie]), partial: !!edge.partial, toName: nd.name || "", path: pts2.map((p) => P.ll(p[0], p[1])) };
      }
      const f = edge.from || (fr ? [fr.x, fr.y] : [nd.x, nd.y]), t = edge.to || [nd.x, nd.y];
      return { kind: "walk", lenM: Math.round(edge.len), secs: Math.round(edge.secs), toName: edge.gate || nd.name || "", ...(edge.gate ? { gate: true } : {}), path: [P.ll(f[0], f[1]), P.ll(t[0], t[1])] };
    });
    // merge back-to-back walks, and back-to-back pieces of the same piste
    const merged = []; for (const l of legs) {
      const p = merged[merged.length - 1];
      if (p && p.kind === "walk" && l.kind === "walk") { p.lenM += l.lenM; p.secs += l.secs; p.toName = p.gate ? p.toName : l.toName || p.toName; p.path.push(l.path[1]); }
      else if (p && p.kind === "piste" && l.kind === "piste" && (p._e === l._e || (p.name === l.name && p.colour === l.colour))) { p.lenM += l.lenM; p.secs += l.secs; p.toE = l.toE; p.toName = l.toName || p.toName; p.path.push(l.path[l.path.length - 1]); }
      else merged.push(l);
    }
    merged.forEach((l) => { if (l.kind === "piste") { l.lenM = Math.round(l.lenM); l.secs = Math.round(l.secs); delete l._e; } });
    const endNode = nodes[best.i], endWalk = Math.round(best.walk);
    const lifts = merged.filter((l) => l.kind === "lift"), pistes = merged.filter((l) => l.kind === "piste");
    const secs = merged.reduce((a, l) => a + l.secs, 0) + Math.round(best.walk / WALK_MPS);
    const warnings = [];
    const linkDown = lifts.filter((l) => l.down && l.link).map((l) => l.name), lastDown = lifts.filter((l) => l.down && !l.link);
    if (linkDown.length) warnings.push("This route rides the " + linkDown.join(" and ") + " lift down, because the official piste map shows no piste there. Ask the lift staff that it is taking skiers down today.");
    if (lastDown.length) warnings.push("This route rides " + lastDown.map((l) => l.name).join(" and ") + " down, because the map has no piste back down. Check it carries skiers downhill and is open.");
    if (lifts.some((l) => l.cls.cls === "cable" && !l.down)) warnings.push("This route uses a cable car, because I couldn't find a way round it.");
    if (lifts.some((l) => l.cls.cls === "carpet")) warnings.push("This route uses a magic carpet, because I couldn't find a way round it.");
    if (pistes.some((p) => p.colour === "k")) warnings.push("This route includes a black piste, because I couldn't find a way using only the easier pistes and lifts going up. Black pistes are steep, so only take it if you are confident.");
    if (pistes.some((p) => p.colour === "i")) warnings.push("This route uses a ski route. Ski routes are marked and avalanche-controlled, but they are not groomed or patrolled like pistes. The map data can\u2019t confirm that a route is marked or controlled today, so avalanche and fall risk is real. Only go with the experience, equipment and conditions for it, ideally with a guide, and check the resort piste map and the avalanche bulletin first.");
    if (pistes.some((p) => p.colour === "g") && !pistes.some((p) => p.colour === "b" || p.colour === "r")) warnings.push("Only green pistes were found on this route.");
    return { ok: true, legs: merged, secs, lifts: lifts.length, hsLifts: lifts.filter((l) => l.hs && !l.down).length, pistes: pistes.length, skiM: pistes.reduce((a, p) => a + p.lenM, 0), endWalkM: endWalk, endNode: { name: endNode.name, lat: endNode.lat, lon: endNode.lon }, warnings, onPiste: onPiste ? onPiste.e.r : null };
  }

  // The "same piste" key: the number (from the ref, or the front of the name: "70 alta" and "Piste 70 bassa" are both 70), else the name. "" = no way to tell.
  const numOf = (t) => { const m = String(t || "").trim().match(/^(?:piste|pista|p\.?)?\s*(\d{1,3})(?!\d)/i); return m ? m[1] : ""; };
  const runKey = (number, full, name) => {
    const n = numOf(number) || numOf(full) || numOf(name);
    if (n) return "#" + n;
    if (number) return "#" + String(number).trim().toLowerCase();   // refs like "Z-1"
    const nm = String(full || name || "").trim();
    return nm ? "n" + nm.toLowerCase() : "";
  };
  // "Simplify route": runs one after another that carry the same piste number (or the same name when it has no number) become one step,
  // even when the map data splits them into pieces, and any walk between two pieces of that same run is dropped (its time stays in the step). Times and lifts are untouched.
  const RANK = { g: 0, b: 1, r: 2, k: 3, i: 4 };
  function simplify(r) {
    if (!r || !r.ok) return r;
    // The number comes from the piste's ref, or from the front of its name ("27 alta", "27bis", "Piste 12 alta" are all runs 27 and 12). No number: the name itself.
    const keyOf = (l) => runKey(l.number, l.fullName, l.name);
    const out = [], L = r.legs;
    for (let i = 0; i < L.length; i++) {
      const l = L[i], p = out[out.length - 1];
      if (l.kind === "walk" && p && p.kind === "piste" && L[i + 1] && L[i + 1].kind === "piste" && keyOf(L[i + 1]) && keyOf(L[i + 1]) === keyOf(p)) {
        p.secs += l.secs; p.path = p.path.concat(l.path.slice(1)); continue;   // a walk between two pieces of the same run: dropped, its time kept in the step
      }
      if (p && l.kind === "piste" && p.kind === "piste" && keyOf(l) && keyOf(l) === keyOf(p)) {
        p.lenM += l.lenM; p.secs += l.secs; p.toE = l.toE; p.toName = l.toName || p.toName;
        p.path = p.path.concat(l.path.slice(1));
        if ((p.fullName || p.name) !== (l.fullName || l.name)) {      // pieces had different names ("70 alta", "70 bassa"): keep the words they share, and the run's number
          const a = String(p.fullName || "").split(/\s+/).filter(Boolean), b = String(l.fullName || "").split(/\s+/).filter(Boolean), c = [];
          if (!a.length || !b.length) c.push(...(a.length ? a : b)); else for (let i = 0; i < Math.min(a.length, b.length) && a[i].toLowerCase() === b[i].toLowerCase(); i++) c.push(a[i]);
          p.fullName = c.join(" ");
          if (keyOf(p).charAt(0) === "#") { p.number = keyOf(p).slice(1).toUpperCase(); p.name = "Piste " + p.number; }
        }
        if ((RANK[l.colour] || 0) > (RANK[p.colour] || 0)) { p.colour = l.colour; p.colourName = l.colourName; }
        continue;
      }
      out.push(Object.assign({}, l, l.path ? { path: l.path.slice() } : {}));
    }
    const pistes = out.filter((l) => l.kind === "piste");
    return Object.assign({}, r, { legs: out, pistes: pistes.length, skiM: pistes.reduce((a, p) => a + p.lenM, 0) });
  }
  const api = { buildGraph, steer, findRoute, liftClass, PISTE, simplify };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RouteFinder = api;
})(typeof self !== "undefined" ? self : this);
