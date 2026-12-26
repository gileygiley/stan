// Resort data for Stan's Ski. Used by the pages (window.ResortData) and by scripts/update-snow.mjs (require).
// Each area = the resort you pick + every village skiable-linked to it. villages[0] is the resort itself.
// Data was researched from official sites, skiweather.eu, snow-forecast.com and Wikipedia.
// `approx: true` marks coordinates/elevations estimated by hand rather than read from a page: good for weather, not survey-grade.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ResortData = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const SN = "https://cams.snow-online.de/images/ecu/content/c_webcam/";
  const snow = (raw) => [SN + raw.replace("_raw.jpg", "_l.jpg"), SN + raw];
  const pano = (id) => `https://panodata.panomax.com/cams/${id}/recent_default.jpg`;
  const fera = (id) => `https://wtvpict.feratel.com/picture/37/${id}.jpeg`;
  const banda = (id) => ({ live: `https://webcam.bandablu.it/playersite_${id}.html`, preview: [`https://webcam.bandablu.it/memfs/${id}.jpg`], by: "Bandablu" });   // spread into a camera
  // foto-webcam.eu allows its live picture on other pages only if a tap opens the camera's own page there, with the source named: `direct` makes webcam.html skip its enlarged view.
  const foto = (id) => ({ live: `https://www.foto-webcam.eu/webcam/${id}/`, preview: [`https://www.foto-webcam.eu/webcam/${id}/current/816.jpg`], direct: true, stamp: true, by: "foto-webcam.eu" });
  // `stamp: true`: the time is written in the picture itself, and webcam.html can't read one any other way (it says so under the picture)
  // Where a camera is, for the webcam map (Dec 2026): `pos` = its own position, given by its owner, by OpenStreetMap or by snow-online.de (used only where the height fits).
  // `near` = no position published, so the lift station, summit, building or village it is named after, checked against its height; the map says "About here". Neither = not known well enough, listed under the map.
  const tv = (id) => `https://webtv.feratel.com/webtv/?design=v5&cam=${id}`;

  const AREAS = {
    sestriere: {
      id: "sestriere", name: "Via Lattea", country: "Italy", cc: "it", lang: "it", tz: "Europe/Rome",
      areaName: "", tag: "(The Milky Way)", nickname: "Sestriere · Sauze d'Oulx · Sansicario",   // the picker lists ski regions; villages[0] (Sestriere) is the default village and `centre` its exact point, the default location (label = the village name)
      // Numbers offered in the emergency box, resort's own first. Anything without this list just offers 112. `show` = the number as printed, `note` = a short hint.
      // Both are "Soccorso Piste Vialattea / Centrale Operativa" on the official 2025-26 and 2026-27 Vialattea leaflets. They cover the Italian side only.
      emergency: [
        { label: "Ski patrol, Italian side", tel: "+390122799414", show: "+39 0122 799414" },
        { label: "Ski patrol, second line", tel: "+390122799415", show: "+39 0122 799415" },
        { label: "112 (EU emergency)", tel: "112", note: "Also for Montgenèvre, in France" }
      ],
      centre: { label: "Sestriere", lat: 44.9597573, lon: 6.8831028 },
      avalanche: { file: "IT-21", regions: ["IT-21-TO-02"], names: { "IT-21-TO-02": "Alpi Cozie Nord di confine" }, bulletin: "https://bollettini.aineva.it/", provider: "AINEVA" },
      app: { name: "Vialattea SKI", android: "https://play.google.com/store/apps/details?id=com.spotlio.vialattea", ios: "https://apps.apple.com/gb/app/vialattea-ski/id6464588440", web: "https://www.vialattea.it" },
      apres: "apres.json",
      map: { data: "map-points.json" },   // piste map with a GPS dot (see map-points.json)
      links: [
        { title: "Via Lattea Snow & Lift Report", sub: "Open lifts, pistes, official base depths", url: "https://www.vialattea.it/en/snow-report/" },
        { title: "Bergfex snow report", sub: "Daily depths & 9-day outlook", url: "https://www.bergfex.com/sestriere/schneebericht/" },
        { title: "Montgenèvre live piste report", sub: "French side lifts & snow", url: "https://montgenevre.com/hiver/en-direct/ouverture-des-pistes" }
      ],
      camCredit: "Previews: © Panomax / Via Lattea via snow-online.de, Unione Montana Comuni Olimpici Via Lattea / Bandablu (CC BY 4.0), and Montgenèvre via webcam-hd.com",
      // Extra route places (see sierranevada for how `spots` work). Patterns checked against the saved lifts.json (Dec 2026).
      spots: [
        { name: "Monte Fraiteve (top)", lift: "^Fraiteve$" },
        { name: "Monte Sises (top)", lift: "^Sises$" },
        { name: "Sportinia (top)", lift: "^Sportinia$" },
        { name: "Banchetta (top)", lift: "Banchetta" },
        { name: "Sauze: Clotes (top)", lift: "^Clotes$" },
        { name: "La Motta (top)", lift: "^La Motta 2$" }
      ],
      // Facts the route finder can't get from OpenStreetMap, checked against the official piste map (piste-map.jpg) in Dec 2026.
      route: {
        // Rafuyel (lift 44): the pistes from Sagnalonga end at its top station and none goes on to Cesana, so riding it down is the link to the Sansicario gondola.
        downOk: ["^Rafuyel$"],
        // Pragelato's old local lifts are still in OpenStreetMap but not on the official map.
        notRunning: ["^Conca del Sole$", "^Belotte Piz$", "^Cristallo$", "^Smeraldo$"]
      },
      villages: [
        { id: "sestriere", name: "Sestriere", lat: 44.9578, lon: 6.8794, elev: [2035, 2400, 2700], skiweather: "sestriere/1103", snowForecast: "Sestriere" },
        { id: "sauze", name: "Sauze d'Oulx", lat: 45.0289, lon: 6.8631, elev: [1510, 2000, 2500], skiweather: "sauze-doulx/1045", snowForecast: "Sauze-d-Oulx" },
        { id: "sansicario", name: "Sansicario", lat: 44.96766, lon: 6.81463, elev: [1700, 2000, 2350], skiweather: "san-sicario/1024", snowForecast: "San-Sicario" },
        { id: "cesana", name: "Cesana", lat: 44.9578, lon: 6.7994, elev: [1350, 1800, 2300], skiweather: "cesana/1946", snowForecast: "Cesana" },
        { id: "claviere", name: "Claviere", lat: 44.9333, lon: 6.75, elev: [1760, 2000, 2300], skiweather: "claviere/1947", snowForecast: "Claviere" },
        { id: "montgenevre", name: "Montgenèvre", lat: 44.9333, lon: 6.7167, elev: [1860, 2250, 2650], skiweather: "montgenevre/777", snowForecast: "Montgenevre" },
        { id: "pragelato", name: "Pragelato", lat: 44.9833, lon: 6.9333, elev: [1520, 2000, 2300], skiweather: "pragelato/2019", snowForecast: "Pragelato", gate: { name: "the Pattemouche cable car", lat: 44.98817, lon: 6.91823 } }
      ],
      cams: [
        { name: "Monte Fraiteve", elev: "2,702 m", at: ["sestriere", "sauze", "sansicario"], near: [44.97677, 6.86089], live: "https://montefraiteve.panomax.com/", preview: snow("vialattea--sestriere--monte-fraiteve-_n7634-5270-0_raw.jpg"), by: "Panomax" },
        { name: "Roccia Rotonda", elev: "2,359 m", at: ["sansicario", "cesana", "sestriere"], near: [44.96547, 6.84866], live: "https://rocciarotonda.panomax.com/", preview: snow("sestriere--webcam-roccia-rotonda_n4854453-79670-0_raw.jpg"), by: "Panomax" },
        { name: "Area Banchetta", elev: "2,300 m", at: ["sestriere", "pragelato"], near: [44.96166, 6.90088], live: "https://areabanchetta.panomax.com/", preview: snow("sestriere--banchetta-area_n147395-38142-0_raw.jpg"), by: "Panomax" },
        { name: "Tappeti Jolly", elev: "2,030 m", at: ["sestriere", "pragelato"], near: [44.95687, 6.88245], live: "https://tappetijolly.panomax.com/", preview: snow("sestriere-jolly_n147389-38133-0_raw.jpg"), by: "Panomax" },
        { name: "Monte Triplex", elev: "2,500 m", at: ["sauze"], near: [44.9947, 6.8706], live: "https://montetriplex.panomax.com/", preview: snow("view-of-sauze-d-oulx_n9355-3677-0_raw.jpg"), by: "Panomax" },
        { name: "Colle Bercia", elev: "2,293 m", at: ["cesana", "claviere", "montgenevre"], near: [44.92083, 6.77943], live: "https://collebercia.panomax.com/", preview: snow("vialattea--cesana--colle-bercia_n9362-5353-0_raw.jpg"), by: "Panomax" },
        // The Italian villages' own cameras (Unione Montana Comuni Olimpici Via Lattea, run by Bandablu). Snapshots about a minute old, read 25 Dec 2026.
        { name: "Tana della Volpe", elev: "", at: ["sestriere"], near: [44.95739, 6.91398], ...banda("ca1729bd-6536-401c-9ac5-4e783862b7de") },
        { name: "Sportinia", elev: "", at: ["sauze"], near: [45.00559, 6.86754], ...banda("e64827c7-ac24-47ca-afb8-f869fa6759fd") },
        { name: "Sauze d'Oulx village", elev: "", at: ["sauze"], near: [45.02813, 6.85819], ...banda("187ec888-0cf1-4c42-923c-e4496bbf88e7") },
        { name: "Cesana village", elev: "", at: ["cesana"], near: [44.95248, 6.79418], ...banda("9261c862-7d05-4d28-b6e2-609350e0124a") },
        { name: "Sauze di Cesana", elev: "", at: ["cesana"], near: [44.94045, 6.86052], ...banda("cd49ee0b-7108-4419-9a1e-ccfde7249510") },
        { name: "Claviere village", elev: "", at: ["claviere"], near: [44.93864, 6.74931], ...banda("1f911876-44de-479f-ace8-809d2a1fee01") },
        { name: "Pragelato · Ski jumps", elev: "", at: ["pragelato"], near: [45.0069, 6.93957], ...banda("dabc50a3-0b90-409e-aa2f-6b0b3d5031d5") },
        { name: "Pragelato · Nordic", elev: "", at: ["pragelato"], near: [44.99219, 6.92058], ...banda("1cf800e6-cbe0-4c6e-b158-379070284f17") },
        // Montgenèvre's cameras, from its own webcam page. The five higher ones have `wifi` instead of `preview`: their pictures come to about 10 MB together, so they only load on Wi-Fi and are links otherwise.
        { name: "Montgenèvre village", elev: "1,860 m", at: ["montgenevre"], near: [44.9312, 6.72297], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_eglise/mega_montgenevre_eglise.jpg?config=542"], live: "https://app.webcam-hd.com/montgenevre/eglise", by: "webcam-hd.com" },
        { name: "Montgenèvre · Pistes", elev: "1,860 m", at: ["montgenevre"], near: [44.93026, 6.72435], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_front-de-neige/mega_montgenevre_front-de-neige.jpg?config=537"], live: "https://app.webcam-hd.com/montgenevre/front-de-neige", by: "webcam-hd.com" },
        { name: "Montgenèvre · Luge", elev: "1,860 m", at: ["montgenevre"], near: [44.93324, 6.72687], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_mur-d-escalade/mega_montgenevre_mur-d-escalade.jpg?config=8570"], live: "https://app.webcam-hd.com/montgenevre/mur-d-escalade", by: "webcam-hd.com" },
        { name: "Brousset", elev: "2,190 m", at: ["montgenevre"], near: [44.91583, 6.72912], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_brousset/mega_montgenevre_brousset.jpg?config=536"], live: "https://app.webcam-hd.com/montgenevre/ts-brousset", by: "webcam-hd.com" },
        { name: "Gondrans", elev: "2,460 m", at: ["montgenevre"], near: [44.89452, 6.71444], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/mtgenevre_sommet-des-gondrans/mega_mtgenevre_sommet-des-gondrans.jpg?config=540"], live: "https://app.webcam-hd.com/montgenevre/sommet-des-gondrans", by: "webcam-hd.com" },
        { name: "Crête", elev: "2,465 m", at: ["montgenevre"], near: [44.90646, 6.73573], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_sommet-ts-crete/mega_montgenevre_sommet-ts-crete.jpg?config=541"], live: "https://app.webcam-hd.com/montgenevre/sommet-ts-crete", by: "webcam-hd.com" },
        { name: "Serre Thibaud", elev: "2,550 m", at: ["montgenevre"], near: [44.95201, 6.72479], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_thibaud/mega_montgenevre_thibaud.jpg?config=535"], live: "https://app.webcam-hd.com/montgenevre/serre-thibaud", by: "webcam-hd.com" },
        { name: "Rocher de l'Aigle", elev: "2,595 m", at: ["montgenevre"], near: [44.90711, 6.74956], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_aigle/mega_montgenevre_aigle.jpg?config=538"], live: "https://app.webcam-hd.com/montgenevre/ts-aigle", by: "webcam-hd.com" },
        { name: "Nordic area", elev: "", at: ["montgenevre"], near: [44.9345, 6.72939], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_espace-ski-nordique/mega_montgenevre_espace-ski-nordique.jpg?config=8575"], live: "https://app.webcam-hd.com/montgenevre/espace-ski-nordique", by: "webcam-hd.com" },
        { name: "Fourneous summit", elev: "", at: ["montgenevre"], near: [44.94894, 6.70899], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/montgenevre_sommet-tc-fourneous/mega_montgenevre_sommet-tc-fourneous.jpg?config=8779"], live: "https://app.webcam-hd.com/montgenevre/sommet-tc-fourneous", by: "webcam-hd.com" },
        { name: "Via Lattea official webcams", elev: "all resorts", at: "all", live: "https://www.vialattea.it/en/webcam/", official: true },
        { name: "Montgenèvre official webcams", elev: "French side", at: ["montgenevre"], live: "https://montgenevre.com/hiver/en-direct/webcams-montgenevre", official: true }
      ]
    },

    lech: {
      id: "lech", name: "Arlberg", country: "Austria", cc: "at", lang: "de", tz: "Europe/Vienna",
      areaName: "", nickname: "Lech · Zürs · St. Anton",   // default village: Lech (villages[0])
      // Ski patrol numbers and 140 from skiarlberg.at/en/services (Dec 2026). Stuben, Warth and Schröcken have their own; 140 covers them.
      emergency: [
        { label: "Ski patrol Lech, Zürs", tel: "+4355832855", show: "+43 5583 2855" },
        { label: "Ski patrol St. Anton", tel: "+4354462352223", show: "+43 5446 2352 223" },
        { label: "140 (mountain rescue)", tel: "140", note: "Anywhere in Austria" },
        { label: "112 (EU emergency)", tel: "112" }
      ],
      centre: { label: "Lech", lat: 47.20703983482395, lon: 10.134977236303502 },
      avalanche: { file: "AT-08", regions: ["AT-08-03-02"], bulletin: "https://lawinen-warnung.eu/", provider: "Vorarlberg avalanche service" },
      app: { name: "Ski Arlberg", android: null, ios: "https://apps.apple.com/at/app/ski-arlberg/id691879996", web: "https://www.skiarlberg.at/en/services" },
      map: { data: "map-lech.json", links: [
        { title: "Ski Arlberg interactive piste map", sub: "Official live map: all Arlberg villages, lifts and pistes", url: "https://www.skiarlberg.at/en/live-info/map-navigation" },
        { title: "Lech Zürs interactive map", sub: "Official map for the Lech Zürs side", url: "https://www.skiarlberg.at/en/lech-zuers/live-info/map-navigation" },
        { title: "Ski Arlberg map (PDF)", sub: "Very large file, about 190 MB, year not stated. Download on Wi-Fi.", url: "https://www.skiarlberg.at/api/backend/download/en/asset?id=2082" }
      ] },
      links: [{ title: "Ski Arlberg", sub: "Official site: lifts, pistes, webcams", url: "https://www.skiarlberg.at/en" }],
      camCredit: "Previews: snow-online.de, feratel, Panomax and foto-webcam.eu. The cameras belong to Ski Arlberg and its villages",
      spots: [
        { name: "Rüfikopf (top)", lift: "^R[uü]fikopfbahn II$" },
        { name: "Schlegelkopf (top)", lift: "^Schlegelkopfbahn II$" },
        { name: "Oberlech (top)", lift: "Lech - Oberlech" },
        { name: "Zürs: Trittkopf (top)", lift: "^Trittkopfbahn II$" },
        { name: "Valluga (top)", lift: "^Vallugabahn II$" },
        { name: "St. Anton: Galzig (top)", lift: "^Galzigbahn$" },
        { name: "St. Anton: Kapall (top)", lift: "^Kapallbahn$" },
        { name: "Warth: Dorfbahn (top)", lift: "^Dorfbahn Warth$" }
      ],
      villages: [
        { id: "lech", name: "Lech", lat: 47.2085, lon: 10.1397, elev: [1450, 1900, 2300], skiweather: "lech-am-arlberg/643", snowForecast: "Lech", approx: true },
        { id: "zurs", name: "Zürs", lat: 47.17134, lon: 10.16288, elev: [1700, 2050, 2400], skiweather: "zurs-am-arlberg/3669", snowForecast: "Zurs" },
        { id: "stanton", name: "St. Anton", lat: 47.1286, lon: 10.264, elev: [1300, 2000, 2800], skiweather: null, snowForecast: "St-Anton", approx: true },
        { id: "stchristoph", name: "St. Christoph", lat: 47.1306, lon: 10.2058, elev: [1800, 2150, 2650], skiweather: null, snowForecast: null, approx: true },
        { id: "stuben", name: "Stuben", lat: 47.1383, lon: 10.1708, elev: [1400, 1900, 2300], skiweather: null, snowForecast: null, approx: true },
        { id: "warth", name: "Warth-Schröcken", lat: 47.2569, lon: 10.1853, elev: [1500, 1950, 2450], skiweather: null, snowForecast: "Warth", approx: true }
      ],
      cams: [
        { name: "Lech · Kriegerhorn", elev: "", at: ["lech"], near: [47.21429, 10.11393], live: "https://www.bergfex.at/lech-zuers-arlberg/webcams/c9718/", preview: [pano(982), ...snow("kriegerhorn-lech_n144690-35106-0_raw.jpg")], by: "Panomax" },
        { name: "Oberlech · Panoramic view", elev: "", at: ["lech"], near: [47.21706, 10.13608], live: "https://www.snow-online.com/webcams/ski-resort/lech-zuers-am-arlberg.html", preview: [fera(5812), ...snow("panoramic-view-oberlech_n6974-2750-0_raw.jpg")], by: "feratel" },
        { name: "Oberlech · Flühenlift", elev: "", at: ["lech"], near: [47.20925, 10.14452], live: "https://www.snow-online.com/webcams/ski-resort/lech-zuers-am-arlberg.html", preview: [fera(5810), ...snow("oberlech-arlberg-mountain-_n6972-2921-0_raw.jpg")], by: "feratel" },
        { name: "Zürs · Trittkopf summit", elev: "", at: ["zurs"], pos: [47.16172, 10.18307], live: "https://www.bergfex.at/lech-zuers-arlberg/webcams/c3483/", preview: [fera(5811), ...snow("mountain-station-trittkopf_n6975-2666-0_raw.jpg")], by: "feratel" },
        { name: "Zürs · Seekopf restaurant", elev: "", at: ["zurs"], pos: [47.17544, 10.14256], live: "https://www.snow-online.com/webcams/ski-resort/lech-zuers-am-arlberg.html", preview: [fera(5813), ...snow("mountain-restaurant-seekopf-zuers-_n6973-2834-0_raw.jpg")], by: "feratel" },
        { name: "Lech · Zug", elev: "", at: ["lech"], near: [47.20101, 10.10965], live: "https://www.feratel.com/en/webcams/austria/vorarlberg/lech-am-arlberg-zug", preview: [fera(5814)], by: "feratel" },
        { name: "Lech · Rüfikopf", elev: "2,350 m", at: ["lech"], pos: [47.2015, 10.16695], ...foto("ruefikopf") },
        // St. Anton to Warth: cameras and heights read from skiarlberg.at's webcam pages, 25 Dec 2026.
        { name: "Galzigbahn base", elev: "1,320 m", at: ["stanton"], near: [47.12814, 10.26297], live: tv(5693), preview: [fera(5693)], by: "feratel" },
        { name: "Gampen", elev: "1,860 m", at: ["stanton"], near: [47.13734, 10.25077], live: tv(5692), preview: [fera(5692)], by: "feratel" },
        { name: "Rendl", elev: "2,025 m", at: ["stanton"], near: [47.10481, 10.26822], live: tv(5694), preview: [fera(5694)], by: "feratel" },
        { name: "Galzig", elev: "2,080 m", at: ["stanton"], near: [47.13084, 10.23075], live: tv(5691), preview: [fera(5691)], by: "feratel" },
        { name: "Valluga", elev: "2,811 m", at: ["stanton"], near: [47.15757, 10.21309], live: tv(5690), preview: [fera(5690)], by: "feratel" },
        { name: "St. Christoph", elev: "1,770 m", at: ["stchristoph"], near: [47.12771, 10.21354], live: tv(5695), preview: [fera(5695)], by: "feratel" },
        { name: "Stuben · Flexen gallery", elev: "1,710 m", at: ["stuben"], pos: [47.1495, 10.16595], ...foto("stuben") },
        { name: "Stuben · Albona", elev: "", at: ["stuben"], live: tv(5840), preview: [fera(5840)], by: "feratel" },
        { name: "Warth village", elev: "", at: ["warth"], pos: [47.2587, 10.1826], live: "https://www.snow-online.com/ski-resort/warth-schroecken/webcam/warth-village-center.htm", preview: snow("warth-village-center_n80478-24246-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "Salober base", elev: "1,668 m", at: ["warth"], near: [47.26529, 10.13], live: "https://warth-schroecken.panomax.com/tal", preview: [pano(751)], by: "Panomax" },
        { name: "Wartherhorn", elev: "2,050 m", at: ["warth"], near: [47.25364, 10.15003], live: tv(5815), preview: [fera(5815)], by: "feratel" },
        { name: "Saloberjet", elev: "2,050 m", at: ["warth"], near: [47.25529, 10.13371], live: "https://warth-schroecken.panomax.com/berg", preview: [pano(786)], by: "Panomax" },
        { name: "Ski Arlberg official webcams", elev: "all villages", at: "all", live: "https://www.skiarlberg.at/en", official: true }
      ]
    },

    montafon: {
      id: "montafon", name: "Silvretta Montafon", country: "Austria", cc: "at", lang: "de", tz: "Europe/Vienna",
      areaName: "", nickname: "Gaschurn · St. Gallenkirch · Schruns",   // default village: Gaschurn (villages[0])
      // Ski patrol number from silvretta-montafon.at/en/info-service/faq, 140 from oesterreich.gv.at (Dec 2026).
      emergency: [
        { label: "Ski patrol", tel: "+4355576300112", show: "+43 5557 6300 112" },
        { label: "140 (mountain rescue)", tel: "140", note: "Anywhere in Austria" },
        { label: "112 (EU emergency)", tel: "112" }
      ],
      centre: { label: "Gaschurn", lat: 46.98710549035822, lon: 10.024281019858003 },
      avalanche: { file: "AT-08", regions: ["AT-08-06"], bulletin: "https://lawinen-warnung.eu/", provider: "Vorarlberg avalanche service" },
      app: { name: "SiMo app", android: "https://play.google.com/store/apps/details?id=com.intermaps.silvrettamontafon", ios: "https://apps.apple.com/at/app/silvretta-montafon-app/id1511490822", web: "https://www.silvretta-montafon.at/en" },
      map: { data: "map-montafon.json", links: [
        { title: "Silvretta Montafon interactive piste map", sub: "Official map on intermaps.com (opens in German at first)", url: "https://winter.intermaps.com/silvretta_montafon?lang=de" },
        { title: "Montafon pistes and lift facilities", sub: "Official Montafon page with lifts and slopes", url: "https://montafon.at/en/cableways/pistes-cableways" }
      ] },
      links: [{ title: "Silvretta Montafon", sub: "Official site: lifts, pistes, conditions", url: "https://www.silvretta-montafon.at/en" }],
      camCredit: "Previews: snow-online.de, Panomax and foto-webcam.eu. The cameras belong to Silvretta Montafon and its villages",
      spots: [
        { name: "Versettla (top)", lift: "^Versettla II$" },
        { name: "Valisera (top)", lift: "^Valiserabahn II$" },
        { name: "Nova Stoba (top)", lift: "^Nova$" },
        { name: "Panorama (top)", lift: "^Panorama Bahn$" },
        { name: "Hochjoch (top)", lift: "^Hochjoch Bahn II$" },
        { name: "Hochalpila (top)", lift: "^Hochalpilabahn$" },
        { name: "Gargellen: Schafberg (top)", lift: "^Schafbergbahn$" },
        { name: "Golm (top)", lift: "^Golmerbahn 3$" }
      ],
      villages: [
        { id: "gaschurn", name: "Gaschurn", lat: 46.989, lon: 10.0221, elev: [950, 1550, 2150], skiweather: "gaschurn/2716", snowForecast: null },
        { id: "schruns", name: "Schruns-Tschagguns", lat: 47.08079, lon: 9.91891, elev: [700, 1500, 2300], skiweather: "schruns/1079", snowForecast: "HochjochSchruns" },
        { id: "stgallenkirch", name: "St. Gallenkirch", lat: 47.02055, lon: 9.97404, elev: [800, 1600, 2400], skiweather: "sankt-gallenkirch/2538", snowForecast: "StGallenkirch" },
        { id: "gargellen", name: "Gargellen (by bus)", lat: 46.9701, lon: 9.91739, elev: [1400, 1850, 2250], skiweather: "gargellen/367", snowForecast: "Gargellen" }
      ],
      cams: [
        { name: "Gaschurn · Village", elev: "1,078 m", at: ["gaschurn"], near: [46.98527, 10.02667], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/zamangspitze.htm", preview: snow("zamangspitze_n7692-5753-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "Gaschurn · Valley run", elev: "1,078 m", at: ["gaschurn"], near: [46.98407, 10.02443], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/silvretta-montafon-valley-run.htm", preview: snow("silvretta-montafon-valley-run_n7691-5755-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "Nova Stoba", elev: "1,985 m", at: ["gaschurn"], near: [46.97994, 9.99207], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/view-from-the-nova-stoba.htm", preview: [pano(961), ...snow("view-from-the-nova-stoba_n144688-35103-0_raw.jpg")], by: "Panomax" },
        { name: "Panorama gondola", elev: "2,375 m", at: ["schruns"], pos: [47.06081, 9.97612], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/panorama-bahn.htm", preview: [pano(962), ...snow("panorama-bahn_n144255-34578-0_raw.jpg")], by: "Panomax" },
        { name: "Hochalpila gondola", elev: "2,430 m", at: ["schruns","stgallenkirch"], near: [47.06007, 9.98269], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/hochalpila-bahn.htm", preview: snow("hochalpila-bahn_n144253-34579-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "Garfrescha ski village", elev: "1,457 m", at: ["gaschurn","stgallenkirch"], near: [47.00166, 9.98083], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/garfrescha.htm", preview: snow("garfrescha_n7689-3194-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "St. Gallenkirch", elev: "910 m", at: ["stgallenkirch"], near: [47.02092, 9.97381], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/st-gallenkirch.htm", preview: snow("st-gallenkirch_n80538-24248-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "Tschagguns ski jumps", elev: "775 m", at: ["schruns"], pos: [47.06541, 9.91242], ...foto("tschagguns") },
        { name: "Gargellen · North-east", elev: "2,027 m", at: ["gargellen"], pos: [46.95884, 9.90114], ...foto("gargellen") },
        { name: "Gargellen · South", elev: "2,320 m", at: ["gargellen"], pos: [46.96131, 9.89152], ...foto("gargellen-sued") },
        { name: "Gargellen · West", elev: "2,320 m", at: ["gargellen"], pos: [46.96131, 9.89152], ...foto("gargellen-west") },
        { name: "Schruns village", elev: "735 m", at: ["schruns"], pos: [47.08194, 9.92577], ...foto("schruns") },
        { name: "Valisera", elev: "2,104 m", at: ["stgallenkirch", "gaschurn"], near: [46.98742, 9.96573], live: "https://silvretta-montafon.panomax.com/valisera", preview: [pano(7671)], by: "Panomax" },
        { name: "Silvretta Montafon official site", elev: "all villages", at: "all", live: "https://www.silvretta-montafon.at/en", official: true }
      ]
    },

    solden: {
      id: "solden", name: "Ötztal", country: "Austria", cc: "at", lang: "de", tz: "Europe/Vienna",
      areaName: "", nickname: "Sölden · Gurgl · Hochoetz",   // default village: Sölden (villages[0]). Sölden's two villages share one ski area; Gurgl, Vent and Hochoetz are separate ones, reached by bus
      // Slope rescue numbers from soelden.com/safety-tips and oetztal.com (Hochoetz "Safety in the ski area"), read 22 Dec 2026.
      // Gurgl's own safety page and 2026-27 leaflet list 140 and no ski patrol number. No patrol number was found for Vent.
      emergency: [
        { label: "Ski patrol Sölden", tel: "+435254508825", show: "+43 5254 508 825" },
        { label: "Ski patrol Hochoetz", tel: "+4352526385620", show: "+43 5252 6385 620" },
        { label: "140 (mountain rescue)", tel: "140", note: "Also for Gurgl and Vent" },
        { label: "112 (EU emergency)", tel: "112" }
      ],
      centre: { label: "Sölden", lat: 46.96663, lon: 11.00728 },
      // The ski areas themselves (circles, km). The map jobs search 10 km around each village, which also catches Stubai, Pitztal and Kühtai: anything outside these circles is dropped.
      // The Fun tab also uses them, because each area numbers its pistes from 1.
      route: { endWalk: 350 },   // ski to the door where a piste allows it, instead of a long first or last walk
      zones: [{ id: "solden", lat: 46.955, lon: 10.965, km: 6 }, { id: "gurgl", lat: 46.885, lon: 11.04, km: 6 }, { id: "vent", lat: 46.862, lon: 10.905, km: 3.5 }, { id: "oetz", lat: 47.214, lon: 10.93, km: 4 }],
      mountain: [{ lat: 46.9478, lon: 10.9801 }, { lat: 46.9401, lon: 10.9325 }, { lat: 47.214, lon: 10.9267 }],   // Gaislachkogl, Rettenbach glacier, Hochoetz: extra centres for the places job, for huts more than 3 km from a village
      // Regions checked against the official region outlines (gitlab.com/eaws/eaws-regions): Sölden, Hochsölden and Vent are in AT-07-20, Gurgl in AT-07-21, Hochoetz in AT-07-14-02.
      avalanche: { file: "AT-07", regions: ["AT-07-20", "AT-07-21", "AT-07-14-02"], names: { "AT-07-20": "Weißkugel Group", "AT-07-21": "Gurgler Group", "AT-07-14-02": "Kühtai – Geigen Ridge" }, bulletin: "https://lawinen-warnung.eu/", provider: "Tyrol avalanche service" },
      app: { name: "Ötztal App", android: "https://play.google.com/store/apps/details?id=intermaps.ioetztal", ios: "https://apps.apple.com/de/app/id396873591", web: "https://www.oetztal.com/en" },
      map: { data: "map-solden.json", save: ["map-solden.json", "piste-map-solden.jpg"], links: [
        { title: "Sölden map, lifts and slopes", sub: "Official page: interactive map and one to download", url: "https://www.soelden.com/en/activities/winter/skiing-snowboarding/ski-area-information/ski-area-map-lifts-slopes" },
        { title: "Gurgl piste map (PDF)", sub: "Official map for Obergurgl and Hochgurgl", url: "https://www.gurgl.com/local/pdf/Pistenpanorama%20Gurgl.pdf" },
        { title: "Ötztal interactive map", sub: "Official map of the whole valley", url: "https://maps.oetztal.com/v2/" }
      ] },
      links: [
        { title: "Sölden live lift status", sub: "Official: open lifts and slopes", url: "https://www.soelden.com/en/live-information/status?card=lifts" },
        { title: "Gurgl live lift status", sub: "Official: Obergurgl and Hochgurgl", url: "https://www.gurgl.com/en/live-information/status?card=lifts" },
        { title: "Hochoetz ski area", sub: "Official: season, times and prices", url: "https://www.oetztal.com/en/activities/winter/skiing-snowboarding/hochoetz-ski-area/skipass-prices/winter-2026-2027" }
      ],
      camCredit: "Previews: Panomax, feratel and snow-online.de. The cameras belong to Bergbahnen Sölden, Gurgl and Ötztal Tourismus",
      spots: [
        { name: "Giggijoch (gondola top)", lift: "^Giggijochbahn$" },
        { name: "Gaislachkogl (top)", lift: "^Gaislachkoglbahn II$" },
        { name: "Rettenbach glacier (lift top)", lift: "^Gletscherexpress$" },
        { name: "Tiefenbach glacier (top)", lift: "^Tiefenbachbahn$" },
        { name: "Gurgl: Hohe Mut (top)", lift: "^Hohe Mut Bahn II$" },
        { name: "Gurgl: Festkogl (top)", lift: "^Festkoglbahn$" },
        { name: "Gurgl: Wurmkogl (top)", lift: "^Top Wurmkoglbahn II$" },
        { name: "Hochoetz (gondola top)", lift: "^Acherkogelbahn$" }
      ],
      villages: [
        { id: "solden", name: "Sölden", lat: 46.96663, lon: 11.00728, elev: [1370, 2300, 3300], skiweather: "solden/1126", snowForecast: "Solden" },
        { id: "hochsolden", name: "Hochsölden", lat: 46.97742, lon: 10.98447, elev: [2090, 2700, 3300], skiweather: "hochsolden/3314", snowForecast: null },
        { id: "obergurgl", name: "Obergurgl (by bus)", linked: "gurgl", lat: 46.87116, lon: 11.02825, elev: [1910, 2400, 2880], skiweather: null, snowForecast: "Obergurgl" },   // SkiWeather (obergurgl/837) had no depths in Dec 2026
        { id: "hochgurgl", name: "Hochgurgl (by bus)", linked: "gurgl", lat: 46.89993, lon: 11.05143, elev: [2130, 2570, 3000], skiweather: "hochgurgl/3765", snowForecast: null },
        { id: "vent", name: "Vent (by bus)", lat: 46.86001, lon: 10.91467, elev: [1900, 2280, 2660], skiweather: "vent-im-otztal/2603", snowForecast: null },
        { id: "oetz", name: "Oetz (by bus)", lat: 47.20333, lon: 10.89661, elev: [820, 1420, 2020], skiweather: null, snowForecast: "Oetz" }
      ],
      // Camera pages and picture addresses read from soelden.com and gurgl.com on 22 Dec 2026.
      cams: [
        { name: "Sölden village", elev: "1,377 m", at: ["solden"], pos: [46.96871, 11.01176], live: "https://soelden.panomax.com/ort-winter", preview: [pano(5572)], by: "Panomax" },
        { name: "Giggijoch", elev: "2,290 m", at: ["solden", "hochsolden"], near: [46.97526, 10.97598], live: tv(5762), preview: [fera(5762)], by: "feratel" },
        { name: "Hochsölden", elev: "2,077 m", at: ["hochsolden", "solden"], pos: [46.9759, 10.98324], live: "https://soelden.panomax.com/hochsoelden", preview: [pano(501)], by: "Panomax" },
        { name: "Gaislachkogl middle", elev: "2,174 m", at: ["solden"], pos: [46.95016, 10.98854], live: "https://soelden.panomax.com/gaislachkogl-mittelstation", preview: [pano(6657)], by: "Panomax" },
        { name: "Gaislachkogl summit", elev: "3,048 m", at: ["solden"], near: [46.94247, 10.96719], live: tv(5761), preview: [fera(5761)], by: "feratel" },
        { name: "Schwarzkogl base", elev: "2,580 m", at: ["solden", "hochsolden"], pos: [46.95754, 10.95043], live: "https://soelden.panomax.com/schwarzkogl-talstation", preview: [pano(6666)], by: "Panomax" },
        { name: "Rettenbach glacier", elev: "2,680 m", at: ["solden"], pos: [46.94119, 10.93162], live: "https://soelden.panomax.com/rettenbach", preview: [pano(196)], by: "Panomax" },
        { name: "Tiefenbach glacier", elev: "2,800 m", at: ["solden"], pos: [46.92352, 10.94575], live: "https://soelden.panomax.com/tiefenbach", preview: [pano(195)], by: "Panomax" },
        { name: "Schwarze Schneid", elev: "3,000 m", at: ["solden"], pos: [46.93455, 10.92471], live: "https://soelden.panomax.com/schwarzeschneid", preview: [pano(216)], by: "Panomax" },
        { name: "Hohe Mut", elev: "2,670 m", at: ["obergurgl"], pos: [46.84864, 11.03048], live: tv(5650), preview: [fera(5650)], by: "feratel" },
        { name: "Festkogl", elev: "2,670 m", at: ["obergurgl"], pos: [46.86288, 11.04442], live: tv(5651), preview: [fera(5651)], by: "feratel" },
        { name: "Gaisberg", elev: "2,005 m", at: ["obergurgl"], near: [46.86022, 11.0207], live: tv(5652), preview: [fera(5652)], by: "feratel" },
        { name: "Hochgurgl", elev: "2,410 m", at: ["hochgurgl"], near: [46.89775, 11.06057], live: tv(5570), preview: [fera(5570)], by: "feratel" },
        { name: "Top Mountain Crosspoint", elev: "2,157 m", at: ["hochgurgl"], pos: [46.90902, 11.05262], live: tv(5571), preview: [fera(5571)], by: "feratel" },
        { name: "Vent ski area", elev: "2,287 m", at: ["vent"], near: [46.86332, 10.90388], live: "https://www.snow-online.com/webcam/skiresort-vent.htm", preview: snow("skiresort-vent_n13045-6310-0_raw.jpg"), by: "snow-online.de" },
        { name: "Hochoetz", elev: "", at: ["oetz"], near: [47.21206, 10.93184], live: "https://www.feratel.com/en/webcams/austria/tyrol/oetz-hochoetz", preview: [fera(5755)], by: "feratel" },
        { name: "Hochoetz · Balbach", elev: "", at: ["oetz"], near: [47.22527, 10.93667], live: "https://www.feratel.com/en/webcams/austria/tyrol/oetz-balbach-wiesenlift", preview: [fera(5758)], by: "feratel" },
        { name: "Sölden official webcams", elev: "Sölden and glaciers", at: ["solden", "hochsolden"], live: "https://www.soelden.com/en/live-information/livecams", official: true },
        { name: "Gurgl official webcams", elev: "Obergurgl, Hochgurgl", at: ["obergurgl", "hochgurgl"], live: "https://www.gurgl.com/en/live-information/livecams", official: true }
      ]
    },

    ischgl: {
      id: "ischgl", name: "Silvretta Arena", country: "Austria and Switzerland", cc: "at", lang: "de", tz: "Europe/Vienna",
      areaName: "", nickname: "Ischgl · Samnaun", alsoTz: ["Europe/Zurich"],   // default village: Ischgl (villages[0]). Not to be confused with Silvretta Montafon, a different resort
      // Ischgl: "Piste rescue Ischgl" on ischgl.com. Samnaun: "Pistenrettung/Rescue Service" on the Bergbahnen Samnaun lift leaflet 2025-26 and samnaun.ch's address list (January 2026).
      // 1414 is Rega (rega.ch) and works only on a Swiss network; 140 only in Austria; 112 works in both countries (ch.ch, oesterreich.gv.at). All read 22 Dec 2026.
      emergency: [
        { label: "Ski patrol Ischgl", tel: "+435444606600", show: "+43 5444 606600" },
        { label: "Ski patrol Samnaun", tel: "+41818618651", show: "+41 81 861 86 51" },
        { label: "140 (mountain rescue)", tel: "140", note: "Austrian side only" },
        { label: "1414 (Rega air rescue)", tel: "1414", note: "Swiss side only" },
        { label: "112 (EU emergency)", tel: "112", note: "Works on both sides" }
      ],
      centre: { label: "Ischgl", lat: 47.01202, lon: 10.29132 },
      route: { endWalk: 350 },   // ski to the door where a piste allows it, instead of a long first or last walk
      zones: [{ id: "ischgl", lat: 46.965, lon: 10.33, km: 7.5 }],   // leaves out Kappl, Galtür and St. Anton's Rendl, which are not part of the Silvretta Arena (see solden)
      mountain: [{ lat: 46.9824, lon: 10.3174 }, { lat: 46.9779, lon: 10.3752 }, { lat: 46.9658, lon: 10.2911 }],   // Idalp, Alp Trida, Bodenalp: extra centres for the places job, for huts more than 3 km from a village
      // Regions checked against the official region outlines: the Ischgl slopes are in AT-07-13 (the village itself is just inside AT-07-12), Samnaun and Alp Trida in the Swiss region CH-7121.
      avalanche: { file: "AT-07", regions: ["AT-07-13"], names: { "AT-07-13": "Samnaun Mountains" }, bulletin: "https://lawinen-warnung.eu/", provider: "Tyrol avalanche service",
        more: [{ file: "CH", regions: ["CH-7121"], names: { "CH-7121": "Samnaun" }, provider: "SLF, Switzerland" }] },
      app: { name: "Ischgl", android: "https://play.google.com/store/apps/details?id=com.ischgl", ios: "https://apps.apple.com/de/app/iski-ischgl/id396306147", web: "https://www.ischgl.com/en" },
      map: { data: "map-ischgl.json", save: ["map-ischgl.json", "piste-map-ischgl.jpg"], links: [
        { title: "Silvretta Arena interactive map", sub: "Official map on intermaps.com: lifts and pistes for Ischgl and Samnaun", url: "https://winter.intermaps.com/silvretta_arena" },
        { title: "Open lifts and pistes", sub: "Official daily report from the resort", url: "https://www.ischgl.com/en/winter/silvretta-arena/open-facilities" }
      ] },
      links: [
        { title: "Silvretta Arena open lifts", sub: "Official: Ischgl and Samnaun, updated every morning", url: "https://www.ischgl.com/en/winter/silvretta-arena/open-facilities" },
        { title: "Ischgl snow report", sub: "Official depths and piste conditions", url: "https://www.ischgl.com/en/winter/snow-report" },
        { title: "Samnaun", sub: "Official site for the Swiss side", url: "https://www.samnaun.ch/en" }
      ],
      camCredit: "Previews: snow-online.de, feratel and ischgl.com (Silvretta Arena)",
      spots: [
        { name: "Idalp (gondola top)", lift: "^Silvrettabahn II$" },
        { name: "Pardatschgrat (top)", lift: "^Pardatschgratbahn$" },
        { name: "Palinkopf (top)", lift: "^Palinkopfbahn$" },
        { name: "Greitspitz (top)", lift: "^Greitspitzbahn$" },
        { name: "Piz Val Gronda (top)", lift: "^Piz Val Grondabahn$" },
        { name: "Viderjoch (top)", lift: "^Flimsattelbahn$" },
        { name: "Alp Trida (chairlift bottom)", lift: "^Flimsattelbahn$", end: "bottom" },
        { name: "Alp Trida Sattel (top)", lift: "^Twinliner$|Doppelstock" }
      ],
      villages: [
        { id: "ischgl", name: "Ischgl", lat: 47.01202, lon: 10.29132, elev: [1380, 2130, 2870], skiweather: "ischgl-im-paznauntal/517", snowForecast: "Ischgl" },
        // Samnaun's cable cars start at Ravaisch, about 1.5 km down the valley from the village.
        { id: "samnaun", name: "Samnaun", lat: 46.9429, lon: 10.3589, elev: [1840, 2270, 2750], skiweather: "samnaun/1019", snowForecast: "Samnaun", gate: { name: "the Ravaisch cable cars", lat: 46.95131, lon: 10.37498 } }
      ],
      // Camera pages read from ischgl.com and snow-online.com on 22 Dec 2026.
      cams: [
        { name: "Ischgl village", elev: "1,357 m", at: ["ischgl"], pos: [47.01398, 10.28857], live: "https://www.snow-online.com/ski-resort/ischgl/webcam/ischgl-ort-.htm", preview: snow("ischgl-ort-_n144204-34517-0_raw.jpg"), by: "snow-online.de" },
        { name: "Idalp", elev: "2,310 m", at: ["ischgl"], near: [46.98251, 10.31765], live: "https://www.ischgl.com/en/plan-your-trip/webcams/idalp_webcam_100178345", preview: snow("ischgl-top-station-idalp_n160107-44137-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "Pardatschgrat", elev: "2,624 m", at: ["ischgl"], near: [46.99155, 10.32412], live: "https://www.ischgl.com/en/plan-your-trip/webcams/pardatschgrat_webcam_100178355", preview: ["https://www.ischgl.com/var/webcams/100178355.jpg", ...snow("pardatschgrat_n6486-2741-0_raw.jpg")], by: "ischgl.com" },
        { name: "Palinkopf", elev: "2,864 m", at: ["ischgl"], near: [46.9502, 10.30936], live: "https://www.ischgl.com/en/plan-your-trip/webcams/palinkopf_webcam_100178319", preview: ["https://www.ischgl.com/var/webcams/100178319.jpg", ...snow("palinkopf_n144203-34512-0_raw.jpg")], by: "ischgl.com" },
        { name: "Greitspitz", elev: "2,872 m", at: ["ischgl", "samnaun"], near: [46.97011, 10.33401], live: "https://www.ischgl.com/en/plan-your-trip/webcams/greitspitz_webcam_100000136", preview: ["https://www.ischgl.com/var/webcams/100000136.jpg", ...snow("greitspitze_n9936-2607-0_raw.jpg")], by: "ischgl.com" },
        { name: "Paznauner Taja", elev: "1,984 m", at: ["ischgl"], pos: [46.9716, 10.2928], live: "https://www.snow-online.com/ski-resort/ischgl/webcam/paznauner-taja.htm", preview: snow("paznauner-taja_n79368-23816-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "Samnaun village", elev: "1,840 m", at: ["samnaun"], near: [46.94046, 10.36046], live: "https://www.ischgl.com/en/plan-your-trip/webcams/samnaun-dorf_webcam_100178359", preview: snow("samnaun--village_n473572-70751-0_raw.jpg"), by: "snow-online.de" },
        { name: "Alp Trida Sattel", elev: "2,511 m", at: ["samnaun"], pos: [46.96997, 10.36634], live: "https://www.ischgl.com/en/plan-your-trip/webcams/alp-trida-sattel_webcam_100178343", preview: snow("samnaun--alp-trida-sattel-lift_n473599-70785-0_raw.jpg"), by: "snow-online.de" },
        { name: "Alp Trida", elev: "2,260 m", at: ["samnaun"], pos: [46.97771, 10.37519], live: "https://www.ischgl.com/en/plan-your-trip/webcams/alp-trida_webcam_100178341", preview: [fera(4300), ...snow("alp-trida-towards-viderjoch_n147179-37722-0_raw.jpg")], by: "feratel" },
        { name: "Viderjoch lift base", elev: "", at: ["samnaun"], near: [46.96977, 10.35217], live: "https://www.snow-online.com/ski-resort/samnaun/webcam/samnaun-alp-trida-base-station-viderjoch.htm", preview: snow("samnaun-alp-trida-base-station-viderjoch_n181830-70344-0_raw.jpg"), by: "snow-online.de" },
        { name: "Piz Val Gronda", elev: "2,812 m", at: ["ischgl"], near: [46.92355, 10.29118], live: "https://www.ischgl.com/en/plan-your-trip/webcams/piz-val-gronda_webcam_100163839", preview: ["https://www.ischgl.com/var/webcams/100163839.jpg"], by: "ischgl.com" },
        { name: "Compatsch", elev: "1,700 m", at: ["samnaun"], pos: [46.95988, 10.40306], live: "https://www.ischgl.com/en/plan-your-trip/webcams/samnaun-compatsch_webcam_100178357", preview: ["https://www.ischgl.com/var/webcams/100178357.jpg"], by: "ischgl.com" },
        { name: "Silvretta Arena official webcams", elev: "Ischgl and Samnaun", at: "all", live: "https://www.ischgl.com/en/More/Webcams", official: true }
      ]
    },

    meribel: {
      id: "meribel", name: "Les 3 Vallées", country: "France", cc: "fr", lang: "fr", tz: "Europe/Paris",
      areaName: "", tag: "(The Three Valleys)", nickname: "Méribel · Courchevel",   // default village: Méribel (villages[0])
      // "Slope safety numbers" on skipass-meribel.com/en/faq (the lift company's own site), read 24 Dec 2026. Courchevel's is also on courchevel.com, Les Menuires' and Val Thorens' on lesmenuires.com.
      emergency: [
        { label: "Ski patrol Méribel", tel: "+33479086998", show: "+33 4 79 08 69 98" },
        { label: "Ski patrol Mottaret", tel: "+33479008860", show: "+33 4 79 00 88 60" },
        { label: "Ski patrol Courchevel", tel: "+33479089900", show: "+33 4 79 08 99 00" },
        { label: "Ski patrol Menuires", tel: "+33479006447", show: "+33 4 79 00 64 47 · St Martin too" },
        { label: "Ski patrol Val Thorens", tel: "+33479000180", show: "+33 4 79 00 01 80" },
        { label: "Ski patrol Orelle", tel: "+33479568801", show: "+33 4 79 56 88 01" },
        { label: "112 (EU emergency)", tel: "112", note: "Anywhere in France" }
      ],
      centre: { label: "Méribel", lat: 45.39906, lon: 6.56661 },
      // One linked ski area. The circles keep out Valmorel, Champagny, Pralognan and the Maurienne resorts, which the 10 km searches also catch. Circles with the same id belong together.
      // Lifts and pistes in different valleys share names (Granges, Stade, Altiport), so the lift list and the Fun passport keep the valleys apart.
      zones: [
        { id: "meribel", lat: 45.39, lon: 6.573, km: 5.2 }, { id: "meribel", lat: 45.438, lon: 6.562, km: 2.5 }, { id: "meribel", lat: 45.345, lon: 6.59, km: 2.6 },
        { id: "courchevel", lat: 45.405, lon: 6.635, km: 5 },
        { id: "belleville", lat: 45.365, lon: 6.52, km: 4.5 }, { id: "belleville", lat: 45.32, lon: 6.54, km: 4.5 },
        { id: "thorens", lat: 45.287, lon: 6.578, km: 4 }, { id: "thorens", lat: 45.24, lon: 6.565, km: 4 }
      ],
      mountain: [{ lat: 45.3886, lon: 6.5985 }, { lat: 45.3577, lon: 6.5785 }, { lat: 45.4178, lon: 6.65264 }, { lat: 45.2472, lon: 6.5713 }],   // Saulire, Plattières, Courchevel Moriond, Plan Bouchet: extra centres for the places job, for huts more than 3 km from a village
      route: {
        endWalk: 350,   // ski to the door where a piste allows it, instead of a long first or last walk
        // No piste goes down to Brides-les-Bains or to Orelle in the valley: these gondolas are the way back.
        downOk: ["^Olympe [12]$", "^Télécabine d'Orelle$"]
      },
      // Checked against the official region outlines (gitlab.com/eaws/eaws-regions): all nine villages are in Météo-France's Vanoise massif (FR-10). Orelle moved there from Maurienne in November 2026.
      avalanche: { file: "FR", regions: ["FR-10"], names: { "FR-10": "Vanoise" }, bulletin: "https://meteofrance.com/meteo-montagne/alpes-du-nord/risques-avalanche", provider: "Météo-France" },
      app: { name: "Les 3 Vallées", android: "https://play.google.com/store/apps/details?id=com.cronostechnologies.skiplan", ios: "https://apps.apple.com/gb/app/id344348247", web: "https://www.les3vallees.com/en" },
      // Links only: les3vallees.com states no terms of use for its map pictures (24 Dec 2026).
      map: { links: [
        { title: "Les 3 Vallées piste map (PDF)", sub: "Official map of the whole ski area", url: "https://www.les3vallees.com/media/download/plan-3-vallees-pdf.pdf" },
        { title: "Méribel piste map (PDF)", sub: "Official map of the Méribel valley", url: "https://www.les3vallees.com/media/download/plan-meribel.pdf" },
        { title: "Courchevel piste map (PDF)", sub: "Official, with La Tania", url: "https://www.les3vallees.com/media/download/plan-courchevel.pdf" },
        { title: "Belleville valley map (PDF)", sub: "Official: Les Menuires and Saint-Martin", url: "https://www.les3vallees.com/media/download/plan-les-menuires-saint-martin-de-belleville.pdf" },
        { title: "Val Thorens piste map (PDF)", sub: "Official", url: "https://www.les3vallees.com/media/download/plan-val-thorens.pdf" },
        { title: "Orelle piste map (PDF)", sub: "Official", url: "https://www.les3vallees.com/media/download/plan-orelle.pdf" }
      ] },
      links: [
        { title: "Les 3 Vallées open lifts and pistes", sub: "Official: live status, times and links between valleys", url: "https://www.les3vallees.com/en/live/lifts-and-trails-opening" },
        { title: "Les 3 Vallées snow and weather", sub: "Official forecast and snow report", url: "https://www.les3vallees.com/en/live/weather" }
      ],
      camCredit: "Previews: snow-online.de and webcam-hd.com. The cameras belong to the resorts of Les 3 Vallées",
      spots: [
        { name: "Saulire (cable car top)", lift: "^Saulire$" },
        { name: "Mont Vallon (top)", lift: "^Mont Vallon$" },
        { name: "Tougnète (top)", lift: "^Tougn[eè]te 2$" },
        { name: "Col de la Loze (top)", lift: "^Loze$|^Dou des Lanches$" },
        { name: "Courchevel Moriond (gondola base)", lift: "^Ariondaz$", end: "bottom" },
        { name: "Courchevel Le Praz (gondola base)", lift: "^Praz$", end: "bottom" },
        { name: "Mont de la Chambre (top)", lift: "^Mont de la Chambre$" },
        { name: "Pointe de la Masse (top)", lift: "^Pointe de la Masse$" },
        { name: "Cime Caron (top)", lift: "^Cime Caron$" },
        { name: "Orelle: Plan Bouchet (gondola top)", lift: "^T[eé]l[eé]cabine d'Orelle$" }
      ],
      // Points are OpenStreetMap's, except Courchevel (La Croisette, the lift hub at 1850), Saint-Martin (its lifts) and Brides and Orelle (their gondola stations).
      villages: [
        { id: "meribel", name: "Méribel", lat: 45.39906, lon: 6.56661, elev: [1450, 2200, 2700], skiweather: "meribel/751", snowForecast: "Meribel" },
        { id: "mottaret", name: "Méribel-Mottaret", lat: 45.37379, lon: 6.58096, elev: [1750, 2350, 2950], skiweather: "mottaret/4466", snowForecast: null },
        { id: "courchevel", name: "Courchevel", lat: 45.41489, lon: 6.63428, elev: [1850, 2300, 2700], skiweather: "courchevel/225", snowForecast: "Courchevel" },
        { id: "latania", name: "La Tania", lat: 45.43217, lon: 6.5964, elev: [1350, 2050, 2700], skiweather: null, snowForecast: "La-Tania" },
        { id: "stmartin", name: "Saint-Martin", lat: 45.3780, lon: 6.5050, elev: [1450, 2000, 2400], skiweather: "saint-martin-de-belleville/1005", snowForecast: "St-Martin-De-Belleville" },
        { id: "menuires", name: "Les Menuires", lat: 45.32427, lon: 6.5389, elev: [1850, 2350, 2800], skiweather: "les-menuires/658", snowForecast: "Les-Menuires" },
        { id: "valthorens", name: "Val Thorens", lat: 45.29791, lon: 6.58227, elev: [2300, 2750, 3200], skiweather: "val-thorens/1266", snowForecast: "Val-Thorens" },
        { id: "orelle", name: "Orelle", lat: 45.20797, lon: 6.54513, elev: [900, 2350, 3200], skiweather: "orelle/2364", snowForecast: "Orelle" },
        { id: "brides", name: "Brides-les-Bains", lat: 45.45053, lon: 6.56571, elev: [600, 1450, 2700], skiweather: null, snowForecast: null }   // a spa town below the slopes, joined by the Olympe gondola: no snow report of its own
      ],
      // Camera pages read from les3vallees.com and snow-online.com on 24 Dec 2026.
      cams: [
        { name: "Méribel · Altiport", elev: "1,720 m", at: ["meribel"], pos: [45.4063, 6.57888], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/meribel--altiport.htm", preview: snow("meribel--altiport_n80155-24624-0_raw.jpg"), stamp: true, by: "snow-online.de" },
        { name: "La Chaudanne", elev: "1,440 m", at: ["meribel", "brides"], near: [45.39136, 6.56789], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/meribel_meribel-chaudanne-1440/mega_meribel_meribel-chaudanne-1440.jpg?config=517"], live: "https://app.webcam-hd.com/meribel/meribel_chaudanne", by: "webcam-hd.com" },
        { name: "Versant Saulire", elev: "2,117 m", at: ["meribel"], near: [45.38928, 6.58805], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/meribel_saulire-express/mega_meribel_saulire-express.jpg?config=511"], live: "https://app.webcam-hd.com/meribel/meribel_versant-saulire", by: "webcam-hd.com" },
        { name: "Tougnète", elev: "2,434 m", at: ["meribel", "mottaret", "stmartin"], near: [45.36402, 6.55802], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/meribel_tougnete/mega_meribel_tougnete.jpg?config=516"], live: "https://app.webcam-hd.com/meribel/meribel_tougnete", by: "webcam-hd.com" },
        { name: "Roc de Fer", elev: "2,290 m", at: ["meribel", "stmartin"], near: [45.39216, 6.53605], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/meribel_olympic/mega_meribel_olympic.jpg?config=515"], live: "https://app.webcam-hd.com/meribel/meribel_roc-de-fer", by: "webcam-hd.com" },
        { name: "Méribel-Mottaret", elev: "", at: ["mottaret"], near: [45.37213, 6.5801], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/font-de-neige-meribel-mottaret.htm", preview: snow("font-de-neige-meribel-mottaret_n79709-24022-0_raw.jpg"), by: "snow-online.de" },
        { name: "Mont Vallon", elev: "2,952 m", at: ["mottaret"], near: [45.3286, 6.6096], live: "https://www.skaping.com/meribel/mont-vallon", by: "skaping.com" },
        { name: "Bouquetin", elev: "2,426 m", at: ["mottaret", "menuires"], near: [45.34296, 6.58022], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/meribel_bouquetin/mega_meribel_bouquetin.jpg?config=759"], live: "https://app.webcam-hd.com/meribel/bouquetin", by: "webcam-hd.com" },
        { name: "La Saulire", elev: "2,659 m", at: ["courchevel", "meribel", "mottaret"], near: [45.38335, 6.61013], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/la-saulire.htm", preview: snow("la-saulire_n147456-38256-0_raw.jpg"), by: "snow-online.de" },
        { name: "Courchevel · La Croisette", elev: "1,850 m", at: ["courchevel"], pos: [45.41503, 6.63337], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/courchevel--webcam-la-croisette.htm", preview: snow("courchevel--webcam-la-croisette_n4797173-75942-0_raw.jpg"), by: "snow-online.de" },
        { name: "Courchevel · Chenus", elev: "", at: ["courchevel", "latania"], near: [45.41456, 6.63215], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/courchevel--base-station-chenus.htm", preview: snow("courchevel--base-station-chenus_n163589-49675-0_raw.jpg"), by: "snow-online.de" },
        { name: "Courchevel · Altiport", elev: "2,027 m", at: ["courchevel"], pos: [45.3958, 6.63374], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/altiport-courchevel.htm", preview: snow("altiport-courchevel_n147455-38255-0_raw.jpg"), by: "snow-online.de" },
        { name: "Courchevel · Le Signal", elev: "2,250 m", at: ["courchevel"], near: [45.3854, 6.66013], live: "https://www.les3vallees.com/en/live/webcams/courchevel?webcam=webcam-courchevel-signal#webcam-list", by: "les3vallees.com" },
        { name: "Col de la Loze", elev: "2,304 m", at: ["latania", "meribel", "courchevel"], near: [45.40762, 6.60265], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/meribel_col-de-la-loze/mega_meribel_col-de-la-loze.jpg?config=837"], live: "https://app.webcam-hd.com/courchevel-meribel/courchevel-meribel_col-de-la-loze", by: "webcam-hd.com" },
        { name: "La Tania village", elev: "1,354 m", at: ["latania"], near: [45.4316, 6.59771], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/tourism-office-la-tania.htm", preview: snow("tourism-office-la-tania_n7656-4946-0_raw.jpg"), by: "snow-online.de" },
        { name: "Bouc Blanc", elev: "1,880 m", at: ["latania"], near: [45.41775, 6.60847], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/mountain-restaurant-bouc-blanc.htm", preview: snow("mountain-restaurant-bouc-blanc_n80540-24473-0_raw.jpg"), by: "snow-online.de" },
        { name: "Saint-Martin village", elev: "1,450 m", at: ["stmartin"], near: [45.3798, 6.50463], live: "https://lesmenuires.com/en/webcam-saint-martin", by: "lesmenuires.com" },
        { name: "Roc des 3 Marches", elev: "2,680 m", at: ["menuires", "mottaret", "stmartin"], near: [45.33869, 6.57376], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/les-3-vallees--le-menuires-roc-des-3-marches.htm", preview: snow("les-3-vallees--le-menuires-roc-des-3-marches_n163609-49691-0_raw.jpg"), by: "snow-online.de" },
        { name: "Les Menuires · La Croisette", elev: "1,850 m", at: ["menuires"], near: [45.32408, 6.53882], live: "https://lesmenuires.com/en/webcam-la-croisette", by: "lesmenuires.com" },
        { name: "La Masse", elev: "2,804 m", at: ["menuires"], near: [45.29679, 6.50954], live: "https://www.skaping.com/les-menuires/la-masse", by: "skaping.com" },
        { name: "Mont de la Chambre", elev: "2,850 m", at: ["menuires", "valthorens"], near: [45.31904, 6.57841], live: "https://lesmenuires.com/en/webcam-mont-de-la-chambre", by: "lesmenuires.com" },
        { name: "Val Thorens", elev: "2,266 m", at: ["valthorens"], pos: [45.29503, 6.58074], live: "https://www.snow-online.com/ski-resort/les-3-vallees/webcam/les-3-vallees--base-station-val-thorens.htm", preview: snow("les-3-vallees--base-station-val-thorens_n163737-49979-0_raw.jpg"), by: "snow-online.de" },
        { name: "Cime Caron", elev: "3,200 m", at: ["valthorens", "orelle"], near: [45.26387, 6.56029], live: "https://www.skaping.com/val-thorens/cime-caron", by: "skaping.com" },
        { name: "Orelle · Plan Bouchet", elev: "2,346 m", at: ["orelle"], pos: [45.24553, 6.57095], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/orelle_sommet-tc-orelle/mega_orelle_sommet-tc-orelle.jpg?config=555"], live: "https://app.webcam-hd.com/orelle/sommet-orelle", by: "webcam-hd.com" },
        { name: "Lac de Tueda", elev: "", at: ["mottaret"], near: [45.36225, 6.58703], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/meribel_lac-de-tueda/mega_meribel_lac-de-tueda.jpg?config=513"], live: "https://app.webcam-hd.com/meribel/lac-de-tueda", by: "webcam-hd.com" },
        { name: "Orelle · Zip line", elev: "2,400 m", at: ["orelle"], preview: ["https://app.webcam-hd.com/api/webcam-image/panorama/val_thorens_tyrolienne/mega_val_thorens_tyrolienne.jpg?config=847"], live: "https://app.webcam-hd.com/orelle/tyrolienne", by: "webcam-hd.com" },
        { name: "Brides-les-Bains · Village", elev: "", at: ["brides"], near: [45.45276, 6.5669], wifi: ["https://app.webcam-hd.com/api/webcam-image/panorama/brides-les-bains_centre-village/mega_brides-les-bains_centre-village.jpg?config=164"], live: "https://app.webcam-hd.com/brides-les-bains/centre-village", by: "webcam-hd.com" },
        { name: "Les 3 Vallées official webcams", elev: "all resorts", at: "all", live: "https://www.les3vallees.com/en/live/webcams", official: true }
      ]
    },

    sierranevada: {
      id: "sierranevada", name: "Sierra Nevada", country: "Spain", cc: "es", lang: "es", tz: "Europe/Madrid",
      areaName: "", nickname: "Pradollano · Borreguiles · Loma de Dílar",
      centre: { label: "Pradollano centre", lat: 37.0949, lon: -3.4004 },
      // No official avalanche bulletin found for the Sierra Nevada (checked Dec 2026): the card has no rating and just points to the resort's site (its Safety section).
      avalanche: { regions: [], bulletin: "https://sierranevada.es/en", provider: "Sierra Nevada resort", note: "No official avalanche bulletin or rating for the Sierra Nevada. Tap for the resort\u2019s safety information, and ask the ski patrol before leaving the pistes." },
      app: { name: "Sierra Nevada app", android: null, ios: "https://apps.apple.com/app/id581185255", web: "https://sierranevada.es/en" },
      map: { data: "map-sierranevada.json", links: [
        { title: "Sierra Nevada piste map and live info", sub: "Official site: slopes map to download, open lifts and pistes", url: "https://sierranevada.es/en/invierno" },
        { title: "Lifts and pistes list from the map", sub: "The key, lift details and every piste, printed beside the official map", url: "piste-map-sierranevada-key.jpg" }
      ] },
      links: [
        { title: "Sierra Nevada", sub: "Official site: lifts, pistes, webcams, passes", url: "https://sierranevada.es/en" },
        { title: "AEMET mountain forecast", sub: "Spanish weather service forecast for Pradollano and Borreguiles. Not an avalanche bulletin", url: "https://www.aemet.es/en/eltiempo/prediccion/montana?p=nev1" },
        { title: "Snow-Forecast report", sub: "Depths and outlook for the resort", url: "https://www.snow-forecast.com/resorts/Sierra-Nevada/snow-report" }
      ],
      // Extra places for the route finder's dropdowns (see route.html addSpots). `lift` is a case-insensitive pattern matched against OpenStreetMap lift names;
      // the top (or `end: "bottom"`) station of the best match is used. A spot with no match in the saved lift data is left out. Fixed points: { name, lat, lon }.
      spots: [
        { name: "Borreguiles (gondola top)", lift: "borreguiles|al-?[aá]ndalus" },
        { name: "Veleta (chairlift top)", lift: "veleta" },
        { name: "Laguna de las Yeguas (chairlift top)", lift: "laguna" },
        { name: "Loma Dílar (chairlift top)", lift: "loma d[ií]lar" },
        { name: "Cauchiles / Parador (chairlift top)", lift: "parador" },
        { name: "Río Monachil (chairlift top)", lift: "monachil" }
      ],
      villages: [
        { id: "pradollano", name: "Pradollano", lat: 37.0949, lon: -3.4004, elev: [2100, 2650, 3300], skiweather: null, snowForecast: "Sierra-Nevada" }
      ],
      cams: [
        { name: "Sierra Nevada official webcams", elev: "Pradollano, Borreguiles, Veleta", at: "all", live: "https://sierranevada.es/en/invierno/ski-resort/live/webcams", official: true },
        { name: "Pradollano", elev: "2,100 m", at: ["pradollano"], near: [37.0949, -3.4004], live: "https://sierranevada.es/en/invierno/the-station/live/webcams/", preview: ["https://recursos.sierranevada.es/_extras/fotos_camaras/pradollano/snap_c1.jpg"], by: "Sierra Nevada" },
        { name: "Borreguiles", elev: "", at: ["pradollano"], near: [37.0719, -3.38813], live: "https://sierranevada.es/en/invierno/the-station/live/webcams/", preview: ["https://wtvhspt.feratel.com/hotspot/37/15111/1.jpeg"], by: "Sierra Nevada / feratel" },
        { name: "La Visera ski run", elev: "2,750 m", at: ["pradollano"], near: [37.0719, -3.38813], live: "https://sierranevada.es/en/invierno/the-station/live/webcams/", preview: ["https://wtvhspt.feratel.com/hotspot/37/15111/0.jpeg"], by: "Sierra Nevada / feratel" },
        { name: "Granados to Morillas runs", elev: "2,800 m", at: ["pradollano"], near: [37.0719, -3.38813], live: "https://sierranevada.es/en/invierno/the-station/live/webcams/", preview: ["https://wtvhspt.feratel.com/hotspot/37/15111/2.jpeg"], by: "Sierra Nevada / feratel" },
        { name: "Rebeco and Zorro runs", elev: "2,900 m", at: ["pradollano"], near: [37.0719, -3.38813], live: "https://sierranevada.es/en/invierno/the-station/live/webcams/", preview: ["https://wtvhspt.feratel.com/hotspot/37/15111/3.jpeg"], by: "Sierra Nevada / feratel" },
        { name: "Veleta upper chairlift", elev: "3,030 m", at: ["pradollano"], near: [37.0625, -3.37375], live: "https://sierranevada.es/en/invierno/the-station/live/webcams/", preview: ["https://webtvhotspot.feratel.com/hotspot/37/15112/0.jpeg"], by: "Sierra Nevada / feratel" },
        { name: "Montebajo area", elev: "", at: ["pradollano"], near: [37.07464, -3.39479], live: "https://sierranevada.es/en/invierno/the-station/live/webcams/", preview: ["https://wtvhspt.feratel.com/hotspot/37/15113/0.jpeg"], by: "Sierra Nevada / feratel" },
        { name: "Mirlo Blanco", elev: "2,150 m", at: ["pradollano"], near: [37.08959, -3.39942], live: tv(15114), preview: [fera(15114)], by: "Sierra Nevada / feratel" },
        { name: "Laguna de las Yeguas", elev: "2,603 m", at: ["pradollano"], near: [37.05892, -3.3933], live: tv(15110), preview: [fera(15110)], by: "Sierra Nevada / feratel" }
      ]
    }
  };

  const ORDER = ["sestriere", "lech", "montafon", "solden", "ischgl", "meribel", "sierranevada"];
  const KEY = "stans-area";
  const get = (id) => AREAS[id] || null;
  const chosenId = () => { try { const v = localStorage.getItem(KEY); return AREAS[v] ? v : null; } catch (_) { return null; } };
  const current = () => get(chosenId());
  // Where to open the ski-area app: the exact store page if we have one, else a store search (never a guess)
  const appLink = (a, ua) => {
    const ios = /iPad|iPhone|iPod/.test(ua || "");
    if (ios) return a.app.ios || `https://apps.apple.com/search?term=${encodeURIComponent(a.app.name + " " + (a.areaName || a.name))}`;
    return a.app.android || `https://play.google.com/store/search?q=${encodeURIComponent(a.app.name + " " + (a.areaName || a.name))}&c=apps`;
  };

  // Which of a region's `zones` a point is in (nearest first), or null. Regions without zones count everything as inside.
  const zoneOf = (a, lat, lon) => {
    let best = null;
    for (const z of a.zones || []) {
      const d = Math.hypot((lon - z.lon) * 111.32 * Math.cos((z.lat * Math.PI) / 180), (lat - z.lat) * 110.574);
      if (d <= z.km && (!best || d < best.d)) best = { d, id: z.id };
    }
    return best && best.id;
  };
  const inRegion = (a, lat, lon) => !a.zones || !!zoneOf(a, lat, lon);

  return { zoneOf, inRegion, AREAS, ORDER, KEY, get, chosenId, current, appLink };
});
