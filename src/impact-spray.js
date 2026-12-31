// Artistic accents on existing ballistic instances. Keep index-based sampling
// so compact quality is a stable subset, not a differently seeded spray.
export const cinematicSpray = version => Number.isSafeInteger(version) && version >= 39;
export const compactSprayStride = (version, compact, count) =>
  cinematicSpray(version) && compact && Number.isSafeInteger(count) && count > 24 ? 3 : 1;
export const sprayAccent = (version, red, mist, guard, i, age) => {
  if (!cinematicSpray(version) || !red || mist || guard ||
      !Number.isSafeInteger(i) || i < 0 || i % 9 !== 3 ||
      !Number.isFinite(age) || age < 0) return 0;
  // The first beat should be readable at gameplay framing; the long tail
  // goes back to fine droplets rather than prominent floating beads.
  return Math.max(0,1-age/.36)**2;
};

const punchContact = Object.freeze({
  duration:.112, sweep:.06, height:1.03, opacity:.56, roll:.04, fade:1.65,
  spread:.70, pace:.88, lift:1.18,
});
const kickContact = Object.freeze({
  duration:.150, sweep:.91, height:.68, opacity:.38, roll:.38, fade:1.4,
  spread:1.10, pace:1.29, lift:.88,
});

const uppercutContact=Object.freeze({...punchContact,duration:.14,height:1.32,sweep:.13,opacity:.62,lift:1.48,pace:.82});
const headbuttContact=Object.freeze({...punchContact,duration:.105,height:.83,sweep:.03,opacity:.66,spread:.48,lift:.80,pace:.70});
const lowKickContact=Object.freeze({...kickContact,duration:.145,height:.46,sweep:.75,spread:1.18,lift:.64});

// Presentation-only response for confirmed standing attacks. The same event
// owns the contact origin and timing; guard and landing keep their own cues.
export function standingContactCue(version, event, grounded) {
  if (!cinematicSpray(version) || grounded || !event || event.mat || event.outcome!=="hit") return null;
  const move=typeof event.move==="string"?event.move:"";
  if(/headbutt/.test(move)||event.direct==="brow")return headbuttContact;
  if(event.type==="punch"&&/uppercut/.test(move))return uppercutContact;
  if(event.type==="kick"&&event.zone==="leg")return lowKickContact;
  return event.type==="kick" ? kickContact : event.type==="punch" ? punchContact : null;
}

// Enlarge only the existing short-lived read accents on a strong, marked hit.
export function standingMarkedScale(cue, red, impulse, accent) {
  if (!cue || !red || !Number.isFinite(impulse) || impulse <= 1 ||
      !Number.isFinite(accent) || accent < 0 || accent > 1) return 1;
  return 1+.18*Math.min(1,(impulse-1)/.42)*accent;
}
