import { fighters, venues } from "./league.js";

const stops = [
  ["yard", "beer_bandit_bill", "rookie"],
  ["backstage", "nova", "normal"],
  ["underground", "mondo", "normal"],
  ["turkey_dome", "dale", "hard"],
  ["dome", "chad", "hard"],
];
export function circuitCard(id, stage) {
  const [venue, opponent, difficulty] = stops[Math.min(4, Math.max(0, stage))];
  return {
    mode: "singles",
    venue,
    difficulty,
    ids: [id, id === opponent ? "thomas" : opponent],
  };
}
export const circuitLength = stops.length;
export function venueBooking(id, venue) {
  const stage = stops.findIndex((stop) => stop[0] === venue);
  const booking = circuitCard(id, Math.max(0, stage));
  return {
    ...booking,
    format: ["yard", "backstage"].includes(venue) ? "brawl" : "standard",
  };
}
export function readRun(records, id) {
  const entry = records?.[id] ?? {};
  return {
    stage:
      Number.isInteger(entry.stage) &&
      entry.stage >= 0 &&
      entry.stage < stops.length
        ? entry.stage
        : 0,
    titles:
      Number.isSafeInteger(entry.titles) && entry.titles > 0 ? entry.titles : 0,
  };
}
export function advanceRun(records, id, stage, winner) {
  const current = readRun(records, id);
  if (current.stage !== stage || winner !== 0) return current;
  const complete = stage + 1 === stops.length;
  return {
    stage: complete ? 0 : stage + 1,
    titles: current.titles + Number(complete),
  };
}
export function billing(id, stage) {
  const card = circuitCard(id, stage);
  return (
    "Bout " +
    (stage + 1) +
    " of " +
    stops.length +
    " · " +
    venues[card.venue].name +
    " · " +
    fighters[card.ids[1]].name
  );
}
