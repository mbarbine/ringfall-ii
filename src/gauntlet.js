import { fighters, venues } from "./league.js";

const stops = [
  ["Opening bell", "yard", "beer_bandit_bill", "standard", "rookie"],
  ["The loading dock", "backstage", "wrecking_ball", "brawl", "normal"],
  ["Underground semi", "underground", "vex", "standard", "hard"],
  ["Midnight main event", "dome", "chad", "standard", "hard"],
];
const sprint = ["Beat the clock", "turkey_dome", "sonny", "sprint", "normal"];
export const gauntletLength = stops.length;
const bound = (v, l, h, d) =>
  Number.isFinite(v) ? Math.max(l, Math.min(h, v)) : d;
export const freshGauntlet = () => ({
  stage: 0,
  hp: 100,
  hype: 0,
  wear: [0, 0],
  route: "dock",
  corner: false,
  best: 0,
  crowns: 0,
});
export function readGauntlet(record) {
  const r = record ?? {};
  return {
    stage: Math.floor(bound(r.stage, 0, 3, 0)),
    hp: bound(r.hp, 1, 100, 100),
    hype: bound(r.hype, 0, 100, 0),
    wear: [0, 1].map((i) => bound(r.wear?.[i], 0, 1, 0)),
    route: r.route === "sprint" ? "sprint" : "dock",
    corner: r.corner === true,
    best: Math.floor(bound(r.best, 0, 4, 0)),
    crowns: Math.floor(bound(r.crowns, 0, 1e7, 0)),
  };
}
export function gauntletCard(id, run) {
  const [bill, venue, rival, format, difficulty] =
    run.stage === 1 && run.route === "sprint" ? sprint : stops[run.stage];
  const foe = id === rival ? (rival === "chad" ? "atlas" : "mondo") : rival;
  return {
    mode: "gauntlet",
    venue,
    format,
    difficulty,
    ids: [id, foe],
    carry: { hp: run.hp, hype: run.hype, wear: [...run.wear] },
    bill,
  };
}
export function nextBilling(id, run) {
  const card = gauntletCard(id, run);
  return `${run.stage + 1}/4 · ${card.bill} · ${fighters[card.ids[1]].name} at ${venues[card.venue].name}`;
}
export function finishGauntlet(run, match) {
  if (run.corner) return run;
  const win = match.result.winner === 0,
    cleared = run.stage + Number(win);
  const record = {
    best: Math.max(run.best, cleared),
    crowns: run.crowns + Number(win && cleared === 4),
  };
  if (!win || cleared === 4) return { ...freshGauntlet(), ...record };
  const fighter = match.players[0];
  return {
    ...run,
    ...record,
    stage: cleared,
    hp: Math.max(1, fighter.hp),
    hype: fighter.hype,
    wear: [...(fighter.wear ?? [0, 0])],
    corner: true,
  };
}
export function chooseCorner(run, choice) {
  if (!run.corner || !["tape", "crowd"].includes(choice)) return run;
  const tape = choice === "tape";
  return {
    ...run,
    corner: false,
    route: run.stage === 1 ? (tape ? "dock" : "sprint") : run.route,
    hp: Math.min(100, run.hp + (tape ? 30 : 8)),
    hype: Math.min(100, run.hype + (tape ? 0 : 32)),
    wear: run.wear.map((value) => Math.max(0, value - (tape ? 0.3 : 0))),
  };
}
