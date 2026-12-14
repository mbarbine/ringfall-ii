// tests/wreckage.test.js
import {gripTicks} from "../src/chain.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import {
  setPieces,
  landingAt,
  recordLanding,
  heldPiece,
  updatePiece,
} from "../src/environment.js";
import { packFrame, readFrame } from "../src/broadcast.js";
import { fighters, moves } from "../src/league.js";
const quiet = [{}, {}];
function advance(m, n) {
  for (let i = 0; i < n; i++) step(m, quiet);
}
function take(m) {
  step(m, [{ act: "grapple" }, {}]);
  step(m, [{ act: "prop" }, {}]);
  if(m.options.mode!=="training") {
    assert.equal(m.players[0].commit.act,"prop");
    advance(m,31);
  }
  assert.equal(m.players[0].mode, "carrier");
}
test("steer a real carry into a table, complete its drill, and preserve the intact pre-impact replay", () => {
  const m = createMatch({ rules:25, mode: "training", drill: "wreckage", venue: "dome" });
  assert.equal(m.options.venue, "backstage");
  take(m);
  for (
    let i = 0;
    i < 170 && !landingAt(m, m.players[0].x, m.players[0].z - 1.36, false);
    i++
  )
    step(m, [{ z: -1 }, {}]);
  const intact = packFrame(m);
  step(m, [{ act: "punch" }, {}]);
  advance(m, 85);
  assert.equal(m.result?.method, "Drill complete");
  assert.ok(m.table.broken);
  assert.equal(m.events.find((e) => e.type === "break")?.prop, "table");
  assert.ok(m.players[1].hp < 90);
  const seen = readFrame(createMatch(m.options), packFrame(m));
  assert.ok(seen.table.broken);
  assert.equal(seen.marks.length, 1);
  assert.equal(intact.broken, false);
  assert.equal(intact.marks.length, 0);
});
test("a lift from the mat costs stamina, feels heavier with a bigger receiver and has a timed escape", () => {
  const sample = (id) => {
    const m = createMatch({ ids: ["chad", id] });
    const [a, b] = m.players;
    a.x = 0;
    b.x = 0.9;
    b.mode = "down";
    b.duration = 160;
    step(m, [{ act: "prop" }, {}]);
    advance(m, 16);
    step(m, [{ z: -1 }, {}]);
    return m;
  };
  const light = sample("sonny"),
    heavy = sample("wrecking_ball");
  assert.ok(light.players[0].speed > heavy.players[0].speed);
  assert.ok(light.players[0].stamina > heavy.players[0].stamina);
  advance(light, 7);
  step(light, [{}, { act: "grapple" }]);
  assert.equal(light.players[0].mode, "stun");
  assert.equal(light.players[1].mode, "sidestep");
});
test("a ringside carry powerbomb can cross the ropes and break the announce table from inside", () => {
  const m = createMatch({ venue: "dome" }),
    [a, b] = m.players;
  a.x = 5.2;
  b.x = 5.48;
  a.z = b.z = 0;
  take(m);
  advance(m, 20);
  for (let i = 0; i < 9; i++) step(m, [{ x: 1 }, {}]);
  step(m, [{ act: "punch" }, {}]);
  advance(m, 65);
  assert.ok(b.outside);
  assert.ok(m.table.broken);
  assert.ok(a.outside === false);
});
test("all scenery footprints break once and empty court records a bounded surface impact", () => {
  for (const venue of [
    "dome",
    "backstage",
    "underground",
    "yard",
    "turkey_dome",
  ]) {
    const m = createMatch({ venue }),
      [a, b] = m.players;
    const emit = (m, type, from, to, label) => {
      const e = { type, label };
      m.events.push(e);
      return e;
    };
    for (const obj of setPieces(venue)) {
      Object.assign(b, { x: obj.x, z: obj.z, outside: obj.outside });
      const p = recordLanding(m, a, b, 1, emit);
      assert.equal(p, obj.kind, venue + obj.kind);
      assert.equal(landingAt(m, b.x, b.z, b.outside), null);
    }
    b.x = b.z = 0;
    b.outside = false;
    for (let i = 0; i < 16; i++) recordLanding(m, a, b, 1, emit);
    assert.equal(m.marks.length, 12);
    assert.equal(
      m.events.filter((e) => e.type === "break").length,
      setPieces(venue).length,
    );
  }
});
test("one wrestler owns loose gear; real swings spend durability and a thrown bin has a swept travel path", () => {
  const m = createMatch({ rules:25, venue: "backstage" }),
    [a, b] = m.players,
    chair = m.objects.find((o) => o.kind === "chair");
  Object.assign(a, { x: chair.x, z: chair.z });
  Object.assign(b, { x: chair.x + 0.87, z: chair.z });
  step(m, [{ act: "prop" }, { act: "prop" }]);
  assert.ok(heldPiece(m, 0));
  assert.ok(!heldPiece(m, 1));
  advance(m, 19);
  step(m, [{ act: "punch" }, {}]);
  advance(m, 65);
  assert.equal(heldPiece(m, 0).uses, 2);
  assert.ok(b.hp < 100);
  step(m, [{ act: "prop" }, {}]);
  assert.ok(!heldPiece(m, 0));
  const bin = m.objects.find((o) => o.kind === "bin");
  Object.assign(a, { x: bin.x, z: bin.z, stamina: 70 });
  Object.assign(b, { x: bin.x + 2.35, z: bin.z });
  step(m, [{ act: "prop" }, {}]);
  advance(m, 19);
  const hp = b.hp;
  step(m, [{ act: "kick" }, {}]);
  assert.ok(m.objects.find((o) => o.kind === "bin").flight);
  advance(m, 33);
  assert.ok(b.hp < hp);
  assert.equal(m.objects.find((o) => o.kind === "bin").flight, null);
});
test("three perch buttons have separate airborne moves, a miss leaves a mark, and old input tapes still use a missile kick", () => {
  for (const [act, id] of [
    ["punch", "aerial_elbow"],
    ["kick", "aerial_kick"],
    ["jump", "aerial"],
  ]) {
    const m = createMatch(),
      [a, b] = m.players;
    a.mode = "perched";
    a.age = 35;
    a.x = 0;
    b.x = 2;
    step(m, [{ act }, {}]);
    assert.equal(a.action, id);
    advance(m, 100);
    assert.ok(
      m.events.some((e) => e.type === "dive-hit"),
      id,
    );
    assert.ok(m.marks.length);
  }
  const miss = createMatch();
  miss.players[0].mode = "perched";
  step(miss, [{ act: "jump" }, {}]);
  const b = miss.players[1];
  b.mode = "dodge";
  b.duration = 100;
  advance(miss, 60);
  assert.ok(miss.events.some((e) => e.type === "dive-miss"));
  const old = createMatch({ rules: 3 });
  old.players[0].mode = "perched";
  step(old, [{ act: "punch" }, {}]);
  assert.equal(old.players[0].action, "aerial_kick");
  assert.equal(old.objects, undefined);
});
test("confirmed two-hit clinches select a roster-authored chain finisher; world packets omit unchanged geometry", () => {
  for(const rules of [25,38,39]) {
    const selected = new Set();
    for (const id of ["chad", "sonny", "mondo", "vex"]) {
      const m = createMatch({ rules, ids: [id, "dale"] }),
        [a, b] = m.players;
      a.x = 0;
      b.x = 0.9;
      a.combo = { target: 1, code: "PP", until: 96 };
      step(m, [{ act: "grapple" }, {}]);
      const release=rules===39?"throw":rules===38?"grapple":"kick";
      step(m, [{ act:release }, {}]);
      if(rules===39) {
        assert.equal(a.gripLink,"PP");
        assert.equal(a.pendingPresses.length,1);
        assert.equal(a.pendingPresses[0].command.act,release);
        assert.equal(a.inputReceipts.at(-1).status,"queued");
      } else assert.equal(a.commit.act,release);
      advance(m,rules>=38?gripTicks(m)-1:31);
      assert.ok(fighters[id].style.powerMoves.includes(a.action),rules+" / "+id+" / "+a.action);
      selected.add(a.action);
      assert.ok(m.events.some((e) => e.type === "chain-slam"));
      if(rules===39) {
        assert.equal(a.pendingPresses.length,0);
        assert.equal(a.inputReceipts.at(-1).status,"started");
      }
      const patch = packFrame(m, 0, m.objects, m.marks);
      assert.equal(patch.objects, undefined);
      assert.equal(readFrame(m, patch).objects, m.objects);
    }
    assert.ok(selected.size >= 2);
  }
});

test("house challenges belong to the wrestler who earned them, survive a loss, and keep prior venue records", async () => {
  const { earnedSpot, collectSpot, landingSoreness } =
    await import("../src/house.js");
  assert.ok(
    earnedSpot("backstage", {
      type: "break",
      label: "Through the table",
      slot: 0,
      target: 1,
    }),
  );
  assert.equal(
    earnedSpot("backstage", {
      type: "break",
      label: "Through the table",
      slot: 0,
      target: 0,
    }),
    false,
  );
  assert.deepEqual(
    collectSpot({ wins: ["yard"], spots: ["yard"] }, "dome", {
      houseSpots: [0],
      result: { winner: 1 },
    }),
    ["yard", "dome"],
  );
  assert.deepEqual(
    collectSpot({ wins: ["yard"] }, "dome", { houseSpots: [1] }),
    [],
  );
  const state = { sell: { t: 30, weight: 0.82, duration: 300 } };
  assert.ok(landingSoreness(state, 40) > landingSoreness(state, 215));
  assert.equal(landingSoreness(state, 340), 0);
});

test("five distinct house spots unlock a playable rotating Cup, and only a title win advances the wrestler's record", async () => {
  const { houseSpots, cupQualified, finishBooking, federationCup } =
    await import("../src/house.js");
  let visit = { wins: ["yard"] };
  for (const venue of Object.keys(houseSpots)) {
    assert.equal(federationCup("chad", visit), null);
    visit = finishBooking(visit, {
      options: { venue },
      result: { winner: 1 },
      houseSpots: [0],
    });
  }
  assert.ok(cupQualified(visit));
  const options = federationCup("chad", visit),
    m = createMatch(options);
  assert.equal(m.options.format, "best-of-three");
  assert.equal(m.options.difficulty, "hard");
  assert.notEqual(m.options.ids[1], "chad");
  assert.equal(
    finishBooking(visit, { ...m, result: { winner: 1 } }, true).cups,
    0,
  );
  const next = finishBooking(visit, { ...m, result: { winner: 0 } }, true);
  assert.equal(next.cups, 1);
  assert.deepEqual(next.wins, ["yard"]);
  assert.notEqual(federationCup("chad", next).ids[1], options.ids[1]);
  assert.equal(visit.cups, 0);
  assert.equal(cupQualified({ spots: Array(5).fill("yard") }), false);
});
