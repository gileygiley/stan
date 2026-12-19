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

  const AREAS = {
    sestriere: {
      id: "sestriere", name: "Sestriere", country: "Italy", cc: "it", lang: "it", tz: "Europe/Rome",
      areaName: "Via Lattea", tag: "(The Milky Way)", nickname: "",
      centre: { label: "Hotel du Col", lat: 44.9597573, lon: 6.8831028 },
      avalanche: { file: "IT-21", regions: ["IT-21-TO-02"], names: { "IT-21-TO-02": "Alpi Cozie Nord di confine" }, bulletin: "https://bollettini.aineva.it/", provider: "AINEVA" },
      app: { name: "Vialattea SKI", android: "https://play.google.com/store/apps/details?id=com.spotlio.vialattea", ios: "https://apps.apple.com/gb/app/vialattea-ski/id6464588440", web: "https://www.vialattea.it" },
      apres: "apres.json",
      links: [
        { title: "Via Lattea Snow & Lift Report", sub: "Open lifts, pistes, official base depths", url: "https://www.vialattea.it/en/snow-report/" },
        { title: "Bergfex snow report", sub: "Daily depths & 9-day outlook", url: "https://www.bergfex.com/sestriere/schneebericht/" },
        { title: "Montgenèvre live piste report", sub: "French side lifts & snow", url: "https://montgenevre.com/hiver/en-direct/ouverture-des-pistes" }
      ],
      camCredit: "Preview snapshots are © Panomax / Via Lattea, shown via snow-online.de",
      villages: [
        { id: "sestriere", name: "Sestriere", lat: 44.9578, lon: 6.8794, elev: [2035, 2400, 2700], skiweather: "sestriere/1103", snowForecast: "Sestriere" },
        { id: "sauze", name: "Sauze d'Oulx", lat: 45.0289, lon: 6.8631, elev: [1510, 2000, 2500], skiweather: "sauze-doulx/1045", snowForecast: "Sauze-d-Oulx" },
        { id: "sansicario", name: "Sansicario", lat: 44.9546, lon: 6.8083, elev: [1700, 2000, 2350], skiweather: "san-sicario/1024", snowForecast: "San-Sicario" },
        { id: "cesana", name: "Cesana", lat: 44.9578, lon: 6.7994, elev: [1350, 1800, 2300], skiweather: "cesana/1946", snowForecast: "Cesana" },
        { id: "claviere", name: "Claviere", lat: 44.9333, lon: 6.75, elev: [1760, 2000, 2300], skiweather: "claviere/1947", snowForecast: "Claviere" },
        { id: "montgenevre", name: "Montgenèvre", lat: 44.9333, lon: 6.7167, elev: [1860, 2250, 2650], skiweather: "montgenevre/777", snowForecast: "Montgenevre" },
        { id: "pragelato", name: "Pragelato", lat: 44.9833, lon: 6.9333, elev: [1520, 2000, 2300], skiweather: "pragelato/2019", snowForecast: "Pragelato" }
      ],
      cams: [
        { name: "Monte Fraiteve", elev: "2,702 m", at: ["sestriere", "sauze", "sansicario"], live: "https://montefraiteve.panomax.com/", preview: snow("vialattea--sestriere--monte-fraiteve-_n7634-5270-0_raw.jpg"), by: "Panomax" },
        { name: "Roccia Rotonda", elev: "2,359 m", at: ["sansicario", "cesana", "sestriere"], live: "https://rocciarotonda.panomax.com/", preview: snow("sestriere--webcam-roccia-rotonda_n4854453-79670-0_raw.jpg"), by: "Panomax" },
        { name: "Area Banchetta", elev: "2,300 m", at: ["sestriere", "pragelato"], live: "https://areabanchetta.panomax.com/", preview: snow("sestriere--banchetta-area_n147395-38142-0_raw.jpg"), by: "Panomax" },
        { name: "Tappeti Jolly", elev: "2,030 m", at: ["sestriere", "pragelato"], live: "https://tappetijolly.panomax.com/", preview: snow("sestriere-jolly_n147389-38133-0_raw.jpg"), by: "Panomax" },
        { name: "Monte Triplex", elev: "2,500 m", at: ["sauze"], live: "https://montetriplex.panomax.com/", preview: snow("view-of-sauze-d-oulx_n9355-3677-0_raw.jpg"), by: "Panomax" },
        { name: "Colle Bercia", elev: "2,293 m", at: ["cesana", "claviere", "montgenevre"], live: "https://collebercia.panomax.com/", preview: snow("vialattea--cesana--colle-bercia_n9362-5353-0_raw.jpg"), by: "Panomax" },
        { name: "Via Lattea official webcams", elev: "all resorts", at: "all", live: "https://www.vialattea.it/en/webcam/", official: true },
        { name: "Montgenèvre official webcams", elev: "French side", at: ["montgenevre"], live: "https://montgenevre.com/hiver/en-direct/webcams-montgenevre", official: true }
      ]
    },

    lech: {
      id: "lech", name: "Lech", country: "Austria", cc: "at", lang: "de", tz: "Europe/Vienna",
      areaName: "Ski Arlberg", nickname: "Lech · Zürs · St. Anton",
      centre: { label: "Lech centre", lat: 47.2085, lon: 10.1397 },
      avalanche: { file: "AT-08", regions: ["AT-08-03-02"], bulletin: "https://lawinen-warnung.eu/", provider: "Vorarlberg avalanche service" },
      app: { name: "Ski Arlberg", android: null, ios: "https://apps.apple.com/at/app/ski-arlberg/id691879996", web: "https://www.skiarlberg.at/en/services" },
      links: [{ title: "Ski Arlberg", sub: "Official site: lifts, pistes, webcams", url: "https://www.skiarlberg.at/en" }],
      camCredit: "Previews: snow-online.de. Live pages belong to snow-online, bergfex and feratel",
      villages: [
        { id: "lech", name: "Lech", lat: 47.2085, lon: 10.1397, elev: [1450, 1900, 2300], skiweather: "lech-am-arlberg/643", snowForecast: "Lech", approx: true },
        { id: "zurs", name: "Zürs", lat: 47.17134, lon: 10.16288, elev: [1700, 2050, 2400], skiweather: "zurs-am-arlberg/3669", snowForecast: "Zurs" },
        { id: "stanton", name: "St. Anton", lat: 47.1286, lon: 10.264, elev: [1300, 2000, 2800], skiweather: null, snowForecast: "St-Anton", approx: true },
        { id: "stchristoph", name: "St. Christoph", lat: 47.1306, lon: 10.2058, elev: [1800, 2150, 2650], skiweather: null, snowForecast: null, approx: true },
        { id: "stuben", name: "Stuben", lat: 47.1383, lon: 10.1708, elev: [1400, 1900, 2300], skiweather: null, snowForecast: null, approx: true },
        { id: "warth", name: "Warth-Schröcken", lat: 47.2569, lon: 10.1853, elev: [1500, 1950, 2450], skiweather: null, snowForecast: "Warth", approx: true }
      ],
      cams: [
        { name: "Lech · Kriegerhorn", elev: "", at: ["lech"], live: "https://www.bergfex.at/lech-zuers-arlberg/webcams/c9718/", preview: snow("kriegerhorn-lech_n144690-35106-0_raw.jpg"), by: "snow-online.de" },
        { name: "Oberlech · Panoramic view", elev: "", at: ["lech"], live: "https://www.snow-online.com/webcams/ski-resort/lech-zuers-am-arlberg.html", preview: snow("panoramic-view-oberlech_n6974-2750-0_raw.jpg"), by: "snow-online.de" },
        { name: "Oberlech · Flühenlift", elev: "", at: ["lech"], live: "https://www.snow-online.com/webcams/ski-resort/lech-zuers-am-arlberg.html", preview: snow("oberlech-arlberg-mountain-_n6972-2921-0_raw.jpg"), by: "snow-online.de" },
        { name: "Zürs · Trittkopf summit", elev: "", at: ["zurs"], live: "https://www.bergfex.at/lech-zuers-arlberg/webcams/c3483/", preview: snow("mountain-station-trittkopf_n6975-2666-0_raw.jpg"), by: "snow-online.de" },
        { name: "Zürs · Seekopf restaurant", elev: "", at: ["zurs"], live: "https://www.snow-online.com/webcams/ski-resort/lech-zuers-am-arlberg.html", preview: snow("mountain-restaurant-seekopf-zuers-_n6973-2834-0_raw.jpg"), by: "snow-online.de" },
        { name: "Lech · Zug", elev: "", at: ["lech"], live: "https://www.feratel.com/en/webcams/austria/vorarlberg/lech-am-arlberg-zug", by: "feratel" },
        { name: "Ski Arlberg official webcams", elev: "all villages", at: "all", live: "https://www.skiarlberg.at/en", official: true }
      ]
    },

    ischgl: {
      id: "ischgl", name: "Ischgl", country: "Austria", cc: "at", lang: "de", tz: "Europe/Vienna",
      areaName: "Silvretta Arena", nickname: "Ischgl–Samnaun",
      centre: { label: "Ischgl centre", lat: 47.01183, lon: 10.29157 },
      avalanche: { file: "AT-07", regions: ["AT-07-12", "AT-07-13"], names: { "AT-07-12": "Silvretta East", "AT-07-13": "Samnaun Mountains" }, bulletin: "https://lawinen-warnung.eu/", provider: "Tyrol avalanche service" },
      app: { name: "iSKI Ischgl", android: "https://play.google.com/store/apps/details?id=com.ischgl", ios: "https://apps.apple.com/de/app/iski-ischgl/id396306147", web: "https://www.ischgl.com" },
      links: [{ title: "Ischgl official site", sub: "Lifts, pistes, webcams", url: "https://www.ischgl.com/en" }],
      camCredit: "Previews: snow-online.de and ischgl.com (Silvretta Arena)",
      villages: [
        { id: "ischgl", name: "Ischgl", lat: 47.01183, lon: 10.29157, elev: [1400, 2150, 2850], skiweather: "ischgl-im-paznauntal/517", snowForecast: "Ischgl" },
        { id: "samnaun", name: "Samnaun", lat: 46.9429, lon: 10.3589, elev: [1850, 2250, 2750], skiweather: "samnaun/1019", snowForecast: "Samnaun" }
      ],
      cams: [
        { name: "Ischgl TV", elev: "2,320 m", at: ["ischgl"], live: "https://www.ischgl.com/en/plan-your-trip/webcams/ischgl-tv_webcam_100178351", preview: ["https://www.ischgl.com/var/webcams/100178351.jpg", ...snow("ischgl-top-station-idalp_n160107-44137-0_raw.jpg")], by: "ischgl.com" },
        { name: "Ischgl village centre", elev: "1,400 m", at: ["ischgl"], live: "https://www.snow-online.com/ski-resort/ischgl/webcam/ischgl-ort-.htm", preview: snow("ischgl-ort-_n144204-34517-0_raw.jpg"), by: "snow-online.de" },
        { name: "Pardatschgrat", elev: "2,624 m", at: ["ischgl"], live: "https://www.snow-online.com/ski-resort/ischgl/webcam/pardatschgrat.htm", preview: snow("pardatschgrat_n6486-2741-0_raw.jpg"), by: "snow-online.de" },
        { name: "Palinkopf summit", elev: "2,864 m", at: ["ischgl"], live: "https://www.snow-online.com/ski-resort/ischgl/webcam/palinkopf.htm", preview: snow("palinkopf_n144203-34512-0_raw.jpg"), by: "snow-online.de" },
        { name: "Greitspitze", elev: "2,872 m", at: ["ischgl"], live: "https://www.snow-online.com/ski-resort/ischgl/webcam/greitspitze.htm", preview: snow("greitspitze_n9936-2607-0_raw.jpg"), by: "snow-online.de" },
        { name: "Samnaun · Alp Trida", elev: "2,300 m", at: ["samnaun"], live: "https://www.snow-online.com/ski-resort/ischgl/webcam/alp-trida-towards-viderjoch.htm", preview: snow("alp-trida-towards-viderjoch_n147179-37722-0_raw.jpg"), by: "snow-online.de" },
        { name: "Samnaun · Viderjoch base", elev: "", at: ["samnaun"], live: "https://www.snow-online.com/ski-resort/ischgl/webcam/samnaun-alp-trida-base-station-viderjoch.htm", preview: snow("samnaun-alp-trida-base-station-viderjoch_n181830-70344-0_raw.jpg"), by: "snow-online.de" },
        { name: "Samnaun TV", elev: "2,488 m", at: ["samnaun"], live: "https://www.ischgl.com/en/plan-your-trip/webcams/samnaun-tv_webcam_100178361", preview: ["https://www.ischgl.com/var/webcams/100178361.jpg"], by: "ischgl.com" },
        { name: "Samnaun village 360°", elev: "1,840 m", at: ["samnaun"], live: "https://www.ischgl.com/en/plan-your-trip/webcams/samnaun-dorf_webcam_100178359", by: "ischgl.com" }
      ]
    },

    montafon: {
      id: "montafon", name: "Silvretta Montafon", country: "Austria", cc: "at", lang: "de", tz: "Europe/Vienna",
      areaName: "Silvretta Montafon", nickname: "Gaschurn · St. Gallenkirch · Schruns",
      centre: { label: "Gaschurn centre", lat: 46.989, lon: 10.0221 },
      avalanche: { file: "AT-08", regions: ["AT-08-06"], bulletin: "https://lawinen-warnung.eu/", provider: "Vorarlberg avalanche service" },
      app: { name: "SiMo app", android: "https://play.google.com/store/apps/details?id=com.intermaps.silvrettamontafon", ios: "https://apps.apple.com/at/app/silvretta-montafon-app/id1511490822", web: "https://www.silvretta-montafon.at/en" },
      links: [{ title: "Silvretta Montafon", sub: "Official site: lifts, pistes, conditions", url: "https://www.silvretta-montafon.at/en" }],
      camCredit: "Previews: snow-online.de. Live pages belong to snow-online and bergfex",
      villages: [
        { id: "gaschurn", name: "Gaschurn", lat: 46.989, lon: 10.0221, elev: [950, 1550, 2150], skiweather: "gaschurn/2716", snowForecast: null },
        { id: "schruns", name: "Schruns-Tschagguns", lat: 47.08079, lon: 9.91891, elev: [700, 1500, 2300], skiweather: "schruns/1079", snowForecast: "HochjochSchruns" },
        { id: "stgallenkirch", name: "St. Gallenkirch", lat: 47.02055, lon: 9.97404, elev: [800, 1600, 2400], skiweather: "sankt-gallenkirch/2538", snowForecast: "StGallenkirch" },
        { id: "gargellen", name: "Gargellen (by bus)", lat: 46.9701, lon: 9.91739, elev: [1400, 1850, 2250], skiweather: "gargellen/367", snowForecast: "Gargellen" }
      ],
      cams: [
        { name: "Gaschurn · Village", elev: "1,078 m", at: ["gaschurn"], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/zamangspitze.htm", preview: snow("zamangspitze_n7692-5753-0_raw.jpg"), by: "snow-online.de" },
        { name: "Gaschurn · Valley run", elev: "1,078 m", at: ["gaschurn"], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/silvretta-montafon-valley-run.htm", preview: snow("silvretta-montafon-valley-run_n7691-5755-0_raw.jpg"), by: "snow-online.de" },
        { name: "Nova Stoba", elev: "1,985 m", at: ["gaschurn"], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/view-from-the-nova-stoba.htm", preview: snow("view-from-the-nova-stoba_n144688-35103-0_raw.jpg"), by: "snow-online.de" },
        { name: "Panorama gondola", elev: "2,375 m", at: ["gaschurn"], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/panorama-bahn.htm", preview: snow("panorama-bahn_n144255-34578-0_raw.jpg"), by: "snow-online.de" },
        { name: "Hochalpila gondola", elev: "2,430 m", at: ["schruns","stgallenkirch"], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/hochalpila-bahn.htm", preview: snow("hochalpila-bahn_n144253-34579-0_raw.jpg"), by: "snow-online.de" },
        { name: "Garfrescha ski village", elev: "1,457 m", at: ["gaschurn","stgallenkirch"], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/garfrescha.htm", preview: snow("garfrescha_n7689-3194-0_raw.jpg"), by: "snow-online.de" },
        { name: "St. Gallenkirch", elev: "910 m", at: ["stgallenkirch"], live: "https://www.snow-online.com/ski-resort/silvretta-montafon/webcam/st-gallenkirch.htm", preview: snow("st-gallenkirch_n80538-24248-0_raw.jpg"), by: "snow-online.de" },
        { name: "Tschagguns", elev: "", at: ["schruns"], live: "https://www.bergfex.at/silvretta-montafon/webcams/c15382/", by: "bergfex" },
        { name: "Gargellen", elev: "", at: ["gargellen"], live: "https://www.bergfex.at/gargellen/webcams/c24233/", by: "bergfex" },
        { name: "Silvretta Montafon official site", elev: "all villages", at: "all", live: "https://www.silvretta-montafon.at/en", official: true }
      ]
    },

    valthorens: {
      id: "valthorens", name: "Val Thorens", country: "France", cc: "fr", lang: "fr", tz: "Europe/Paris",
      areaName: "Les 3 Vallées", nickname: "Val Thorens · Méribel · Courchevel",
      centre: { label: "Val Thorens centre", lat: 45.29702, lon: 6.58377 },
      avalanche: { file: null, regions: [], bulletin: "https://www.avalanches.org/", provider: "Météo-France" },
      app: { name: "Les 3 Vallées", android: "https://play.google.com/store/apps/details?id=com.cronostechnologies.skiplan", ios: "https://apps.apple.com/fr/app/id344348247", web: "https://www.les3vallees.com/en/" },
      links: [{ title: "Les 3 Vallées", sub: "Official site: lifts, pistes, live info", url: "https://www.les3vallees.com/en/" }],
      camCredit: "Previews: snow-online.de. Live pages belong to snow-online and les3vallees.com",
      villages: [
        { id: "valthorens", name: "Val Thorens", lat: 45.29702, lon: 6.58377, elev: [2300, 2750, 3250], skiweather: "val-thorens/1266", snowForecast: "Val-Thorens" },
        { id: "lesmenuires", name: "Les Menuires", lat: 45.3243, lon: 6.5383, elev: [1800, 2250, 2750], skiweather: null, snowForecast: "Les-Menuires", approx: true },
        { id: "stmartin", name: "St-Martin-de-Belleville", lat: 45.3792, lon: 6.5058, elev: [1400, 1900, 2400], skiweather: null, snowForecast: null, approx: true },
        { id: "meribel", name: "Méribel", lat: 45.3967, lon: 6.5656, elev: [1450, 2000, 2450], skiweather: null, snowForecast: "Meribel", approx: true },
        { id: "courchevel", name: "Courchevel 1850", lat: 45.4153, lon: 6.6345, elev: [1850, 2300, 2700], skiweather: null, snowForecast: "Courchevel", approx: true }
      ],
      cams: [
        { name: "Val Thorens · Base station", elev: "2,266 m", at: ["valthorens"], live: "https://www.snow-online.com/webcam/les-3-vallees--base-station-val-thorens.htm", preview: snow("les-3-vallees--base-station-val-thorens_n163737-49979-0_raw.jpg"), by: "snow-online.de" },
        { name: "Méribel valley · La Tougnète", elev: "", at: ["meribel"], live: "https://www.les3vallees.com/en/live/webcams", preview: snow("meribel-valley-from-la-tougnete_n7657-5178-0_raw.jpg"), by: "snow-online.de" },
        { name: "La Cime Caron", elev: "3,200 m", at: ["valthorens"], live: "https://www.les3vallees.com/en/live/webcams/val-thorens?webcam=webcam-val-thorens-cime-caron", by: "les3vallees.com" },
        { name: "Les 3 Vallées official webcams", elev: "all villages", at: "all", live: "https://www.les3vallees.com/en/live/webcams/val-thorens", official: true }
      ]
    },

    morzine: {
      id: "morzine", name: "Morzine", country: "France", cc: "fr", lang: "fr", tz: "Europe/Paris",
      areaName: "Portes du Soleil", nickname: "Morzine · Avoriaz · Les Gets",
      centre: { label: "Morzine centre", lat: 46.1789, lon: 6.7089 },
      avalanche: { file: null, regions: [], bulletin: "https://www.avalanches.org/", provider: "Météo-France" },
      app: { name: "Portes du Soleil", android: null, ios: null, web: "https://en.morzine-avoriaz.com" },
      links: [{ title: "Morzine-Avoriaz", sub: "Official tourist office: conditions, webcams", url: "https://en.morzine-avoriaz.com" }],
      camCredit: "Previews: Morzine-Avoriaz tourist office (skaping.com) and snow-online.de",
      villages: [
        { id: "morzine", name: "Morzine", lat: 46.1789, lon: 6.7089, elev: [1000, 1600, 2000], skiweather: null, snowForecast: "Morzine" },
        { id: "avoriaz", name: "Avoriaz", lat: 46.192, lon: 6.774, elev: [1800, 2150, 2450], skiweather: null, snowForecast: "Avoriaz", approx: true },
        { id: "lesgets", name: "Les Gets", lat: 46.1583, lon: 6.6693, elev: [1170, 1500, 1850], skiweather: null, snowForecast: "Les-Gets", approx: true },
        { id: "chatel", name: "Châtel", lat: 46.267, lon: 6.842, elev: [1200, 1700, 2200], skiweather: null, snowForecast: "Chatel", approx: true },
        { id: "morgins", name: "Morgins", lat: 46.237, lon: 6.857, elev: [1350, 1800, 2250], skiweather: null, snowForecast: "Morgins", approx: true },
        { id: "champery", name: "Champéry", lat: 46.1752, lon: 6.87, elev: [1050, 1700, 2300], skiweather: null, snowForecast: "Champery", approx: true }
      ],
      cams: [
        { name: "Morzine village centre", elev: "1,000 m", at: ["morzine"], live: "https://en.morzine-avoriaz.com/webcam/centre-du-village-de-morzine-1000m/", preview: ["https://api.skaping.com/dEulh-7cVsr-E7a0N-tfaqr/media/latest/small.jpg"], by: "Morzine-Avoriaz tourist office" },
        { name: "Chamossière", elev: "2,000 m", at: ["morzine"], live: "https://en.morzine-avoriaz.com/webcam/chamossiere-2000m/", preview: ["https://api.skaping.com/mtEcr-aSyup-JzYYG-5fo5x/media/latest/mini.jpg"], by: "Morzine-Avoriaz tourist office" },
        { name: "Avoriaz", elev: "", at: ["avoriaz"], live: "https://www.snow-online.com/cross-country/morzine/webcam/portes-du-soleil--avoriaz.htm", preview: snow("portes-du-soleil--avoriaz_n163585-49671-0_raw.jpg"), by: "snow-online.de" },
        { name: "Morzine · Les Chavannes top station", elev: "", at: ["morzine"], live: "https://www.snow-online.com/cross-country/morzine/webcam/les-chavannes.htm", preview: snow("les-chavannes_n79400-23913-0_raw.jpg"), by: "snow-online.de" },
        { name: "Les Gets · Mont Chéry", elev: "", at: ["lesgets"], live: "https://www.snow-online.com/cross-country/morzine/webcam/le-mont-chery.htm", preview: snow("le-mont-chery_n79399-23827-0_raw.jpg"), by: "snow-online.de" },
        { name: "Les Gets · Village centre", elev: "", at: ["lesgets"], live: "https://www.snow-online.com/cross-country/morzine/webcam/les-gets.htm", preview: snow("les-gets_n80570-24164-0_raw.jpg"), by: "snow-online.de" },
        { name: "Morzine-Avoriaz official webcams", elev: "all villages", at: "all", live: "https://en.morzine-avoriaz.com", official: true }
      ]
    },

    solden: {
      id: "solden", name: "Sölden", country: "Austria", cc: "at", lang: "de", tz: "Europe/Vienna",
      areaName: "Sölden", nickname: "Ötztal glaciers",
      centre: { label: "Sölden centre", lat: 46.96667, lon: 11.0 },
      avalanche: { file: "AT-07", regions: ["AT-07-14-02", "AT-07-21", "AT-07-20"], names: { "AT-07-14-02": "Kühtai – Geigen Ridge", "AT-07-21": "Gurgler Group", "AT-07-20": "Weißkugel Group" }, bulletin: "https://lawinen-warnung.eu/", provider: "Tyrol avalanche service" },
      app: { name: "iSölden", android: "https://play.google.com/store/apps/details?id=intermaps.isoelden", ios: "https://apps.apple.com/de/app/s%C3%B6lden-is%C3%B6lden/id396875365", web: "https://www.soelden.com" },
      links: [{ title: "Sölden official site", sub: "Lifts, pistes, webcams", url: "https://www.soelden.com/en" }],
      camCredit: "Webcam images belong to Panomax / Ötztal Tourismus",
      villages: [
        { id: "solden", name: "Sölden", lat: 46.96667, lon: 11.0, elev: [1350, 2300, 3350], skiweather: "solden/1126", snowForecast: "Solden" },
        { id: "hochsolden", name: "Hochsölden", lat: 46.9772, lon: 10.98217, elev: [2100, 2700, 3300], skiweather: "hochsolden/3314", snowForecast: null }
      ],
      cams: [
        { name: "Sölden village", elev: "1,377 m", at: ["solden"], live: "https://soelden.panomax.com/ort-winter", preview: ["https://panodata.panomax.com/cams/5572/recent_default.jpg", ...snow("soelden-village_n5002037-89657-0_raw.jpg")], by: "Panomax" },
        { name: "Gaislachkogl mid station", elev: "2,174 m", at: ["solden"], live: "https://soelden.panomax.com/gaislachkogl-mittelstation", preview: ["https://panodata.panomax.com/cams/6657/recent_default.jpg", ...snow("gaislachkogel_n147033-37529-0_raw.jpg")], by: "Panomax" },
        { name: "Rettenbach glacier", elev: "2,680 m", at: ["solden"], live: "https://soelden.panomax.com/rettenbach", preview: ["https://panodata.panomax.com/cams/196/recent_default.jpg", ...snow("rettenbachgletscher-soelden_n144172-34469-0_raw.jpg")], by: "Panomax" },
        { name: "Hochsölden", elev: "2,077 m", at: ["hochsolden"], live: "https://soelden.panomax.com/hochsoelden", preview: ["https://panodata.panomax.com/cams/501/recent_default.jpg", ...snow("panoramic-view-hochsoelden_n144168-34465-0_raw.jpg")], by: "Panomax" }
      ]
    }
  };

  const ORDER = ["sestriere", "lech", "ischgl", "montafon", "valthorens", "morzine", "solden"];
  const KEY = "stans-area";
  const get = (id) => AREAS[id] || null;
  const chosenId = () => { try { const v = localStorage.getItem(KEY); return AREAS[v] ? v : null; } catch (_) { return null; } };
  const current = () => get(chosenId());
  // Where to open the ski-area app: the exact store page if we have one, else a store search (never a guess)
  const appLink = (a, ua) => {
    const ios = /iPad|iPhone|iPod/.test(ua || "");
    if (ios) return a.app.ios || `https://apps.apple.com/search?term=${encodeURIComponent(a.app.name + " " + a.areaName)}`;
    return a.app.android || `https://play.google.com/store/search?q=${encodeURIComponent(a.app.name + " " + a.areaName)}&c=apps`;
  };
  const camsFor = (a, villageId) => a.cams.filter((c) => c.at === "all" || villageId === "all" || c.at.includes(villageId));

  return { AREAS, ORDER, KEY, get, chosenId, current, appLink, camsFor };
});
