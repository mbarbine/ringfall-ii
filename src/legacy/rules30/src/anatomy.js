// src/anatomy.js
import { Vector3 } from "three";

// The archived rig describes rigid bodies by their centers of mass. Swinging
// a shin around its center folds the actual knee, even with exact ankle IK.
// Recover the hinge locations in the unscaled bind pose, once per clone.
export function articulate(body, bones) {
  const at = (bone) => bone.getWorldPosition(new Vector3());
  const place = (bone, point) => bone.position.copy(bone.parent.worldToLocal(point));
  for (const side of ["left", "right"]) {
    const [upper, lower, thigh, shin, foot] =
      ["UpperArm", "Forearm", "Thigh", "Shin", "Foot"].map(k => bones[side + k]);
    const arm = at(upper), forearm = at(lower);
    const quad = at(thigh), calf = at(shin), boot = at(foot);
    const leg = quad.y - calf.y;
    const hip = quad.clone().lerp(calf, -0.46);
    const knee = quad.clone().lerp(calf, 0.51);
    knee.z += 0.027 * leg;
    boot.y += 0.074 * leg;
    boot.z -= 0.078 * leg;
    const shoulder = arm.clone().lerp(forearm, -0.46);
    shoulder.y += 0.072 * leg;
    shoulder.z = arm.z;
    const elbow = arm.clone().lerp(forearm, 0.54);
    elbow.y -= 0.068 * leg;
    elbow.z = arm.z + (forearm.z - arm.z) * 0.18;
    place(upper, shoulder);
    place(lower, elbow);
    place(thigh, hip);
    place(shin, knee);
    place(foot, boot);
  }
  body.updateMatrixWorld(true);
  const skins = new Set();
  body.traverse(node => { if (node.isSkinnedMesh) skins.add(node.skeleton); });
  for (const skin of skins) {
    // SkeletonUtils shares inverse matrices with the cache and other seats.
    skin.boneInverses = [];
    skin.calculateInverses();
  }
}

// Distinct silhouette and flex envelopes. The tibial edge stays lean while
// the calf is fuller on the back. Both ends taper to zero at the pivots.
export function contour(part, t, front) {
  const lobe = (center, width) => Math.max(0, 1 - ((t - center) / width) ** 2) ** 2;
  switch (part) {
    case "Thigh": return 0.105 * lobe(front ? 0.51 : 0.38, 0.46)
      + (front ? 0.07 : 0.02) * lobe(0.77, 0.21);
    case "Shin": return (front ? 0.025 : 0.19) * lobe(0.33, 0.33) - 0.05 * lobe(0.78, 0.2);
    case "UpperArm": return 0.09 * lobe(0.2, 0.2) + 0.13 * lobe(front ? 0.58 : 0.46, 0.4);
    case "Forearm": return 0.12 * lobe(0.29, 0.29) + 0.035 * lobe(0.62, 0.3);
  }
  return 0;
}
