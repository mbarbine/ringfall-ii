// tests/sightline.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { exchangeYaw } from "../src/director.js";
import { createMatch, step } from "../src/simulation.js";
import { venues } from "../src/league.js";

function projectedGap(x, z, yaw) {
  return Math.abs(x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(.01, Math.hypot(x, z));
}

test("the automatic camera separates a close pair from every starting heading", () => {
  for (let i = 0; i < 360; i++) {
    const angle = Math.PI * i / 180;
    const x = 1.7 * Math.cos(angle), z = 1.7 * Math.sin(angle);
    const yaw = exchangeYaw(x, z, null, 1/60);
    assert.ok(projectedGap(x, z, yaw) > .89, `heading ${i}`);
    assert.equal(exchangeYaw(-x, -z, null, 1/60), yaw);
  }
});

test("crossovers hold their flank, respect pauses and limit rotation after a dropped frame", () => {
  for (const sign of [1, -1]) {
    let yaw = exchangeYaw(sign * .02, 1, null, 1/60);
    for (const x of [-.01, .01, -.04, 0, .04]) {
      yaw = exchangeYaw(x, 1, yaw, 1/60);
      assert.equal(Math.sign(yaw), -sign);
    }
    assert.equal(exchangeYaw(0, 0, yaw, 1/60), yaw);
    for (const dt of [0, 1/144, 1/60, 1/30, 1]) {
      const turn = exchangeYaw(-sign, 1, yaw, dt);
      assert.ok(Math.abs(turn - yaw) <= Math.min(.08, dt) * 2.65 + 1e-9);
    }
  }
});

test("the automatic angle keeps at least 90% of scored exchanges clear in 80 seeded bouts", () => {
  // Estimate horizontal spacing under the base camera spring. Special cuts
  // and limb silhouettes still need a rendered check.
  const pairs = [["chad","dale"], ["beer_bandit_bill","atlas"], ["holly_claw","mondo"], ["nova","vex"]];
  const locations = Object.keys(venues);
  const outcomes = new Set(["punch","kick","parry","block"]);
  const damping = 1 - Math.exp(-5.8 / 60);
  let contacts = 0, compressed = 0;
  for (let i = 0; i < 80; i++) {
    const match = createMatch({
      ids: pairs[i % pairs.length], venue: locations[i % locations.length],
      difficulty: "hard", seed: 7190 + i, rules: 14
    });
    let goal, yaw;
    while (!match.result && match.tick < 60 * 330) {
      const before = match.serial;
      step(match);
      const [a, b] = match.players;
      const x = a.x - b.x, z = a.z - b.z;
      goal = exchangeYaw(x, z, goal, 1/60);
      yaw = yaw == null ? goal : yaw + (goal - yaw) * damping;
      if (match.events.some(e => e.n > before && outcomes.has(e.type) && e.outcome)) {
        contacts++;
        if (projectedGap(x, z, yaw) < .60) compressed++;
      }
    }
    assert.ok(match.result, `unfinished seed ${7190 + i}`);
  }
  assert.ok(contacts > 2000, `only ${contacts} samples`);
  assert.ok(compressed / contacts < .10, `${compressed} of ${contacts} contacts foreshortened`);
});

test("a lift cut clears the official on either flank and leaves unobstructed views alone",async()=>{
  const {clearLiftYaw}=await import("../src/director.js");
  for(let i=0;i<360;i++){
    const yaw=i*Math.PI/180;
    for(const depth of [-2,2.1])for(const offset of [-2,-.6,0,.6,2]){
      const x=depth*Math.sin(yaw)+offset*Math.cos(yaw);
      const z=depth*Math.cos(yaw)-offset*Math.sin(yaw);
      const adjusted=clearLiftYaw(yaw,x,z);
      if(depth<0 || Math.abs(offset)>1.08)assert.equal(adjusted,yaw);
      else assert.ok(Math.abs(x*Math.cos(adjusted)-z*Math.sin(adjusted))>=1.0799);
      assert.ok(Math.abs(adjusted-yaw)<=.761);
    }
  }
});
