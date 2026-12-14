import { fighterVisual } from "./fighterVisuals.js";
export function appearanceBodyVolume(fighter, bone) {
  const profile = fighterVisual(fighter);
  const bounded = (scale) => Math.min(1.4, Math.max(1.12, scale));
  if (bone === "chest")
    return [
      bounded(1.08 + profile.chestScale * 0.17),
      bounded(1.08 + profile.chestScale * 0.08),
    ];
  if (bone === "abdomen")
    return [
      bounded(1.02 + profile.waistScale * 0.15),
      bounded(1.06 + profile.waistScale * 0.08),
    ];
  if (bone === "pelvis")
    return [
      bounded(1.04 + profile.waistScale * 0.14),
      bounded(1.1 + profile.waistScale * 0.08),
    ];
  if (bone.includes("UpperArm"))
    return [
      bounded(1.1 + profile.armScale * 0.22),
      bounded(1.1 + profile.armScale * 0.18),
    ];
  if (bone.includes("Forearm"))
    return [
      bounded(1.08 + profile.armScale * 0.16),
      bounded(1.08 + profile.armScale * 0.12),
    ];
  if (bone.includes("Thigh"))
    return [
      bounded(1.06 + profile.thighScale * 0.19),
      bounded(1.08 + profile.thighScale * 0.1),
    ];
  if (bone.includes("Shin"))
    return [
      bounded(1.06 + profile.calfScale * 0.1),
      bounded(1.06 + profile.calfScale * 0.1),
    ];
  return [1, 1];
}
