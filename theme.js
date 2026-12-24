// Runs in <head> on every page, before first paint, so there is no flash of the wrong theme.
// Mode is "auto" (follow sunrise/sunset at your chosen resort), "light" or "dark". Default: auto.
(function () {
  var LAT = 44.9598, LON = 6.8831, R = Math.PI / 180;
  try { var g = (localStorage.getItem("stans-area-geo") || "").split(","); if (g.length === 2 && isFinite(g[0]) && isFinite(g[1])) { LAT = +g[0]; LON = +g[1]; } } catch (e) {}
  // Sunrise/sunset (NOAA approximation), in ms since epoch, for the day containing `now`.
  function sunTimes(now) {
    var J = Math.floor(now / 864e5) + 2440587.5;   // start of this UTC day
    var n = Math.ceil(J - 2451545 + 0.0008), Js = n - LON / 360;
    var M = (357.5291 + 0.98560028 * Js) % 360;
    var C = 1.9148 * Math.sin(M * R) + 0.02 * Math.sin(2 * M * R) + 0.0003 * Math.sin(3 * M * R);
    var L = (M + C + 180 + 102.9372) % 360;
    var Jt = 2451545 + Js + 0.0053 * Math.sin(M * R) - 0.0069 * Math.sin(2 * L * R);
    var dec = Math.asin(Math.sin(L * R) * Math.sin(23.44 * R));
    var cosw = (Math.sin(-0.833 * R) - Math.sin(LAT * R) * Math.sin(dec)) / (Math.cos(LAT * R) * Math.cos(dec));
    var w = Math.acos(Math.max(-1, Math.min(1, cosw))) / R;
    var toMs = function (j) { return (j - 2440587.5) * 864e5; };
    return { rise: toMs(Jt - w / 360), set: toMs(Jt + w / 360), transit: toMs(Jt) };
  }
  function isDay(now) {
    now = now || Date.now();
    var t = sunTimes(now);
    // sunTimes gives the solar day nearest `now`; compare against that day's window
    return now >= t.rise && now <= t.set;
  }
  function mode() { try { var m = localStorage.getItem("stans-theme-mode"); return m === "light" || m === "dark" ? m : "auto"; } catch (e) { return "auto"; } }
  function resolve(m) { m = m || mode(); return m === "auto" ? (isDay() ? "light" : "dark") : m; }
  window.StanTheme = { sunTimes: sunTimes, isDay: isDay, mode: mode, resolve: resolve };
  document.documentElement.dataset.theme = resolve();
})();
