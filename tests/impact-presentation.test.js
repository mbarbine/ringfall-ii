import assert from "node:assert/strict";
import test from "node:test";
import {selectImpactWash, landingWeight} from "../src/impact-presentation.js";

const players = [{x:1,z:2}, {x:-2,z:3}];
const slam = {t:20,type:"throw",target:1,deck:[-3,4,1.4]};
const hit = {t:20,type:"kick",outcome:"hit",defender:1,zone:"leg",impulse:1.02};

test("the wash is local to the authoritative contact or deck and has a bounded envelope", () => {
  const start = selectImpactWash([slam],20,players);
  const peak = selectImpactWash([slam],24,players);
  const late = selectImpactWash([slam],46,players);
  assert.deepEqual([peak.x,peak.z,peak.height],[-3,4,1.15]);
  assert.ok(start.amount < peak.amount && late.amount < peak.amount);
  assert.ok(peak.amount <= 1);
  assert.equal(selectImpactWash([slam],52,players),null);
  assert.equal(selectImpactWash([slam],19,players),null);
  assert.deepEqual(selectImpactWash([slam],24,players),peak);
});
test("misses, blocks and incidental taps never add a wash", () => {
  assert.equal(selectImpactWash([
    {...slam,outcome:"miss"}, {...slam,outcome:"evade"}, {...slam,outcome:"short"},
    {...hit,outcome:"block"}, {...hit,impulse:.3},
    {t:20,type:"dive-miss",target:1},
  ],24,players),null);
});
test("simultaneous contacts keep a single strongest wash; outside props use their event position", () => {
  const one = selectImpactWash([slam],24,players);
  assert.deepEqual(selectImpactWash([slam,hit],24,players),one);
  const prop = {t:20,type:"break",x:8,z:-3,target:1,impulse:1.2};
  const result=selectImpactWash([prop],24,players);
  assert.deepEqual([result.x,result.z],[8,-3]);
  assert.equal(result.surface,true);
  const strike=selectImpactWash([hit],24,players);
  assert.deepEqual([strike.x,strike.z,strike.height],[-2,3,1.32]);
});

test("landing weight follows the recorded slam power, then the raw impulse", () => {
  assert.equal(landingWeight({}), 1);
  assert.equal(landingWeight({slamPower:1.75}), 1.6);
  assert.equal(landingWeight({slamPower:.97}), .97);
  assert.equal(landingWeight({impulse:.8}), .87);
  assert.equal(landingWeight({impulse:0}), .45);
  assert.equal(landingWeight({impulse:2}), 1.6);
  assert.equal(landingWeight({slamPower:NaN, impulse:.8}), .87);
  assert.equal(landingWeight(null), 1);
});
