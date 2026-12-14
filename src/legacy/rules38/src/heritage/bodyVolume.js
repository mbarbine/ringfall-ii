import { fighterVisual } from "./fighterVisuals.js";
export function appearanceBodyVolume(fighter, bone) {
  const profile = fighterVisual(fighter);
  const bounded = (scale) => Math.min(1.28, Math.max(1.02, scale));
  if (bone === "chest")
    return [
      bounded(1.025 + profile.chestScale * 0.14),
      bounded(1.01 + profile.chestScale * 0.12),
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
      bounded(0.96 + profile.armScale * 0.17),
      bounded(0.96 + profile.armScale * 0.14),
    ];
  if (bone.includes("Forearm"))
    return [
      bounded(0.98 + profile.armScale * 0.115),
      bounded(0.98 + profile.armScale * 0.095),
    ];
  if (bone.includes("Thigh"))
    return [
      bounded(1.0 + profile.thighScale * 0.14),
      bounded(1.0 + profile.thighScale * 0.11),
    ];
  if (bone.includes("Shin"))
    return [
      bounded(1.06 + profile.calfScale * 0.1),
      bounded(1.06 + profile.calfScale * 0.1),
    ];
  return [1, 1];
}
