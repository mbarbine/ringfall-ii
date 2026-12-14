// src/grappling.js
import { easeInOut as ease } from "./rhythm.js";

// Both wrestlers feel the same change in pressure, in facing local frames.
export function tieUp(pivot, f, separation, tick, rules) {
  const release = f.rear ? 1 : ease((f.duration-f.age)/10);
  const hold = ease(f.age / (f.rear ? 8 : 10))*release;
  const owner = f.mode === "grip";
  const pulse = Math.sin(tick * .133) * .73 + Math.sin(tick * .24) * .27;
  const drive = (owner ? 1 : -1) * pulse;
  const settle = Math.max(0, separation - (f.rear ? .72 : rules>=26?.698:.79));
  pivot.position.z += (settle * .50 + drive * .042) * hold;
  pivot.position.y -= hold * ((owner ? .093 : .065) + drive * .036);
  pivot.rotation.x = hold * (f.rear ? (owner ? .19 : .27) : (owner ? .132 : .092) + drive * .034);
  if (!f.rear) {
    pivot.rotation.y = hold * ((owner ? -.12 : .1) + drive * .1);
    pivot.rotation.z = hold * (.061 + .038 * pulse);
    return { advance: settle*(rules>=38?.42:.5), release };
  }
}

// Keep the centre of mass below standing throughout these two moves. A drag
// turns around the near shoulder while a trip removes the supporting foot.
export function lowPose(pivot, f, u, owner) {
  const drag = f.action === "arm_drag", side = f.dragSide || 1;
  const load = ease(u / .32);
  const tilt = ease((u - (drag ? .18 : .27)) / (drag ? .69 : .64));
  const seat = ease((u - .64) / .36);
  const torque = Math.sin(Math.PI * tilt);
  if (owner) {
    const sink = load * (1 - .41 * seat);
    pivot.position.set(side * (drag ? -.17 : -.25) * sink,
      -.085 - (drag ? .31 : .25) * sink, -.068 - .31 * load + .32 * tilt);
    pivot.rotation.set(.105 + (drag ? .36 : .41) * sink,
      side * ((drag ? -.26 : -.22) * load + (drag ? 1 : .33) * tilt), side * (drag ? -.11 * torque : .055 * sink), "YXZ");
  } else {
    pivot.position.set(side * (drag ? -.22 : .13) * torque,
      -.07 - .1 * load + .30 * tilt + .065 * torque, -.075 * torque);
    pivot.rotation.set(.12 * (1 - tilt) - Math.PI / 2 * tilt,
      -side * (drag ? .44 : .09) * torque, side * (drag ? .56 : -.14) * torque, "XYZ");
  }
  // Keep Euler order local to this pose, including when a replay seeks back.
  pivot.rotation.reorder("XYZ");
}

export function fallLimb(f, u, part, s) {
  const near = s === -f.dragSide;
  const drag = f.action === "arm_drag";
  const sweep = Math.sin(Math.PI * ease((u - .16) / .80));
  const reach = ease((u - .22) / .59);
  if (part === "Thigh")
    return [s * (.13 + .22*sweep), -1 + (near ? .68 : .38)*sweep,
      .04 + (near && !drag ? 1.62 : .78)*sweep];
  if (part === "Shin")
    return [s * .07, -1, .01 + (near && !drag ? .36 : -.36)*sweep];
  if (part === "UpperArm")
    return [s * (.24 + .64*reach), -.22 - .72*reach, .83 - .76*reach + sweep*.32];
  return [s * (.34*reach - .13), .37 - 1.27*reach, .72 - .7*reach + .41*sweep];
}
