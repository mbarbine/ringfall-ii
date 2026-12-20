// tests/quality-corner-authority.test.js
// The corner authority matrix for the quality plan: both seats, all
// four corners, both ring venues, clean and slipped — plus guard,
// low-stamina and diagonal-entry variants. A clean hit is exactly
// ONE corner-hit damage event; a slip is NONE against the defender.
// Every resolution also carries the single contact record
// (src/contact-record.js) that presentation reads.
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { guidance } from "../src/controls.js";
import { contextualChoice } from "../src/context-command.js";

const KEYS = {
  KeyJ: "punch", KeyK: "kick", KeyL: "grapple", KeyE: "action",
  KeyH: "headbutt", KeyQ: "dodge", Space: "jump", KeyT: "taunt",
  KeyR: "corner", KeyF: "prop", KeyU: "fly", KeyY: "throw",
};

// Drive one corner rush and report what the authority recorded.
function runRush({ venue = "dome", slot = 0, cx = -1, cz = 1, dodge = false,
                   guard = false, lowStamina = false, diagonal = false } = {}) {
  const m = createMatch({ mode: "singles", venue, ids: ["chad", "dale"] });
  assert.equal(m.options.venue, venue);
  const a = m.players[slot], b = m.players[1 - slot];
  a.x = 0; a.z = 0; b.x = 0.92; b.z = 0;
  const seen = new Set();
  const found = { cornerHit: 0, splash: [], padCrash: [] };
  const scan = () => {
    for (const e of m.events) {
      if (seen.has(e.n)) continue;
      seen.add(e.n);
      if (e.type === "corner-hit") found.cornerHit++;
      if (e.type === "splash") found.splash.push(e);
      if (e.type === "pad-crash") found.padCrash.push(e);
    }
  };
  const command = (x = {}, y = {}) => { step(m, { [a.slot]: x, [b.slot]: y }); scan(); };
  command({ act: "grapple" });
  command({ act: "corner", x: cx, z: cz });
  for (let i = 0; i < 150 && b.mode !== "cornered"; i++) command();
  assert.equal(b.mode, "cornered", `cornered at (${cx},${cz}) in ${venue}`);
  assert.equal(Math.sign(b.x), cx);
  assert.equal(Math.sign(b.z), cz);
  if (diagonal) { a.x = cx * 1.2; a.z = 0; }
  if (lowStamina) a.stamina = 5;
  const aHp = a.hp, bHp = b.hp;
  command({ act: "punch" });
  if (lowStamina) {
    for (let i = 0; i < 40; i++) {
      command();
      assert.notEqual(a.mode, "rush", "a rush never starts below the stamina gate");
    }
    return { m, a, b, found, aHp, bHp };
  }
  assert.equal(a.mode, "rush");
  while (a.mode === "rush") {
    const escape = dodge && a.duration - a.age === 14;
    command({}, escape ? { act: "dodge" } : guard ? { guard: true } : {});
  }
  return { m, a, b, found, aHp, bHp };
}

test("authority matrix: clean splash — both seats, four corners, both ring venues", () => {
  for (const venue of ["dome", "turkey_dome"])
    for (const slot of [0, 1])
      for (const cx of [-1, 1])
        for (const cz of [-1, 1]) {
          const { b, found, bHp } = runRush({ venue, slot, cx, cz });
          const where = `${venue} seat ${slot} corner (${cx},${cz})`;
          assert.equal(found.cornerHit, 1, `${where}: exactly one damage event`);
          assert.equal(found.padCrash.length, 0, where);
          assert.equal(found.splash.length, 1, where);
          const contact = found.splash[0].contact;
          assert.ok(contact, `${where}: the splash carries its contact record`);
          assert.equal(contact.kind, "splash");
          assert.equal(contact.surface, "pad");
          assert.equal(contact.outcome, "hit");
          assert.equal(contact.t, found.splash[0].t, "the record's tick is the event's tick");
          assert.ok(b.hp < bHp, `${where}: the defender took the one hit`);
          assert.equal(b.mode, "down", where);
        }
});

test("authority matrix: slipped splash — the escaped defender takes no damage", () => {
  for (const venue of ["dome", "turkey_dome"])
    for (const slot of [0, 1])
      for (const cx of [-1, 1])
        for (const cz of [-1, 1]) {
          const { a, b, found, aHp, bHp } = runRush({ venue, slot, cx, cz, dodge: true });
          const where = `${venue} seat ${slot} corner (${cx},${cz})`;
          assert.equal(found.cornerHit, 0, `${where}: no damage event against the defender`);
          assert.equal(b.hp, bHp, `${where}: defender HP untouched`);
          assert.equal(found.splash.length, 0, where);
          assert.equal(found.padCrash.length, 1, where);
          const contact = found.padCrash[0].contact;
          assert.ok(contact, `${where}: the pad-crash carries its contact record`);
          assert.equal(contact.kind, "splash");
          assert.equal(contact.surface, "pad");
          assert.equal(contact.outcome, "slip");
          assert.equal(a.hp, aHp - 4, `${where}: only the attacker pays, into the pads`);
          assert.equal(a.mode, "stun", where);
        }
});

test("guard is not a slip: a guarded corner still takes the one clean hit", () => {
  const { b, found } = runRush({ guard: true });
  assert.equal(found.cornerHit, 1);
  assert.equal(found.padCrash.length, 0);
  assert.equal(b.mode, "down");
});

test("low stamina: the rush never starts and nothing resolves", () => {
  const { found } = runRush({ lowStamina: true });
  assert.equal(found.cornerHit, 0);
  assert.equal(found.splash.length, 0);
  assert.equal(found.padCrash.length, 0);
});

test("diagonal entry: clean and slipped resolutions hold off-axis", () => {
  const clean = runRush({ diagonal: true, cx: 1, cz: 1 });
  assert.equal(clean.found.cornerHit, 1);
  assert.equal(clean.found.splash[0].contact.outcome, "hit");
  const slipped = runRush({ diagonal: true, cx: 1, cz: 1, dodge: true });
  assert.equal(slipped.found.cornerHit, 0);
  assert.equal(slipped.b.hp, slipped.bHp);
  assert.equal(slipped.found.padCrash[0].contact.outcome, "slip");
});

test("Climb is labelled only where Action would actually climb", () => {
  const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"] });
  const [a, b] = m.players;
  b.x = 0; b.z = 0;
  // Tight corner (inside the authority's 0.65 band on both axes):
  // guidance and the contextual choice agree on Climb.
  a.x = 5.25; a.z = 3.75;
  assert.equal(guidance(m, a, KEYS).action, "Climb");
  assert.equal(contextualChoice(m, a, b, { act: "action", x: 0, z: 0 })?.word, "Climb");
  // The old 0.96 band: inside it but outside 0.65, Action would exit
  // or cover instead — guidance must not promise a climb.
  a.x = 4.95; a.z = 3.45;
  assert.notEqual(guidance(m, a, KEYS).action, "Climb");
  assert.notEqual(contextualChoice(m, a, b, { act: "action", x: 0, z: 0 })?.word, "Climb");
});
