// Stan's Slalom as one of the games: the game itself is slalom.js, everything about cards, saving and Results is scores.js.
// It was the first game, so it keeps its own places: `stans-slalom` on the phone and /slalom on the results server.
StanGames.add({
  id: "slalom", name: "Slalom", emoji: "⛷️", engine: () => window.Slalom, key: "stans-slalom", path: "/slalom",
  low: true, gap: true, scale: 100, unit: "s", thing: "time", format: (v) => (v / 100).toFixed(2),
  desc: "Steer Stan through 30 gates as fast as you can. Every missed gate adds 2 seconds.",
  about: "A new course every day, the same for everyone. Your best time counts.", picture: "Stan skiing between red and blue slalom gates",
  play: "Race", again: "Race again", goes: "Runs today", first: "First one down!", top: "fastest",
  target: (day) => Slalom.par(day),
  result: (r) => ({ v: Math.round(r.t * 100), x: r.missed, path: r.path }),
  rule: "The lowest time wins. Every missed gate adds 2 s, and the times below already include that.",
  sub: (m, plural) => (m ? `${plural(m, "missed gate")}, ${m * 2} s added` : "Clean run, no penalties")
});
