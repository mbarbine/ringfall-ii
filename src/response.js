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
  // Local shock precedes the shoulders and hips. Let the head rebound a
  // little as the opposite arm comes across to recover the guard.
  const jolt = Math.sqrt(force);
  const front = pulse(age + .55, 3.2, 13) * jolt;
  const recover = pulse(age - 6, 6, hit.duration + 11) * force;
  const weight = pulse(age - .7, 5.6, hit.duration + 6) * jolt;
  const brace =
    pulse(age - 3, 6, hit.duration + (hit.settle ?? 12) - 3) * force;
  const face = hit.zone === "head",
    body = hit.zone === "body",
    leg = hit.zone === "leg",
    side = hit.side;
  const snap=hit.accent==="snap"?front:0;
  const fold=hit.accent==="fold"?weight:0;
  const launch=hit.flight==="lift" || hit.accent==="lift" ? weight : 0;
  const drive=hit.flight==="push" || hit.flight==="crash" || hit.accent==="crash" || hit.accent==="push" ? weight : 0;
  const recoil=hit.riposte?pulse(age-1,4.4,hit.duration+7):0;
  const surge=hit.surge?pulse(age-1,5,hit.duration+6):0;
  const spin=hit.flight==="turn" || hit.accent==="turn" ? weight : 0;
  const trip=hit.flight==="trip" || hit.accent==="trip" ? weight : 0;
  const after=pulse(age-4,4,18)*Math.min(1.4,force);
  const recoilTurn=side*(face?.19:leg?.07:.095)*after;
  return {
    whip: -recoilTurn+ side*.15*snap+side*(face?.26:body?.088:.13)*(front-.72*recover),
    tilt: .13*side*recoil+side*(leg?.21:body?.17:.12)*(weight-.52*brace),
    spread: .28*surge+(face?.57:leg?.38:-.19)*pulse(age-2,5,hit.duration+7)*jolt,
    yaw: side*.34*spin + side * (face ? .74 : .12) * (front - recover * .17),
    nod: (face?.126:body?-.087:0)*after-.16*snap+.12*fold+(face ? -.31 : body ? .24 : .075) * front + .08*recover,
    spine: .19*fold-.33*drive-.17*launch + (body ? .48 : leg ? .16 : -.24) * weight + .07*recover,
    twist: recoilTurn+side*.16*recoil+side*.22*surge+side * (face ? .33 : .14) * weight,
    pitch: (body ? .15 : face ? -.095 : .11) * weight,
    roll: side*(.21*spin+.16*trip) + side * (leg ? .23 : face ? .112 : .076) * weight,
    sink: .054*recoil+.074*surge+.055*fold+.12*trip-.072*launch + (leg ? .21 : body ? .115 : .056) * weight,
    yield: .092*drive + (body ? .125 : .092) * weight + .035*brace,
    flinch: pulse(age - .85, 3.9, hit.duration + 4) * jolt,
    brace,
    side,
    zone: hit.zone,
  };
}
