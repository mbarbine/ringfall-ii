// Measure render-space joint positions so an input replay cannot hide a sliding support foot.
import assert from "node:assert/strict";
import test from "node:test";
import { Bone, Group, Object3D, Vector3 } from "three";
import {
  bindContacts,
  carryReceiver,
  plantFeet,
  solveChain,
  throwPose,
} from "../src/contact.js";

function legs() {
  const root = new Group(),
    body = new Group(),
    bones = {};
  root.add(body);
  for (const [side, x] of [
    ["left", -0.15],
    ["right", 0.15],
  ]) {
    const thigh = new Bone(),
      shin = new Bone(),
      foot = new Bone();
    body.add(thigh);
    thigh.add(shin);
    shin.add(foot);
    thigh.position.set(x, 0.82, 0);
    shin.position.y = -0.46;
    foot.position.y = -0.3;
    Object.assign(bones, {
      [side + "Thigh"]: thigh,
      [side + "Shin"]: shin,
      [side + "Foot"]: foot,
    });
  }
  root.updateMatrixWorld(true);
  const contacts = bindContacts(bones);
  body.position.y = -0.1;
  return { root, contacts, travel: new Vector3() };
}

test("a support ankle stays on its world-space mark while the fighter travels", () => {
  const actor = legs();
  const f = { x: 0, z: 0, mode: "ready", distance: 0, speed: 2.4 };
  const tip = actor.contacts[0].leg.tip;
  const mark = new Vector3(),
    measured = new Vector3();
  for (let tick = 0; tick <= 7; tick++) {
    f.distance = f.z = tick * 0.04;
    actor.root.position.z = f.z;
    plantFeet(actor, f, tick);
    tip.getWorldPosition(measured);
    if (tick === 0) mark.copy(measured);
    assert.ok(mark.distanceTo(measured) < 0.001);
  }
});

test("two-bone solve reaches a grip without stretching at reachable and unreachable targets", () => {
  const { leg } = legs().contacts[0];
  const target = new Vector3(-0.2, 0.28, 0.29),
    pole = new Vector3(0, 0, 1);
  solveChain(leg, target, pole);
  assert.ok(
    leg.tip.getWorldPosition(new Vector3()).distanceTo(target) < 0.0001,
  );
  target.y = 4;
  solveChain(leg, target, pole);
  assert.ok(
    Math.abs(
      leg.upper
        .getWorldPosition(new Vector3())
        .distanceTo(leg.tip.getWorldPosition(new Vector3())) -
        leg.first -
        leg.second,
    ) < 0.001,
  );
});

test("four throw families have different silhouettes and meet the same grounded fall pose", () => {
  const silhouettes = new Set();
  for (const family of ["arch", "lift", "turn", "drop"]) {
    const pivot = new Object3D();
    throwPose(pivot, family, 0.55, true);
    silhouettes.add(
      [pivot.position.y, pivot.rotation.x, pivot.rotation.z].join(","),
    );
    throwPose(pivot, family, 1, true);
    assert.equal(pivot.position.y, 0.13);
    assert.equal(pivot.rotation.x, -Math.PI / 2);
    assert.equal(Math.abs(pivot.rotation.z), 0);
  }
  assert.equal(silhouettes.size, 4);
});

test("a carried pelvis stays over the carrier at the apex and releases at landing", () => {
  const owner = { root: new Group(), bones: { chest: new Bone() } };
  owner.root.position.set(2, 0, -1);
  owner.root.rotation.y = 1.1;
  owner.root.add(owner.bones.chest);
  owner.bones.chest.position.y = 1.35;
  const receiver = {
    root: new Group(),
    pivot: new Group(),
    bones: { pelvis: new Bone() },
  };
  receiver.root.add(receiver.pivot);
  receiver.pivot.add(receiver.bones.pelvis);
  receiver.root.position.set(2.8, 0, -1.1);
  receiver.root.rotation.y = 3.8;
  receiver.bones.pelvis.position.y = 1.04;
  const apex = { action: "powerbomb", age: 27, duration: 45 };
  throwPose(receiver.pivot, "lift", 0.6, true);
  carryReceiver(receiver, owner, apex, "lift");
  const actual = owner.root.worldToLocal(
    receiver.bones.pelvis.getWorldPosition(new Vector3()),
  );
  assert.ok(actual.distanceTo(new Vector3(0, 1.543, 0.34)) < 0.001);
  throwPose(receiver.pivot, "lift", 1, true);
  receiver.pivot.position.x = receiver.pivot.position.z = 0;
  const landing = receiver.bones.pelvis.getWorldPosition(new Vector3());
  carryReceiver(receiver, owner, { age: 45, duration: 45 }, "lift");
  assert.ok(
    receiver.bones.pelvis.getWorldPosition(new Vector3()).distanceTo(landing) <
      0.001,
  );
});
