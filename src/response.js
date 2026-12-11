const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
function pulse(t, rise, end) {
  return ease(t / rise) * (1 - ease((t - rise) / (end - rise)));
}
// Sample each part on the match clock so hit replays and remote seats see the same performance.
export function contactPose(hit, age) {
  if (!hit || age < 0 || age > hit.duration + (hit.settle ?? 12)) return null;
  const force =
    hit.impulse ??
    { check: 0.5, stagger: 0.83, reel: 1.0, fall: 1.15 }[hit.mode] ??
    0.6;
  const front = pulse(age + 0.6, 2.8, 10) * force;
  const weight = pulse(age - 1.2, 5.2, hit.duration + 5) * force;
  const brace =
    pulse(age - 3, 6, hit.duration + (hit.settle ?? 12) - 3) * force;
  const face = hit.zone === "head",
    body = hit.zone === "body",
    leg = hit.zone === "leg",
    side = hit.side;
  return {
    yaw: side * (face ? 0.41 : 0.055) * front,
    nod: (face ? -0.19 : body ? 0.14 : 0.035) * front,
    spine: (body ? 0.31 : leg ? 0.09 : -0.11) * weight,
    twist: side * (face ? 0.19 : 0.075) * weight,
    pitch: (body ? 0.11 : face ? -0.06 : 0.09) * weight,
    roll: side * (leg ? 0.18 : 0.055) * weight,
    sink: (leg ? 0.13 : body ? 0.055 : 0.028) * weight,
    brace,
    side,
    zone: hit.zone,
  };
}
