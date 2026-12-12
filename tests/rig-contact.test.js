// tests/rig-contact.test.js
// Measure the fitted skeletons with the same inputs and pose order as the arena.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildActor, pose } from "../src/actors.js";
import { strikeContact } from "../src/contact.js";
import art from "../src/data/visuals.json" with { type: "json" };
import { roster } from "../src/league.js";
import { signaturePhase, throwStage } from "../src/performance.js";
import { createMatch, step } from "../src/simulation.js";

async function rig(id, creation = null) {
  const bytes = await readFile(new URL("../public" + art.fighters[id].model, import.meta.url));
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const { scene } = await new GLTFLoader().parseAsync(data, "");
  return buildActor(id, scene, { creation });
}

const position = (bone) => bone.getWorldPosition(new Vector3());

function hook(actor, opponent, x, guard, range = 1.1, stride = 1, angle = Math.PI / 2) {
  const m = createMatch({ ids: [actor.id, opponent.id] });
  const [a, b] = m.players;
  a.x = -(b.x = Math.sin(angle) * range * 0.5);
  a.z = -(b.z = Math.cos(angle) * range * 0.5);
  a.angle = angle;
  b.angle = angle + Math.PI;
  const label = [actor.id, opponent.id, x, guard, range, stride].join(" / ");
  for (let tick = 0; tick < 20; tick++) {
    step(m, [tick === 0 ? { act: "punch", x } : {}, { guard }]);
    if (m.tick % stride && !a.hit) continue;
    pose(actor, a, m.tick, b);
    pose(opponent, b, m.tick, a);
    strikeContact(actor, a, opponent, b);
    if (!a.hit) continue;
    assert.equal(m.events.at(-1).type, guard ? "block" : "punch");
    assert.equal(m.tick, 12, label);
    assert.equal(a.action, x > 0 ? "right_hook" : "left_hook", label);
    for (const foot of actor.contacts)
      assert.ok(Math.abs(position(foot.leg.tip).y - foot.ankle.y) < 0.006, label);
    const arm = actor.contacts[x > 0 ? 1 : 0].arm;
    const wrist = position(arm.tip);
    const target = guard
      ? opponent.bones[x > 0 ? "leftHand" : "rightHand"]
      : opponent.bones.head;
    assert.ok(wrist.distanceTo(position(arm.upper)) <= arm.first + arm.second + 1e-5);
    const heads = position(actor.bones.head).distanceTo(position(opponent.bones.head));
    assert.ok(heads > 0.23, label + " head clearance " + heads);
    const gap = wrist.distanceTo(position(target));
    assert.ok(gap > (guard ? 0.065 : 0.14), label + " penetrates target");
    return gap;
  }
  assert.fail("No contact for " + actor.id);
}

function walk(actor, stride, height, slide) {
  const f = createMatch({ ids: [actor.id, "dale"] }).players[0];
  Object.assign(f, { angle: 0, x: 0, speed: 2.4 });
  const marks = [null, null];
  for (let tick = 0; tick <= 120; tick += stride) {
    f.distance = f.z = tick * 0.04;
    pose(actor, f, tick);
    for (const [i, foot] of actor.contacts.entries()) {
      if (tick < 30 || foot.phase >= 0.53) {
        marks[i] = null;
        continue;
      }
      const ankle = position(foot.leg.tip);
      marks[i] ??= ankle;
      height.push(Math.abs(ankle.y - foot.ankle.y));
      slide.push(ankle.distanceTo(marks[i]));
    }
  }
}

function report(name, samples) {
  assert.ok(samples.length && samples.every(Number.isFinite));
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.ceil(samples.length * 0.95) - 1];
  const mm = (v) => Math.round(v * 1000);
  console.log(name, samples.length, "samples, p95", mm(p95), "mm, max", mm(samples.at(-1)), "mm");
  return { p95, max: samples.at(-1) };
}

test("roster footwork and both hooks against the shortest and tallest rigs", async () => {
  const sorted = roster.toSorted((a, b) => a.physics.standingHeightM - b.physics.standingHeightM);
  const opponents = [await rig(sorted[0].id), await rig(sorted.at(-1).id)];
  const clean = [], guard = [], height = [], slide = [];
  for (const { id } of roster) {
    const actor = await rig(id);
    for (const stepSize of [1, 2, 3]) walk(actor, stepSize, height, slide);
    for (const opponent of opponents) {
      for (const side of [-1, 1]) {
        clean.push(hook(actor, opponent, side, false));
        guard.push(hook(actor, opponent, side, true));
      }
    }
    actor.release();
  }
  for (const opponent of opponents) opponent.release();
  const head = report("Wrist to head joint", clean);
  const block = report("Wrist to facing guard wrist", guard);
  const lift = report("Support ankle height error", height);
  const drift = report("Support ankle travel", slide);
  assert.equal(clean.length, roster.length * 4);
  assert.equal(guard.length, clean.length);
  assert.ok(head.p95 < 0.20 && head.max < 0.23);
  assert.ok(block.p95 < 0.11 && block.max < 0.13);
  assert.ok(lift.max < 0.002 && drift.max < 0.002);
  assert.ok(slide.length > 4000);
});

test("custom builds keep the facing hand through a rotated, sparsely sampled step", async () => {
  const build = (motion) => ({ build: "powerhouse", motion, color: "#41203a", trim: "#eadf44" });
  const small = await rig("chelsea", build("wrecking_ball"));
  const tall = await rig("atlas", build("vex"));
  for (const [actor, opponent] of [[small, tall], [tall, small]]) {
    for (const x of [-1, 1]) {
      for (const angle of [0, -2.3]) {
        assert.ok(hook(actor, opponent, x, false, 1.1, 3, angle) < 0.25);
        assert.ok(hook(actor, opponent, x, true, 1.1, 2, angle) < 0.14);
      }
    }
  }
  small.release();
  tall.release();
});

test("all signature pairs and carried releases sample the same pose clock", () => {
  for (const { id } of roster) {
    const action = "signature_" + id;
    for (const fromCarry of [false, true]) {
      for (const age of [0, 6, 25, 48, 60, 61]) {
        const u = Math.min(1, age / 60);
        const expected = signaturePhase(action, fromCarry ? 0.46 + 0.54 * u : u);
        assert.equal(throwStage({ action, age, duration: 60, fromCarry }), expected);
      }
    }
  }
});
