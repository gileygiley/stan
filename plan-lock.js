// Locks and unlocks the trip plan. The repo and website only ever hold itinerary.enc.json, the encrypted plan.
// PBKDF2-SHA256 turns the password into a key, AES-256-GCM does the locking. Runs in the browser and in node (scripts/plan-lock.mjs).
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(); else root.PlanLock = make(); })(typeof self !== "undefined" ? self : this, () => {
  const ITER = 600000, STORE = "stans-plan-key", OPEN = "stans-plan-open", FILE = "itinerary.enc.json", MIN = 12;
  const S = () => globalThis.crypto.subtle;
  const b64 = (buf) => { let s = ""; new Uint8Array(buf).forEach((c) => { s += String.fromCharCode(c); }); return btoa(s); };
  const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
  // Phone keyboards add capitals and stray spaces, so those (and hyphens) never matter.
  const tidy = (pw) => String(pw).normalize("NFKC").toLowerCase().replace(/[\s-]+/g, " ").trim();

  // A "key" here is { salt, iter, key } in base64: what a phone remembers instead of the password itself.
  async function makeKey(pw, salt, iter) {
    const base = await S().importKey("raw", new TextEncoder().encode(tidy(pw)), "PBKDF2", false, ["deriveBits"]);
    const bits = await S().deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: un64(salt), iterations: iter }, base, 256);
    return { salt, iter, key: b64(bits) };
  }
  const aes = (k, use) => S().importKey("raw", un64(k.key), "AES-GCM", false, [use]);
  const fits = (k, file) => !!k && k.salt === file.salt && k.iter === file.iter;
  const newKey = (pw) => makeKey(pw, b64(rand(16)), ITER);
  const keyFor = (pw, file) => makeKey(pw, file.salt, file.iter);
  async function open(file, k) {           // throws if the key is wrong or the file was altered
    const plain = await S().decrypt({ name: "AES-GCM", iv: un64(file.iv) }, await aes(k, "decrypt"), un64(file.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  async function seal(plan, k) {
    const iv = rand(12), data = await S().encrypt({ name: "AES-GCM", iv }, await aes(k, "encrypt"), new TextEncoder().encode(JSON.stringify(plan)));
    return { v: 1, iter: k.iter, salt: k.salt, iv: b64(iv), data: b64(data) };
  }
  const saved = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch (_) { return null; } };
  const save = (k) => { try { localStorage.setItem(STORE, JSON.stringify(k)); } catch (_) {} };
  // The key the results server gives out while the password is switched off. Kept apart from the phone's own key, only so the plan still opens without signal.
  const lent = () => { try { return JSON.parse(localStorage.getItem(OPEN)); } catch (_) { return null; } };
  const lend = (k) => { try { if (k) localStorage.setItem(OPEN, JSON.stringify(k)); else localStorage.removeItem(OPEN); } catch (_) {} };
  const forget = () => { try { localStorage.removeItem(STORE); } catch (_) {} };

  // The password card, shared by the Plan page and the editor. Calls done(plan, key) once open.
  function gate(box, file, done) {
    const had = saved();
    box.innerHTML = `<form class="card plan-lock">
      <p style="margin:0"><strong class="hd">The plan is locked</strong></p>
      <p class="muted" id="lockMsg" style="margin:8px 0 12px;font-weight:700">${had ? "The password has changed. Enter the new one." : "Enter the trip password. This phone will remember it."}</p>
      <label for="lockPw" class="fine">Password</label>
      <input id="lockPw" class="plan-field" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" required />
      <label class="plan-show"><input type="checkbox" id="lockShow" /> Show password</label>
      <button class="btn btn-primary btn-block" type="submit">Unlock</button>
      <p id="lockErr" class="plan-err" role="alert"></p></form>`;
    const q = (s) => box.querySelector(s), btn = q("button"), pw = q("#lockPw"), err = q("#lockErr");
    q("#lockShow").addEventListener("change", (e) => { pw.type = e.target.checked ? "text" : "password"; });
    q("form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      btn.disabled = true; btn.textContent = "Unlocking…"; err.textContent = "";
      let plan, k;
      try { k = await keyFor(pw.value, file); plan = await open(file, k); } catch (_) {}
      btn.disabled = false; btn.textContent = "Unlock";
      if (!plan) { err.textContent = "That password didn't work. Try again."; pw.select(); return; }
      save(k); box.replaceChildren(); done(plan, k);
    });
  }
  // Opens with the remembered key, or shows the card. A failed key is only replaced, never deleted, so a bad download can't lock anyone out.
  async function unlock(box, file, done) {
    const k = saved();
    if (fits(k, file)) { try { const plan = await open(file, k); box.replaceChildren(); done(plan, k); return; } catch (_) {} }
    gate(box, file, done);
  }
  // For the Plan page: like unlock, but without the password while that is switched off in the Admin tab. `ask` = Stan.planKey. done's third answer: opened that way.
  async function openOrUnlock(box, file, ask, done) {
    const own = saved();
    if (fits(own, file)) { try { const plan = await open(file, own); done(plan, own, false); return; } catch (_) {} }
    let state = "wait";                                     // then "gate", "nick", "lent" or "own"
    const useKey = async (k) => {
      if (state === "lent" || state === "own" || !fits(k, file)) return false;
      let plan; try { plan = await open(file, k); } catch (_) { return false; }
      if (state === "own") return true;
      state = "lent"; box.replaceChildren(); done(plan, k, true); return true;
    };
    const showGate = () => { if (state === "gate" || state === "own") return; state = "gate"; gate(box, file, (plan, k) => { state = "own"; done(plan, k, false); }); };
    const answer = ask().then(async ({ status, j }) => {
      const was = state;
      if (status === 403 && j.error === "nick") {          // no password needed, but the server doesn't know this phone's nickname
        lend(null);
        if (was === "lent") { location.reload(); return; }
        if (was === "own") return;
        state = "nick";
        box.innerHTML = `<div class="card"><p style="margin:0"><strong>🎫 Nickname not found yet</strong></p><p class="muted" role="status" style="margin:8px 0 12px;font-weight:700">A new nickname can take a minute to work.</p><button class="btn btn-block" type="button">Try again</button></div>`;
        box.querySelector("button").addEventListener("click", () => location.reload());
        return;
      }
      if (status !== 200 || !j.ok) return;                 // no signal, or a server that doesn't know this yet
      lend(j.key);
      if (j.key) await useKey(j.key);
      else if (was === "lent") location.reload();           // the password is needed again
    }).catch(() => {});
    if (await useKey(lent())) return;
    box.innerHTML = '<p class="card" role="status">Opening the plan…</p>';
    await Promise.race([answer, new Promise((r) => setTimeout(r, 2500))]);      // a late answer still opens it
    if (state === "wait") showGate();
  }
  return { FILE, MIN, tidy, newKey, keyFor, open, seal, save, saved, forget, fits, unlock, openOrUnlock };
});
