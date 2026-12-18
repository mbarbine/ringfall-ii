import {giveWay} from "./fight-performance.js";
import {recoilAccent} from "./physical-impact.js";
import {contactAccent,impactProfile} from "./combat-expression.js";
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
function pulse(t, rise, end) {
  return ease(t / rise) * (1 - ease((t - rise) / (end - rise)));
}
// Sample each part on the match clock so hit replays and remote seats see the same performance.
export function contactPose(hit, age, rules=0) {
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
  const after=rules>=31 ? pulse(age-4,4,18)*Math.min(1.4,force) : 0;
  const recoilTurn=side*(face?.19:leg?.07:.095)*after;
  const follow=rules>=31?giveWay(hit,age):null;
  const palm=hit.direct==="palm"?pulse(age+.4,2.6,13)*jolt:0;
  const brow=hit.direct==="brow"?pulse(age+.7,3.1,14)*jolt:0;
  const carry=follow?.catch??0, cover=follow?.cover??0;
  const slam=rules>=35 && hit.flurry?pulse(age-1,5,22)*force:0;
  const back=rules>=35 && hit.wire?pulse(age-1,7,17):0;
  const spring=rules>=35 && hit.wire?pulse(age-9,6,24):0;
  const gasp=rules>=35?pulse(age-6,5,20)*force:0;
  const accent=rules>=39?recoilAccent(hit,age):{neck:0,trunk:0,hips:0,twist:0};
  // Shape the existing coupled recoil rather than running another receiver solver.
  const phrase=impactProfile(hit);
  // Give at the contact point first, then roll the chest and bring the
  // struck side back under guard. Keep the pelvis planted on head shots.
  const beat=rules>=39 ? contactAccent(hit,age) : null;
  const shock=beat?.head ?? 0, load=beat?.body ?? 0;
  const guard=(beat?.brace ?? 0)*(face?.14:body?.1:.04);
  return {
    whip: side*.065*shock+side*(slam*.16+back*.19-gasp*.08)+side*(face?.178*cover:0)-recoilTurn+ side*.15*snap+side*(face?.26:body?.088:.13)*(front-.72*recover),
    tilt: side*(leg?.14:-.08)*slam+side*(leg?-.134:body?.112:.04)*carry+.13*side*recoil+side*(leg?.21:body?.17:.12)*(weight-.52*brace),
    spread: .55*back-.21*spring+.16*slam+(leg?.26:body?-.19:-.122)*cover+.28*surge+(face?.57:leg?.38:-.19)*pulse(age-2,5,hit.duration+7)*jolt,
    yaw: accent.twist*phrase.roll-side*.15*gasp+.17*side*palm-.29*side*brow+side*(face?-.233:.042)*cover+side*.34*spin + side * (face ? .74 : .12) * (front - recover * .17),
    nod: -.085*shock+accent.neck*phrase.snap-.24*back+.25*spring+.13*gasp-.25*brow+.077*palm+(face?.126:body?-.087:0)*after-.16*snap+.12*fold+(face ? -.31 : body ? .24 : .075) * front + .08*recover,
    spine: (body?.105:leg?.045:-.04)*load+accent.trunk*phrase.body-.22*back+.18*spring+(body?.15:-.095)*slam+(body?.173:leg?.067:.105)*cover+.19*fold-.33*drive-.17*launch + (body ? .48 : leg ? .16 : -.24) * weight + .07*recover,
    twist: .105*(beat?.roll ?? 0)+.137*side*palm+recoilTurn+side*.16*recoil+side*.22*surge+side * (face ? .33 : .14) * weight,
    pitch: -.19*back+.139*spring-.10*brow+(body ? .15 : face ? -.095 : .11) * weight,
    roll: side*(.21*spin+.16*trip) + side * (leg ? .23 : face ? .112 : .076) * weight,
    sink: (leg?.054:body?.018:0)*load+Math.max(0,accent.hips)+.077*back+.054*gasp+(leg?.098:.035)*slam+(leg?.079:body?.037:.013)*carry+.054*recoil+.074*surge+.055*fold+.12*trip-.072*launch + (leg ? .21 : body ? .115 : .056) * weight,
    yield: .019*shock+.026*load+.054*brow+.092*drive + (body ? .125 : .092) * weight + .035*brace,
    flinch: pulse(age - .85, 3.9, hit.duration + 4) * jolt,
    brace:follow?Math.min(1.18,brace+guard+cover*(face?.34:body?.27:.09)):brace,
    side,
    zone: hit.zone,
  };
}
