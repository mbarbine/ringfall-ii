// Contact targets and joint angles are render-only. Replays and online rooms own the match clock.
import { moves } from "./league.js";
import { strikeZone } from "./impact.js";
import { choreography } from "./movebook.js";
import { Quaternion, Vector3 } from "three";

const hip = new Vector3(),
  joint = new Vector3(),
  end = new Vector3();
const direction = new Vector3(),
  bend = new Vector3(),
  knee = new Vector3();
const before = new Vector3(),
  after = new Vector3(),
  rotation = new Quaternion();
const inverse = new Quaternion(),
  world = new Quaternion();
const UP = new Vector3(0, 1, 0);
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

function aimAt(bone, child, position) {
  bone.getWorldPosition(joint);
  before.copy(child.getWorldPosition(end)).sub(joint).normalize();
  after.copy(position).sub(joint).normalize();
  rotation.setFromUnitVectors(before, after);
  bone.getWorldQuaternion(world).premultiply(rotation);
  bone.quaternion
    .copy(bone.parent.getWorldQuaternion(inverse).invert())
    .multiply(world);
  bone.updateWorldMatrix(false, false);
}

// A two-segment triangle puts the hand or ankle at its target without stretching the mesh.
export function solveChain(chain, target, pole) {
  const { upper, lower, tip, first, second } = chain;
  upper.getWorldPosition(hip);
  direction.subVectors(target, hip);
  const reach = clamp(
    direction.length(),
    Math.abs(first - second) + 0.0001,
    first + second - 0.0001,
  );
  if (direction.lengthSq() < 1e-8) return;
  direction.normalize();
  bend.copy(pole).addScaledVector(direction, -pole.dot(direction));
  if (bend.lengthSq() < 1e-6)
    bend.crossVectors(
      direction,
      Math.abs(direction.y) < 0.9 ? UP : before.set(1, 0, 0),
    );
  bend.normalize();
  const along = (first * first - second * second + reach * reach) / (2 * reach);
  knee
    .copy(hip)
    .addScaledVector(direction, along)
    .addScaledVector(
      bend,
      Math.sqrt(Math.max(0, first * first - along * along)),
    );
  aimAt(upper, lower, knee);
  aimAt(lower, tip, target);
}

function bindChain(bones, side, names) {
  const [upper, lower, tip] = names.map((name) => bones[side + name]);
  if (!upper || !lower || !tip) return null;
  upper.getWorldPosition(hip);
  lower.getWorldPosition(joint);
  tip.getWorldPosition(end);
  return {
    upper,
    lower,
    tip,
    first: hip.distanceTo(joint),
    second: joint.distanceTo(end),
  };
}

export function bindContacts(bones) {
  return ["left", "right"].map((side, i) => {
    const leg = bindChain(bones, side, ["Thigh", "Shin", "Foot"]);
    const arm = bindChain(bones, side, ["UpperArm", "Forearm", "Hand"]);
    const ankle = leg?.tip.getWorldPosition(new Vector3()) ?? new Vector3();
    return {
      side: i ? 1 : -1,
      leg,
      arm,
      ankle,
      footRest: leg?.tip.getWorldQuaternion(new Quaternion()),
      anchor: new Vector3(),
      takeoff: new Vector3(),
      placed: new Vector3(),
      phase: null,
    };
  });
}

const stance = 0.53;
const ideal = new Vector3(),
  goal = new Vector3(),
  pole = new Vector3(),
  rootQ = new Quaternion();
export function plantFeet(actor, f, tick) {
  const style = actor.motion;
  const strideLength = style?.strideLength ?? 0.86;
  const moving = f.speed > 0.1 && ["ready", "carrier"].includes(f.mode);
  const grounded =
    [
      "ready",
      "grip",
      "held",
      "throw",
      "attack",
      "stun",
      "taunt",
      "carrier","lock","trapped",
    ].includes(f.mode) && moves[f.action]?.category !== "aerial";
  const old = actor.lastGround;
  const discontinuity =
    !old ||
    tick < old.tick ||
    tick - old.tick > 12 ||
    Math.hypot(f.x - old.x, f.z - old.z) > 0.75 ||
    old.grounded !== grounded;
  const distance = old ? Math.hypot(f.x - old.x, f.z - old.z) : 0;
  if (distance > 0.001 && !discontinuity)
    actor.travel.set((f.x - old.x) / distance, 0, (f.z - old.z) / distance);
  const turn = actor.root.getWorldQuaternion(rootQ);
  for (const foot of actor.contacts) {
    if (!foot.leg) continue;
    if (!grounded || (f.mode === "attack" && actor.kickingSide === foot.side)) {
      foot.phase = null;
      continue;
    }
    ideal.copy(foot.ankle);
    ideal.x += foot.side * (style?.width ?? 0);
    ideal.z += foot.side * (moving ? 0.025 : (style?.stagger ?? 0.105));
    actor.root.localToWorld(ideal);
    const phase = (f.distance / strideLength + (foot.side < 0 ? 0.2 : 0.7)) % 1;
    if (discontinuity || foot.phase === null) {
      foot.anchor.copy(ideal);
      foot.takeoff.copy(ideal);
      foot.placed.copy(ideal);
    }
    if (moving) {
      if (phase < stance) {
        if (foot.phase !== null && phase < foot.phase)
          foot.anchor.copy(foot.placed);
        foot.placed.copy(foot.anchor);
      } else {
        if (foot.phase === null || foot.phase < stance)
          foot.takeoff.copy(foot.placed);
        const u = (phase - stance) / (1 - stance);
        goal
          .copy(ideal)
          .addScaledVector(
            actor.travel,
            ((1 - u) * (1 - stance) + stance * 0.5) * strideLength,
          );
        foot.placed.lerpVectors(foot.takeoff, goal, u * u * (3 - 2 * u));
        foot.placed.y += (style?.lift ?? 0.11) * Math.sin(Math.PI * u);
      }
    } else {
      // Settle a lifted boot when movement stops. Leave a weight-bearing boot planted.
      if (
        foot.placed.distanceToSquared(ideal) > 0.22 ** 2 ||
        foot.placed.y > ideal.y + 0.002
      )
        foot.placed.lerp(
          ideal,
          1 - Math.exp(-0.32 * Math.max(0, tick - (old?.tick ?? tick))),
        );
      foot.anchor.copy(foot.placed);
      foot.takeoff.copy(foot.placed);
    }
    pole.set(0.09 * foot.side, 0, 1).applyQuaternion(turn);
    solveChain(foot.leg, foot.placed, pole);
    foot.leg.tip.quaternion
      .copy(foot.leg.lower.getWorldQuaternion(inverse).invert())
      .multiply(turn)
      .multiply(foot.footRest);
    foot.phase = phase;
  }
  actor.lastGround = { x: f.x, z: f.z, grounded, tick };
}

const pelvis = new Vector3(),
  saddle = new Vector3();
// Match the elevated receiver's hips to the carrier through the load and lift.
// The release blends back into the step model's authoritative landing point.
export function carryReceiver(receiver, owner, f, family) {
  if (!owner || !receiver.bones.pelvis || !owner.bones.chest) return;
  const carrying = f.mode === "carried";
  const u = carrying
    ? 0.54
    : f.fromCarry
      ? 0.46 + (0.54 * f.age) / f.duration
      : f.age / f.duration;
  const load = carrying ? ease(f.age / 18) : ease(u / 0.22),
    lift = ease((u - 0.13) / 0.42);
  const bridge=f.rear&&f.action==="german_suplex";
  const attached=load*(1-ease(bridge?(u-.69)/.3:(u-.61)/.37));
  if (!attached) return;
  owner.bones.chest.getWorldPosition(saddle);
  owner.root.worldToLocal(saddle);
  const height = { arch: 0.18, lift: 0.26, turn: -0.08, drop: -0.29 }[family];
  const shape = choreography(f.action);
  const overhead =
    shape === "press"
      ? 0.47
      : shape === "stall" || shape === "inverted"
        ? 0.14
        : 0;
  saddle.y += overhead * lift;
  saddle.y += -0.35 * (1 - lift) + lift * height;
  saddle.z += 0.36 * (1 - lift) + (family === "arch" ? -0.06 : 0.16) * lift;
  if(bridge){saddle.z+=.2*lift;saddle.y+=.14*lift;}
  if (shape === "rack") saddle.x += 0.17 * lift;
  saddle.x += (family === "turn" ? 0.29 : 0) * lift;
  if (carrying) {
    saddle.x = 0.085;
    saddle.z = 0.035;
    saddle.y += 0.035;
  }
  owner.root.localToWorld(saddle);
  receiver.root.worldToLocal(saddle);
  receiver.bones.pelvis.getWorldPosition(pelvis);
  receiver.root.worldToLocal(pelvis);
  receiver.pivot.position.addScaledVector(saddle.sub(pelvis), attached);
  receiver.pivot.updateWorldMatrix(false, true);
}

const palm = new Vector3(),
  shoulder = new Vector3(),
  wrist = new Vector3();
export function lockHands(actor, f, partner) {
  const lifting = f.mode === "throw" || f.mode === "assist",
    receiving = f.mode === "thrown";
  if (
    !partner ||
    !["grip","held","throw","thrown","assist","lock"].includes(f.mode)||(["held","thrown"].includes(f.mode)&&f.rear)
  )
    return;
  const u = f.duration ? f.age / f.duration : 0;
  const weight =
    lifting || receiving
      ? clamp(((f.rear?.92:.78)-u)/.23,0,1)
      : clamp((f.age + 1) / 6, 0, 1);
  if (!weight) return;
  for (const [i, contact] of actor.contacts.entries()) {
    const arm = contact.arm,
      opposite = partner.contacts[1 - i].arm;
    if (!arm || !opposite) continue;
    // The lead palm meets the shoulder, the other hand cups the upper arm.
    opposite.upper.getWorldPosition(shoulder);
    opposite.lower.getWorldPosition(palm).lerp(shoulder, i ? 0.83 : 0.37);
    if(((f.rear&&f.mode==="grip")||f.mode==="lock")&&partner.bones.pelvis){
      partner.bones.pelvis.getWorldPosition(shoulder);
      partner.root.worldToLocal(shoulder);
      shoulder.x+=contact.side*.175;
      shoulder.y+=f.mode==="lock"?.36:.17;
      shoulder.z+=.065;
      partner.root.localToWorld(shoulder);
      palm.lerp(shoulder,f.mode==="lock"?1:ease((f.age-3)/14));
    }
    if (lifting && partner.bones.pelvis) {
      // During the hoist the carrier's hands move down to the receiver's hips.
      partner.bones.pelvis.getWorldPosition(shoulder);
      partner.root.worldToLocal(shoulder);
      shoulder.x+=contact.side*(f.rear?.15:-.15);
      partner.root.localToWorld(shoulder);
      palm.lerp(shoulder,f.rear?1:ease((u-.03)/.29));
    }
    arm.tip.getWorldPosition(wrist);
    palm.lerp(wrist, 1 - weight);
    pole
      .set(contact.side, -0.6, -0.3)
      .applyQuaternion(actor.root.getWorldQuaternion(rootQ));
    solveChain(arm, palm, pole);
  }
}

// The visible striking limb follows the opponent through the contact frames.
export function strikeContact(actor, f, partner, opponent) {
  if (
    f.mode !== "attack" ||
    !partner ||
    !opponent ||
    f.outside !== opponent.outside ||
    ["down", "out", "dodge", "jump", "thrown"].includes(opponent.mode)
  )
    return;
  const move = moves[f.action];
  if (
    !move ||
    !["quick", "heavy"].includes(move.category) ||
    /headbutt|head_bop|knee|wizard/.test(f.action)
  )
    return;
  const time = f.age / 60 - move.anticipationDuration;
  const weight =
    ease((time + 0.095) / 0.095) * (1 - ease((time - 0.045) / 0.15));
  if (!weight) return;
  const dx = opponent.x - f.x,
    dz = opponent.z - f.z;
  const forward = dx * Math.sin(f.angle) + dz * Math.cos(f.angle),
    sideways = dx * Math.cos(f.angle) - dz * Math.sin(f.angle);
  if (
    forward <= 0 ||
    Math.abs(sideways) > 0.62 ||
    Math.hypot(dx, dz) > Math.min(2.65, move.maximumRange)
  )
    return;
  const contact = actor.contacts[actor.strikeSide < 0 ? 0 : 1];
  const chain = actor.kickingSide ? contact?.leg : contact?.arm;
  const zone = strikeZone(f.action);
  const guardSide = actor.strikeSide < 0 ? "left" : "right";
  const bone = opponent.guard
    ? (partner.bones[guardSide + "Hand"] ?? partner.bones.chest)
    : zone === "head"
      ? partner.bones.head
      : zone === "leg"
        ? partner.bones.leftShin
        : partner.bones.chest;
  if (!chain || !bone) return;
  bone.getWorldPosition(palm);
  const front = opponent.guard ? 0.024 : zone === "head" ? 0.071 : 0.11;
  palm.x -= front * Math.sin(f.angle);
  palm.z -= front * Math.cos(f.angle);
  if (zone === "head" && !opponent.guard) {
    palm.x += actor.strikeSide * 0.052 * Math.cos(f.angle);
    palm.z -= actor.strikeSide * 0.052 * Math.sin(f.angle);
  }
  chain.tip.getWorldPosition(wrist);
  palm.lerp(wrist, 1 - weight);
  pole
    .set(
      contact.side * (actor.kickingSide ? 0.23 : 1),
      actor.kickingSide ? 0 : -0.62,
      actor.kickingSide ? 1 : -0.3,
    )
    .applyQuaternion(actor.root.getWorldQuaternion(rootQ));
  solveChain(chain, palm, pole);
}

function ease(value) {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}
export function throwPose(pivot, family, u, receiver) {
  const load = Math.sin(Math.PI * clamp(u / 0.36, 0, 1));
  const rise = ease((u - 0.13) / 0.42);
  const fall = ease((u - 0.6) / 0.4);
  const lift = rise * (1 - fall);
  const roll = family === "turn" ? 1 : family === "arch" ? -0.42 : 0.16;
  if (receiver) {
    const height = { arch: 1.03, lift: 1.14, turn: 0.81, drop: 0.48 }[family];
    pivot.position.y = -0.09 * load + height * lift + 0.16 * fall;
    pivot.rotation.x =
      0.25 * load -
      { arch: 2.6, lift: -0.12, turn: 1.13, drop: 0.78 }[family] * lift -
      1.49 * fall;
    pivot.rotation.z = roll * 0.7 * lift;
    pivot.rotation.y = roll * 0.48 * lift;
  } else {
    pivot.position.y =
      -0.09 - 0.15 * load + 0.06 * lift - 0.13 * Math.sin(fall * Math.PI);
    pivot.rotation.x =
      0.27 * load +
      (family === "arch" ? -0.52 : 0.19) * lift +
      0.26 * Math.sin(fall * Math.PI);
    pivot.rotation.y = roll * 0.59 * lift;
    pivot.rotation.z = -roll * 0.16 * lift;
  }
}
