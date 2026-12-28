// Checks a route against lift times and reported snow. Used by route.html, lifts.html and scripts/update-lift-status.mjs. No page access, so it can be tested on its own.
//
// Where a lift's times come from, best first:
//   1. "report":    the resort's own daily lift report, saved in lift-status.json by the "Update lift status" job (also says open or closed).
//   2. "published": times the resort publishes for the season, typed in below with the source and the date they were read.
//   3. "assumed":   nothing published for that lift. A cautious closing time (the earliest one seen for that region), always labelled as assumed, and the skier can change it.
(function (root) {
  "use strict";

  const TIMES = {
    // The official Vialattea leaflet 2026/27 ("Impianti di risalita 2026/2027": opening, last ride up, last ride down), read 23 Dec 2026 from sauzeonline.com/maps/vialattea-piste-map-2026-27.pdf.
    // It matches the resort's own bulletin of 23 Dec for the Sestriere lifts. The leaflet calls the hours indicative and says they are never extended for latecomers.
    // "SN" = the leaflet gives no hours: the lift opens only when the resort decides. "?" = open only once handed over to the resort (Colletto Verde).
    // through: two-part lifts you ride in one go, so only the first part's closing time counts.
    sestriere: {
      assumed: "15:45", url: "https://www.vialattea.it/en/snow-report/", source: "Vialattea", checked: "2026-12-23", season: ["2026-11-01", "2027-04-30"],
      through: ["Garnel", "Jouvenceaux - Sportinia", "Serra Granet", "Cesana-Ski Lodge"],
      lifts: {
        "Clotes": "09:00-16:50-16:50", "Lago Nero": "09:00-16:15", "Tuassieres": "09:20-16:00", "Cote Faure": "09:20-16:00", "Bourget": "09:20-16:15", "Triplex": "SN", "Sportinia": "09:00-16:00-16:55",
        "Mini Sportinia": "09:00-16:50", "Rocce Nere": "09:00-16:20", "Jouvenceaux - Sportinia 1": "09:00-16:15-16:40", "Jouvenceaux - Sportinia 2": "09:00-16:15-16:40", "Chamonier": "09:20-16:15", "Colò": "09:20-16:15", "Rio Nero": "SN",
        "Pattemouche-Anfiteatro": "09:00-16:15-16:40", "Anfiteatro": "09:15-16:15", "Orsiera": "09:30-16:00", "Nube d'Argento": "11:00-16:30", "Nuova Nube": "09:00-16:30", "Chisonetto-Banchetta": "09:00-16:15",
        "La Motta 1": "09:30-16:00", "La Motta 2": "09:30-16:00", "Capret": "SN", "Trebials": "09:00-16:45", "Jolly DX": "09:00-16:45", "Baby 1": "09:00-16:45", "Baby 2": "09:00-16:45", "Cit Roc": "09:00-16:45", "Sises": "09:30-16:00",
        "Garnel 1": "09:00-16:30-16:30", "Garnel 2": "09:00-16:30-16:30", "Principi": "09:00-16:45", "Sestriere - Fraiteve 1": "09:00-15:45-16:30", "Sestriere - Fraiteve": "09:00-16:00-16:30",
        "Fraiteve 1": "09:20-16:00", "Fraiteve 2": "09:20-16:00", "TSD4 Soleil Boeuf - Roccia Rotonda": "09:15-16:15", "TSD4 Ski Lodge - La Sellette": "09:00-16:30", "Baby Sansicario": "09:00-16:50",
        "Cesana-Ski Lodge 1": "09:00-17:00-17:00", "Cesana-Ski Lodge 2": "09:00-17:00-17:00", "Rafuyel": "09:00-16:00-16:45", "Rafuyel-Sagnalonga": "09:00-16:15-16:30", "Sagnalonga-Bercia": "09:00-16:30",
        "Gimont": "09:20-16:30", "Colletto Verde": "09:30-16:30?", "Serra Granet 1": "09:15-16:30", "Serra Granet 2": "09:15-16:30", "La Coche": "09:00-16:45",
        "Col Bœuf": "09:15-16:35", "Montquitaine": "09:15-16:30", "TMX Serre Thibaud": "09:15-16:30", "Rocher Rouge": "09:30-16:15", "Obélisque": "09:00-16:45", "Alpet": "09:25-16:30", "TCD 10 Chalvet": "09:15-16:40",
        "TCD 10 Fournéous": "09:30-16:20", "Tremplin": "09:10-16:45", "Col": "09:00-17:00", "Prarial": "09:20-16:45", "Clot": "09:10-17:00", "Chalmettes": "09:10-16:30", "Durance": "09:10-16:45", "Brousset": "09:40-16:30",
        "Rocher de l'Aigle": "09:15-16:30", "Crête": "09:50-16:25", "Querelay": "09:20-16:25", "Observatoire": "09:25-16:25", "Gondrans": "09:30-16:25", "Alp": "09:45-16:30"
      }
    },
    // skiarlberg.at lift list, read 22 Dec 2026. The timetable for hosts (vorarlberg-alpenregion.at) gives 02.12.2026 to 18.04.2027 and a few closings 10 to 15 minutes later; the earlier time is used.
    lech: {
      assumed: "15:45", url: "https://www.skiarlberg.at/en/lech-zuers/live-info/cable-cars-lifts", source: "Ski Arlberg", checked: "2026-12-22", season: ["2026-12-02", "2027-04-18"],
      lifts: {
        "Albonabahn I": "08:30-16:00", "Albonabahn II": "08:30-16:00", "Albonagratbahn": "08:50-16:00", "Angerlift": "09:00-12:45", "Arlenmähderbahn": "09:00-16:10", "Fangbahn": "08:45-16:30",
        "Galzigbahn": "08:45-16:15", "Gampbergbahn": "09:00-16:00", "Gampenbahn": "08:45-16:15", "Kapallbahn": "08:50-16:00", "Kindlisfeldlift": "08:35-16:40", "Maassbahn": "09:00-16:10",
        "Maienseelift I": "09:00-16:10", "Maienseelift II": "09:00-16:10", "Mattunbahn": "08:50-16:15", "Muldenlift": "08:35-16:35", "Nassereinbahn": "08:45-16:15", "Nassereinlift": "08:30-16:30",
        "Osthangbahn": "09:00-16:00", "Rauzlift": "08:30-16:20", "Rendlbahn": "08:45-16:15", "Riffelbahn I": "09:00-16:00", "Riffelbahn II": "09:00-16:00", "Salzbödenlift": "09:00-16:10",
        "Schindlergratbahn": "09:15-16:00", "Schöngrabenlift": "09:00-16:10", "St. Christophbahn": "09:00-16:15", "Tanzbödenbahn": "09:00-16:10", "Übungslift Gampen I": "08:50-16:00",
        "Übungslift Gampen II": "08:50-16:00", "Übungslift St. Christoph": "09:30-12:00", "Vallugabahn I": "08:55-16:00", "Vallugabahn II": "09:00-16:00", "Vallugalift": "09:00-16:15",
        "Walchlift": "09:00-12:00", "Zammermoosbahn": "09:00-16:00", "Übungslift-Nasserein-Kinderpark": "09:00-12:00", "Valfagehrbahn": "08:30-16:20",
        "Auenfeldjet": "09:15-16:00", "Babylift": "09:00-12:00", "Balmengratlift": "09:00-16:00", "Bergbahn Lech - Oberlech": "07:00-01:00", "Flexenbahn": "09:00-16:05", "Hasensprungbahn": "09:00-16:15",
        "Hexenboden": "08:45-16:00", "Hinterwieslift": "09:00-16:30", "Kriegerhornbahn": "09:00-16:30", "Madlochbahn": "09:00-16:00", "Muggengratbahn": "09:00-16:00", "Petersbodenbahn": "08:45-16:30",
        "Rotschrofenbahn": "09:00-16:00", "Rüfikopfbahn I": "09:00-15:50", "Rüfikopfbahn II": "09:00-15:50", "Schlegelkopfbahn I": "09:00-16:30", "Schlegelkopfbahn II": "09:00-16:00", "Schlosskopfbahn": "08:45-16:30",
        "Schüttbodenlift": "09:15-16:05", "Seekopfbahn": "09:00-16:00", "Steinmähderbahn": "09:15-15:45", "Trittalpbahn": "09:00-16:15", "Trittkopfbahn I": "09:00-16:00", "Trittkopfbahn II": "09:00-16:00",
        "Übungshangbahn": "08:45-16:15", "Flühenlift": "09:00-16:00", "Übungslift Oberlech": "09:00-16:45", "Weibermahd": "09:15-16:00", "Zugerbergbahn": "09:00-16:30", "Zürsersee": "09:00-16:00", "Schafalplift": "09:15-16:05",
        "Dorfbahn Warth": "09:00-16:15", "Hochalpbahn": "09:00-16:15", "Jägeralp-Express": "09:00-16:15", "Karhornbahn": "09:00-16:15", "Körbliftle": "09:00-16:30", "Kuchlbahn": "09:00-16:15", "Salober-Jet": "09:00-16:15",
        "Ski-Schaukel-Falken (Körbersee - Falkenkopf)": "09:00-16:30", "Ski-Schaukel-Falken (Spielboden - Falkenkopf)": "09:00-16:30", "Sonnen-Jet": "09:00-16:15", "Sonnencruiser": "09:00-16:15",
        "Steffisalp-Express": "09:00-16:15", "Wannenkopfbahn": "09:00-16:15", "Wartherhorn-Express": "09:00-16:15"
      }
    },
    // silvretta-montafon.at opening times, read 22 Dec 2026: first ascent, last ascent and (feeder gondolas) last descent. Some lifts stop on 4 April and others on 11 April 2027, so the earlier date is used.
    // Golm: the timetable for hosts (vorarlberg-alpenregion.at), read the same day. Lifts missing here (Hochalpila, Sennigrat II, Gargellen's chairs) are not on either list.
    montafon: {
      assumed: "15:45", url: "https://www.silvretta-montafon.at/en/info-service/opening-times", source: "Silvretta Montafon", checked: "2026-12-22", season: ["2026-12-19", "2027-04-04"],
      lifts: {
        "Hochjoch Bahn I": "08:30-16:00-16:30", "Hochjoch Bahn II": "08:30-16:00-16:30", "Zamang Bahn": "08:00-15:45-16:30", "Kapell Bahn": "08:30-16:00-16:30", "Grasjochbahn": "08:30-15:45-16:30",
        "Valiserabahn I": "08:15-15:45-16:30", "Valiserabahn II": "08:15-15:45-16:30", "Garfrescha I": "08:30-16:30-16:30", "Versettla I": "08:15-16:00-16:30", "Versettla II": "08:15-16:00-16:30",
        "Seebliga Bahn": "08:15-16:00", "Panorama Bahn": "08:30-16:00", "Freda Bahn": "08:30-16:00", "Sennigrat Bahn I": "09:00-16:00", "Platina Skilift": "08:30-15:45", "Jöchle Bahn": "08:45-15:45",
        "Sonnen Bahn": "08:45-16:00", "Grandau": "08:45-16:00", "Silvretta Bahn": "08:30-16:00", "Vermiel": "08:30-16:30", "Madrisella": "08:30-15:45", "Heimspitz": "08:30-15:45", "Spatla": "08:30-15:45",
        "Nova": "08:30-16:15", "Burg": "09:00-15:45", "Förderband Valisera": "09:00-15:45", "Vallüla": "09:00-16:30", "Skilift Liftinar": "09:30-16:00",
        "Golmerbahn 1": "08:15-16:00-16:30", "Golmerbahn 2": "08:15-16:00-16:30", "Golmerbahn 3": "08:15-16:00-16:30"
      }
    },
    // ischgl.com operating times and its daily list of open facilities, read 22 Dec 2026: 26.11.2026 to 02.05.2027. From 28 March most lifts run 15 to 30 minutes longer; the earlier winter times are used all season.
    // Third time = last ride down. The two Samnaun cable cars: last ride up 16:00. The Musella practice lifts stop from 12:00 to 13:00. Twinliner = the double-decker cable car (L1).
    ischgl: {
      assumed: "15:30", url: "https://www.ischgl.com/en/winter/operating-times-prices", source: "Silvretta Arena", checked: "2026-12-22", season: ["2026-11-26", "2027-05-02"],
      through: ["Silvrettabahn", "Fimbabahn"],
      lifts: {
        "Silvrettabahn I": "08:30-16:00-17:00", "Silvrettabahn II": "08:30-16:00-17:00", "Fimbabahn I": "08:30-16:00-17:00", "Fimbabahn II": "08:30-16:00-17:00", "Pardatschgratbahn": "08:30-16:00-17:00", "Velillbahn": "09:00-16:00", "Flimjochbahn": "09:00-16:00", "Idjochbahn": "09:00-16:00",
        "Greitspitzlift": "09:00-16:00", "Sonnenbahn": "09:00-16:00", "Übungslift Velill": "09:00-16:00", "Übungslift Viderböden": "09:00-16:00", "Gratbahn": "09:00-16:00", "Förderband Übungsareal": "09:00-16:00", "Förderband Viderböden": "09:00-16:00", "Höllbodenbahn": "09:00-16:30",
        "Höllkarbahn": "09:00-16:00", "Sassgalunbahn": "09:00-16:00", "Nachtweidebahn": "09:00-16:00", "Lange Wandbahn": "09:00-16:00", "Palinkopfbahn": "09:00-16:00", "Zeblasbahn": "09:00-16:00", "Paznauner Thayabahn": "09:00-16:00", "Höllspitzbahn": "09:00-16:00",
        "Bodenalpbahn": "09:00-16:15", "Gampenbahn": "09:30-16:00", "Piz Val Grondabahn": "09:00-15:30", "Velilleckbahn": "09:00-16:00", "Pardoramabahn": "09:00-16:00", "Übungslift Mathon": "10:00-16:00", "Schwarzwasserlift": "09:00-16:30", "Twinliner": "08:15-16:00-17:00",
        "Luftseilbahn Samnaun": "08:15-16:00-17:00", "Grivaleabahn": "09:00-16:00", "Mullerbahn": "09:00-16:00", "Flimsattelbahn": "09:00-16:00", "Visnitzbahn": "09:00-16:00", "Milolift": "09:00-16:00", "Viderjochbahn 1": "09:00-16:00", "Viderjochbahn 2": "09:00-16:00",
        "Alp Trider Ecklift": "09:00-16:00", "Alp Trida Sattelbahn": "08:30-16:00", "Greitspitzbahn": "09:00-16:00", "Blais Grondalift": "09:00-16:00", "Musellalift": "09:30-16:00", "Förderband Musella": "09:30-16:00", "P3": "09:30-16:00"
      }
    },
    // Read 22 Dec 2026. Sölden: the lift pages on soelden.com (only these lifts have one with times). Gurgl: the 2026-27 leaflet, "daily 9:00 am to 4:00 pm" for all lifts. Hochoetz and Vent: their pages on oetztal.com.
    // The seasons differ (Sölden 6 Nov to 18 Apr, Gurgl 19 Nov to 18 Apr, Hochoetz 4 Dec to 11 Apr, Vent 19 Dec to 2 Apr), so only the days when all of them run are used.
    solden: {
      assumed: "15:30", url: "https://www.soelden.com/en/live-information/status?card=lifts", source: "Ötztal", checked: "2026-12-22", season: ["2026-12-19", "2027-04-02"],
      through: ["Gaislachkoglbahn", "Rotkogl", "Schwarze Schneid", "Hochgurglbahn", "Hohe Mut Bahn", "Kirchenkarbahn"],
      lifts: {
        "Giggijochbahn": "08:00-16:00-16:30", "Gaislachkoglbahn I": "08:15-15:30-16:00", "Gaislachkoglbahn II": "08:15-15:30-16:00", "Langeggbahn": "08:15-16:00", "Rotkogl I": "08:45-16:00-16:00", "Rotkogl II": "08:45-16:00-16:00",
        "Schwarze Schneid I": "09:00-15:45-15:45", "Schwarze Schneid II": "09:00-15:45-15:45", "Tiefenbachbahn": "09:00-15:45",
        "Top-Express Obergurgl-Hochgurgl": "09:00-16:00", "Top Wurmkoglbahn I": "09:00-16:00", "Top Wurmkoglbahn II": "09:00-16:00", "Top Schermer 3000": "09:00-16:00", "Große Karbahn": "09:00-16:00", "Hochgurglbahn I": "09:00-16:00",
        "Hochgurglbahn II": "09:00-16:00", "Vorderer Wurmkogllift I": "09:00-16:00", "Vorderer Wurmkogllift II": "09:00-16:00", "Kirchenkarbahn I": "09:00-16:00", "Kirchenkarbahn II": "09:00-16:00", "Krumpwasserlift": "09:00-16:00",
        "Festkoglbahn": "09:00-16:00", "Gipfellift": "09:00-16:00", "Roßkarbahn": "09:00-16:00", "Plattachbahn I": "09:00-16:00", "Plattachbahn II": "09:00-16:00", "Bruggenbodenlift": "09:00-16:00",
        "Steinmannbahn": "09:00-16:00", "Wiesenlift": "09:00-16:00", "Mahdstuhllift": "09:00-16:00", "Hohe Mut Bahn I": "09:00-16:00-16:00", "Hohe Mut Bahn II": "09:00-16:00-16:00", "Wildspitze": "09:30-16:00",
        "Gampenlift": "09:30-16:00", "Ochsenkopflift": "09:30-16:00", "Wildes Mannle": "09:30-16:00", "Acherkogelbahn": "08:45-16:30", "Ochsengartenbahn": "09:00-16:15", "Kühtaile": "09:00-16:15",
        "Mohrenkopf": "09:00-16:15", "Brunnenkopf": "09:00-16:15", "Zirbenlift": "09:00-16:15", "Acherkogel Sektion II": "09:00-16:15", "Weselelift": "09:00-16:15", "Balbach": "09:00-16:00",
        "Wetterkreuzbahn": "09:00-16:00", "Ötzilift": "09:00-16:00", "Balbach Wiesenlift": "09:00-16:00", "WidiLift": "09:00-16:00"
      }
    },
    // les3vallees.com live page (times for every lift, all resorts), read 24 Dec 2026. Names are OpenStreetMap's. Two lifts with one name (Altiport, Doron, Granges, Preyerand, Reberty, Stade): the later opening and earlier closing.
    // The resorts' seasons differ (Saint-Martin from 12 Dec, Brides until 9 Apr, the rest until 11 or 18 Apr or later), so only the days when all of them run are used. From February some lifts run up to half an hour longer; the winter times are used all season.
    // The Olympe gondola's upper two sections are both "Olympe 2". No separate last ride down is given for Olympe or Orelle, so the closing time stands for it.
    meribel: {
      assumed: "15:45", url: "https://www.les3vallees.com/en/live/lifts-and-trails-opening", source: "Les 3 Vallées", checked: "2026-12-24", season: ["2026-12-12", "2027-04-09"],
      through: ["Olympe", "Rhodos"],
      lifts: {
        "Adret": "09:05-16:30", "Aigle": "08:45-16:50", "Altiport": "09:00-16:30", "Arolles": "09:20-16:30", "Arpasson": "09:05-16:20", "Bouquetin": "09:15-16:30", "Caves": "09:05-16:20", "Chalets": "07:20-23:30", "Cherferie": "09:05-16:20",
        "Combes 1": "09:00-16:35", "Combes 2": "09:00-16:35", "Côte Brune": "09:25-16:15", "Côtes": "09:00-16:50", "Dent de Burgin": "09:05-16:30", "Doron": "09:00-16:35", "Fontany": "09:05-16:20", "Golf": "09:00-16:30", "Inuits": "09:05-16:20", "Legends": "09:00-16:25",
        "Loze": "09:05-16:35", "Mont Vallon": "09:30-16:05", "Morel": "08:55-16:20", "Mures Rouges": "09:30-16:20", "Olympe 1": "07:45-17:30-17:30", "Olympe 2": "07:55-17:30-17:30", "Olympic": "09:05-16:15", "Pas du Lac 1": "09:00-16:20",
        "Pas du Lac 2": "09:25-16:30", "Plan des Mains": "09:20-16:25", "Plattieres": "09:00-16:20", "Rhodos 1": "09:00-16:50", "Rhodos 2": "09:00-16:50", "Roc de Tougne": "09:20-16:30", "Saulire 1": "09:00-16:20", "Saulire 2": "09:05-16:25", "Châtelet": "09:10-16:20", "Stade": "09:05-16:30",
        "Table verte": "09:20-16:45", "Tougnète 1": "09:00-16:30", "Tougnète 2": "09:05-16:35",
        "Aiguille du Fruit": "09:05-16:35", "Ariondaz": "09:00-16:25", "Bellecôte": "09:00-16:40", "Belvédère": "09:00-16:45", "Biollay": "09:10-16:35", "Bouc Blanc": "09:10-16:30", "Chanrossa": "09:30-16:10", "Chapelets": "09:10-16:25", "Chenus": "09:00-16:25",
        "Cospillot": "09:05-16:40", "Dou des Lanches": "09:10-16:30", "Epicea": "09:00-16:45", "Étoiles": "09:00-16:40", "Ferme": "09:00-16:40", "Forêt": "09:05-16:25", "Grandes Combes": "09:00-16:30", "Granges": "09:15-16:25", "Grangettes": "07:30-23:30",
        "TKD Gros Murger": "09:10-16:40", "Jardin Alpin": "08:35-19:10", "Loze A": "09:00-16:35", "Loze B": "09:00-16:35", "Marmottes": "09:30-16:25", "Mickey": "09:00-16:50", "Ours Brun": "09:00-16:40", "Petit Moriond": "09:00-16:35", "Petite Bosse": "09:00-16:25",
        "Plantrey": "09:10-16:35", "Pralong": "09:00-16:35", "Praz": "07:30-23:30", "Pyramides 1": "09:10-16:20", "Pyramides 2": "09:10-16:20", "Roc Merlet": "09:20-16:10", "Roc Mugnier": "09:10-16:35", "Rocher de l'Ombre": "09:00-16:35", "Roys": "09:00-16:40",
        "Saulire": "09:10-16:30", "Signal": "09:10-16:25", "Sources": "09:00-16:35", "Stade Tania": "09:05-16:30", "Suisses": "09:20-16:30", "La Tania": "09:00-16:40", "Télécorde": "09:10-16:30", "Tovets": "09:00-16:40", "Verdons": "09:00-16:25",
        "Vizelle": "09:15-16:20",
        "Becca": "09:15-16:25", "Bettex": "08:45-16:30", "Biolley 1": "09:00-16:50", "Biolley 2": "09:00-16:50", "Bruyères": "09:00-16:30", "Bruyères 1": "09:05-16:20", "Bruyères 2": "09:10-16:25", "Croisette": "08:55-16:45", "Jardin d'Enfants": "09:00-16:50",
        "Masse": "09:30-16:20", "Menuires": "09:00-16:40", "Mont de la Chambre": "09:10-16:25", "Pelvoux": "09:00-16:40", "Plans": "09:00-16:30", "Pointe de la Masse": "09:05-16:05", "Preyerand": "09:00-16:45", "Reberty": "09:00-16:30", "Roc 1": "09:00-16:30",
        "Roc 2": "09:15-16:25", "Saint Martin 1": "09:00-16:30", "Saint Martin Express": "09:10-16:30", "Sunny Express": "09:05-16:25", "Teppes": "09:30-16:25", "Tortollet": "09:00-16:45", "Village": "08:55-16:45",
        "3 Vallées": "09:15-16:30", "Funitel 3 Vallées": "09:15-16:30", "Boismint": "09:05-16:10", "Bouchet": "09:30-16:10", "Cairn": "09:15-16:35", "Campagnols": "08:30-16:55", "Caron": "09:15-15:50", "Cascades": "09:00-16:30", "Castor Pollux": "08:45-16:55",
        "Cime Caron": "09:30-15:45", "Deux Lacs": "09:00-16:30", "Face Nord": "09:30-16:10", "Grand Fond": "09:30-16:00", "Lac Blanc": "09:00-16:30", "Marmottons": "09:20-16:10", "Moraine": "09:15-16:20", "Moutière": "09:05-16:20", "Musaraigne": "08:30-16:55",
        "Télécabine d'Orelle-Caron": "09:30-15:45", "Peyron": "09:20-16:10", "Pionniers": "09:00-16:30", "Plan de l'Eau": "09:20-16:10", "Plateau 1": "09:15-16:30", "Plateau 2": "09:15-16:30", "Plein Sud": "09:00-16:45", "Portette": "09:15-16:20", "Funitel Péclet": "09:15-16:15",
        "Rosaël": "09:20-16:10", "Thorens": "09:30-16:10", "Télécabine d'Orelle": "09:00-16:30-16:30"
      }
    },
    // No official winter lift times found (22 Dec 2026). Assumed = the earliest closing for the upper lifts in an unofficial guide (lovegranada.com).
    sierranevada: { assumed: "16:15", url: "https://sierranevada.es/en/invierno/the-station/live/snow-report/", lifts: {} }
  };

  // OpenStreetMap lift name -> name in the resort's daily report, where they differ.
  const ALIAS = { lech: { "Hexenboden": "Hexenbodenbahn", "Weibermahd": "Weibermahdbahn", "Zürsersee": "Zürserseebahn", "Flühenlift": "Übungslift Flühen", "Babylift": "Babylift Zürs", "Maienseelift I": "Maienseelift I + II", "Übungslift-Nasserein-Kinderpark": "Nasserein-Kinderpark (Übungslift)", "Wannenkopfbahn": "Wannenkopfbahn (Übungslift)", "Kitzeliftle": "Kitzeliftle (Übungslift)", "Ski-Schaukel-Falken (Körbersee - Falkenkopf)": "Ski-Schaukel-Falken (Körbersee)", "Ski-Schaukel-Falken (Spielboden - Falkenkopf)": "Ski-Schaukel-Falken (Spielboden)" } };

  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "");
  const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
  const hhmm = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  const dayNo = (iso) => Date.parse(iso + "T00:00:00Z") / 864e5;
  const daysBetween = (a, b) => Math.round(dayNo(b) - dayNo(a));
  const addDays = (iso, n) => new Date((dayNo(iso) + n) * 864e5).toISOString().slice(0, 10);
  const dShort = (iso) => { try { return new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }); } catch (e) { return iso; } };

  const REPORT_CLOSED_DAYS = 2;     // a "closed" older than this is no longer used to rule a lift out
  const REPORT_TIMES_DAYS = 21;     // times change far less often than open or closed
  const TIGHT_MIN = 15;             // spare minutes below which a lift is called tight, plus a tenth of the time already spent (route times have no queues)
  const THIN_CM = 20;
  const DEPTH_DAYS = 3;   // an older depth isn't used: SkiWeather stopped giving some villages' figures, and a week-old 3 cm warned of thin snow after a big fall

  const past = (min, open) => (min != null && open != null && min <= open ? min + 1440 : min);   // "07:00-01:00" runs past midnight
  function published(areaId, name, day) {
    const T = TIMES[areaId]; if (!T || !T.season || day < T.season[0] || day > T.season[1]) return null;
    if (!T.idx) { T.idx = new Map(Object.keys(T.lifts).map((k) => [norm(k), T.lifts[k]])); }
    const v = T.idx.get(norm(name)); if (!v) return null;
    if (v === "SN") return { sn: true };
    const [o, c, d] = v.replace("?", "").split("-").map(toMin);
    return { maybe: /\?$/.test(v), open: o, close: past(c, o), down: d == null ? null : past(d, o) };
  }
  // The report's line(s) for a lift, or null. Several lines (a lift listed in two sections, or two under one name) count as open if any is, with the earliest closing.
  function reported(areaId, name, report) {
    if (!report || !Array.isArray(report.lifts)) return null;
    const a = (ALIAS[areaId] || {})[name], keys = (a ? [].concat(a) : [name]).map(norm).filter(Boolean);
    const hits = report.lifts.filter((l) => keys.includes(norm(l.n))); if (!hits.length) return null;
    const open = hits.filter((l) => l.s === "open"), min = (k) => { const v = open.map((l) => toMin(l[k])).filter((x) => x != null); return v.length ? Math.min(...v) : null; };
    const o = open.map((l) => toMin(l.o)).filter((x) => x != null);
    return { status: open.length ? "open" : "closed", open: o.length ? Math.max(...o) : null, close: min("c"), down: min("d") };
  }

  // Everything known about one lift on one day. opts: { day: "YYYY-MM-DD", assumed: "HH:MM" (the skier's own choice) }
  // -> { kind: "report" | "published" | "assumed", open, close, down (minutes of the day, or null), status: "open" | "closed" | null, date }
  function liftTimes(areaId, lift, report, opts) {
    const o = opts || {}, day = o.day, name = lift && lift.name, T = TIMES[areaId] || { assumed: "15:45" };
    const rep = name ? reported(areaId, name, report) : null, age = report && report.date && day ? daysBetween(report.date, day) : Infinity;
    const status = rep && Math.abs(age) <= REPORT_CLOSED_DAYS ? rep.status : null;
    const pub = name ? published(areaId, name, day) : null;
    if (rep && rep.close != null && Math.abs(age) <= REPORT_TIMES_DAYS) return { kind: "report", open: rep.open, close: past(rep.close, rep.open), down: past(rep.down, rep.open), status, date: report.date };
    if (pub && !pub.sn) return Object.assign({ kind: "published", status, date: T.checked }, pub);
    return { kind: "assumed", maybe: !!(pub && pub.sn), open: null, close: toMin(o.assumed) == null ? toMin(T.assumed) : toMin(o.assumed), down: null, status, date: null };
  }

  // Walks through the route from `depart` (minutes of the day). times(leg) -> liftTimes result.
  // Each lift gets { at, close, spare, state: "ok" | "tight" | "late", kind }. Waits for a lift that hasn't opened yet if its opening time is known.
  // through: names of two-part lifts (TIMES[..].through): riding straight on into the second part never counts as late.
  function timeline(route, depart, times, through) {
    let t = depart * 60; const lifts = [], at = [];
    const onward = (a, b) => !!a && a.kind === "lift" && !!a.down === !!b.down && (through || []).some((n) => a.name !== b.name && a.name.startsWith(n) && b.name.startsWith(n));
    route.legs.forEach((l, i) => {
      at[i] = t / 60;
      if (l.kind === "lift") {
        const T = times(l), reach = t / 60, close = l.down && T.down != null ? T.down : T.close, wait = T.open != null && reach < T.open ? T.open - reach : 0;
        const cont = onward(route.legs[i - 1], l), spare = cont ? lifts[lifts.length - 1].spare : close - reach, need = TIGHT_MIN + (reach - depart) * 0.1;
        lifts.push({ i, leg: l, at: reach, close, open: T.open, wait, spare, kind: T.kind, status: T.status, maybe: T.maybe && T.status !== "open", date: T.date, state: cont ? "ok" : spare < 0 ? "late" : spare < need ? "tight" : "ok" });
        t += wait * 60;
      }
      t += l.secs;
    });
    t += Math.max(0, route.secs - route.legs.reduce((s, l) => s + l.secs, 0));      // the last walk into the village
    const worst = lifts.reduce((w, x) => (!w || x.spare < w.spare ? x : w), null);
    const p = route.legs.map((l) => l.kind).lastIndexOf("piste"), skiEnd = p < 0 ? null : at[p] + route.legs[p].secs / 60;
    return { depart, arrive: t / 60, skiEnd, at, lifts, worst, late: lifts.filter((x) => x.state === "late"), tight: lifts.filter((x) => x.state === "tight") };
  }

  // "Get me home": when to set off so that every lift on the route is still running. tl: a timeline() result. lastLift: the region's assumed closing time (minutes).
  // latest = no queue at all. by = what we advise: HOME_SPARE minutes earlier, plus a quarter of the time it takes to reach that lift, for queues, stops and slower skiers.
  // No lift on the way: nothing publishes when pistes close, so the assumed lift closing time stands in for it, and an hour after that they count as shut.
  // Skiing should also be over by that hour (PISTES_SHUT after the assumed closing); dark = it wouldn't be, and more than SHUT_SLACK past it counts as too late even if every lift is made.
  // -> { state: "ok" | "go" (leave now) | "late", dark, by, latest (null without lifts), ride (the lift that decides it, or null) }
  const HOME_SPARE = 20, PISTES_SHUT = 60, SHUT_SLACK = 20;
  function setOff(tl, lastLift) {
    if (!tl.lifts.length) return { state: tl.depart > lastLift + PISTES_SHUT ? "late" : tl.depart >= lastLift ? "go" : "ok", by: lastLift, latest: null, ride: null };
    let by = Infinity, ride = null;
    for (const x of tl.lifts) { const b = tl.depart + x.spare - HOME_SPARE - (x.at - tl.depart) * 0.25; if (b < by) { by = b; ride = x; } }
    const slack = tl.skiEnd == null ? Infinity : lastLift + PISTES_SHUT - tl.skiEnd;
    if (tl.depart + slack < by) { by = tl.depart + slack; ride = null; }
    return { dark: slack < 0, state: tl.late.length || slack < -SHUT_SLACK ? "late" : by <= tl.depart ? "go" : "ok", by, latest: tl.depart + tl.worst.spare, ride: tl.late[0] || (slack < -SHUT_SLACK ? null : ride) };
  }

  const isShut = (D) => !!(D && D.shut && D.tried && Date.now() - Date.parse(D.tried) < 36 * 36e5);   // no source had a recent depth: taken to have no snow and to be closed. The same rule as in snow-data.js

  // Reported snow for the villages whose slopes the route skis. Each piece of piste counts towards the nearest village (pistes carry no resort tag, so this is rough).
  // depths: the `resorts` part of snow-depths.json. -> [{ id, name, m, lower, mid, upper, elev, date, thin, used: ["lower", ...], old }], in route order. today = "YYYY-MM-DD" in the resort. old = the date of the newest figure left out for its age, when none is left
  function snowOnRoute(route, villages, depths, today) {
    const out = new Map(), LV = ["lower", "mid", "upper"];
    const dist = (p, v) => Math.hypot((p[1] - v.lon) * 111320 * Math.cos((v.lat * Math.PI) / 180), (p[0] - v.lat) * 110574);
    for (const l of route.legs) {
      if (l.kind !== "piste" || !l.path || l.path.length < 2) continue;
      const seg = l.path.slice(1).map((p, i) => dist(p, { lat: l.path[i][0], lon: l.path[i][1] })), tot = seg.reduce((a, b) => a + b, 0) || 1; let run = 0;
      seg.forEach((d, i) => {
        const a = l.path[i], b = l.path[i + 1], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = (run + d / 2) / tot; run += d;
        let v = null, best = Infinity; for (const x of villages) { const dd = dist(mid, x); if (dd < best) { best = dd; v = x; } }
        if (!v) return;
        const e = typeof l.fromE === "number" && typeof l.toE === "number" ? l.fromE - (l.fromE - l.toE) * f : null;
        const o = out.get(v.id) || out.set(v.id, { id: v.id, name: v.name, m: 0, bands: {} }).get(v.id);
        o.m += d; const D = (depths || {})[v.id], elev = (D && D.elev) || v.elev;
        if (e != null && elev) { const k = LV[elev.reduce((bi, x, j) => (Math.abs(x - e) < Math.abs(elev[bi] - e) ? j : bi), 0)]; o.bands[k] = (o.bands[k] || 0) + d; }
      });
    }
    return [...out.values()].filter((o) => o.m >= 200).map((o) => {
      const D = (depths || {})[o.id], at = (k) => (D.asOf && D.asOf[k]) || D.reported, has = (k) => !!D && typeof D[k] === "number";
      const aged = (k) => !!today && has(k) && !!at(k) && daysBetween(at(k), today) > DEPTH_DAYS, n = (k) => (has(k) && !aged(k) ? D[k] : null);
      const used = LV.filter((k) => (o.bands[k] || 0) >= 100), vals = LV.map(n);
      const dates = LV.filter((k) => n(k) != null).map(at).filter(Boolean).sort(), none = vals.every((x) => x == null);
      return { id: o.id, name: o.name, m: Math.round(o.m), lower: vals[0], mid: vals[1], upper: vals[2], elev: (D && D.elev) || null, date: dates[0] || null, source: (D && D.source) || "", used, shut: isShut(D), thin: used.some((k) => n(k) != null && n(k) < THIN_CM), none, old: (none && LV.filter(aged).map(at).sort().pop()) || null };
    });
  }

  // What a skier should know before riding a lift, by OpenStreetMap lift name. Lift 47 is Gimont on the official piste map and leaflet; no official page was found for what it does to the pass.
  const NOTES = { sestriere: { "Gimont": "Riding Gimont (lift 47) activates the one-day pass for France. Save it for the day you want to ski there." } };
  const liftNote = (area, name) => (NOTES[area] || {})[name] || "";

  const api = { isShut, liftNote, TIMES, ALIAS, THIN_CM, DEPTH_DAYS, REPORT_CLOSED_DAYS, norm, toMin, hhmm, addDays, daysBetween, dShort, reported, liftTimes, timeline, setOff, snowOnRoute };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RouteChecks = api;
})(typeof self !== "undefined" ? self : this);
