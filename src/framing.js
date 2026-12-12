// src/framing.js
import { Box3, Vector3 } from "three";
import { equipment } from "./environment.js";

const bounds = new Box3(), position = new Vector3(), direction = new Vector3();
const landmarks = ["head", "pelvis", "leftFoot", "rightFoot", "leftHand", "rightHand"];

// Root coordinates are at the heels. A grounded fighter's head can be nearly
// two metres away. Frame the actual skeletons, including when scrubbing.
export function replayFrame(actors, target, eye, aspect, axis, floor) {
  bounds.makeEmpty();
  for (const actor of actors)
    for (const name of landmarks)
      bounds.expandByPoint(actor.bones[name].getWorldPosition(position));
  bounds.getCenter(target);
  const height = bounds.max.y - bounds.min.y;
  const span = Math.hypot(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
  const distance = Math.max(3.6, (height + 0.64) * 2.15, (span + 0.6) * 2 / aspect);
  target.y -= 0.14;
  const low = Math.max(0, 1 - (target.y - floor));
  eye.set(Math.sin(axis) * distance, 0.9 + low * 1.66, Math.cos(axis) * distance).add(target);
}

// Fit each point to the safe part of the frustum. Dolly out along the optical
// axis immediately if contact leaves frame, then ease back toward the shot.
export function clearance(camera, actors, dt, prior, replay) {
  camera.updateMatrixWorld(true);
  const tan = Math.tan(camera.fov * Math.PI / 360);
  let retreat = prior * Math.exp(-3.6 * dt);
  for (const actor of actors) {
    for (const name of landmarks) {
      actor.bones[name].getWorldPosition(position).applyMatrix4(camera.matrixWorldInverse);
      const { x, y, z } = position;
      const pad = name === "head" ? 0.19 : 0.11;
      const limit = y < 0 ? (replay ? 0.63 : 0.79) : 0.83;
      retreat = Math.max(retreat, z + (Math.abs(y) + pad) / (tan * limit),
        z + (Math.abs(x) + pad) / (tan * camera.aspect * 0.89));
    }
  }
  camera.position.addScaledVector(camera.getWorldDirection(direction), -retreat);
  return retreat;
}

export function clearOfficial(point, m) {
  function avoid(o, rx, rz) {
    const dx = point.x - o.x, dz = point.z - o.z;
    if (Math.abs(dx) >= rx || Math.abs(dz) >= rz) return;
    if (rx - Math.abs(dx) < rz - Math.abs(dz)) point.x = o.x + (dx < 0 ? -rx : rx);
    else point.z = o.z + (dz < 0 ? -rz : rz);
  }
  if (!m.table.broken) avoid(m.table, 1.56, 0.96);
  for (const o of m.objects ?? []) {
    if (o.outside || o.brokenAt != null || o.owner != null) continue;
    const { rx, rz } = equipment[o.kind];
    avoid(o, rx + 0.37, rz + 0.37);
  }
  return point;
}

const detailBounds = new Box3();
const feature = new Vector3();
// The close camera follows the actual lift. Choose a fixed side for the
// gather and give the landing back to the full-body angle before impact.
export function liftFrame(owner, receiver, target, eye, aspect, axis, phase) {
  detailBounds.makeEmpty();
  for (const actor of [owner,receiver]) {
    for (const name of ["head","pelvis","leftHand","rightHand"]) {
      actor.bones[name].getWorldPosition(feature);
      detailBounds.expandByPoint(feature);
    }
  }
  detailBounds.getCenter(target);
  target.y += .034;
  const height = detailBounds.max.y - detailBounds.min.y;
  const span = Math.hypot(detailBounds.max.x-detailBounds.min.x,detailBounds.max.z-detailBounds.min.z);
  const distance = Math.max(3.08, (height+.57)*2.05, (span+.55)*1.94/aspect);
  const yaw = axis + (phase-.48)*.41;
  eye.set(Math.sin(yaw)*distance, -.19+.32*phase, Math.cos(yaw)*distance).add(target);
}
