// Where the sun is, hour by hour, so the Snow page can say which slopes are in the sun.
// NOAA-style solar position. Accurate to well under a degree, which is plenty here.
(function () {
  var R = Math.PI / 180;
  function tzOffsetMin(tz, ms) {
    try {
      var p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms));
      var o = {}; p.forEach(function (x) { o[x.type] = +x.value; });
      return (Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - ms) / 60000;
    } catch (e) { return 60; }
  }
  // Local clock time in the resort's zone -> UTC ms.
  function localToMs(tz, date, hour) {
    var d = date.split("-"), guess = Date.UTC(+d[0], +d[1] - 1, +d[2], hour);
    return guess - tzOffsetMin(tz, guess) * 60000;
  }
  function position(lat, lon, ms) {
    var n = ms / 864e5 + 2440587.5 - 2451545;
    var L = (280.46 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * R;
    var lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, eps = (23.439 - 4e-7 * n) * R;
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    var gmst = (280.46061837 + 360.98564736629 * n) % 360;
    var H = ((gmst + lon) * R - ra), la = lat * R;
    var elev = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
    var az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) / R + 180;
    return { elev: elev / R, az: (az + 360) % 360 };
  }
  var NAMES = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  var SHORT = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  function compass(az) { return Math.round(az / 45) % 8; }
  window.SunGuide = { position: position, localToMs: localToMs, compass: compass, NAMES: NAMES, SHORT: SHORT };
})();
