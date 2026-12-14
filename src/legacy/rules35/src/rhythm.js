// src/rhythm.js
export const easeInOut = t => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * u * (10 + u * (6 * u - 15));
};

// Lead with the trunk, then the hand. Never jump from negative anticipation
// to full extension at the start of a hit window.
export function strikeRhythm(seconds, wind, active, recovery, kick, feint) {
  const t = seconds / wind;
  const load = Math.sin(Math.PI * easeInOut(t / 0.86));
  const drive = easeInOut((t - (feint ? 0.36 : 0.21)) / (feint ? 0.64 : 0.79));
  const out = seconds - wind;
  const follow = 1 - easeInOut((out - (kick ? 0.052 : 0.032)) /
    Math.min(active + recovery - 0.06, kick ? 0.27 : 0.21));
  const reset = Math.sin(Math.PI * easeInOut(out / (active + recovery)));
  return {
    reach: drive * follow - load * (kick ? 0.13 : feint ? 0.06 : 0.19),
    coil: load * (feint ? 0.07 : 0.16),
    push: easeInOut(t / 0.89) * follow,
    recover: reset * 0.055,
  };
}

export const canFeint = f => f.mode === "taunt" && f.age >= 9 && f.age <= 28;

// Match the projected reach to the extension used by the renderer. A fighter
// who dodges until recovery cannot be hit by an already retracted limb.
export function strikeEnvelope(move, age, physics, feint, guard) {
  if (!["quick","heavy"].includes(move.category) || move.id === "prop") return move.maximumRange;
  const kick = move.animationKey === "kick";
  const { anticipationDuration: wind, activeDuration: active, recoveryDuration: recovery } = move;
  const { reach } = strikeRhythm(age, wind, active, recovery, kick, feint);
  if (reach < 0.55) return 0;
  const limb = kick ? 0.99 * physics.legLength : 0.71 * physics.armLength;
  const step = kick ? 0.37 : 0.51;
  return Math.min(move.maximumRange, step + limb * reach + (guard ? 0.09 : 0));
}
