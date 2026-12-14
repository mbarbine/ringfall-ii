// src/running.js
import { easeInOut } from "./rhythm.js";

export const inStride = f => f.runTicks>18 || f.rebound>0 || f.coast>0;

// Stopping chest to chest is a deliberate tie-up. A live sprint or
// rope return can still drive through at the same distance.
export const canDrive = (f,gap) => f.runTicks>18 || f.rebound>0 || (f.coast>0 && gap>1.12);

// A thumb leaving the stick and the attack button landing need not occur
// on the same tick. Guard and a deliberate reversal end the option early.
export function coastTicks(f,input,rules=0) {
  if (input.guard || f.vx*input.x + f.vz*input.z < -.4) return 0;
  if (f.runTicks>18 || (rules>=33 && f.runTicks>=9 && f.speed>3.2)) return 6;
  return Math.max(0,(f.coast??0)-1);
}

export const crossing = f => f.mode === "ring-in" || f.mode === "ring-out";

export function crossingPlan(f, v, input) {
  if (!v.ring) return;
  const dx = Math.abs(f.x) - v.x, dz = Math.abs(f.z) - v.z;
  const sx = Math.sign(f.x), sz = Math.sign(f.z);
  const near = Math.max(dx,dz);
  const outward = Math.max(dx > -1 ? input.x*sx : -1, dz > -1 ? input.z*sz : -1);
  if (f.outside) {
    if (near > 1.55) return;
  } else {
    if (near < -1 || (outward < .3 && (Math.min(dx,dz) > -.66 || Math.hypot(input.x,input.z) > .3))) return;
  }
  const xSide = dx > dz;
  const x = xSide ? sx : 0, z = xSide ? 0 : sz;
  const tx = f.outside ? Math.min(v.x-.6,Math.max(-v.x+.6,f.x)) : x ? x*(v.x+.86) : f.x;
  const tz = f.outside ? Math.min(v.z-.6,Math.max(-v.z+.6,f.z)) : z ? z*(v.z+.86) : f.z;
  return {x:f.x,z:f.z,tx,tz,angle:Math.atan2(x,z)+(f.outside?Math.PI:0)};
}

export function crossStep(f) {
  const { x,z,tx,tz } = f.cross;
  const u = f.age / f.duration;
  const t = easeInOut((u-.09)/.79);
  f.x = x + (tx-x)*t;
  f.z = z + (tz-z)*t;
  if (u >= .52) f.outside = f.mode === "ring-out";
  return u >= 1;
}

export function crossingHeight(f) {
  const t = f.age / f.duration;
  return -.67 * (f.mode === "ring-out" ? easeInOut((t-.45)/.4) : 1-easeInOut((t-.1)/.43));
}

export function springOff(f, x, z) {
  const nx = x !== f.x ? -Math.sign(f.x) : 0, nz = z !== f.z ? -Math.sign(f.z) : 0;
  const n = Math.hypot(nx,nz);
  const toward = -(nx*f.vx + nz*f.vz)/n;
  if (toward < 1.6) return false;
  // Preserve a little tangential velocity on diagonal approaches.
  const speed = Math.min(6,Math.max(4.5,toward*1.18));
  f.launch = {x:nx ? nx*speed/n : f.vx*.43, z:nz ? nz*speed/n : f.vz*.43, age:0};
  f.rebound = 70;
  f.angle = Math.atan2(f.launch.x,f.launch.z);
  return true;
}

export function reboundInput(f,input) {
  if (!f.launch) return input;
  const launch = f.launch = { ...f.launch, age:f.launch.age + 1 };
  if (launch.age > 48 || input.guard || input.act) {
    f.launch = null;
    return input;
  }
  const k = easeInOut(launch.age / 8);
  const speed = Math.hypot(launch.x,launch.z);
  const strafe = (input.x*launch.z-input.z*launch.x)/speed;
  const turn = strafe * .39;
  const x = (launch.x+turn*launch.z)/speed;
  const z = (launch.z-turn*launch.x)/speed;
  return { ...input, run:true, x:x*k, z:z*k };
}
