import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step, bot } from "../src/simulation.js";
import { roster, moves } from "../src/league.js";
import { motion, movement, recoveryPose } from "../src/motion.js";
import {
  directions,
  throwChoice,
  choreography,
  standingStrike,
} from "../src/movebook.js";
import { recipes, hitBalance, recoverBalance } from "../src/impact.js";
import {
  packFrame,
  readFrame,
  sampleFrame,
  Highlight,
} from "../src/broadcast.js";
import { circuitCard, advanceRun, venueBooking } from "../src/circuit.js";
import { design, attributes } from "../src/creations.js";
import {gripTicks} from "../src/chain.js";
const quiet = { 0: {}, 1: {} };
function pair(options = {}) {
  const m = createMatch(options);
  m.players[0].x = 0;
  m.players[1].x = 0.85;
  return m;
}
function attack(m, id) {
  const [a, b] = m.players;
  Object.assign(a, {
    mode: "attack",
    target: 1,
    action: id,
    age: Math.ceil(moves[id].anticipationDuration * 60),
    duration: 120,
    hit: false,
    angle: Math.PI / 2,
    strikeKey: "K",
  });
  step(m, [{},{guard:b.guard}]);
  return b;
}
test("every ordinary standing roster kick leaves a fresh opponent upright; sustained pressure earns a fall", () => {
  const kickIDs = new Set(roster.flatMap((f) => f.kicks));
  for (const id of kickIDs) {
    const p = attack(pair(), id);
    assert.equal(p.mode, "stun", id);
    assert.ok(p.hp < 100 && p.poise > 0, id);
  }
  const m = pair(),
    [a, b] = m.players;
  let hits = 0;
  while (b.mode !== "down" && hits++ < 8) {
    b.mode = "ready";
    b.x = 0.85;
    attack(m, "roundhouse");
  }
  assert.equal(b.mode, "down");
  assert.ok(hits >= 3);
  const fresh = pair(),
    v = attack(fresh, "low_kick");
  assert.equal(v.reaction.zone, "leg");
  const x = v.x;
  step(fresh, quiet);
  assert.ok(v.x > x && v.x < x + 0.15);
  const before = v.poise;
  v.mode = "ready";
  for (let i = 100; i < 145; i++) recoverBalance(v, i);
  assert.ok(v.poise > before);
  assert.equal(attack(pair({ rules: 1 }), "roundhouse").mode, "down");
});
test("roster silhouettes, advances and recoveries include distinct authored young variants", () => {
  assert.equal(Object.keys(motion).length, 23);
  const signals = new Set(
    roster.map((f) => {
      const m = movement(f.id, 41, 0.32, 2.4, 76);
      return JSON.stringify([
        m.guard,
        m.stagger,
        m.sway,
        m.height,
        m.strideLength,
        recoveryPose(m.recovery, 0.53, m.lead),
        m.recoveryTicks,
      ]);
    }),
  );
  assert.equal(signals.size, roster.length);
});
test("every published directional move is selectable and every signature has authored timing", () => {
  const styles = new Set();
  for (const f of roster) {
    const all = new Set();
    for (const guard of [false, true])
      for (const [x, z] of [
        [0, 0],
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ])
        for (const act of ["punch", "kick", "grapple"]) {
          const id = throwChoice(f.id, { x, z, guard, act });
          all.add(id);
          styles.add(choreography(id));
          assert.ok(moves[id]);
        }
    assert.equal(all.size, new Set(f.style.powerMoves).size);
  }
  assert.equal(styles.size, 11);
  assert.equal(Object.keys(recipes).length, 14);
});
test("original confirmed-hit recipe selects the actual named finisher; guards and whiffs earn no credit", () => {
  const m = pair();
  const f = m.players[0];
  for (const act of ["punch", "punch", "kick"]) {
    f.x = 0;
    m.players[1].x = 0.85;
    step(m, { 0: { act }, 1: {} });
    if (act === "kick") assert.equal(f.action, recipes.PPK.move);
    for (let i = 0; i < 90 && f.mode !== "ready"; i++) step(m, quiet);
  }
  assert.equal(f.combo.code, "PPK");
  assert.ok(m.events.some((e) => e.label === recipes.PPK.name));
  const blocked = pair();
  blocked.players[1].guard = true;
  blocked.players[1].angle = -Math.PI / 2;
  attack(blocked, "roundhouse");
  assert.equal(blocked.players[0].combo, null);
  assert.ok(!blocked.players[0].confirmed);
});
test("commitment exposes a timed counter, while a powered tie-up consumes hype", () => {
  const m = pair({rules:25}),
    a = m.players[0],
    b = m.players[1];
  step(m, { 0: { act: "grapple" }, 1: {} });
  step(m, { 0: { act: "punch" }, 1: {} });
  assert.equal(a.commit.act,"punch");
  for(let t=1;t<gripTicks(m);t++)step(m,quiet);
  assert.equal(a.mode,"throw");
  for (let i = 0; i < 6; i++) step(m, quiet);
  step(m, { 0: {}, 1: { act: "grapple" } });
  assert.equal(a.mode, "stun");
  assert.equal(b.mode, "ready");
  const fin = pair({rules:25});
  fin.players[0].hype = 100;
  step(fin, { 0: { act: "grapple" }, 1: {} });
  step(fin, { 0: { act: "action" }, 1: {} });
  assert.equal(fin.players[0].commit.act,"action");
  assert.equal(fin.players[0].hype,100);
  for(let t=1;t<gripTicks(fin);t++)step(fin,quiet);
  assert.equal(fin.players[0].action, "signature_chad");
  assert.equal(fin.players[0].hype, 0);
});
test("best-of-three resets a fall and ends at two, sprint ends on its short clock", () => {
  const m = pair({ format: "best-of-three" });
  for (let round = 1; round <= 2; round++) {
    m.players[1].hp = 1;
    attack(m, "roundhouse");
    assert.equal(m.score[0], round);
    assert.equal(m.phase, round === 1 ? "live" : "result");
    if (round === 1) {
      assert.equal(m.players[1].hp, 100);
      m.players[0].x = 0;
      m.players[1].x = 0.85;
    }
  }
  assert.equal(m.result.winner, 0);
  const sprint = pair({ format: "sprint" });
  assert.equal(sprint.limit, 3600);
  sprint.tick = 3599;
  step(sprint, quiet);
  assert.equal(sprint.result.method, "Time decision");
});
test("bot observations change its guard prediction, retaining deterministic match behavior", () => {
  const m = pair({ difficulty: "hard" }),
    [a, b] = m.players;
  a.guard = true;
  for (let i = 0; i < 12; i++) {
    b.aiUntil = 0;
    bot(m, b);
    m.tick++;
  }
  assert.ok(b.scout.guard > 0.83);
  a.guard = false;
  a.mode = "attack";
  a.action = "jab";
  for (let i = 0; i < 20; i++) {
    b.aiUntil = 0;
    bot(m, b);
    m.tick++;
  }
  assert.ok(b.scout.strike > 0.9 && b.scout.guard < 0.08);
});
test("five title wins make a champion, retries preserve the stage and a custom build has a bounded tradeoff", () => {
  let records = {};
  for (let stage = 0; stage < 5; stage++) {
    const card = circuitCard("dale", stage);
    assert.notEqual(card.ids[0], card.ids[1]);
    assert.equal(advanceRun(records, "dale", stage, 1).stage, stage);
    records.dale = advanceRun(records, "dale", stage, 0);
  }
  assert.deepEqual(records.dale, { stage: 0, titles: 1 });
  const custom = design({
    name: "Circuit Ace",
    base: "chad",
    motion: "sonny",
    build: "flyer",
    color: "#7042aa",
    trim: "#eebc78",
  });
  const m = pair({ designs: [custom, null] });
  assert.deepEqual(m.players[0].stats, attributes("chad", custom));
  assert.deepEqual(createMatch(m.options).players[0].design, custom);
  assert.equal(design({ ...custom, build: "cheat" }), null);
});
test("compact frames interpolate through the short side of a turn and highlights preserve historical contact", () => {
  const m = pair(),
    a = structuredClone(m),
    clips = new Highlight();
  clips.record(m);
  for (let i = 0; i < 66; i++) {
    step(m, quiet);
    clips.record(m);
  }
  attack(m, "high_kick");
  clips.record(m);
  const tick = m.tick;
  for (let i = 0; i < 137; i++) {
    step(m, quiet);
    clips.record(m);
  }
  assert.equal(clips.best.event.t, tick);
  assert.ok(clips.at(tick - 4).players[1].hp > clips.at(tick).players[1].hp);
  const packed = packFrame(m),
    b = readFrame(a, packed);
  assert.equal(b.tick, m.tick);
  assert.equal(b.players[1].hp, m.players[1].hp);
  assert.ok(JSON.stringify(packed).length < JSON.stringify(m).length * 0.65);
  a.players[0].angle = 3.13;
  b.players[0].angle = -3.13;
  assert.ok(Math.abs(sampleFrame(a, b, b.tick * 0.5).players[0].angle) > 3.1);
});

test("Brawl enforces the standing ten-count, three separate recovery beats and one comeback", () => {
  const m = pair({ format: "brawl" }),
    [a, b] = m.players;
  b.mode = "down";
  step(m, { 0: { act: "action" }, 1: {} });
  assert.equal(m.pin, null);
  b.hp = 1;
  b.mode = "ready";
  attack(m, "roundhouse");
  assert.equal(m.standCount.defender, 1);
  const recover = structuredClone(m);
  for (let i = 0; i < 600; i++) step(m, quiet);
  assert.equal(m.result.method, "Standing ten-count");
  assert.equal(m.result.winner, 0);
  for (let i = 0; i < 320 && recover.standCount; i++)
    step(recover, {
      0: {},
      1: { act: (i + 1) % 60 >= 39 && (i + 1) % 60 <= 48 ? "action" : null },
    });
  assert.equal(recover.standCount, null);
  assert.equal(recover.players[1].hp, 22);
  assert.equal(recover.players[1].comeback, true);
  const d = recover.players[1];
  d.hp = 1;
  d.mode = "ready";
  d.x = 0.85;
  recover.players[0].x = 0;
  attack(recover, "roundhouse");
  for (let i = 0; i < 600; i++) step(recover, { 0: {}, 1: { act: "action" } });
  assert.equal(recover.result.method, "Standing ten-count");
});
test("showground venues book distinct rivals and staging rules", () => {
  const cards = ["dome", "turkey_dome", "backstage", "yard", "underground"].map(
    (venue) => venueBooking("sonny", venue),
  );
  assert.equal(new Set(cards.map((c) => c.ids[1])).size, 5);
  assert.deepEqual(
    cards.filter((c) => c.format === "brawl").map((c) => c.venue),
    ["backstage", "yard"],
  );
});

test("a defender can take the tie-up, whip the other wrestler into the ropes and answer the return", () => {
  const m = pair({rules:25}),
    [left, right] = m.players;
  step(m, { 0: { act: "grapple" }, 1: {} });
  for (let i = 0; i < 6; i++) step(m, quiet);
  step(m, { 0: {}, 1: { act: "grapple", guard: true } });
  assert.equal(right.mode, "grip");
  assert.equal(left.mode, "held");
  step(m, { 0: {}, 1: { act: "grapple", run: true, x: -1 } });
  assert.equal(left.mode, "whipped");
  assert.ok(left.whip);
  const replay = structuredClone(m);
  for (const bout of [m, replay]) {
    let returnShot = false;
    for (let t = 0; t < 190; t++) {
      const [runner, opponent] = bout.players;
      const close =
        Math.hypot(runner.x - opponent.x, runner.z - opponent.z) < 1.55;
      const key = runner.whip?.returning && close ? "punch" : null;
      step(bout, { 0: { act: key }, 1: {} });
      if (runner.action === "rebound") returnShot = true;
    }
    assert.ok(bout.events.some((e) => e.type === "rope"));
    assert.ok(returnShot);
    assert.ok(bout.players[1].hp < 100);
  }
  assert.deepEqual(m, replay);
});

test("the archived standing move list retains every published catalog choice", () => {
  for (const f of roster) {
    const all = new Set();
    for (const [x, z] of [
      [0, 0],
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ])
      for (const guard of [false, true])
        for (const act of ["kick", "punch"]) {
          const input = { x, z, guard, act },
            m = pair({ ids: [f.id, "dale"],rules:20 });
          step(m, { 0: input, 1: {} });
          const id = standingStrike(f.id, input);
          assert.equal(m.players[0].action, id);
          all.add(id);
        }
    assert.ok(all.size >= 15, f.id);
  }
});

test("a broadcast fall scored in flight clears the launch before the next round",()=>{
  const m=createMatch({rules:39,ids:["nova","atlas"],format:"best-of-three",
    venue:"turkey_dome",seed:4189226897,difficulty:"hard"});
  let airborneFall=false;
  while(!m.result && m.tick<m.limit){
    const airborne=m.players[1].flight;
    step(m);
    if(airborne && m.events.some(e=>e.t===m.tick && e.type==="round" && e.slot===1)){
      airborneFall=true;
      assert.equal(m.players[1].mode,"ready");
      assert.equal(m.players[1].action,null);
      assert.equal(m.players[1].flight,null);
    }
  }
  assert.ok(airborneFall);
  assert.ok(m.result);
});
