export const houseSpots = {
  yard: {
    name: "Backyard combination",
    goal: "Link two strikes into a chain slam",
    event: "chain-slam",
  },
  backstage: {
    name: "Through the table",
    goal: "Break the backstage table with your opponent",
    event: "break",
    label: "Through the table",
  },
  underground: {
    name: "Hardware check",
    goal: "Land a clean hit with loose gear",
    event: "gear-hit",
  },
  turkey_dome: {
    name: "Flight school",
    goal: "Land an attack from the turnbuckle",
    event: "dive-hit",
  },
  dome: {
    name: "Main-event splash",
    goal: "Land the turnbuckle rush",
    event: "corner-hit",
  },
};
export function earnedSpot(venue, event) {
  const spot = houseSpots[venue];
  return (
    !!spot &&
    event.slot !== event.target &&
    event.type === spot.event &&
    (!spot.label || spot.label === event.label)
  );
}
export function collectSpot(visit, venue, match) {
  const spots = visit?.spots ?? [];
  return match.houseSpots?.includes(0) && !spots.includes(venue)
    ? [...spots, venue]
    : spots;
}
const displayEvents = new Set([
  "break",
  "team-finish",
  "pin-save",
  "near-fall",
  "gear-break",
  "dive-hit",
  "corner-hit",
  "chain-slam",
  "rope-save",
  "elimination",
  "signature",
  "combo",
]);
export function boardCue(m) {
  const e = m.events.findLast(
    (e) => displayEvents.has(e.type) && e.t <= m.tick && m.tick - e.t < 111,
  );
  return e?.t <= m.tick ? e : null;
}
export function landingSoreness(f, tick) {
  const sell = f.sell;
  if (!sell || tick < sell.t) return 0;
  return sell.weight * Math.max(0, 1 - (tick - sell.t) / sell.duration);
}

export const cupQualified = (visit) =>
  Object.keys(houseSpots).every((venue) => visit?.spots?.includes(venue));

export function federationCup(id, visit) {
  if (!cupQualified(visit)) return null;
  const champions = ["chad", "dale", "mondo", "thomas"].filter(
    (opponent) => opponent !== id,
  );
  const crowns = Math.max(0, Math.trunc(visit.cups || 0));
  return {
    mode: "singles",
    venue: "dome",
    format: "best-of-three",
    difficulty: "hard",
    ids: [id, champions[crowns % champions.length]],
  };
}

export function finishBooking(previous, match, cup = false) {
  const won = match.result?.winner === 0;
  const venue = match.options.venue;
  const wins = previous?.wins ?? [];
  const record = {
    ...previous,
    wins,
    spots: previous?.spots ?? [],
    cups: previous?.cups ?? 0,
  };
  if (cup) {
    if (
      won &&
      cupQualified(previous) &&
      venue === "dome" &&
      match.options.format === "best-of-three"
    )
      record.cups++;
  } else {
    record.spots = collectSpot(previous, venue, match);
    if (won && !wins.includes(venue)) record.wins = [...wins, venue];
  }
  return record;
}
