// src/press-pose.js
import { Vector3, Quaternion } from "three";
import { aimAt, solveChain } from "./contact.js";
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
  const pitch = mix(style.lean * 0.52, 0.77, drop) + (phase.rules>=39?.43:.53) * cross - 0.17 * bridge;
  const compress = drop * (1 - cross);
  const chestHeight = receiver * 0.15 + h * 0.093 - 0.012 * pressure;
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
        // Keep the hooked knee on the foot side of the pelvis. Pulling
        // the femur across the belt put the knee inside the other hip.
        return [side * (0.14 - .08 * up), -1 + .79 * up, 0.045 + up + 0.33 * free];
      return [0.06 * side, -1 + 0.17 * up, -.09 + 0.95 * up - 0.34 * free];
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

// Keep the palm planted without driving the fingertips into the floor.
function plantHand(actor, arm, side, weight) {
  const finger=actor.bones[side<0 ? "leftMiddle1" : "rightMiddle1"];
  if (!finger) return;
  arm.tip.getWorldPosition(origin);
  finger.getWorldPosition(target).sub(origin).normalize();
  pole.set(.6*side,.06,.8).applyQuaternion(turn);
  aimAt(arm.tip,finger,target.lerp(pole,weight).add(origin));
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
      // An effort pulse keeps both supports. The actual kick-out releases
      // the shoulder push and mat post together with the paired pose.
      const push = easeInOut((t - .55) / .43) *
        (actor.rules>=39 && !phase.exit ? 1 : 1 - bridge);
      if (push && c.arm) {
        const shoulder = partner.contacts[side === 1 ? 1 : 0].arm.upper;
        shoulder.getWorldPosition(target);
        target.y += .045 + .047 * phase.pressure;
        if(near && actor.rules>=31) {
          // Reach the outside of the deltoid instead of burying a wrist
          // at the shoulder joint when the cover compresses.
          target.addScaledVector(pole.set(c.side,0,-.2).applyQuaternion(turn),.071);
          target.y+=.046;
        }
        if (!near) {
          c.arm.upper.getWorldPosition(target);
          target.addScaledVector(pole.set(c.side,0,.35).applyQuaternion(turn), .44);
          target.y = actor.root.position.y + .080;
        }
        c.arm.tip.getWorldPosition(origin);
        target.lerp(origin, 1 - push);
        pole.set(c.side, .18, .39).applyQuaternion(turn);
        solveChain(c.arm, target, pole);
        if (!near) plantHand(actor,c.arm,c.side,push);
        else if(actor.rules>=31) {
          const finger=actor.bones[c.side<0?"leftMiddle1":"rightMiddle1"];
          if(finger) {
            c.arm.tip.getWorldPosition(origin);
            finger.getWorldPosition(target).sub(origin).normalize();
            pole.set(-.42*c.side,.61,.31).applyQuaternion(turn).normalize();
            aimAt(c.arm.tip,finger,target.lerp(pole,push).add(origin));
          }
        }
      }
      if(!near && c.leg) {
        // Ground the free heel while the opposite leg is drawn up.
        const leg=c.leg;
        leg.tip.getWorldPosition(origin);
        target.copy(c.ankle);
        target.x+=.06*c.side;
        target.z=-.05;target.y-=.014;
        actor.root.localToWorld(target);
        target.lerp(origin,1-easeInOut(t/.28));
        pole.set(c.side*.19,1,.05).applyQuaternion(turn);
        solveChain(leg,target,pole);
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
      // Build the two lower triangles from their measured lengths.
      // Knees settle first, then the toes take the remaining weight.
      const settle=easeInOut((cross-.19)/.81);
      if(settle) {
        leg.upper.getWorldPosition(origin);
        actor.root.worldToLocal(origin);
        const kneeY=.108,bootY=phase.rules>=39?.132:.203;
        const thigh=Math.sqrt(Math.max(0,leg.first**2-(origin.y-kneeY)**2));
        const shin=Math.sqrt(Math.max(0,leg.second**2-(bootY-kneeY)**2));
        const opening=phase.rules>=39?(near?.42:.23):(near?.59:.29);
        pole.set(origin.x+c.side*Math.sin(opening)*(thigh+shin),bootY,
          origin.z-Math.cos(opening)*(thigh+shin));
        actor.root.localToWorld(pole);
        target.lerp(pole,settle);
      }
      pole.set(c.side * (0.14 + 0.34 * drop)*(1-settle), -drop, 1 - drop).applyQuaternion(turn);
      leg.tip.getWorldPosition(origin);
      target.lerp(origin, 1 - easeInOut(t / 0.23));
      solveChain(leg, target, pole);
      footQ.setFromAxisAngle(axisX, (phase.rules>=39?.25:.67) * drop);
      leg.tip.quaternion.copy(leg.lower.getWorldQuaternion(inverse).invert())
        .multiply(turn).multiply(footQ).multiply(c.footRest);
    }
    if (!c.arm || !caught) continue;
    const arm = c.arm;
    const release=actor.rules>=39 && !phase.exit ? 0 : bridge;
    const weight = easeInOut((t - 0.29) / 0.47) * (1 - release);
    if (!weight) continue;
    arm.upper.getWorldPosition(origin);
    actor.root.worldToLocal(origin);
    const post=actor.rules>=33 && !near;
    target.set(origin.x+c.side*(post?.214:near?.14:.08),.080,
      post?.748:(phase.rules>=39?.92:.83)+.05*cross);
    actor.root.localToWorld(target);
    if (near) {
      caught.lower.getWorldPosition(origin);
      if(actor.rules>=33) {
        // Catch behind the bend, not through the centre of the shin.
        origin.lerp(caught.upper.getWorldPosition(pole),.122);
        origin.addScaledVector(pole.set(c.side,0,0).applyQuaternion(turn),.069);
      }
      // The modern grip already targets the rear knee surface. Applying
      // the old joint-centre offset again pushes the palm off the leg.
      if(actor.rules<39) {
        origin.y -= 0.061;
        origin.x -= 0.077 * Math.sin(actor.root.rotation.y);
        origin.z -= 0.077 * Math.cos(actor.root.rotation.y);
      }
      target.lerp(origin, lift);
    }
    arm.tip.getWorldPosition(origin);
    target.lerp(origin, 1 - weight);
    pole.set(c.side, -0.28, near ? -0.4 : 0.24).applyQuaternion(turn);
    solveChain(arm, target, pole);
    if (!near) plantHand(actor,arm,c.side,weight);
  }
}

// The rig's bind height does not predict where a rotated rib cage lands.
// Seat the two torsos before either wrist or trailing boot is solved.
const offset=new Vector3(), chest=new Vector3(), hip=new Vector3(), head=new Vector3();
export function fitGroundContact(actor,partner,f) {
  const cover=actor.press?.owner;
  const back=f.action==="senton";
  const dive=(back || f.action==="head_plunge") && f.mode==="mat" && !f.matPlay?.evade;
  if(!partner || (!cover && !dive))return;
  const pressure=cover?actor.press.pressure:0;
  const weight=cover?easeInOut((actor.press.cross-.46)/.54)*
    (actor.rules>=39 && !actor.press.exit ? 1 : 1-actor.press.bridge):
    easeInOut((f.age-24)/12)*(1-easeInOut((f.age-45)/16));
  if(!weight)return;
  partner.bones.chest.getWorldPosition(chest);
  partner.bones.pelvis.getWorldPosition(hip);
  actor.bones.head.getWorldPosition(head);
  // Keep the contact on the upper half of the trunk. The open hand and
  // the opponent's hooked knee remain available to the two arm chains.
  target.copy(chest).lerp(hip,cover?.09:.24);
  if(cover) {
    actor.bones.chest.getWorldPosition(origin);
    target.y+=.309-.012*pressure;
    if(actor.rules>=39 && !actor.press.exit)target.y+=.044*actor.press.bridge;
    offset.subVectors(target,origin);
    offset.y=Math.max(offset.y,chest.y+.248-head.y);
    if(actor.rules>=33) {
      // Shift the owner's head away from the defending shoulder and the
      // lifted knee before solving either wrist against the new position.
      partner.bones.head.getWorldPosition(origin);
      pole.subVectors(head,origin);
      pole.y=0;
      const gap=pole.length();
      if(gap<.36 && gap>.001)offset.addScaledVector(pole,(.36-gap)*.6/gap);
      offset.y=Math.max(offset.y,chest.y+.286-head.y);
    }
    offset.clampLength(0,actor.rules>=33?.161:.125);
  } else if(back) {
    actor.bones.chest.getWorldPosition(origin);
    target.y+=.319;
    offset.subVectors(target,origin);
    offset.y=Math.max(offset.y,chest.y+.214-head.y);
    offset.clampLength(0,actor.rules>=39?.28:.23);
  } else {
    target.y+=.255;
    // Close the remaining lateral gap on the plunge without pulling a missed dive back.
    offset.subVectors(target,head).clampLength(0,actor.rules>=39?.335:.27);
  }
  actor.root.getWorldQuaternion(inverse).invert();
  actor.pivot.position.addScaledVector(offset.applyQuaternion(inverse),weight);
  actor.pivot.updateWorldMatrix(true,true);
}
