// tests/quality-perch.test.js
// Climb and prompt agreement for the corner/climb/aerial plan: the
// perch mapping the HUD prints is the mapping the authority runs —
// Punch: Aerial Elbow · Kick: Flying Kick · Grab: Frog Splash ·
// Jump: Dive · Action: Climb Down — with the directional/twist
// variants left exactly as the authority defines them.
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { guidance, touchAdvice } from "../src/controls.js";
import { contextualChoice } from "../src/context-command.js";

const KEYS = {
  KeyJ: "punch", KeyK: "kick", KeyL: "grapple", KeyE: "action",
  KeyH: "headbutt", KeyQ: "dodge", Space: "jump", KeyT: "taunt",
  KeyR: "corner", KeyF: "prop", KeyU: "fly", KeyY: "throw",
};

// Seat a fighter on the top rope in the (+,+) corner with the rival
// standing in dive range, through the authority's own climb.
function perchedMatch() {
  const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"] });
  const [a, b] = m.players;
  a.x = 5.5; a.z = 4.0; b.x = 3.4; b.z = 2.6;
  step(m, { 0: { act: "action" }, 1: {} });
  assert.equal(a.mode, "perched", "Action at the tight corner climbs");
  return { m, a, b };
}

test("the authority's perch mapping is the plan's mapping, key for key", () => {
  const cases = [
    ["punch", "aerial_elbow"],
    ["kick", "aerial_kick"],
    ["grapple", "frog_splash"],
    ["jump", "aerial"],
  ];
  for (const [key, move] of cases) {
    const { m, a } = perchedMatch();
    step(m, { 0: { act: key }, 1: {} });
    assert.equal(a.action, move, `${key} at the perch launches ${move}`);
    assert.equal(a.mode, "attack");
  }
  // Action is the safe descent: back to ready at the corner, no dive.
  const { m, a } = perchedMatch();
  step(m, { 0: { act: "action" }, 1: {} });
  assert.equal(a.mode, "ready");
  assert.equal(a.action ?? null, null);
});

test("safe descent under pressure: the challenger below cannot tax the climb down", () => {
  const { m, a, b } = perchedMatch();
  b.x = a.x - 0.8; b.z = a.z - 0.8; // challenger camped at the corner base
  const hp = a.hp;
  step(m, { 0: { act: "action" }, 1: {} });
  assert.equal(a.mode, "ready");
  assert.equal(a.hp, hp, "the descent itself is never a damage window");
});

test("the perch expires on the authority's clock, not the presentation's", () => {
  const { m, a } = perchedMatch();
  for (let i = 0; i < 230 && a.mode === "perched"; i++) step(m, { 0: {}, 1: {} });
  assert.notEqual(a.mode, "perched", "the 210-tick perch ends in the sim");
});

test("guidance at the perch names all five routes with the player's labels", () => {
  const { m, a, b } = perchedMatch();
  const tip = guidance(m, a, KEYS);
  assert.equal(tip.punch, "Elbow");
  assert.equal(tip.kick, "Flying kick");
  assert.equal(tip.grab, "Splash");
  for (const phrase of ["Punch: elbow", "Kick: flying kick", "Grab: splash", "Jump: dive", "Action: climb down"])
    assert.ok(tip.cue.includes(phrase), `cue names ${phrase}: ${tip.cue}`);
  assert.ok(!tip.cue.startsWith("Rival down"), "no recommendation against a standing rival");
  b.mode = "down";
  const finisher = guidance(m, a, KEYS);
  assert.ok(finisher.cue.startsWith("Rival down · "), "a downed rival leads the cue");
  const touch = touchAdvice(m, a, tip, { coach: tip.cue });
  assert.equal(touch.word, "Down");
  for (const phrase of ["Elbow", "Splash", "Kick", "Dive", "climb down"])
    assert.ok(touch.cue.includes(phrase), `touch cue names ${phrase}: ${touch.cue}`);
});

test("contextual choices at the perch agree: Jump is Dive, Action is Down", () => {
  const { m, a, b } = perchedMatch();
  assert.equal(contextualChoice(m, a, b, { act: "jump", x: 0, z: 0 })?.word, "Dive");
  assert.equal(contextualChoice(m, a, b, { act: "action", x: 0, z: 0 })?.word, "Down");
});
