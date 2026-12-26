// Fetching a webcam's picture and finding out when it was taken. Used by webcam.html (the list) and livemap.html (the map).
(() => {
  // When was the picture taken? Only times that belong to the picture itself count, as "2026-12-25 17:35" in resort time; "" = not known, and then the card says so. Never the time this phone fetched it.
  // Panomax: the time is in the address. feratel and Bandablu: the file's own date (checked against the time printed in the pictures). webcam-hd.com: written inside the picture file.
  // Not usable: ischgl.com and snow-online.de, whose dates are those of their last copy, also when the picture hasn't changed.
  const local = (ms) => {
    const p = {}; new Intl.DateTimeFormat("en-GB", { timeZone: Stan.area.tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(ms).forEach((x) => { p[x.type] = x.value; });
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
  };
  // Panomax: "recent" is sometimes a day or more old, because one of its servers lags behind (seen 25 Dec 2026). So ask by date and time first, newest first: the last 80 minutes, then the last 15 full hours (most of these cameras stop at dusk). A time without a picture gives an error and the next is tried.
  const dated = (u) => {
    const m = /^(https:\/\/panodata\.panomax\.com\/cams\/\d+)\/recent_default\.jpg$/.exec(u); if (!m) return [u];
    const out = [];
    const add = (ms, full) => {
      const [d, t] = local(ms).split(" ");
      out.push(`${m[1]}/${d.replace(/-/g, "/")}/${full ? t.slice(0, 2) + "-00" : t.slice(0, 2) + "-" + t[3] + "0"}-00_default.jpg`);
    };
    for (let i = 0; i < 9; i++) add(Date.now() - 60000 - i * 600000);
    for (let h = 0; h < 15; h++) add(Date.now() - 3600000 - h * 3600000, true);
    return [...new Set(out), u];
  };
  const FILE_DATE = /^https:\/\/(\w+\.feratel\.com|webcam\.bandablu\.it)\//, INSIDE = /^https:\/\/app\.webcam-hd\.com\//;
  const sane = (t) => (t && t <= local(Date.now() + 180000) ? t : "");   // a camera whose clock is ahead isn't believed
  async function fetchPic(u) {   // -> { src, time }; throws when there is no picture
    const m = /\/(\d{4})\/(\d\d)\/(\d\d)\/(\d\d)-(\d\d)-\d\d_default\.jpg$/.exec(u);
    const plain = (time) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok({ src: u, time }); i.onerror = bad; i.src = u; });
    if (m) return plain(`${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`);
    if (!FILE_DATE.test(u) && !INSIDE.test(u)) return plain("");
    let res; try { res = await fetch(u); } catch (_) { return plain(""); }   // the site no longer lets us read it: the picture alone still works
    if (!res.ok) throw new Error(res.status);
    const blob = await res.blob();
    let time = "";
    if (INSIDE.test(u)) {
      const x = /(20\d\d):(\d\d):(\d\d) (\d\d:\d\d):\d\d/.exec(new TextDecoder("latin1").decode(await blob.slice(0, 8192).arrayBuffer()));
      if (x) time = `${x[1]}-${x[2]}-${x[3]} ${x[4]}`;
    } else { const d = Date.parse(res.headers.get("last-modified") || ""); if (d) time = local(d); }
    const src = URL.createObjectURL(blob);
    try { await new Promise((ok, bad) => { const i = new Image(); i.onload = ok; i.onerror = bad; i.src = src; }); } catch (e) { URL.revokeObjectURL(src); throw e; }
    return { src, time: sane(time) };
  }
  const takenText = (time, cam) => {
    if (!time) return cam.stamp ? "Time is in the picture" : "Time not given";
    const [d, t] = time.split(" ");
    if (d === local(Date.now()).slice(0, 10)) return "Taken " + t;
    return "Taken " + new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) + ", " + t;
  };
  // The address to ask for: `bust` ("?t=..." or "") gets past the browser's older copy; a Panomax address with a time in it never changes
  const at = (u, bust) => (/\d_default\.jpg$/.test(u) ? u : bust && u.includes("?") ? u + "&" + bust.slice(1) : u + bust);
  // Cameras with `wifi` instead of `preview` have very big pictures: they load by themselves only when the phone says it is on Wi-Fi (Chrome on Android can, iPhones and most computers can't) and data saver is off.
  const onWifi = () => { const net = navigator.connection; return !!net && net.type === "wifi" && !net.saveData; };
  window.StanCams = { dated, fetchPic, takenText, at, onWifi };
})();
