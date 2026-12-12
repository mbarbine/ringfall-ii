// tests/championship.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch, step, HZ} from "../src/simulation.js";
import {packFrame, readFrame} from "../src/broadcast.js";
import {resetAt, fallBreak} from "../src/endurance.js";

const card = {format:"ironman-5", seed:3};
test("five-minute card scores full CPU bouts on one clock, including a draw", () => {
  const outcomes = new Set();
  // A broader draw sample keeps the scoring check independent of a single matchup.
  for (let seed=1;seed<=20;seed++) {
    const m = createMatch({...card, seed});
    const falls = [0,0];
    while (m.tick < 300 * HZ && !m.result) {
      step(m);
      if (m.intermission?.t === m.tick) falls[m.intermission.slot]++;
    }
    assert.equal(m.tick, 18000);
    assert.deepEqual(falls, m.score);
    assert.ok(falls[0] + falls[1] >= 3);
    const winner = falls[0] === falls[1] ? null : Number(falls[0] < falls[1]);
    assert.equal(m.result.winner, winner);
    assert.equal(m.result.method, "Iron Man · " + falls.join("–"));
    outcomes.add(winner);
  }
  assert.deepEqual(outcomes, new Set([null,0,1]));
  assert.equal(createMatch({...card,rules:7}).options.format, "standard");
  assert.equal(createMatch({...card,mode:"online"}).options.format, card.format);
  assert.equal(createMatch({...card,mode:"training"}).options.format, "standard");
});

test("fall transitions preserve scouting and broadcast visible wear, clear queued moves and respect the bell", () => {
  const m = createMatch(card);
  while (!m.intermission && m.tick < m.limit) step(m);
  const {t} = m.intermission, score = [...m.score];
  const atBell = structuredClone(m);
  atBell.tick = atBell.limit - 1;
  atBell.intermission.t = atBell.tick;
  step(atBell);
  assert.equal(atBell.result.tick, 18000);
  assert.deepEqual(atBell.score, score);
  const remote = old => readFrame(old, JSON.parse(JSON.stringify(packFrame(m))));
  const shown = remote(createMatch(card));
  assert.deepEqual(shown.intermission, m.intermission);
  const first = m.players[0];
  first.wear = [.6,.4];
  first.buffer = {act:"kick"};
  const mash = [{act:"punch",x:1},{act:"grapple"}];
  while (m.tick < t + resetAt - 1) step(m,mash);
  assert.equal(m.players[0], first);
  step(m,mash);
  assert.notEqual(m.players[0], first);
  assert.equal(m.players[0].buffer,null);
  assert.deepEqual(remote(shown).players[0].wear,first.wear);
  assert.deepEqual(m.players[0].scout,first.scout);
  while (m.tick < t + fallBreak - 1) step(m,mash);
  assert.ok(m.players.every(f=>f.hp === 100 && f.mode === "ready"));
  assert.deepEqual(m.score, score);
  step(m,mash);
  assert.ok(!remote(shown).intermission);
  assert.equal(m.players[0].mode,"attack");
});
