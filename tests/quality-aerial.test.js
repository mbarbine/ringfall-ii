// tests/quality-aerial.test.js
// Landing truth for the corner/climb/aerial plan: a committed dive
// resolves ONCE, along the flight path set at launch. A clean hit lands
// on the receiver; an evaded dive lands where the flight path led —
// no late homing, no invisible hit, no free damage — and both
// resolutions carry the single contact record presentation reads.
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { exchangeCinema } from "../src/exchange-cinema.js";

function perchedMatch() {
  const m = createMatch({ mode: "singles", venue: "dome", ids: ["chad", "dale"] });
  const [a, b] = m.players;
  a.x = 5.5; a.z = 4.0; b.x = 3.4; b.z = 2.6;
  step(m, { 0: { act: "action" }, 1: {} });
  assert.equal(a.mode, "perched");
  return { m, a, b };
}

function collect(m) {
  const seen = new Set();
  const found = { hits: [], misses: [] };
  return {
    found,
    scan() {
      for (const e of m.events) {
        if (seen.has(e.n)) continue;
        seen.add(e.n);
        if (e.type === "dive-hit") found.hits.push(e);
        if (e.type === "dive-miss") found.misses.push(e);
      }
    },
  };
}

test("clean dive: exactly one hit, one record, on the receiver", () => {
  const { m, a, b } = perchedMatch();
  const { found, scan } = collect(m);
  step(m, { 0: { act: "punch" }, 1: {} }); scan();
  assert.equal(a.action, "aerial_elbow");
  for (let i = 0; i < 240 && !found.hits.length && !found.misses.length; i++) {
    step(m, { 0: { act: "punch" }, 1: {} }); scan(); // repeated inputs change nothing
  }
  assert.equal(found.hits.length, 1, "one resolution, however often the button is pressed");
  assert.equal(found.misses.length, 0);
  const contact = found.hits[0].contact;
  assert.ok(contact, "the dive-hit carries its contact record");
  assert.equal(contact.kind, "aerial");
  assert.equal(contact.outcome, "hit");
  assert.equal(contact.t, found.hits[0].t);
  assert.ok(b.hp < 100, "the receiver took the dive");
  assert.equal(b.mode, "down");
});

test("evaded dive: the flight path is committed — no homing, no free damage", () => {
  const { m, a, b } = perchedMatch();
  const { found, scan } = collect(m);
  step(m, { 0: { act: "punch" }, 1: {} }); scan();
  assert.equal(a.action, "aerial_elbow");
  let target = null, start;
  for (let i = 0; i < 240 && !found.misses.length; i++) {
    if (a.age === 2 && !target) {
      start = { x: a.airFrom.x, z: a.airFrom.z };
      target = { x: a.airFrom.toX, z: a.airFrom.toZ };
      b.x = -4; b.z = -3; // the receiver leaves after the launch
    }
    if (target && a.airFrom) assert.deepEqual([a.airFrom.toX, a.airFrom.toZ], [target.x, target.z]);
    step(m, { 0: {}, 1: {} }); scan();
  }
  assert.ok(target, "the launch recorded its landing point");
  assert.equal(found.hits.length, 0, "no invisible hit on a receiver who left");
  assert.equal(found.misses.length, 1, "exactly one miss resolution");
  assert.equal(b.hp, 100, "no free damage");
  const contact = found.misses[0].contact;
  assert.ok(contact, "the dive-miss carries its contact record");
  assert.equal(contact.kind, "aerial");
  assert.equal(contact.outcome, "evaded");
  assert.deepEqual([contact.x, contact.z], [a.x, a.z], "the record names the actual touchdown");
  const mark=m.marks.findLast(e=>e.t===contact.t);
  assert.deepEqual([contact.x,contact.z],[mark.x,mark.z]);
  const dx=target.x-start.x,dz=target.z-start.z;
  const ratio=.43/Math.hypot(dx,dz);
  assert.ok(Math.abs(contact.x-(target.x-dx*ratio))<1e-6);
  assert.ok(Math.abs(contact.z-(target.z-dz*ratio))<1e-6);
  const landed = Math.hypot(a.x - target.x, a.z - target.z);
  const homed = Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(landed < homed, `the diver should land closer to the launch aim (${landed.toFixed(2)}) than the receiver (${homed.toFixed(2)})`);
});

test("live framing widens for a perch: climber, challenger and lane in frame", () => {
  const m = { version: 39, tick: 50, pin: null, lock: null, result: null, events: [] };
  const climber = { x: 5.5, z: 4.0, outside: false, mode: "perched", hp: 90 };
  const challenger = { x: 3.4, z: 2.6, outside: false, mode: "ready", hp: 100 };
  const cue = exchangeCinema(m, [climber, challenger]);
  assert.equal(cue.kind, "perch");
  assert.ok(cue.dolly > 0, "the frame pulls back for the perch");
  assert.ok(cue.focusY > 0, "the frame lifts to the climber");
  const phone = exchangeCinema(m, [climber, challenger], true);
  assert.equal(phone.kind, "perch");
  assert.ok(phone.dolly < cue.dolly, "portrait framing scales the move, never crops the lane by kind");
});
