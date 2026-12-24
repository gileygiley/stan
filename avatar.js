// Profile pictures: a skier put together from ready-made parts. Everything is drawn here, so a picture is only a short code:
// "1" (the version) and then one character (0-9, a-z) for each part, in the order of PARTS. Phones and the results server only ever keep and send that code, never a drawing.
// A code comes from somebody else's phone, so it is only used to look things up in the lists below; anything unknown becomes the first choice.
// Only ever add choices at the END of a list, and parts at the end of PARTS: changing the order would change the pictures people have made.
window.StanPic = (() => {
  const SKIN = [["Porcelain", "#fbe0d0"], ["Fair", "#f3c9ab"], ["Light tan", "#e5b088"], ["Tan", "#cf9264"], ["Olive", "#b98a58"], ["Brown", "#9a6238"], ["Dark brown", "#744425"], ["Deep brown", "#4d2c1b"], ["Marble statue", "#e6e5e1"], ["Yellow", "#ffcf45"]];
  const HAIRC = [["Black", "#1d1b22"], ["Dark brown", "#43291c"], ["Brown", "#7a4a28"], ["Auburn", "#96381f"], ["Ginger", "#dc7327"], ["Blonde", "#edc55f"], ["Grey", "#969da8"], ["White", "#f1f3f6"], ["Pink", "#ec4899"], ["Purple", "#8b5cf6"], ["Blue", "#2f7fe0"], ["Teal", "#0f9c94"], ["Salt and pepper", "#62666f", "repeating-linear-gradient(115deg,#26272d 0 4px,#d3d7dd 4px 7px,#4a4d55 7px 10px,#9298a2 10px 13px)"], ["Dark green", "#1d5a38"]];
  const KIT = [["Red", "#e23d3d"], ["Orange", "#f5871f"], ["Yellow", "#f6c928"], ["Green", "#2fa84f"], ["Teal", "#12a5a5"], ["Sky blue", "#38a8f0"], ["Navy", "#27438f"], ["Purple", "#8650d8"], ["Pink", "#f06aa8"], ["White", "#eef2f7"], ["Grey", "#8290a3"], ["Black", "#262c38"], ["Dark green", "#17623b"]];
  const LENS = [["Orange", "#ff9a3c"], ["Green", "#34c46a"], ["Blue", "#2f9bf5"], ["Pink", "#f55fa6"], ["Gold", "#f3c62f"], ["Purple", "#9a63f0"], ["Red", "#ee4444"], ["Dark", "#39414f"]];
  const BACK = [["Sky", "#a9dcfb"], ["Night", "#173a63"], ["Snow", "#e3edf6"], ["Sunset", "#ffc39a"], ["Mint", "#aeead0"], ["Lilac", "#d3c6fb"], ["Lemon", "#fbeaa0"], ["Rose", "#fbc3d4"], ["Space", "#2a1c5a", "radial-gradient(circle at 32% 34%,#fff 0 5%,transparent 6%),radial-gradient(circle at 68% 60%,#ffd24a 0 12%,transparent 13%),#2a1c5a"], ["Rainbow", "#bfe6fb", "linear-gradient(#ef4444 20%,#f59e0b 20% 40%,#facc15 40% 60%,#22c55e 60% 80%,#3b82f6 80%)"], ["Plain", "#cbd8e6"]];
  const IRIS = [["Black", "#17120f"], ["Brown", "#7a4320"], ["Hazel", "#a07a2c"], ["Green", "#2f8f4e"], ["Blue", "#2f86e0"], ["Grey", "#7d8b9b"], ["Violet", "#8454d6"]];
  const LIPS = [["No lipstick"], ["Red lipstick", "#d6283c"], ["Pink lipstick", "#ee5f9b"], ["Berry lipstick", "#8e2352"], ["Coral lipstick", "#f2705c"]];
  const names = (...a) => a.map((n) => [n]);
  // key, the tab it is on, its label there, its choices ([name, colour, and how the button looks if it isn't just that colour])
  const PARTS = [
    ["skin", "Skin", "Skin tone", SKIN],
    ["face", "Face", "Face", names("Smile", "Big grin", "Tongue out", "Freckles", "Moustache", "Beard", "Stubble", "Cool", "Clown nose", "Cat face paint", "Tiger face paint", "Curly beard")],
    ["hair", "Hair", "Style", names("Short", "None", "Long", "Curly", "Plaits", "Bob", "Afro", "Ponytail", "Headscarf", "Short curls", "Bun", "Wavy")],
    ["hairC", "Hair", "Colour", HAIRC],
    ["hat", "Hat", "Style", names("Helmet", "Striped helmet", "Bobble hat", "Headband", "None", "Bear hat", "Roman helmet", "Unicorn hat", "Viking helmet", "Yeti hat", "Fondue pot", "Traffic cone", "Shark hat", "Frog hat", "Cheese hat", "Dinosaur hat", "Wizard hat", "Pirate hat", "Crown", "Laurel wreath", "Vented helmet", "Helmet, visor up", "Helmet, visor down", "Race helmet", "Two-tone helmet", "Beanie", "Striped bobble hat", "Snowflake bobble hat", "Ear-flap hat", "Fur-trimmed hat")],
    ["hatC", "Hat", "Colour", KIT],
    ["eyes", "Eyes", "Eyes and glasses", names("Goggles on", "Goggles up", "Sunglasses", "Just eyes", "Glasses", "Star glasses", "Heart glasses")],
    ["lens", "Eyes", "Lens colour", LENS],
    ["coat", "Jacket", "Colour", KIT],
    ["back", "Back", "Background", BACK],
    ["arms", "", "", names("None")],      // these two were shields, removed at Marcus's request: they only keep their places in the code
    ["armsC", "", "", names("None")],
    ["wear", "Jacket", "Style", names("Ski jacket", "Roman armour", "Banana suit", "Penguin suit", "Festive jumper", "Superhero", "Space suit", "Emperor's cloak", "T-shirt", "Two-tone jacket", "Striped jacket", "Puffer jacket", "Retro jacket", "Hooded jacket", "Race suit", "Fur-collar jacket", "High-collar jacket", "High collar in a second colour", "High puffer collar", "High collar, open", "High fleece collar", "Zipped up to the nose")],      // with armour, the jacket colour is the cloak's; the banana and penguin have their own colours
    // Go with any face, for anyone
    ["lash", "Eyes", "Eyelashes", names("No eyelashes", "Eyelashes")],
    ["lips", "Face", "Lipstick", LIPS],
    ["ear", "Face", "Earrings", names("No earrings", "Gold studs", "Gold hoops", "Pearls")],
    ["beard", "Beard", "Style", names("None", "Stubble", "Moustache", "Curled moustache", "Goatee", "Beard", "Curly beard", "Long beard", "Sideburns")],
    ["beardC", "Beard", "Colour", HAIRC],
    ["iris", "Eyes", "Eye colour", IRIS]
  ];
  // The order on screen: the plainest first, then everyday, then silly. Numbers are places in the lists above, so moving things here changes nobody's picture. A new choice has to be added here too.
  const SHOW = {
    skin: [9, 0, 1, 2, 3, 4, 5, 6, 7, 8], hairC: [0, 1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11, 13], beardC: [0, 1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11, 13], face: [0, 1, 7, 3, 2, 8, 9, 10], hair: [1, 0, 9, 5, 2, 11, 7, 10, 4, 3, 6, 8],
    hat: [4, 25, 2, 26, 27, 28, 29, 3, 0, 1, 24, 20, 23, 21, 22, 5, 13, 12, 15, 7, 9, 6, 19, 18, 8, 16, 17, 11, 10, 14], eyes: [3, 4, 2, 0, 1, 5, 6],
    wear: [8, 0, 9, 10, 11, 13, 15, 12, 14, 16, 17, 18, 19, 20, 21, 4, 1, 7, 5, 6, 3, 2], hatC: [0, 1, 2, 3, 12, 4, 5, 6, 7, 8, 9, 10, 11], coat: [9, 10, 11, 0, 1, 2, 3, 12, 4, 5, 6, 7, 8], back: [10, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  };
  // The long sections have groups. Each starts with the plainest choice.
  const GROUPS = { hat: [["Hats", [4, 25, 2, 26, 27, 28, 29, 3]], ["Helmets", [4, 0, 1, 24, 20, 23, 21, 22]], ["Silly", [4, 5, 13, 12, 15, 7, 9, 6, 19, 18, 8, 16, 17, 11, 10, 14]]],
    wear: [["Jackets", [8, 0, 9, 10, 11, 13, 15, 12, 14]], ["High collars", [8, 16, 17, 18, 19, 20, 21]], ["Outfits", [8, 4, 1, 7, 5, 6, 3, 2]]] };
  const visored = (o) => o.hat === 21 || o.hat === 22;      // a helmet with a visor: no goggles with it, but glasses go under it. The visor has the lens colour
  const WAS = { 4: 2, 5: 5, 6: 1, 11: 6 };      // faces that had a beard, before beards got their own section: still drawn as they were, but no longer offered. -> the beard that is most like it
  const order = (k, list) => [...new Set([...(SHOW[k] || []), ...list.keys()])].filter((i) => !(k === "face" && WAS[i]));
  const TABS = ["Skin", "Face", "Hair", "Beard", "Eyes", "Hat", "Jacket", "Back"];
  const read = (code) => { const s = /^1[0-9a-z]{1,30}$/.test(code || "") ? code : "1", o = {}; PARTS.forEach(([k, , , list], i) => { const n = parseInt(s[i + 1], 36); o[k] = n < list.length ? n : 0; }); return o; };
  const write = (o) => "1" + PARTS.map(([k]) => o[k].toString(36)).join("");
  // Rows that would change nothing you can see are left out of the box: no hat, no hat colour
  const TAB_KEY = { Hat: "hat", Jacket: "wear" };      // the part that a section's groups are for
  const groupOf = (tab, o) => { const k = TAB_KEY[tab]; return k ? Math.max(0, GROUPS[k].findIndex((g) => g[1].includes(o[k]))) : 0; };
  const OF_USE = { hairC: (o) => o.hair !== 1, beardC: (o) => o.beard > 1, hatC: (o) => o.hat !== 4, lens: (o) => o.eyes !== 3 || visored(o), iris: (o) => [1, 3, 4].includes(o.eyes) && o.skin !== 8, lash: (o) => o.eyes !== 0, coat: (o) => o.wear !== 2 && o.wear !== 3 };
  // A new picture starts with the first choice of everything: no hat, goggles or jacket (Marcus's decision)
  const START = write(Object.fromEntries(PARTS.map(([k, , , list]) => [k, order(k, list)[0]])));
  // An older picture, ready to be changed: its beard moves from the face to the beard section
  const modern = (code) => { const o = read(code), b = WAS[o.face]; if (b && !o.beard) { o.beard = b; o.beardC = o.hairC; } if (b) o.face = 0; o.arms = o.armsC = 0; return write(o); };
  const rnd = (n) => Math.floor(Math.random() * n);
  // Any skier at all. `skin` keeps the skin tone somebody has chosen.
  const surprise = (skin) => { const o = {}; PARTS.forEach(([k, , , list]) => { const a = order(k, list); o[k] = k === "skin" ? rnd(8) : a[rnd(a.length)]; }); if (rnd(3)) o.beard = 0; if (rnd(4)) o.beardC = o.hairC; if (o.hatC === o.back) o.back = (o.back + 3) % BACK.length; if (o.wear && o.wear < 9 && rnd(3)) o.wear = 0; for (const k of ["lash", "lips", "ear"]) if (rnd(3)) o[k] = 0; if (skin !== undefined) o.skin = skin; return write(o); };

  // Lighter (f > 0) or darker (f < 0) version of a colour
  const tone = (hex, f) => "#" + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, "0"); }).join("");
  const p = (d, fill, more = "") => `<path d="${d}" fill="${fill}"${more}/>`, line = (d, col, w = 2) => p(d, "none", ` stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`);
  const c = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

  let mixes = 0;
  function draw(code) {
    const o = read(code); if (visored(o) && o.eyes < 2) o.eyes = 3;
    const skin = SKIN[o.skin][1], shade = tone(skin, -.16), hair = HAIRC[o.hairC][1], kit = KIT[o.hatC][1], lens = LENS[o.lens][1], coat = KIT[o.coat][1], back = BACK[o.back][1];
    const dark = o.skin === 6 || o.skin === 7, ink = o.skin === 8 ? "#8f8e8a" : dark ? "#1b100b" : "#3a221a", hat = names("helmet", "stripe", "bobble", "band", "none", "bear", "roman", "unicorn", "viking", "yeti", "fondue", "cone", "shark", "frog", "cheese", "dino", "wizard", "pirate", "crown", "laurel", "vent", "visorup", "visor", "race", "two", "beanie", "bobble2", "bobble3", "flaps", "fur")[o.hat][0], style = ["short", "none", "long", "curly", "plaits", "bob", "afro", "pony", "scarf", "curls", "bun", "wavy"][o.hair], bare = hat === "none" || hat === "band" || hat === "laurel", stone = o.skin === 8;
    let s = `<rect width="100" height="100" fill="${back}"/>` + p("M-2 78 18 56 32 70 56 44 80 68 90 58 102 72V102H-2Z", tone(back, o.back === 1 || o.back === 8 ? .16 : .45));
    if (o.back === 10) s = `<rect width="100" height="100" fill="${back}"/>`;
    if (o.back === 8) s = `<rect width="100" height="100" fill="${back}"/>` + [[16, 34], [24, 16], [10, 54], [80, 14], [90, 42], [70, 8], [20, 66], [88, 62]].map(([x, y], i) => c(x, y, i % 3 ? 1 : 1.6, "#fff")).join("") + c(84, 29, 6, "#f5a94a") + line("M74 32Q84 32 94 25", "#ffe0a3", 2);
    if (o.back === 9) s = `<rect width="100" height="100" fill="${back}"/>` + ["#ef4444", "#f59e0b", "#facc15", "#22c55e", "#3b82f6", "#8b5cf6"].map((col, i) => `<circle cx="50" cy="62" r="${51 - i * 5}" fill="none" stroke="${col}" stroke-width="5.4"/>`).join("") + p("M-2 78 18 66 32 74 56 60 80 74 90 68 102 76V102H-2Z", "#fff");
    // Hair behind the head
    if (style === "long") s += p("M26 44C24 66 22 78 25 86 34 90 66 90 75 86 78 78 76 66 74 44Z", hair);
    if (style === "wavy") s += p("M27 42C20 48 25 54 21 60 17 66 24 70 20 77 19 84 27 90 34 87 45 92 55 92 66 87 73 90 81 84 80 77 76 70 83 66 79 60 75 54 80 48 73 42Z", hair) + line("M27 56Q23 63 27 69 23 76 28 83M73 56Q77 63 73 69 77 76 72 83", tone(hair, o.hairC === 0 ? .25 : -.16), 1.8);
    if (style === "bun" && bare) s += c(50, 11, 9.5, hair) + line("M44 10Q50 5 56 10M45 14Q50 10 55 14", tone(hair, o.hairC === 0 ? .28 : -.2), 1.5);
    if (style === "bob") s += p("M25 44C22 58 23 67 27 72H73C77 67 78 58 75 44Z", hair);
    if (style === "curly") s += [[27, 50], [25, 59], [28, 68], [73, 50], [75, 59], [72, 68]].map(([x, y]) => c(x, y, 7.5, hair)).join("");
    if (style === "afro") s += bare ? c(50, 38, 31, hair) : c(28, 56, 12, hair) + c(72, 56, 12, hair);
    if (style === "pony") s += p("M70 52C84 54 86 70 80 84 76 78 70 76 68 66Z", hair);
    // Jacket and neck
    const high = { other: o.coat === 9 ? "#38a8f0" : "#ffffff", deep: tone(coat, o.coat === 11 ? .22 : -.2), seam: tone(coat, o.coat === 11 ? .35 : -.35) };
    const stand = "M25 65C31 71 40 74.5 50 74.5S69 71 75 65L77 84C66 94 34 94 23 84Z";
    const collar = () => {
      const w = o.wear, { other, deep, seam } = high, zip = line("M50 76V102", seam, 2) + `<rect x="48.5" y="78" width="3" height="6" rx="1.5" fill="${o.coat === 10 ? "#fff" : "#c3cad4"}"/>`;
      if (w === 16) return p(stand, coat) + line("M25.5 67.5C32 73.5 41 77 50 77S68 73.5 74.5 67.5", deep, 2.2) + line("M24 84C34 93.5 66 93.5 76 84", seam, 1.8) + zip;
      if (w === 17) return p(stand, other) + line("M23.5 84C34 93.5 66 93.5 76.5 84", tone(other, -.2), 1.8) + line("M26 73C33 79 41 81.5 50 81.5S67 79 74 73", coat, 3) + zip;
      if (w === 18) return p("M24 65C22 69 22 72 24 74 21 77 21 81 23 84 34 95 66 95 77 84 79 81 79 77 76 74 78 72 78 69 76 65 69 71.5 60 74.5 50 74.5S31 71.5 24 65Z", coat) + line("M24 74C33 82.5 67 82.5 76 74M23 84C34 94 66 94 77 84", seam, 1.8) + line("M28 72Q33 75.5 38 76.5M72 72Q67 75.5 62 76.5M28 82Q33 85.5 39 86.5M72 82Q67 85.5 61 86.5", tone(coat, o.coat === 9 ? 1 : .35), 1.6) + zip;
      if (w === 19) return p("M41 77 50 98 59 77 56 83H44Z", tone(coat, -.5)) + p("M24 62C30 68 37 73 41 77L50 100 44 102C35 97 25 91 20 83Z", coat) + p("M76 62C70 68 63 73 59 77L50 100 56 102C65 97 75 91 80 83Z", coat) + line("M24.5 63C31 69 38 74 41.5 77.5L50 99M75.5 63C69 69 62 74 58.5 77.5L50 99", other, 2.6);
      if (w === 20) return p(stand, coat) + [[27, 66], [32, 70], [38, 73], [44, 74.8], [50, 75.5], [56, 74.8], [62, 73], [68, 70], [73, 66]].map(([x, y]) => c(x, y, 3.8, "#efe3cd")).join("") + line("M31 69 32.5 71M43 74 44 76M56 76 57 74M67.5 71 69 69", "#cdbb99", 1.3) + line("M24 84C34 93.5 66 93.5 76 84", seam, 1.8) + line("M50 80V102", seam, 2);
      return p("M26 58C33 62 41 61 50 60.5S67 62 74 58L77 84 72 102H28L23 84Z", coat) + line("M26.5 61C33 65 41 64 50 63.5S67 65 73.5 61", deep, 2.2) + line("M24 84C34 93.5 66 93.5 76 84", deep, 1.8) + [43.5, 47.8, 52.2, 56.5].map((x) => c(x, 70, .9, seam)).join("") + line("M50 74V102", seam, 2);
    };
    if (o.wear === 1) {
      const fold = tone(coat, o.coat === 11 ? .25 : -.25);
      s += p("M6 102C7 84 24 77 50 77S93 84 94 102Z", "#aeb8c6") + line("M29 87Q50 95 71 87M27 94Q50 102 73 94", "#6b7789", 1.8) + line("M50 88V102", "#6b7789", 1.6) + [[42, 92.5], [58, 92.5]].map(([x, y]) => c(x, y, 1.5, "#e3b04a")).join("");
      s += p("M42 66H58V80C54 85 46 85 42 80Z", shade) + p("M34 78C40 83 60 83 66 78L74 81C70 93 34 95 25 81Z", coat) + line("M31 82Q46 91 67 82", fold, 1.6) + p("M5 102C6 86 16 80 30 78 35 84 32 94 30 102Z", coat) + p("M95 102C94 86 84 80 70 78 65 84 68 94 70 102Z", coat) + line("M15 88Q18 95 16 102M24 84Q27 93 24 102M85 88Q82 95 84 102M76 84Q73 93 76 102", fold, 1.6) + c(31, 84, 4, "#c08a2b") + c(31, 84, 2.4, "#f3cf74");
    } else if (o.wear === 7) {
      const fold = tone(coat, o.coat === 11 ? .25 : o.coat === 9 ? -.16 : -.25);
      s += p("M6 102C7 84 24 77 50 77S93 84 94 102Z", "#f4efe2") + p("M42 66H58V80C54 85 46 85 42 80Z", shade) + line("M38 79Q50 90 62 79", "#d8cfb8", 1.8) + p("M4 102C5 87 15 80 31 78 45 88 66 90 76 79 88 83 95 90 96 102Z", coat);
      s += line("M31 79C46 89 66 91 76 80", "#f3c94f", 2.2) + line("M29 86C45 96 70 97 86 86M25 92C38 101 60 103 78 99M17 87Q16 95 18 102", fold, 1.8) + c(29, 82.5, 5.4, "#a87420") + c(29, 82.5, 4, "#f3c94f") + c(29, 82.5, 1.8, "#c8342f");
    } else if (o.wear === 8) {
      const seam = tone(coat, o.coat === 11 ? .25 : -.16);
      s += p("M6 102C7 84 24 77 50 77S93 84 94 102Z", coat) + p("M42 66H58V77C61 78 63 78.5 64 79 61 90 39 90 36 79 37 78.5 39 78 42 77Z", shade) + line("M35.5 79C38.5 92 61.5 92 64.5 79", seam, 2.6) + line("M24 90Q27 95 26 102M76 90Q73 95 74 102", seam, 1.8);
    } else if (o.wear === 2) {
      s += p("M46 1 55 2C57 8 66 14 74 28 81 42 81 62 72 80H28C19 62 19 42 26 28 34 14 44 9 46 1Z", "#ffd93b") + p("M46 1 55 2 56 7H45Z", "#6b4a1f") + line("M33 25C26 40 25 58 31 74M67 25C74 40 75 58 69 74", "#d9a916", 1.8);
      s += p("M6 102C7 84 24 77 50 77S93 84 94 102Z", "#ffd93b") + p("M42 66H58V80C54 85 46 85 42 80Z", shade) + p("M34 78C40 86 60 86 66 78L70 82C62 92 38 92 30 82Z", "#fff3b0") + line("M30 88Q26 95 27 102M70 88Q74 95 73 102M50 91V102", "#d9a916", 1.8);
    } else if (o.wear === 3) {
      s += p("M6 102C7 84 24 77 50 77S93 84 94 102Z", "#262c38") + p("M42 66H58V80C54 85 46 85 42 80Z", shade) + p("M30 102C30 90 36 81 50 81S70 90 70 102Z", "#fff") + p("M50 81 37 77V87ZM50 81 63 77V87Z", "#f5871f") + c(50, 82, 2.6, "#d96a0c") + c(50, 94, 1.6, "#262c38");
    } else if (o.wear >= 16) {
      // Jackets with a high collar: here the body and the inside of the collar, behind the head. The front of the collar comes after the head (`collar`)
      s += p("M25 66C32 57 68 57 75 66L74 84H26Z", o.wear === 17 || o.wear === 19 ? tone(high.other, -.16) : o.wear === 20 ? "#dccdae" : high.seam) + p("M6 102C7 84 24 77 50 77S93 84 94 102Z", coat);
      if (o.wear === 17) s += p("M5 102C6 89 14 82 27 79 24 87 22 95 22 103ZM95 102C94 89 86 82 73 79 76 87 78 95 78 103Z", high.other);
      if (o.wear === 18) s += line("M12 89Q22 93 30 93M88 89Q78 93 70 93M10 97Q24 101 34 100M90 97Q76 101 66 100", high.seam, 1.8);
      s += p("M42 66H58V80C54 85 46 85 42 80Z", shade);
    } else if (o.wear >= 9) {
      // The ski jackets: what is on the body, then the neck, then the collar and zip
      const w = o.wear, other = o.coat === 9 ? "#38a8f0" : "#fff", deepc = tone(coat, o.coat === 11 ? .22 : -.2), seam = tone(coat, o.coat === 11 ? .35 : -.35);
      if (w === 13) s += p("M22 84C19 68 34 61 50 61S81 68 78 84C70 92 30 92 22 84Z", coat) + p("M29 82C27 71 38 66 50 66S73 71 71 82C64 88 36 88 29 82Z", seam);
      s += p("M6 102C7 84 24 77 50 77S93 84 94 102Z", coat);
      if (w === 9) s += p("M9 91C17 80 33 77 50 77S83 80 91 91C78 88 66 91 50 99 34 91 22 88 9 91Z", other);
      if (w === 10) s += line("M27.8 82.5 23 103M72.2 82.5 77 103M19 86.5 14 103M81 86.5 86 103", other, 4.5);
      if (w === 11) s += line("M12 88Q32 94 50 92 68 94 88 88M8 95Q30 101 50 98.5 70 101 92 95", seam, 1.8) + line("M20 85Q28 88 36 88M80 85Q72 88 64 88M20 93.5Q28 96 38 96M80 93.5Q72 96 62 96", tone(coat, o.coat === 9 ? 1 : .35), 1.6);
      if (w === 12) s += [["#ffd93b", 85], ["#ff5fa8", 90], ["#27d3c3", 95]].map(([col, y]) => line(`M4 ${y + 4} 14 ${y - 3} 24 ${y + 4} 34 ${y - 3} 44 ${y + 4} 50 ${y} 56 ${y + 4} 66 ${y - 3} 76 ${y + 4} 86 ${y - 3} 96 ${y + 4}`, col, 3)).join("");
      if (w === 14) s += p("M30 78C22 80 14 84 10 92L22 103H31L24 90ZM70 78C78 80 86 84 90 92L78 103H69L76 90Z", other) + `<rect x="35" y="84" width="30" height="20" rx="3" fill="${o.coat === 9 ? "#ffd93b" : "#fff"}"/>` + `<text x="50" y="98" text-anchor="middle" font-size="12" font-weight="800" fill="#262c38">7</text>`;
      s += p("M42 66H58V80C54 85 46 85 42 80Z", shade);
      if (w === 11) s += p("M33 76C38 81 62 81 67 76L69 82C64 90 36 90 31 82Z", coat, ` stroke="${seam}" stroke-width="1.5"`) + line("M50 85V102", seam, 2);
      else if (w === 14) s += p("M37 77C42 82 58 82 63 77L65 81C59 87 41 87 35 81Z", deepc);
      else if (w === 15) s += line("M50 91V102", seam, 2) + [[31, 79.5], [35, 84], [41, 87.5], [47, 89.5], [53, 89.5], [59, 87.5], [65, 84], [69, 79.5]].map(([x, y]) => c(x, y, 5, "#efe3cd")).join("") + line("M32 81 34 79M38 87 40 84.5M46 90 47.5 87M54 90 53 87M62 87 60.5 84.5M68 81 66 79", "#cdbb99", 1.4);
      else s += p("M35 78C40 87 60 87 65 78L70 84C62 95 38 95 30 84Z", w === 9 ? coat : deepc) + line("M50 91V102", seam, 2);
      if (w === 13) s += line("M42 88V96M58 88V96", other, 1.8) + c(42, 97, 1.6, other) + c(58, 97, 1.6, other);
    } else s += p("M6 102C7 84 24 77 50 77S93 84 94 102Z", coat) + p("M42 66H58V80C54 85 46 85 42 80Z", shade) + p("M35 78C40 87 60 87 65 78L70 84C62 95 38 95 30 84Z", tone(coat, o.coat === 11 ? .22 : -.2)) + line("M50 91V102", tone(coat, o.coat === 11 ? .35 : -.35), 2);
    if (o.wear === 5) s += p("M50 86 61 86 66 91 50 102 34 91 39 86Z", "#ffd24a", ' stroke="#8a5a00" stroke-width="1.2" stroke-linejoin="round"') + p("M52 87.5 45 94.5H49.5L47 100.5 55.5 92.5H51Z", "#e23d3d") + p("M4 102C5 88 14 81 29 78 25 86 20 94 19 102ZM96 102C95 88 86 81 71 78 75 86 80 94 81 102Z", o.coat === 0 ? "#27438f" : "#e23d3d");
    if (o.wear === 6) s += p("M6 102C7 84 24 77 50 77S93 84 94 102Z", "#eef2f7") + `<rect x="29" y="74" width="42" height="9" rx="4.5" fill="#b9c4d2"/>` + p("M42 66H58V77H42Z", shade) + `<rect x="38" y="88" width="24" height="12" rx="3" fill="#8290a3"/>` + c(44, 93, 2.2, "#e23d3d") + c(50, 93, 2.2, "#ffd24a") + c(56, 93, 2.2, "#34c46a") + line("M17 86Q21 94 20 102M83 86Q79 94 80 102", coat, 3.5);
    if (o.wear === 4) s += line("M12 93 17 89 22 93 27 89 32 93 37 90M63 90 68 93 73 89 78 93 83 89 88 93", o.coat === 9 ? "#e23d3d" : "#fff", 2) + p("M50 85.5 57 97H43Z", o.coat === 3 ? "#1c6b33" : "#2fa84f", ' stroke="#fff" stroke-width="1"') + c(50, 86, 2, "#ffd24a") + c(48, 94, 1.2, "#ffd24a") + c(52, 92, 1.2, "#e23d3d");
    // Head
    if (style === "scarf") s += p("M24 48C24 72 32 86 50 88 68 86 76 72 76 48 76 26 24 26 24 48Z", hair);
    else s += c(29, 53, 5, shade) + c(71, 53, 5, shade) + (o.ear ? [28, 72].map((x) => (o.ear === 1 ? c(x, 57.5, 2, "#f3c22f") : o.ear === 2 ? `<circle cx="${x}" cy="62" r="4.5" fill="none" stroke="#f3c22f" stroke-width="2"/>` : c(x, 57, 1.2, "#f3c22f") + c(x, 60.5, 2.8, "#fdfbf5") + c(x - .8, 59.8, .8, "#fff"))).join("") : "");
    s += p("M30 46C30 64 38 75 50 75S70 64 70 46C70 24 30 24 30 46Z", skin);
    if (o.wear >= 16 && o.wear < 21) s += collar();      // before the face, so a beard hangs over it
    // Face
    const curl = tone(hair, o.hairC === 0 ? .28 : -.22), f = o.face, lip = stone ? "#97958f" : dark ? "#f3a79b" : "#8f2f2a";
    if (f === 5) s += p("M30 50C31 68 38 78 50 78S69 68 70 50C67 60 62 60 57 59H43C38 60 33 60 30 50Z", hair);
    // Beards: under the mouth here, moustaches over it further down
    const b = o.beard, fur = HAIRC[o.beardC][1], furl = tone(fur, o.beardC === 0 ? .28 : -.22);
    if (b === 1) s += p("M31.5 56C34 68 40 74 50 74S66 68 68.5 56C64 62 60 61 56 60H44C40 61 36 62 31.5 56Z", tone(skin, -.3));
    if (b === 4) s += p("M41 62C40 72 43 81 50 82 57 81 60 72 59 62Z", fur);
    if (b === 5) s += p("M30 50C31 68 38 79 50 79S69 68 70 50C67 60 62 60 57 59H43C38 60 33 60 30 50Z", fur);
    if (b === 6) s += p("M30 49C30 68 37 81 50 82S70 68 70 49C67 58 62 59 57 58H43C38 59 33 58 30 49Z", fur) + [[31, 57, 4], [32.5, 64, 4.6], [36, 71, 5], [41.5, 77, 5], [50, 79.5, 5.4], [58.5, 77, 5], [64, 71, 5], [67.5, 64, 4.6], [69, 57, 4]].map(([x, y, z]) => c(x, y, z, fur)).join("") + line("M34 62Q37 60 38 64M37 70Q40.5 67.5 42 71.5M44 79Q47 75.5 50 79 53 75.5 56 79M66 62Q63 60 62 64M63 70Q59.5 67.5 58 71.5", furl, 1.5);
    if (b === 7) s += p("M30 49C29 66 31 80 37 88 41 94 46 97 50 100 54 97 59 94 63 88 69 80 71 66 70 49C67 59 62 60 57 59H43C38 60 33 59 30 49Z", fur) + line("M37 70Q38 81 43 89M44.5 77Q45 87 48 93M63 70Q62 81 57 89M55.5 77Q55 87 52 93", furl, 1.5);
    if (b === 8) s += p("M30 47C30 58 33 67 40 72 41 68 38 63 37 57 36 52 33 50 30 47ZM70 47C70 58 67 67 60 72 59 68 62 63 63 57 64 52 67 50 70 47Z", fur);
    if (f === 11) s += p("M30 49C30 68 37 81 50 82S70 68 70 49C67 58 62 59 57 58H43C38 59 33 58 30 49Z", hair) + [[31, 57, 4], [32.5, 64, 4.6], [36, 71, 5], [41.5, 77, 5], [50, 79.5, 5.4], [58.5, 77, 5], [64, 71, 5], [67.5, 64, 4.6], [69, 57, 4]].map(([x, y, z]) => c(x, y, z, hair)).join("")
      + line("M34 62Q37 60 38 64M37 70Q40.5 67.5 42 71.5M44 77Q47 73.5 50 77 53 73.5 56 77M66 62Q63 60 62 64M63 70Q59.5 67.5 58 71.5", curl, 1.5) + p("M50 60.5C45 58 41 60 39 64 43 66 47 65.5 50 63.5 53 65.5 57 66 61 64 59 60 55 58 50 60.5Z", hair) + line("M45.5 67.5Q50 70.5 54.5 67.5", lip, 2.2);
    if (f === 6) s += p("M31.5 56C34 68 40 74 50 74S66 68 68.5 56C64 62 60 61 56 60H44C40 61 36 62 31.5 56Z", tone(skin, -.3));
    if (f === 3) s += [[37, 58], [41, 60.5], [36.5, 62], [63, 58], [59, 60.5], [63.5, 62]].map(([x, y]) => c(x, y, 1.1, tone(skin, -.38))).join("");
    if (f === 1 || f === 2) s += p("M41 62H59C58 70 54 71 50 71S42 70 41 62Z", "#7c2020") + p("M42.5 62H57.5L57 65H43Z", "#fff");
    if (f === 2) s += p("M46.5 67H54.5V72C54.5 77 46.5 77 46.5 72Z", "#f27a8c");
    if (f === 0 || (f >= 8 && f < 11) || f === 3 || f === 5 || f === 6) s += line("M42 64Q50 71 58 64", lip, 2.6);
    if (f === 4) s += line("M45 68.5Q50 71 55 68.5", lip, 2.2) + p("M50 61C45 58 41 61 38 65 43 67 48 66 50 63.5 52 66 57 67 62 65 59 61 55 58 50 61Z", hair);
    if (f === 7) s += line("M44 66Q53 69 58 63", lip, 2.6);
    if (o.eyes !== 0) s += line("M37 45Q41 42.5 45 45", ink, 2) + line("M55 45Q59 42.5 63 45", ink, 2) + (stone ? [41.5, 58.5].map((x) => p(`M${x - 4} 51.5Q${x} 47.5 ${x + 4} 51.5 ${x} 54.5 ${x - 4} 51.5Z`, "#f6f5f2", ' stroke="#97958f" stroke-width="1.2"') + c(x, 51, 1.1, "#b5b3ad")).join("") : (o.iris ? [41.5, 58.5].map((x) => c(x, 51, 3.4, "#fff") + c(x, 51, 2.9, IRIS[o.iris][1]) + c(x, 51, 1.3, "#17120f")).join("") : c(41.5, 51, 2.7, "#17120f") + c(58.5, 51, 2.7, "#17120f")) + c(42.4, 50.1, .9, "#fff") + c(59.4, 50.1, .9, "#fff"));
    s += line("M50 54Q52.5 58 49 58.5", tone(skin, -.26), 1.8);
    if (b === 2 || b >= 4 && b <= 7) s += p("M50 59.5C46.5 57 42 58 38.5 62 42 64 47 64 50 62.2 53 64 58 64 61.5 62 58 58 53.5 57 50 59.5Z", fur, b === 2 ? "" : ` stroke="${furl}" stroke-width=".6"`);
    if (b === 3) s += p("M50 59.5C46 57 41 61 37 61.5 34.5 61.5 34 58.5 36 57.5 31.5 56.5 30.5 63 35 64.5 41 66 47 64.5 50 62.3 53 64.5 59 66 65 64.5 69.5 63 68.5 56.5 64 57.5 66 58.5 65.5 61.5 63 61.5 59 61 54 57 50 59.5Z", fur);
    if (f === 9) s += p("M46.5 56H53.5L50 60.5Z", "#f0609e") + line("M34 58 41 60M33.5 63 41 62.5M66 58 59 60M66.5 63 59 62.5", dark ? "#fff" : "#2b2b33", 1.5);
    if (f === 10) s += p("M31 52C33 62 38 71 44 73 42 66 39 58 31 52ZM69 52C67 62 62 71 56 73 58 66 61 58 69 52Z", "#ff8a1f") + line("M32.5 57 38 58M34.5 63 40 62.5M67.5 57 62 58M65.5 63 60 62.5", "#22180f", 2.2) + p("M46 56H54L50 61Z", "#22180f");
    if (f === 8) s += c(50, 57.5, 5, "#e8262f") + c(48.3, 55.8, 1.4, "#ff9a9a");
    if (o.lips) {
      const col = LIPS[o.lips][1];
      if (f === 1 || f === 2) s += p("M41 62H59C58 70 54 71 50 71S42 70 41 62Z", "none", ` stroke="${col}" stroke-width="2.2" stroke-linejoin="round"`) + (f === 2 ? p("M46.5 67H54.5V72C54.5 77 46.5 77 46.5 72Z", "#f27a8c") : "");
      else if (f === 7) s += line("M44 66Q53 69 58 63", col, 4) + line("M45 66Q53 68.5 57 64", tone(col, -.35), 1);
      else s += p("M41 63.5C44 63 47 62.5 50 64.3 53 62.5 56 63 59 63.5 56.5 70 53 71.5 50 71.5S43.5 70 41 63.5Z", col) + line("M42.5 64.3Q50 69 57.5 64.3", tone(col, -.35), 1.1);
    }
    if (o.lash && o.eyes !== 0) s += [1, -1].map((m) => { const X = (x) => 50 + m * (x - 50); return line(`M${X(37.9)} 50.8Q${X(39.6)} 47.6 ${X(43.6)} 48.2`, ink, 1.5) + line(`M${X(38)} 50.4 ${X(35.2)} 49.6M${X(39)} 48.9 ${X(36.8)} 47.2`, ink, 1.3); }).join("");
    if (o.wear === 21) s += collar();      // this one goes over the mouth and any beard
    // Hair in front
    if (style === "curls") {
      if (bare) s += p("M29 46C26 26 38 17 50 17S74 26 71 46C68 37 61 34 50 34S32 37 29 46Z", hair) + [[29, 44, 4.5], [27.5, 36, 5.2], [30, 28, 6], [36, 21, 6.2], [44, 17, 6.4], [53, 16.5, 6.4], [62, 20, 6.2], [69, 27, 6], [72.5, 35.5, 5.2], [71, 44, 4.5], [37, 33, 4.6], [45, 32, 4.8], [54, 32.5, 4.6], [62, 33.5, 4.6]].map(([x, y, z]) => c(x, y, z, hair)).join("")
        + line("M28 35Q31 32 33 36M34 25Q38 21 40 26M45 20Q49 16 51 21M57 22Q61 18 63 23M66 32Q69 28 71 33M36 34Q39 31 41 35M47 34Q50 30 52 34M58 35Q61 31 63 35M42 28Q45 24 48 28M53 28Q56 24 59 28", curl, 1.5);
      else s += [[29.5, 43], [28.5, 50], [70.5, 43], [71.5, 50]].map(([x, y]) => c(x, y, 4, hair)).join("");
    }
    if (style !== "none" && style !== "scarf" && style !== "curls") {
      if (bare && style !== "afro") s += p({ curly: "M28 47C22 20 40 15 50 16 62 14 78 21 72 47 69 40 66 37 61 38 56 33 50 39 44 35 39 39 34 36 28 47Z", short: "M28.5 46C25 22 42 16 54 18 68 18 75 30 71.5 46 69 38 66 35 60 34 50 36 42 35 37 32 33 36 31 39 28.5 46Z" }[style] || "M28 50C23 24 38 16 50 16S77 24 72 50C70 40 66 35 56 31.5 48 37 36 37 28 50Z", hair);
      if (bare && style === "afro") s += p("M29 46C29 30 40 27 50 27S71 30 71 46C67 37 60 35 50 35S33 37 29 46Z", hair);
      if (!bare && (style === "long" || style === "bob" || style === "pony" || style === "wavy" || style === "bun")) s += p("M29 40C28 52 29 58 31 62 33 54 33 48 36 40Z", hair) + p("M71 40C72 52 71 58 69 62 67 54 67 48 64 40Z", hair);
      if (!bare && (style === "short" || style === "curly")) s += p("M29 40V54L33 50 34 40Z", hair) + p("M71 40V54L67 50 66 40Z", hair);
      if (style === "plaits") s += [28, 72].map((x) => c(x, 62, 5.5, hair) + c(x, 70, 5, hair) + c(x, 77.5, 4.5, hair) + `<rect x="${x - 3.5}" y="80" width="7" height="3" rx="1.5" fill="${kit}"/>` + p(`M${x - 3} 83H${x + 3}L${x + 1.5} 90H${x - 1.5}Z`, hair)).join("") + (bare ? "" : p("M29 40V60L33 52 34 40Z", hair) + p("M71 40V60L67 52 66 40Z", hair));
    }
    if (style === "scarf" && bare) s += p("M27 48C26 24 38 18 50 18S74 24 73 48C70 36 62 32 50 32S30 36 27 48Z", hair);
    // Hat
    const light0 = tone(kit, o.hatC === 9 ? -.3 : .6), deep = tone(kit, o.hatC === 11 ? .25 : -.22), shell = "M24 44C22 18 38 10 50 10S78 18 76 44C68 38 60 36 50 36S32 38 24 44Z";
    if (hat === "helmet" || hat === "stripe") {
      s += p("M24 42C23 52 24 58 28 62 32 58 32 50 32 40Z", deep) + p("M76 42C77 52 76 58 72 62 68 58 68 50 68 40Z", deep) + p(shell, kit);
      s += hat === "stripe" ? p("M43 10.5C48 9.6 52 9.6 57 10.5L58 36.6C53 35.8 47 35.8 42 36.6Z", o.hatC === 9 ? "#e23d3d" : "#fff") : [38, 50, 62].map((x) => `<rect x="${x - 2}" y="${x === 50 ? 16 : 19}" width="4" height="9" rx="2" fill="${deep}"/>`).join("");
    }
    const pads = p("M24 42C23 52 24 58 28 62 32 58 32 50 32 40Z", deep) + p("M76 42C77 52 76 58 72 62 68 58 68 50 68 40Z", deep), pale = o.hatC === 9;
    if (hat === "vent") s += pads + p(shell, kit) + line("M33 32 36 19M41.5 30 43 15M50 29V14M58.5 30 57 15M67 32 64 19", tone(kit, o.hatC === 11 ? .45 : -.45), 3.2) + p("M24 44C32 36 41 34.5 50 34.5S68 36 76 44L74 47C67 41 59 39.5 50 39.5S33 41 26 47Z", deep);
    if (hat === "two") s += pads + p(shell, pale ? "#38a8f0" : "#fff") + p("M27 29C32 14 41 10 50 10S68 14 73 29C62 22 38 22 27 29Z", kit) + line("M27 29C38 22 62 22 73 29", deep, 1.8) + c(50, 29, 3, kit);
    if (hat === "race") s += line("M27 56C28 73 38 81 50 81S72 73 73 56", "#39414f", 3.6) + pads + p(shell, kit) + p("M36 13.5 42 11.2 40 36.8 33 38.5ZM64 13.5 58 11.2 60 36.8 67 38.5Z", pale ? "#e23d3d" : "#fff") + `<circle cx="50" cy="24" r="7" fill="${pale ? "#262c38" : "#fff"}"/>` + `<text x="50" y="28" text-anchor="middle" font-size="11" font-weight="800" fill="${pale ? "#fff" : "#262c38"}">1</text>`;
    if (hat === "visor" || hat === "visorup") s += pads + p(shell, kit) + [40, 50, 60].map((x) => `<rect x="${x - 2}" y="${x === 50 ? 13 : 14.5}" width="4" height="6" rx="2" fill="${deep}"/>`).join("");
    if (hat === "beanie") s += p("M26 42C24 20 38 11 50 11S76 20 74 42Z", kit) + line("M38 15C35 21 34 27 34 33M46 12.5C44.5 19 44 26 44 32M54 12.5C55.5 19 56 26 56 32M62 15C65 21 66 27 66 33", deep, 1.6) + `<rect x="23.5" y="32" width="53" height="11" rx="5" fill="${deep}"/>`;
    if (hat === "bobble2" || hat === "bobble3") {
      const other = pale ? "#e23d3d" : "#fff";
      s += c(50, 10, 7.5, other) + p("M26 40C25 20 38 14 50 14S75 20 74 40Z", kit);
      s += hat === "bobble2" ? p("M30.5 23C37 19 63 19 69.5 23L72.2 28.5C62 25 38 25 27.8 28.5Z", other) + `<rect x="23.5" y="33" width="53" height="10" rx="5" fill="${other}"/>`
        : [36, 50, 64].map((x) => [0, 60, 120].map((a) => `<g transform="rotate(${a} ${x} ${x === 50 ? 24 : 26})">${line(`M${x} ${(x === 50 ? 24 : 26) - 4.2}v8.4`, other, 1.5)}</g>`).join("")).join("") + `<rect x="23.5" y="33" width="53" height="10" rx="5" fill="${deep}"/>` + line("M29 38H71", other, 1.6).replace("/>", ' stroke-dasharray=".1 5"/>');
    }
    if (hat === "flaps") s += line("M28 64V78M72 64V78", deep, 2.2) + c(28, 80, 3, kit) + c(72, 80, 3, kit) + p("M24 40C22 52 22 60 28 66 34 62 34 52 33 40ZM76 40C78 52 78 60 72 66 66 62 66 52 67 40Z", kit) + p("M24 43C22 21 38 11 50 11S78 21 76 43C68 37 60 36 50 36S32 37 24 43Z", kit) + line("M28 30 34 25 40 30 46 25 52 30 58 25 64 30 70 25", light0, 2.4) + line("M26 40C34 34.5 42 33.5 50 33.5S66 34.5 74 40", deep, 2.2);
    if (hat === "fur") s += p("M25 38C24 18 38 10 50 10S76 18 75 38Z", kit) + line("M50 11V30M37 14C33 20 32 26 32 31M63 14C67 20 68 26 68 31", deep, 1.6) + [[24, 40], [30, 36], [37, 34], [44, 33], [50, 32.5], [56, 33], [63, 34], [70, 36], [76, 40], [24, 48], [76, 48], [25, 55], [75, 55]].map(([x, y]) => c(x, y, 5.2, "#efe3cd")).join("") + line("M28 37 30 34M38 34 39 31M49 33 50 30M60 34 62 31M71 37 73 35", "#cdbb99", 1.4);
    if (hat === "bobble") s += c(50, 10, 7.5, tone(kit, o.hatC === 9 ? -.12 : .55)) + p("M26 40C25 20 38 14 50 14S75 20 74 40Z", kit) + `<rect x="23.5" y="33" width="53" height="10" rx="5" fill="${deep}"/>` + line("M36 24 41 28 46 24 51 28 56 24 61 28 65 24", tone(kit, o.hatC === 9 ? -.3 : .6), 2.2);
    if (hat === "bear") s += c(31, 17, 8, kit) + c(69, 17, 8, kit) + c(31, 17, 4, deep) + c(69, 17, 4, deep) + p("M24 60C22 20 38 12 50 12S78 20 76 60C72 62 69 60 68.5 54 69 40 62 36 50 36S31 40 31.5 54C31 60 28 62 24 60Z", kit);
    const hood = "M24 60C22 20 38 12 50 12S78 20 76 60C72 62 69 60 68.5 54 69 40 62 36 50 36S31 40 31.5 54C31 60 28 62 24 60Z", light = tone(kit, .55);
    if (hat === "unicorn") {
      s += p("M29 26 27 10 38 18ZM71 26 73 10 62 18Z", kit) + p("M31 22 30 14 36 18ZM69 22 70 14 64 18Z", "#ffa9cf") + p(hood, kit);
      s += [["#ef4444", 36, 24], ["#f59e0b", 41, 19.5], ["#22c55e", 59, 19.5], ["#3b82f6", 64, 24], ["#a855f7", 50, 25]].map(([col, x, y]) => c(x, y, 6, col)).join("") + p("M50 0 56 22H44Z", "#ffd24a") + line("M47.5 10 53 8M46 16 54.5 13.5", "#c98a12", 1.6);
    }
    if (hat === "viking") {
      s += p("M27 34C16 34 11 24 16 11 19 20 23 23 31 23ZM73 34C84 34 89 24 84 11 81 20 77 23 69 23Z", "#f7ecd2", ' stroke="#b89b62" stroke-width="1.5" stroke-linejoin="round"') + p("M25 43C23 22 36 13 50 13S77 22 75 43C68 38 60 37 50 37S32 38 25 43Z", kit);
      s += p("M47 13.2H53V37H47Z", "#c9a24a") + p("M23.5 40C32 34 41 32.5 50 32.5S68 34 76.5 40L75.5 45.5C67 40 59 38.5 50 38.5S33 40 24.5 45.5Z", "#e3c06a") + [31, 40.5, 59.5, 69].map((x) => c(x, x < 35 || x > 65 ? 39 : 36, 1.4, "#8f6b1f")).join("");
    }
    if (hat === "yeti") {
      s += p("M24 62C18 60 21 55 18 52 21 49 18 45 21 42 18 38 22 35 21 31 25 29 24 24 29 23 30 17 35 18 38 12 43 14 47 9 50 12 53 9 57 14 62 12 65 18 70 17 71 23 76 24 75 29 79 31 78 35 82 38 79 42 82 45 79 49 82 52 79 55 82 60 76 62 72 62 69 60 68.5 54 69 40 62 37 50 37S31 40 31.5 54C31 60 28 62 24 62Z", kit);
      s += p("M36 20C41 16 59 16 64 20 67 27 61 31 50 31S33 27 36 20Z", light) + c(44, 23, 2.2, "#17120f") + c(56, 23, 2.2, "#17120f") + line("M44 27.5H56", "#17120f", 1.6) + p("M45.5 27.5H49L47.2 31.5ZM51 27.5H54.5L52.8 31.5Z", "#fff");
    }
    if (hat === "fondue") {
      s += line("M66 14 78 4", "#b07a3c", 2.6) + p("M57 12 63 7 69 13 63 19Z", "#e9b873", ' stroke="#b07a3c" stroke-width="1.4"') + line("M76 24H87", "#4a3524", 5) + p("M23 18H77C78 32 74 39 70 42 60 37 40 37 30 42 26 39 22 32 23 18Z", kit) + `<rect x="21" y="14" width="58" height="7" rx="3.5" fill="${deep}"/>`;
      s += p("M25 17C32 13 68 13 75 17V20C75 24 71 24 71 20 71 22 66 22 66 20V28C66 32 61 32 61 28V22C61 20 56 20 56 22V25C56 28 52 28 52 25V22C50 20 45 20 45 22V31C45 35 39 35 39 31V22C38 20 34 20 34 22 34 25 30 25 30 21 30 20 25 20 25 17Z", "#ffd64a");
    }
    if (hat === "cone") s += p("M45 2H55L69 37H31Z", kit) + p("M41.5 11H58.5L61.7 19H38.3ZM35.5 26H64.5L67.5 33.5H32.5Z", o.hatC === 9 ? "#e23d3d" : "#fff") + `<rect x="21" y="35" width="58" height="8" rx="3" fill="${deep}"/>`;
    if (hat === "shark") s += p("M44 16C45 8 51 3 60 2 57 7 58 12 61 17Z", deep) + p(hood, kit) + c(37, 24, 3, "#fff") + c(63, 24, 3, "#fff") + c(37.5, 24.3, 1.6, "#17120f") + c(62.5, 24.3, 1.6, "#17120f") + p("M31 45 32.5 38 37 41 40 35.5 45 39.5 50 34.5 55 39.5 60 35.5 63 41 67.5 38 69 45C68 38 60 33 50 33S32 38 31 45Z", "#fff");
    if (hat === "frog") s += c(35, 14, 9, kit) + c(65, 14, 9, kit) + p(hood, kit) + [35, 65].map((x) => c(x, 13, 6, "#fff") + c(x, 14, 3, "#17120f")).join("") + line("M36 26Q50 34 64 26", deep, 2.2) + c(46, 21, 1.1, deep) + c(54, 21, 1.1, deep);
    if (hat === "cheese") s += p("M20 28 66 5C74 8 79 16 80 25V28Z", light) + p("M20 28H80V43H20Z", kit) + [[32, 36, 4], [48, 33, 3], [62, 38, 4.5], [74, 32.5, 2.5]].map(([x, y, z]) => c(x, y, z, deep)).join("") + c(60, 17, 3.4, kit) + c(47, 23, 2.2, kit);
    if (hat === "dino") s += p("M27 27 20 20 30 17 29 8 39 12 42 2 50 8 58 2 61 12 71 8 70 17 80 20 73 27Z", o.hatC === 1 ? "#2fa84f" : "#f5871f") + p(hood, kit) + c(39, 24, 3.6, "#fff") + c(61, 24, 3.6, "#fff") + c(39.5, 24.5, 1.9, "#17120f") + c(60.5, 24.5, 1.9, "#17120f") + c(47, 19, 1.2, deep) + c(53, 19, 1.2, deep) + p("M33 41 35.5 36.5 39 40 42.5 35.5 46 39 50 35 54 39 57.5 35.5 61 40 64.5 36.5 67 41C62 36 56 34.5 50 34.5S38 36 33 41Z", "#fff");
    if (hat === "wizard") s += p("M30 38C36 26 40 14 47 4 53 0 62 3 66 9 61 7 58 9 59 13 62 22 66 30 70 38Z", kit) + p("M16 41C24 33 38 31 50 31S76 33 84 41C74 46 62 41 50 41S26 46 16 41Z", deep) + p("M33 32C44 29 56 29 67 32L69 37C56 34 44 34 31 37Z", "#ffd24a") + [[47, 20, 4.2], [56, 25, 2.8], [51, 10, 2.4]].map(([x, y, z]) => p(`M${x} ${y - z}L${x + z * .3} ${y - z * .3} ${x + z} ${y} ${x + z * .3} ${y + z * .3} ${x} ${y + z} ${x - z * .3} ${y + z * .3} ${x - z} ${y} ${x - z * .3} ${y - z * .3}Z`, "#ffe58a")).join("");
    if (hat === "pirate") s += p("M15 36C20 34 22 26 28 18 36 8 64 8 72 18 78 26 80 34 85 36 82 44 66 38 50 38S18 44 15 36Z", kit) + line("M17 37C32 36 40 34.5 50 34.5S68 36 83 37", o.hatC === 2 ? "#27438f" : "#ffd24a", 2) + line("M41 18 59 29M59 18 41 29", o.hatC === 9 ? "#262c38" : "#fff", 2.6) + c(50, 20.5, 5.6, o.hatC === 9 ? "#262c38" : "#fff") + `<rect x="47" y="23.5" width="6" height="5" rx="1.5" fill="${o.hatC === 9 ? "#262c38" : "#fff"}"/>` + c(48, 20.5, 1.4, kit) + c(52, 20.5, 1.4, kit);
    if (hat === "laurel") {      // the leaves are always gold, the berries have the chosen colour
      const leaf = (x, y, a, col) => `<g transform="translate(${x} ${y}) rotate(${a})">` + p("M0 4C-3.6 1-3.4-4 0-8 3.4-4 3.6 1 0 4Z", col, ' stroke="#a87420" stroke-width=".8"') + "</g>";
      s += line("M26.5 44C27 33 36 27 47 26M73.5 44C73 33 64 27 53 26", "#a87420", 1.8);
      for (const [x, y, a] of [[26, 42, 0], [28.5, 35, 28], [34, 29.5, 52], [41, 26.5, 72]]) for (const m of [1, -1]) { const X = m === 1 ? x : 100 - x; s += leaf(X, y, m * (a - 38), "#ffdf74") + leaf(X, y, m * (a + 34), "#f0bb3a"); }
      s += c(50, 25.5, 3, kit) + c(33, 33.5, 1.7, kit) + c(67, 33.5, 1.7, kit);
    }
    if (hat === "crown") s += p("M27 42 22 14 36 26 50 7 64 26 78 14 73 42C60 37 40 37 27 42Z", "#ffcf3f", ' stroke="#c98a12" stroke-width="1.5" stroke-linejoin="round"') + c(22, 13, 3, kit) + c(50, 7, 3.2, kit) + c(78, 13, 3, kit) + c(50, 30, 4, kit) + c(36, 33, 2.6, "#fff") + c(64, 33, 2.6, "#fff");
    if (hat === "roman") {      // the crest has the chosen colour, the metal is always brass
      s += p("M20 33C18 12 34 3 50 3S82 12 80 33L68 31C67 22 60 18 50 18S33 22 32 31Z", kit) + [[31, 27, 21, 23], [35, 21, 27, 13], [42, 18, 38, 6.5], [50, 17, 50, 4.5], [58, 18, 62, 6.5], [65, 21, 73, 13], [69, 27, 79, 23]].map(([a, b, x, y]) => line(`M${a} ${b}L${x} ${y}`, deep, 1.6)).join("");
      s += p("M27 42C25 54 27 66 35 73 39 68 38 60 34.5 55 35 49 34 45 34 41Z", "#c08a2b") + p("M73 42C75 54 73 66 65 73 61 68 62 60 65.5 55 65 49 66 45 66 41Z", "#c08a2b");
      s += p("M25 43C23 24 36 15 50 15S77 24 75 43C68 38 60 37 50 37S32 38 25 43Z", "#e3b04a") + p("M47.5 15.2H52.5L53 37H47Z", "#c08a2b") + p("M23.5 41C32 34.5 41 33 50 33S68 34.5 76.5 41L75.5 45.5C67 40 59 38.5 50 38.5S33 40 24.5 45.5Z", "#f3cf74");
    }
    if (hat === "band") s += p("M27.5 42C29 32 38 28 50 28S71 32 72.5 42C66 37 60 36 50 36S34 37 27.5 42Z", kit) + line("M34 34.5Q50 28 66 34.5", tone(kit, o.hatC === 9 ? -.2 : .5), 1.6);
    // Goggles or glasses
    const mask = (y, k) => `<g transform="translate(50 ${y}) scale(${k})">` + p("M-23-4C-23-10-19-11-14-11H14C19-11 23-10 23-4V2C23 9 18 11 12 11 6 11 5 6 0 6S-6 11-12 11C-18 11-23 9-23 2Z", "#1b212c") + p("M-20-3C-20-7-17-8-13-8H13C17-8 20-7 20-3V1C20 6 16 8 12 8 7 8 6 3 0 3S-7 8-12 8C-16 8-20 6-20 1Z", lens) + p("M-16-5H-6L-12 4C-16 4-17 1-17-2Z", "#fff", ' opacity=".5"') + "</g>";
    if (o.eyes === 0) s += line("M25 47H32M68 47H75", "#1b212c", 5) + mask(49, 1);
    if (o.eyes === 1) s += line("M26 31Q28 29 32 28M68 28Q72 29 74 31", "#1b212c", 4) + mask(bare ? 27 : 26, .86);
    if (o.eyes === 2) s += line("M30 48H70", "#1b212c", 2.6) + [41, 59].map((x) => `<rect x="${x - 8}" y="45" width="16" height="11.5" rx="5" fill="${lens}" stroke="#1b212c" stroke-width="2"/>` + line(`M${x - 4} 48.5H${x}`, "#fff", 1.6)).join("");
    if (o.eyes === 5 || o.eyes === 6) {
      const star = "M0-10.5 3-3.8 10.2-3.2 4.7 1.5 6.4 8.5 0 4.8-6.4 8.5-4.7 1.5-10.2-3.2-3-3.8Z", heart = "M0 8.5C-6 4-9-0-9-4-9-9-3-9.5 0-5 3-9.5 9-9 9-4 9 0 6 4 0 8.5Z";
      s += line("M30 48H70", "#1b212c", 2.4) + [40, 60].map((x) => `<g transform="translate(${x} 50)">` + p(o.eyes === 5 ? star : heart, lens, ' stroke="#1b212c" stroke-width="1.8" stroke-linejoin="round"') + line("M-4-3.5-2-4", "#fff", 1.6) + "</g>").join("");
    }
    if (o.eyes === 4) s += line("M48.5 50Q50 48.5 51.5 50M30 49H33M67 49H70", lens, 2.2) + [41, 59].map((x) => `<circle cx="${x}" cy="51" r="7.5" fill="#fff" fill-opacity=".18" stroke="${lens}" stroke-width="2.2"/>`).join("");
    if (visored(o)) {
      const up = hat === "visorup" ? -23 : 0;
      s += `<g transform="translate(0 ${up})">` + p("M23.5 42C34 36.5 66 36.5 76.5 42V52C76 60.5 66 63.5 58.5 61.5 54.5 60.5 52.5 57 50 57S45.5 60.5 41.5 61.5C34 63.5 24 60.5 23.5 52Z", lens, ` fill-opacity="${up ? 1 : .72}" stroke="#1b212c" stroke-width="1.8"`) + p("M29 44C34 41.5 39 41 44 40.8L36 57C31 57 28 55 27.8 51Z", "#fff", ' opacity=".4"') + "</g>" + c(24.5, 41, 2.6, "#1b212c") + c(75.5, 41, 2.6, "#1b212c");
    }
    // Salt and pepper: whatever has that colour is filled with grey and black streaks. Every drawing has its own name for them, because a page shows many
    const mix = HAIRC[12][1];
    if (hair === mix || fur === mix) {
      const id = "saltpepper" + ++mixes;
      s = `<defs><pattern id="${id}" width="25" height="31" patternUnits="userSpaceOnUse"><rect width="25" height="31" fill="#3b3c43"/>`
        + line("M3 2Q4.6 7 3.4 12M10 8Q11.8 14 10.4 20M19.5 1.5Q18 6 19.2 10M5.5 18Q7 23 6 29M22 15Q20.4 21 21.6 27M14.8 23Q15.8 26 15 29.5", "#c3c8cf", 1.7)
        + line("M7 3Q8 6 7.2 10M14.5 2Q15.6 7 14.6 12M23 3Q22 7 22.8 11M2 16Q3 21 2.2 26M16.5 13Q17.8 17 16.8 21M10.5 23Q11.4 26 10.8 29.5M18.6 22Q19.2 26 18.4 29", "#878c96", 1.6)
        + line("M12.4 2.5Q12 5 12.6 7M5 12.5Q6 14 5.4 16M18.8 12.5Q19.6 15 19 18", "#1f2025", 1.4) + "</pattern></defs>" + s.replaceAll(`fill="${mix}"`, `fill="url(#${id})"`);
    }
    return s;
  }
  const svg = (code, label = "") => `<svg class="pic" viewBox="0 0 100 100" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} focusable="false">${draw(code)}</svg>`;
  // Without a picture: the first letter of the nickname. `nick` is somebody else's text, so the letter is escaped.
  const LETTER = ["#1d5fa8", "#0f766e", "#7c3aed", "#b0325f", "#a84a12", "#3f6b1f", "#4253b5", "#8a4b08"];
  const letter = (nick) => {
    const t = String(nick || "?").trim().toLowerCase(), a = [...t][0] || "?"; let h = 0; for (const x of t) h = (h * 31 + x.codePointAt(0)) >>> 0;
    return `<svg class="pic" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><rect width="100" height="100" fill="${LETTER[h % LETTER.length]}"/><text x="50" y="69" text-anchor="middle" font-size="54" font-weight="800" fill="#fff">${a.toLocaleUpperCase().replace(/[&<>"']/g, "")}</text></svg>`;
  };

  // ---------- The box where people make their picture. Answers the new code, "" for "just my letter", or null when nothing should change ----------
  function pick({ code = "", nick = "" } = {}) {
    return new Promise((resolve) => {
      const back = document.activeElement, ov = document.createElement("div"); let now = code ? modern(code) : START, tab = TABS[0], toned = !!code, grp = 0;
      ov.id = "picOv"; ov.className = "modal-backdrop open"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "picT");
      ov.innerHTML = `<div class="modal pic-box"><div class="pic-head"><h2 id="picT">Your picture</h2><button class="btn" type="button" data-a="reset">↺ Reset</button></div>
        <div class="pic-top"><div class="pic-big"></div><div><button class="btn btn-block" type="button" data-a="any">🎲 Surprise me</button><button class="btn btn-block" type="button" data-a="none">Use my letter</button></div></div>
        <div class="pic-tabs" role="group" aria-label="What to change">${TABS.map((t) => `<button type="button" data-t="${t}">${t}</button>`).join("")}</div>
        <div class="pic-opts"></div>
        <p class="fine">Everyone using Ski with Stan can see your picture next to your nickname in Results.</p>
        <div class="pic-end"><button class="btn" type="button" data-a="no">Cancel</button><button class="btn btn-primary" type="button" data-a="yes">Save picture</button></div></div>`;
      const q = (s) => ov.querySelector(s);
      const face = () => { q(".pic-big").innerHTML = svg(now, "Your picture"); };
      const opts = () => {
        ov.querySelectorAll("[data-t]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === tab)));
        const o = read(now), at = q(".pic-opts").scrollTop, G = GROUPS[TAB_KEY[tab]];
        q(".pic-opts").innerHTML = (G ? `<div class="pic-seg" role="group" aria-label="Kind">${G.map(([n], i) => `<button type="button" data-g="${i}" aria-pressed="${i === grp}">${n}</button>`).join("")}</div>` : "")
          + PARTS.filter((x) => (x[1] === tab || (tab === "Hat" && x[0] === "lens" && visored(o))) && (!OF_USE[x[0]] || OF_USE[x[0]](o))).sort((a, b) => !!a[3][0][1] - !!b[3][0][1]).map(([k, , label, list], n, all) => `${all.length > 2 ? `<p class="pic-cap" aria-hidden="true">${label}</p>` : ""}<div class="pic-row" role="group" aria-label="${label}">${(G && GROUPS[k] ? G[grp][1] : order(k, list).filter((i) => !(k === "eyes" && i < 2 && visored(o)))).map((i) => [list[i], i]).map(([[n, col, css], i]) =>
          `<button type="button" data-k="${k}" data-i="${i}" aria-label="${n}" title="${n}" aria-pressed="${o[k] === i}"${col ? ` class="dot" style="background:${css || col}"` : ""}>${col ? "" : svg(write({ ...o, ...(k === "beard" && !o.beard ? { beardC: o.hairC } : {}), [k]: i }))}</button>`).join("")}</div>`).join("");
        q(".pic-opts").scrollTop = at;
      };
      const done = (v) => { removeEventListener("keydown", onKey, true); ov.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); resolve(v); };
      const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(null); } };
      addEventListener("keydown", onKey, true);
      ov.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        const { a, t, k, i, g } = b.dataset;
        if (window.Stan && Stan.buzz) Stan.buzz(8);
        if (g) { grp = Number(g); opts(); q(".pic-opts").scrollTop = 0; q(`[data-g="${g}"]`).focus({ preventScroll: true }); }
        else if (t) { tab = t; grp = groupOf(t, read(now)); opts(); q(".pic-opts").scrollTop = 0; }
        else if (k) { if (k === "skin") toned = true; const o = read(now); if (k === "beard" && !o.beard) o.beardC = o.hairC; o[k] = Number(i); if (visored(o) && o.eyes < 2) o.eyes = 3; now = write(o); face(); opts(); q(`[data-k="${k}"][data-i="${i}"]`).focus({ preventScroll: true }); }
        else if (a === "reset") { now = START; toned = false; grp = 0; face(); opts(); }
        else if (a === "any") { now = surprise(toned ? read(now).skin : undefined); grp = groupOf(tab, read(now)); face(); opts(); }
        else if (a) done(a === "yes" ? now : a === "none" ? "" : null);
      });
      face(); opts(); document.body.append(ov); q('[data-a="any"]').focus({ preventScroll: true });
    });
  }
  return { svg, letter, pick, surprise, read, write, order, PARTS };
})();
