// The games on the Fun page: every game's card, the scores kept on this phone, saving them, the place at the finish, and Results > Games.
// A game is one file with an engine and one StanGames.add({...}) call. How to add one is in CLAUDE.md, "Games menu and shared scores"; the list for the menu is Stan.GAMES in app.js.
// Every game is a separate score: it never adds to points, the level or the streak.
// This phone keeps `stans-game-<id>` (the slalom: `stans-slalom`) = {share, mute, as, days: {day: {t, m, runs, sent, path}}}: t = the day's best as a whole number in the game's smallest step,
// m = the extra number, sent = the server has it, path = whatever the game wants back today (a ghost), as = the nickname the scores were last sent under.
// Scores wait here until there is a signal and a server that takes them. They are sent by themselves, without asking (Marcus's decision, v176),
// unless "Share my scores" under the ⚙️ button is off. `share: false` = this game was stopped with its own button, which older versions had. `local` = never send this one (played before the account was deleted).
window.StanGames = (() => {
  const defs = [], KEEP = 14, URL_SRV = window.STAN_RESULTS_URL || "";
  // One course a day for everybody, so it changes at midnight in the Alps whatever the region or the phone's own time zone
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s"), nth = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
  // One game sends at a time, so a nickname the server doesn't know yet is registered once (and Marcus gets one email)
  let line = Promise.resolve();
  const inTurn = (f) => { const r = line.then(f); line = r.catch(() => {}); return r; };
  // Without a nickname ("not logged in") each game can be played once, ever (Marcus). `stans-guest` = ids of the games this phone has started without one. Clear saved data keeps it.
  const GUEST = "stans-guest", guests = () => { try { const a = JSON.parse(localStorage.getItem(GUEST) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const guestPlays = (id) => { try { localStorage.setItem(GUEST, JSON.stringify([...new Set([...guests(), id])])); } catch (e) {} };
  let when = "day";                                                            // Results > Games: today's scores ("day"), the game's medals ("cup") or the medals of all games together ("all")
  const seg = () => `<div class="seg" role="group" aria-label="Today, medals or overall" style="margin-top:12px">${[["day", "Today"], ["cup", "Medals"], ["all", "Overall"]].map(([k, t]) => `<button type="button" data-w="${k}" aria-pressed="${when === k}">${t}</button>`).join("")}</div>`;
  const rank = (pos, nick, pic, me, sub, end) => `<div class="kd-rank${me ? " me" : ""}"><span class="pos">${pos}</span>${Stan.picSee(nick, pic, me)}<div class="who"><b>${Stan.esc(Stan.titleCase(nick))}${me && nick !== "You" ? " (you)" : ""}</b>${sub ? `<span class="fine">${sub}</span>` : ""}</div>${end}</div>`;
  const none = (t, p) => `<section class="card" style="margin-top:8px"><b>${t}</b><p class="fine" style="margin:4px 0 0">${p}</p></section>`;
  const cups = (c) => `<span class="sl-cups" role="img" aria-label="${c[0]} gold, ${c[1]} silver, ${c[2]} bronze">${["g", "s", "b"].map((k, j) => `<i class="${k}${c[j] ? "" : " z"}">${c[j]}</i>`).join("")}</span>`;
  // Most gold first, then silver, then bronze. Equal medals share a place (`pos`).
  const byMedals = (a, b) => b.c[0] - a.c[0] || b.c[1] - a.c[1] || b.c[2] - a.c[2];
  // Overall goes by points instead (Marcus): gold 3, silver 2, bronze 1. Equal points: the better medals first.
  const worth = (c) => c[0] * 3 + c[1] * 2 + c[2], byPoints = (a, b) => worth(b.c) - worth(a.c) || byMedals(a, b);
  const placed = (all, by = byMedals) => { all.sort((a, b) => by(a, b) || a.nick.localeCompare(b.nick)); all.forEach((r, k) => { r.pos = k && !by(all[k - 1], r) ? all[k - 1].pos : k + 1; }); return all; };
  const put = (el, html) => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } };

  function game(cfg, box, { onResults }) {
  const { esc } = Stan, $ = (s) => box.querySelector(s), c = { scale: 1, unit: "", low: false, thing: "score", play: "Play", again: "Play again", goes: "Goes today", first: "First one today!", top: "best",
    card: "Today's " + cfg.name.toLowerCase(), about: "The same for everyone today, new tomorrow. Your best score counts.", desc: "", rule: "", gap: false, sub: () => "", result: (r) => (Number.isFinite(r.t) ? { v: Math.round(r.t * c.scale), path: r.path } : null), ...cfg };
  const KEY = c.key || "stans-game-" + c.id, PATH = c.path || "/scores", E = c.engine, better = (a, b) => (c.low ? a < b : a > b);
  const F = c.format || ((v) => (v / c.scale).toLocaleString("en-GB", { minimumFractionDigits: Math.round(Math.log10(c.scale)), maximumFractionDigits: Math.round(Math.log10(c.scale)) })), FU = (v) => F(v) + (c.unit ? " " + c.unit : "");
  const things = c.thing + "s", OFF = `Only on this phone: "Share my scores" is off under the ⚙️ button.`;
  const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || "null"); return o && typeof o === "object" ? { ...o, days: o.days && typeof o.days === "object" ? o.days : {} } : { days: {} }; } catch (e) { return { days: {} }; } };
  const keep = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
  const change = (f) => { const o = load(); f(o); const t = today(), days = Object.keys(o.days).sort().slice(-KEEP); o.days = Object.fromEntries(days.map((d) => { const x = { ...o.days[d] }; if (d !== t) delete x.path; return [d, x]; })); keep(o); return o; };
  const sharing = (o) => Stan.scoreShare.of(o);
  const mine = () => { const m = load().days[today()]; return m && m.t !== undefined ? m : null; };
  // The one go without logging in is used up when it starts, so leaving halfway doesn't give another. Goes from before this rule count too.
  const waiting = () => !Stan.nick() && Stan.nickId().ask, spent = () => !Stan.nick() && (guests().includes(c.id) || Object.values(load().days).some((d) => d && d.runs > 0));
  const label = (t, short) => (!spent() ? t : waiting() ? (short ? "Waiting" : "Waiting to be let in") : short ? "Log in" : "Log in to play again");
  const noNick = () => (waiting() ? `You can play again once ${Stan.titleCase(waiting().nick)} has been let in.` : spent() ? "You've had your one go without logging in. Log in to play again and to be on today's list." : "You can play once without logging in. Log in to play as often as you like and to be on today's list.");
  let asking = false;
  async function admit() {
    if (asking) return false; asking = true;
    try { return await Stan.logIn(`You've had your one go at ${c.name}.`); } finally { asking = false; }
  }
  const relabel = () => document.querySelectorAll(".sl .go[data-label], .game-full .go[data-label]").forEach((b) => { b.textContent = label(b.dataset.label); });      // the finish card, after logging in on top of it
  let BOARD = null, PICS = {}, state = "", drawn = "", at = 0;                      // BOARD: everybody's days from the server. state: "", "old" (server without this game), "off" (no answer), "taken"

  // ---------- server ----------
  const NOTE = { old: `Your ${things} are kept on this phone for now: the results server needs an update first. They're sent by themselves after that.`,
    off: `No answer from the server. Your ${things} are kept on this phone and sent by themselves later.`, taken: `Another phone has your nickname now, so your ${things} stay on this phone. Change your nickname with the ⚙️ button to save them.` };
  const heard = (r) => { state = r.status === 200 && r.j.ok ? "" : r.status === 404 || r.j.error === "game" ? "old" : r.status === 409 ? "taken" : "off"; if (!state) { BOARD = r.j.days || {}; PICS = r.j.pics || {}; at = Date.now(); } };
  const unsent = (o) => Object.entries(o.days).filter(([, x]) => x.t !== undefined && !x.sent && !x.local);
  let job = null, again = false;
  // Sends the best times that the server doesn't have yet. Answers true when it has them all.
  function sync() {
    if (job) { again = true; return job; }
    job = (async () => {
      await 0;                                                                  // `job` must be set before the end below clears it
      try {
        for (let n = 0; n < 3; n++) {
          again = false;
          const o = load(), nick = Stan.nick(), moved = o.as && nick && o.as.toLowerCase() !== nick.toLowerCase(), wait = unsent(o);
          if (!sharing(o) || !nick || !URL_SRV) return false;
          if (!wait.length && !moved) return true;
          const r = await inTurn(() => Stan.server(PATH, { nick, game: c.id, [c.path ? "times" : "scores"]: Object.fromEntries(wait.map(([d, x]) => [d, [x.t, x.m]])), was: moved ? o.as : "" }));
          if (Stan.nick() !== nick) { again = true; continue; }                 // changed or deleted meanwhile
          heard(r);
          if (state) return false;
          change((p) => { p.as = nick; for (const [d, x] of wait) if (p.days[d] && p.days[d].t === x.t) p.days[d].sent = true; });
          if (!again) return true;
          await new Promise((f) => setTimeout(f, 1200));                        // the server takes one write a second
        }
        return !unsent(load()).length;
      } finally { job = null; paint(); }
    })();
    return job;
  }
  // Answers true when it has everybody's scores as they are now
  async function refresh() {
    if (!URL_SRV) return false;
    const from = Date.now(); await sync(); if (!state && at >= from) return true;      // sending answers with everybody's scores too
    const lost = state === "taken", r = await Stan.server(PATH + (c.path ? "" : "?game=" + c.id)); heard(r); const ok = !state; if (ok && lost) state = "taken"; paint();
    return ok;
  }
  // ---------- who is where ----------
  // Stan's own row is shown only to Stan (as in the other results), and places are counted without it
  const rowsOf = (day) => (((BOARD || {})[day]) || []).filter((r) => Stan.isAdmin() || String(r[0]).toLowerCase() !== "stan");
  // The nickname is this phone's when the server has confirmed it (`pinned`), also when this phone never sent a score: otherwise a second phone of the same person would "beat" them
  const isMe = (nick) => { const o = load(); return (typeof Stan.nickId().pinned === "boolean" || String(o.as || "").toLowerCase() === Stan.nick().toLowerCase()) && String(nick).toLowerCase() === Stan.nick().toLowerCase(); };
  // Today's list, with this phone's own best in it even when that hasn't reached the server
  function todayRows() {
    const m = mine(), all = rowsOf(today()).map(([nick, t, miss]) => ({ nick, t, m: miss, me: isMe(nick) })), i = all.findIndex((r) => r.me);
    if (m && i >= 0 && better(m.t, all[i].t)) Object.assign(all[i], { t: m.t, m: m.m });
    if (m && i < 0) all.push({ nick: Stan.nick() || "You", t: m.t, m: m.m, me: true, here: true });
    all.sort((a, b) => (c.low ? a.t - b.t : b.t - a.t) || (a.nick < b.nick ? -1 : 1));
    all.forEach((r, k) => { r.pos = k && all[k - 1].t === r.t ? all[k - 1].pos : k + 1; });
    return all;
  }
  // What to beat today: the top score with its nickname as soon as anyone else has saved one (it can be this phone's own: "You"). Stan's target only when nobody has, or when the
  // others' scores can't be known (no signal). Null when the game has no target of its own. `row` is ready to put in a card's <dl>.
  function goal() {
    const all = todayRows(), top = all.some((r) => !r.me) ? all[0] : null; if (!top && !c.target) return null;
    const v = top ? top.t : Math.round(c.target(today()) * c.scale), label = top ? c.thing[0].toUpperCase() + c.thing.slice(1) + " to beat" : "Stan's target", who = !top ? "" : top.me ? "You" : Stan.titleCase(top.nick);
    return { t: v / c.scale, v, stan: !top, me: !!top && top.me, label, who, row: `<div class="goal"><dt>${label}</dt><dd>${FU(v)}${who ? `<small>${esc(who)}</small>` : ""}</dd></div>` };
  }
  // The top of the finish card: the place today, and the person just below. It goes by the day's best score, as the list in Results does,
  // so after a worse go it still says where the best one stands. Equal scores share a place. Without fresh scores from the server it claims nothing.
  const why = (m) => (!Stan.nick() ? noNick() : !sharing(load()) ? OFF : NOTE[state] || (m.local ? "Only on this phone." : "Not saved yet. It's sent by itself later."));      // why a score isn't on the server
  function placing(day, fresh, slower) {
    const m = load().days[day], all = todayRows(), me = all.find((r) => r.me);
    if (!fresh || day !== today() || !m || m.t === undefined || !me) return { note: day !== today() ? "" : NOTE[state] ? NOTE[state] + " Your place shows when it answers." : "" };
    const tied = all.filter((r) => r !== me && r.t === me.t), below = all.find((r) => better(me.t, r.t)), name = (r) => Stan.titleCase(r.nick);
    const saved = !!m.sent, note = saved ? "Saved as " + Stan.nickShown() + " ✔" : why(m);
    if (all.length === 1) return { title: c.first, beat: [`Nobody else has a saved ${c.thing} today`], note, saved };
    return { title: `${slower ? "Still " : ""}${tied.length ? (slower ? "joint " : "Joint ") : ""}${nth(me.pos)} of ${all.length} today`, note, saved,
      beat: below ? ["You beat " + name(below), FU(below.t)] : tied.length ? ["You tied with " + name(tied[0])] : ["You came last"] };
  }
  // Gold, silver and bronze for every day that is over. Equal scores share a medal.
  function medals() {
    const by = new Map();
    for (const d in BOARD || {}) {
      if (d >= today()) continue;
      const rows = rowsOf(d);
      rows.forEach((r) => { const p = rows.filter((q) => better(q[1], r[1])).length; if (p > 2) return; const k = r[0].toLowerCase(), x = by.get(k) || { nick: r[0], c: [0, 0, 0] }; x.c[p]++; by.set(k, x); });
    }
    return placed([...by.values()]);
  }

  // ---------- on the page ----------
  box.innerHTML = `<div class="card sl-card"><canvas data-g="pic" role="img" aria-label="${esc(c.picture || c.name)}"></canvas><div class="sl-in">
      <h2>${esc(c.card)}</h2><p>${esc(c.about)}</p>
      <button data-g="go" class="btn btn-primary btn-block" type="button"></button>
      <div class="sl-facts"><div><b data-g="best"></b><span>Your best</span></div><div data-g="goal"><b data-g="par"></b><span></span><small></small></div><div><b data-g="runs"></b><span>${esc(c.goes)}</span></div></div>
      <p data-g="note" class="fine" role="status"></p></div></div>
    <p class="fine" style="margin:0 0">For a break or the evening, never while you're skiing or on a lift. ${esc(c.name)} is a separate score: it doesn't add to your points or level.</p>`;
  function paint() {
    const o = load(), m = mine(), runs = (o.days[today()] || {}).runs || 0, wait = unsent(o).length;
    $('[data-g="best"]').textContent = m ? F(m.t) : "–"; const w = goal(), cell = $('[data-g="goal"]'); cell.hidden = !w; if (w) { cell.children[0].textContent = F(w.v); cell.children[1].textContent = w.label; cell.children[2].textContent = w.who; } $('[data-g="runs"]').textContent = runs; $('[data-g="go"]').textContent = label(m ? c.again : c.play);
    $('[data-g="note"]').textContent = !Stan.nick() ? noNick() : !URL_SRV ? "" : !sharing(o) ? OFF : state && (wait || state === "old") ? NOTE[state]
      : (m && m.sent ? "Saved ✔ " : "") + `Your best ${c.thing} each day shows in Results as ${Stan.nickShown()}. Turn this off with the ⚙️ button.`;
    $('[data-g="note"]').hidden = !$('[data-g="note"]').textContent;
    if (!box.hidden && drawn !== today() + innerWidth) { drawn = today() + innerWidth; E().poster($('[data-g="pic"]'), today()); }
    if (list) results(list);
  }
  const picOf = (nick) => PICS[String(nick).toLowerCase()];
  let list = null;
  function results(el) {
    list = el;
    let html = seg();
    const why = !URL_SRV ? "The results server hasn't been connected." : state === "old" ? `The results server needs an update before it can show everyone's ${things}.` : state === "off" ? `Couldn't load everyone's ${things}. Check your signal and tap Refresh.` : "";
    if (when === "day") {
      const all = todayRows(); if (c.rule && all.length) html += `<p class="fine" style="margin:8px 0 0">${esc(c.rule)}</p>`;
      html += all.map((r) => rank(r.pos, r.nick, picOf(r.nick), r.me, [esc(c.sub(r.m, plural)), r.here ? "not sent yet" : ""].filter(Boolean).join(" · "), `<span class="pts">${F(r.t)}${c.unit ? `<span class="fine"> ${esc(c.unit)}</span>` : ""}${c.gap && r.t !== all[0].t ? `<span class="fine gap">${r.t > all[0].t ? "+" : "−"}${FU(Math.abs(r.t - all[0].t))}</span>` : ""}</span>`)).join("");
      if (why) html += none(`Only this phone's ${c.thing} for now`, why); else if (!BOARD) html += none(`Loading ${things}…`, ""); else if (!all.length) html += none("Nobody has played today", `Be the first: Fun > Games > ${esc(c.name)}.`);
    } else {
      const all = medals();
      html += all.map((r) => rank(r.pos, r.nick, picOf(r.nick), isMe(r.nick), "", cups(r.c))).join("");
      if (!all.length) html += why ? none("No medals to show", why) : !BOARD ? none("Loading medals…", "") : none("No medals yet", "The first ones are given out at midnight.");
      html += `<p class="fine" style="margin:8px 0 0">Each day's three ${esc(c.top)} win gold, silver and bronze at midnight. Medals from the last 40 days.</p>`;
    }
    put(el, html);
  }
  let opening = false;
  async function race() {
    if (opening) return;
    if (spent() && (!(await admit()) || box.hidden)) return;
    if (!BOARD && !state && URL_SRV && navigator.onLine) { opening = true; await Promise.race([refresh(), new Promise((f) => setTimeout(f, 1200))]); opening = false; if (box.hidden) return; }      // the others' scores are still on their way: a moment, to show the right one to beat
    const day = today(), o = load(), m = o.days[day]; let shown = null;
    E().play({ day, may: () => { if (spent()) { admit(); return false; } if (!Stan.nick()) guestPlays(c.id); return true; }, again: label,      // `may`: asked at every start, says no and opens the log in box; `again`: the words on the finish card's button
      sound: !o.mute, best: m && m.t !== undefined ? { t: m.t / c.scale, x: m.m, path: m.path } : null,
      goal: () => (shown = day === today() || !shown ? goal() : shown),      // { t, stan, me, label, who, row } or null, as it stands now: ask again before every go
      others: () => todayRows().filter((r) => !r.me && day === today()).map((r) => ({ nick: Stan.titleCase(r.nick), t: r.t / c.scale, x: r.m })),      // today's other scores, best first, never with Stan (except on Stan's own phone)
      onSound: (on) => change((p) => { p.mute = !on; }), onClose: paint, onSos: () => { const a = document.querySelector("#slSos"); if (a) a.click(); },
      onResults: () => { when = "day"; onResults(c.id); },
      onFinish: (r) => {
        const now = c.result(r), had = (load().days[day] || {}).t, best = !!now && (had === undefined || better(now.v, had));       // no result = a go without a score (a fall)
        const p = change((q) => { const x = q.days[day] || { runs: 0 }; x.runs++; if (best) { x.t = now.v; x.m = now.x || 0; x.path = now.path; delete x.sent; delete x.local; } q.days[day] = x; });
        paint();
        if (!URL_SRV || p.days[day].t === undefined) return {};
        const later = refresh().then((ok) => { const p = placing(day, ok, !best), w = ok && day === today() && (!shown || shown.stan) ? goal() : null; return w && !w.stan && !w.me ? { ...p, goal: w.row } : p; }), wait = { beat: ["Checking today's places…"] };
        return { ...wait, later };
      } });
  }
  $('[data-g="go"]').addEventListener("click", race); $('[data-g="pic"]').addEventListener("click", race);
  addEventListener("stans-nick", () => { paint(); relabel(); if (sharing(load())) sync(); });
  addEventListener("stans-pic", paint);
  addEventListener("stans-share", () => { paint(); if (sharing(load())) sync(); });      // the switch under ⚙️
  addEventListener("online", () => setTimeout(sync, 1000)); addEventListener("resize", () => { if (!box.hidden) paint(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { paint(); sync(); } });
  if (document.fonts) document.fonts.ready.then(() => { drawn = ""; paint(); });
  paint(); sync();
  return {
    c, show: (on) => { box.hidden = !on; if (on) { drawn = ""; paint(); refresh(); } }, results, refresh, hide: () => { list = null; },
    race, today: () => { const m = mine(); return { runs: ((load().days[today()] || {}).runs) || 0, best: m ? FU(m.t) : "" }; }, label, poster: (canvas) => E().poster(canvas, today()),
    medals, isMe, picOf, loaded: () => !!BOARD, age: () => Date.now() - at
  };
  }

  // ---------- all of them, for fun.html ----------
  // Starts every game that was added. Results shows only the ones in Stan.GAMES; one that isn't there yet can still be opened by its address, to try it out.
  // `open(section)` shows that section of the page: a game's id, or "games" for the list of all games.
  function start(host, { onResults, open }) {
    const all = new Map(); let shown = "", el = null;
    for (const cfg of defs) { const box = document.createElement("section"); box.id = "kdG-" + cfg.id; box.hidden = true; host.append(box); all.set(cfg.id, game(cfg, box, { onResults: (id) => { pick(id); onResults(); } })); }
    const play = (id) => { Stan.buzz(8); open(id); all.get(id).race(); }, seeResults = (id) => { Stan.buzz(8); when = "day"; pick(id); onResults(); };
    // Fun > Games > All games (fun.html?s=games): what each game is, with Play and Results
    const home = document.createElement("section"); home.id = "kdG-games"; home.hidden = true; host.prepend(home); let made = "", turn = 0;
    function paintHome() {
      if (home.hidden) return;
      const now = today() + innerWidth;
      if (made !== now) {
        made = now;
        home.innerHTML = listed().map(({ id }) => { const { c } = all.get(id); return `<div class="card sl-card gm-card" data-id="${id}"><canvas role="img" aria-label="${Stan.esc(c.picture || c.name)}"></canvas><div class="sl-in">
          <h2>${Stan.esc(c.name)}</h2><p>${Stan.esc(c.desc || c.about)}</p><p class="fine" data-best></p>
          <div class="gm-two"><button class="btn btn-primary" data-play type="button" aria-label="Play ${Stan.esc(c.name)}">Play</button><button class="btn" data-res type="button" aria-label="Results of ${Stan.esc(c.name)}">Results</button></div></div></div>`; }).join("")
          + `<p class="fine" data-guest style="margin:12px 0 0">Without logging in you can play each game once.</p><p class="fine" style="margin:12px 0 0">For a break or the evening, never while you're skiing or on a lift. Every game is new each day and the same for everyone.</p>`;
        // One picture at a time, so the page can be scrolled while they are drawn
        const todo = [...home.querySelectorAll(".gm-card")], mineTurn = ++turn, next = () => { const card = todo.shift(); if (!card || mineTurn !== turn || home.hidden) { if (card) made = ""; return; } all.get(card.dataset.id).poster(card.querySelector("canvas")); setTimeout(next, 16); };
        next();
      }
      home.querySelectorAll(".gm-card").forEach((card) => { const t = all.get(card.dataset.id).today(), p = card.querySelector("[data-best]"); p.hidden = !t.runs; p.textContent = t.best ? "Your best today: " + t.best : "Played today, no score yet"; const b = card.querySelector("[data-play]"), g = all.get(card.dataset.id); b.textContent = g.label("Play", true); b.setAttribute("aria-label", b.textContent + (b.textContent === "Log in" ? " to play " : ": ") + g.c.name); });
      home.querySelector("[data-guest]").hidden = !!Stan.nick();
    }
    home.addEventListener("click", (e) => { const card = e.target.closest(".gm-card"); if (!card) return; if (e.target.closest("[data-res]")) seeResults(card.dataset.id); else if (e.target.closest("[data-play], canvas")) play(card.dataset.id); });
    addEventListener("stans-nick", () => { paintHome(); const b = el && when !== "all" && el.querySelector("[data-again]"); if (b) b.textContent = all.get(shown).label(all.get(shown).today().runs ? "Play again" : "Play"); });
    addEventListener("resize", paintHome); document.addEventListener("visibilitychange", () => { if (!document.hidden) paintHome(); });
    if (document.fonts) document.fonts.ready.then(() => { made = ""; paintHome(); });
    const listed = () => (Stan.GAMES || []).filter((g) => all.has(g.id)), pick = (id) => { shown = id; };
    const cur = () => { if (!listed().some((g) => g.id === shown)) shown = (listed()[0] || {}).id; return all.get(shown); };
    const hide = () => { el = null; all.forEach((g) => g.hide()); };
    // Everybody's medals from every game together: the first ten, and this phone's own row with its real place when that is further down.
    // The server answers one game at a time, so opening this asks for each one that isn't fresh (KV's free plan allows 1,000 lists a day).
    let busy = null;
    const list = () => el.querySelector(":scope > div");
    const FRESH = 600000;
    function loadAll(old) {
      return busy || (busy = Promise.all(listed().map((x) => all.get(x.id)).filter((g) => !g.loaded() || g.age() > old).map((g) => g.refresh())).finally(() => { busy = null; overall(); }));
    }
    function overall() {
      if (!el || when !== "all") return; const to = list();
      const gs = listed().map((x) => ({ g: all.get(x.id), label: x.label })), lost = gs.filter((x) => !x.g.loaded()), by = new Map(), me = Stan.nick();
      let html = seg() + `<p class="fine" style="margin:8px 0 0">Medals from all ${gs.length} games added up. Gold is worth 3 points, silver 2 and bronze 1.</p>`;
      if (busy && lost.length) return put(to, html + none("Loading medals…", ""));
      for (const { g } of gs) for (const r of g.medals()) { const k = r.nick.toLowerCase(), x = by.get(k) || { nick: r.nick, c: [0, 0, 0] }; r.c.forEach((n, i) => { x.c[i] += n; }); x.me = x.me || g.isMe(r.nick); x.pic = x.pic || g.picOf(r.nick); by.set(k, x); }
      const rows = placed([...by.values()], byPoints), mine = rows.find((r) => r.me), top = rows.slice(0, 10), row = (r) => rank(r.pos, r.nick, r.pic, r.me, plural(worth(r.c), "point"), cups(r.c));
      html += top.map(row).join("");
      if (mine && !top.includes(mine)) html += `<p class="fine" style="margin:8px 0 0;text-align:center" aria-hidden="true">•••</p>` + row(mine);
      if (rows.length && !mine && me) html += rank("–", me, undefined, true, "No medals yet", cups([0, 0, 0]));
      if (!rows.length) html += lost.length ? none("No medals to show", URL_SRV ? "Couldn't load everyone's medals. Check your signal and tap Refresh." : "The results server hasn't been connected.") : none("No medals yet", "The first ones are given out at midnight.");
      else if (lost.length) html += none("Some medals are missing", `Couldn't load ${lost.map((x) => Stan.esc(x.label)).join(", ")}. Check your signal and tap Refresh.`);
      put(to, html + `<p class="fine" style="margin:8px 0 0">Every day's first three in each game win medals at midnight. Medals from the last 40 days.</p>`);
    }
    ["stans-nick", "stans-pic", "stans-share"].forEach((ev) => addEventListener(ev, overall));
    function results(to) {
      hide(); el = to; const g = cur(); if (!g) return;
      const many = listed().length > 1; if (!many && when === "all") when = "cup";
      el.innerHTML = `${many ? `<label class="gm-pick"><span>Game</span><select>${when === "all" ? '<option value="" selected>🏆 All games</option>' : ""}${listed().map((x) => `<option value="${x.id}"${when !== "all" && x.id === shown ? " selected" : ""}>${x.emoji} ${Stan.esc(x.label)}</option>`).join("")}</select></label>` : ""}<div></div><button class="btn btn-primary btn-block" data-again type="button" style="margin-top:12px">${when === "all" ? "Play a game" : all.get(shown).label(all.get(shown).today().runs ? "Play again" : "Play")}</button>`;
      el.querySelector("[data-again]").addEventListener("click", () => { if (when === "all") { Stan.buzz(8); open("games"); } else play(shown); });
      if (when === "all") { loadAll(FRESH); overall(); } else g.results(list());
      if (many) el.querySelector("select").addEventListener("change", (e) => { Stan.buzz(8); if (when === "all") when = "cup"; pick(e.target.value); results(el); refresh(); el.querySelector("select").focus({ preventScroll: true }); });
    }
    document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-w]"); if (!b || !el || !el.contains(b)) return; Stan.buzz(8); when = b.dataset.w; results(el); if (when !== "all" && !cur().loaded()) refresh(); const n = el.querySelector(`[data-w="${when}"]`); if (n) n.focus({ preventScroll: true }); });
    const refresh = () => { if (el && when === "all") return loadAll(20000); const g = cur(); return g && g.refresh(); };
    return { has: (id) => id === "games" || all.has(id), title: (id) => { if (id === "games") return "Games"; const g = all.get(id); return g ? g.c.name : ""; }, show: (id) => { if (all.has(id)) pick(id); all.forEach((g, k) => g.show(k === id)); home.hidden = id !== "games"; paintHome(); }, results, refresh, hide };
  }
  return { add: (cfg) => { defs.push(cfg); }, start };
})();
