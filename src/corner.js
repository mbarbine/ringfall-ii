export const lessons = {
  corner: {
    title: "Finish at the turnbuckle",
    drill: "corner",
    tip: "Press Corner during a tie-up, then press Punch or Kick when the opponent reaches the pads. A late Dodge can slip the rush. Press Action after a clean landing to cover.",
  },
  combos: {
    title: "Finish a combination",
    drill: "combo",
    tip: "When a punch connects, press Punch again, then Kick. One-Two Boot only triggers when all three hits land on the same opponent.",
  },
  defense: {
    title: "Read the next strike",
    drill: "guard",
    tip: "Hold Guard facing the opponent to block a strike. Release Guard between attacks to recover stamina.",
  },
  throws: {
    title: "Turn a tie-up into a fall",
    drill: "throw",
    tip: "At close range, press Grab to tie up. Pick a direction and press Kick to throw, then press Action beside the grounded opponent to cover.",
  },
  rope: {
    title: "Win a rope exchange",
    drill: "whip",
    tip: "In a ring, secure a tie-up. Hold Run and press Grab to send the opponent to the ropes. Stay in position and time a strike as the opponent returns.",
  },
  brawl: {
    title: "Beat the standing count",
    drill: "rise",
    tip: "Brawl has no pins. On your first standing ten-count, press Action on three different highlighted beats for one comeback.",
  },
  strike: {
    title: "Place a clean strike",
    drill: "timing",
    tip: "Close the distance before pressing Punch. Hold Left or Right with Punch to choose a hook. Watch the contact before committing to your next input.",
  },
};
export function review(m, slot) {
  const p = m.players[slot],
    won = m.result?.winner === slot;
  const lesson = m.events.some((e) => e.type === "pad-crash" && e.slot === slot)
    ? "corner"
    : m.options.format === "brawl"
      ? "brawl"
      : p.hits < 3
        ? "strike"
        : p.falls >= 2 && !won
          ? "defense"
          : p.throws > 0
            ? "throws"
            : p.blocks > 1
              ? "rope"
              : "combos";
  return {
    lesson,
    line: [
      p.hits + " hits",
      p.blocks + " blocks",
      p.falls + " falls taken",
    ].join(" · "),
  };
}
