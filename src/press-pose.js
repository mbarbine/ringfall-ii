// src/press-pose.js
import { Vector3, Quaternion } from "three";
import { solveChain } from "./contact.js";
import { easeInOut } from "./rhythm.js";
import { fighters } from "./league.js";

const mix = (a, b, t) => a + (b - a) * t;
const target = new Vector3(), origin = new Vector3(), pole = new Vector3();
const inverse = new Quaternion(), turn = new Quaternion(), footQ = new Quaternion();
const axisX = new Vector3(1, 0, 0);

export function pressPhase(f) {
  if (!f.pressSide) return null;
  const exit = f.mode === "peel" || f.mode === "kickout";
  const owner = f.mode === "cover" || f.mode === "peel";
  if (!exit && !owner && f.mode !== "covered") return null;
  const elapsed = exit ? f.age / f.duration : 0;
  const t = exit ? 1 - elapsed : Math.min(1, f.age / (f.duration - 180));
  const drop = easeInOut((t - 0.18) / 0.7);
  const cross = easeInOut((t - 0.39) / 0.61);
  const lift = exit ? 1 - easeInOut(elapsed / 0.74) : easeInOut((t - 0.51) / 0.47);
  const bridge = exit ? Math.sin(Math.PI * Math.min(1, elapsed / 0.65)) ** 2 : 0;
  const pressure = exit ? 0 : Math.sin(Math.max(0, f.age - f.duration + 180) * Math.PI / 30);
  return { owner, exit, elapsed, t, drop, cross, lift, bridge, pressure, side: f.pressSide };
}

export function pressBody(pivot, f, other, phase, style) {
  const { owner, drop, cross, side, bridge, pressure, elapsed } = phase;
  const h = fighters[f.id].physics.standingHeightM;
  if (!owner) {
    const rise = easeInOut((elapsed - 0.26) / 0.74);
    const brace = Math.sin(Math.PI * rise);
    pivot.rotation.set(mix(-Math.PI / 2, style.lean * 0.52, rise) + 0.52 * brace,
      -side * brace * 0.36, side * brace * 0.45);
    pivot.rotateY(side * (bridge * .53 + pressure * .067));
    pivot.position.x += side * .031 * pressure;
    pivot.position.y = mix(h * 0.068, style.height, rise) + bridge * 0.15 - 0.22 * brace;
    return;
  }
  const receiver = fighters[other?.id]?.physics.standingHeightM ?? h;
  const pitch = mix(style.lean * 0.52, 0.77, drop) + 0.60 * cross - 0.17 * bridge;
  const compress = drop * (1 - cross);
  const chestHeight = receiver * 0.17 + h * 0.099 - 0.016 * pressure;
  pivot.position.x += side * .023 * pressure;
  // Fold about the hips first. The rib cage travels across the shoulder
  // line only after the near knee is low enough to take the load.
  pivot.rotation.set(pitch, 0, -side * (0.13 * compress + 0.24 * bridge));
  pivot.position.y = mix(style.height - 0.23 * compress,
    chestHeight - 0.75 * h * Math.cos(pitch), cross) + 0.09 * bridge;
  pivot.position.z = mix(-0.25 * compress, 0.66 - 0.75 * h * Math.sin(pitch), cross);
}

export function pressLimb(phase, part, side, x, y, z) {
  const { owner, drop, cross, lift, bridge, elapsed } = phase;
  const near = side === -phase.side;
  if (!owner) {
    const free = easeInOut((elapsed - 0.27) / 0.73);
    if (part === "Thigh" || part === "Shin") {
      const up = near ? lift : bridge * .42 + .13 * Math.max(0, phase.pressure);
      if (part === "Thigh")
        return [side * (0.14 + 0.1 * up), -1 + 1.54 * up, 0.045 + up + 0.33 * free];
      return [0.06 * side, -1 + 0.43 * up, 0.02 + 0.94 * up - 0.34 * free];
    }
    return [x, y, z + bridge * 0.81 + 0.63 * free];
  }
  const settle = drop * (1 - cross);
  if (part === "Thigh")
    return [side * (0.17 + (near ? 0.48 : 0.18) * drop), -1 + 0.55 * settle,
      0.3 + 1.6 * settle + (near ? 0.43 : 0.18) * cross];
  if (part === "Shin")
    return [side * 0.15, -1, -0.34 - 0.8 * settle + 0.18 * cross];
  if (part === "UpperArm") return [side * 0.42, -0.7 + 0.45 * drop, 0.55 + drop];
  return [-side * 0.2, 0.65 - 0.5 * drop, 0.8 + drop];
}

// Called after both poses. A moving rig supplies the landmark on each
// frame, including slow motion, partial snapshots and custom builds.
export function bracePress(actor, partner) {
  const phase = actor.press;
  if (!phase || !partner) return;
  const { side, drop, cross, lift, t, bridge } = phase;
  actor.root.getWorldQuaternion(turn);
  const caught = partner.contacts[side === 1 ? 0 : 1].leg;
  for (const c of actor.contacts) {
    const near = c.side === -side;
    if (!phase.owner) {
      const u = easeInOut((phase.elapsed - 0.18) / 0.5);
      // A defender pushes at the moving shoulder and braces the other
      // palm against the mat. The bridge unwinds both constraints.
      const push = easeInOut((t - .55) / .43) * (1 - bridge);
      if (push && c.arm) {
        const shoulder = partner.contacts[side === 1 ? 1 : 0].arm.upper;
        shoulder.getWorldPosition(target);
        target.y += .045 + .047 * phase.pressure;
        if (!near) {
          c.arm.upper.getWorldPosition(target);
          target.addScaledVector(pole.set(c.side,0,.35).applyQuaternion(turn), .44);
          target.y = actor.root.position.y + .069;
        }
        c.arm.tip.getWorldPosition(origin);
        target.lerp(origin, 1 - push);
        pole.set(c.side, .18, .39).applyQuaternion(turn);
        solveChain(c.arm, target, pole);
      }
      if (u && c.leg) {
        c.leg.tip.getWorldPosition(origin);
        target.copy(c.ankle);
        target.x += c.side * actor.motion.width;
        target.z += c.side * actor.motion.stagger;
        actor.root.localToWorld(target);
        target.lerp(origin, 1 - u);
        target.y = Math.max(target.y, c.ankle.y);
        pole.set(c.side * 0.21, 1 - u, u).applyQuaternion(turn);
        solveChain(c.leg, target, pole);
        c.leg.tip.quaternion.copy(c.leg.lower.getWorldQuaternion(inverse).invert())
          .multiply(turn).multiply(c.footRest);
      }
      continue;
    }
    if (c.leg) {
      const { leg } = c;
      target.copy(c.ankle);
      target.x += c.side * (0.06 + (near ? 0.33 : 0.18) * drop);
      target.z += (near ? 0.14 : -0.13) * (1 - drop) - (near ? 0.49 : 0.71) * drop;
      const stride = actor.motion.swing * (near ? 1 : -1);
      const step = actor.motion.travel * (1 - cross) * easeInOut(t / 0.25);
      target.y += 0.135 * drop + 0.11 * step * Math.max(0, stride);
      actor.root.localToWorld(target);
      target.addScaledVector(actor.travel, 0.2 * step * stride);
      pole.set(c.side * (0.14 + 0.34 * drop), -drop, 1 - drop).applyQuaternion(turn);
      leg.tip.getWorldPosition(origin);
      target.lerp(origin, 1 - easeInOut(t / 0.23));
      solveChain(leg, target, pole);
      footQ.setFromAxisAngle(axisX, 0.83 * drop);
      leg.tip.quaternion.copy(leg.lower.getWorldQuaternion(inverse).invert())
        .multiply(turn).multiply(footQ).multiply(c.footRest);
    }
    if (!c.arm || !caught) continue;
    const arm = c.arm;
    const weight = easeInOut((t - 0.29) / 0.47) * (1 - bridge);
    if (!weight) continue;
    arm.upper.getWorldPosition(origin);
    actor.root.worldToLocal(origin);
    target.set(origin.x + c.side * (near ? 0.14 : 0.08), 0.065, 0.83 + 0.05 * cross);
    actor.root.localToWorld(target);
    if (near) {
      caught.lower.getWorldPosition(origin);
      origin.y -= 0.075;
      origin.x -= 0.077 * Math.sin(actor.root.rotation.y);
      origin.z -= 0.077 * Math.cos(actor.root.rotation.y);
      target.lerp(origin, lift);
    }
    arm.tip.getWorldPosition(origin);
    target.lerp(origin, 1 - weight);
    pole.set(c.side, -0.28, near ? -0.4 : 0.24).applyQuaternion(turn);
    solveChain(arm, target, pole);
  }
}
