// src/cpu-personalities.js
// CPU archetypes as data for the brain layer (src/cpu-brain.js). A leaf
// module: no imports, no state. Every value here shapes DECISIONS only —
// what the CPU chooses, how late it reacts, how often it slips — never
// damage, health, stamina or resolution odds (docs/ai-combat-pass.md F3).
//
// Fields per archetype:
//   label       display name (charter Phase 6 personalities)
//   family      preferred strike family: "punch" | "kick" | null
//   tilt        base probability of swapping a proposed strike into the
//               preferred family at an act onset (capped by the tier)
//   risk        appetite for seeded spots and comeback gambles, 0..1
//   env         environment-interaction propensity, 0..1 — gates prop
//               proposals and protects held-piece swings
//   taunt       showboat-spot rate scalar, 0..1
//   desperation score deficit (own hp fraction behind) that waives
//               hesitation/error for the comeback gamble, 0..1
//   patience    ticks added to the tier reaction delay (can be negative)
//   composure   execution-error multiplier (<1 steadier, >1 sloppier)
//   adapt       in-match adaptation multiplier, 0..1.5
//   spot        seeded-spot appetite scalar, 0..1
export const archetypes = {
  brawler: {
    label: "Brawler", family: "punch", tilt: .22, risk: .8, env: .55,
    taunt: .3, desperation: .25, patience: -2, composure: 1.15, adapt: .55, spot: .7,
  },
  technician: {
    label: "Technician", family: null, tilt: .05, risk: .35, env: .3,
    taunt: .1, desperation: .45, patience: 2, composure: .8, adapt: 1.3, spot: .35,
  },
  powerhouse: {
    label: "Powerhouse", family: "punch", tilt: .18, risk: .6, env: .7,
    taunt: .35, desperation: .3, patience: 1, composure: 1.05, adapt: .5, spot: .6,
  },
  highflyer: {
    label: "High Flyer", family: "kick", tilt: .24, risk: .95, env: .5,
    taunt: .55, desperation: .35, patience: -1, composure: 1.1, adapt: .7, spot: .95,
  },
  opportunist: {
    label: "Opportunist", family: null, tilt: .08, risk: .65, env: .8,
    taunt: .4, desperation: .2, patience: 0, composure: .9, adapt: 1.15, spot: .8,
  },
  showman: {
    label: "Showman", family: null, tilt: .06, risk: .7, env: .6,
    taunt: 1, desperation: .4, patience: 1, composure: 1, adapt: .65, spot: 1,
  },
  defensive: {
    label: "Defensive Specialist", family: "kick", tilt: .14, risk: .25, env: .25,
    taunt: .05, desperation: .5, patience: 3, composure: .75, adapt: 1.4, spot: .25,
  },
  unpredictable: {
    label: "Unpredictable", family: null, tilt: .3, risk: .85, env: .65,
    taunt: .6, desperation: .3, patience: -1, composure: 1.25, adapt: .8, spot: .9,
  },
  allrounder: {
    label: "All-rounder", family: null, tilt: .05, risk: .5, env: .45,
    taunt: .25, desperation: .35, patience: 0, composure: 1, adapt: .9, spot: .5,
  },
};

// Roster assignments extend the adaptive-personality.js map so the two
// layers agree about who a fighter is (pressure→Brawler and so on).
const assignments = {
  chad: "brawler", chad_young: "brawler", john: "brawler",
  nova: "technician", gil: "technician",
  holly_claw: "powerhouse", dale: "powerhouse", dale_young: "powerhouse",
  thomas: "powerhouse", atlas: "powerhouse", wrecking_ball: "powerhouse",
  vex: "highflyer", chelsea: "highflyer",
  steve: "opportunist", britt: "opportunist",
  sonny: "defensive", sonny_young: "defensive", josh: "defensive",
  justin: "unpredictable", mondo: "unpredictable", beer_bandit_bill: "unpredictable",
  brick: "allrounder", beer_bandit_ted: "allrounder",
};

export function archetypeOf(id) {
  const key = Object.hasOwn(assignments, id) ? assignments[id] : "allrounder";
  return { key, ...archetypes[key] };
}
