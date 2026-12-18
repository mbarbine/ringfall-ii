// Artistic accents on existing ballistic instances. Keep index-based sampling
// so compact quality is a stable subset, not a differently seeded spray.
export const cinematicSpray = version => version >= 39;
export const compactSprayStride = (version, compact, count) =>
  cinematicSpray(version) && compact && count > 24 ? 3 : 1;
export const sprayAccent = (version, red, mist, guard, i, age) => {
  if (!cinematicSpray(version) || !red || mist || guard || i % 9 !== 3) return 0;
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

// Presentation-only response for confirmed standing attacks. The same event
// owns the contact origin and timing; guard and landing keep their own cues.
export function standingContactCue(version, event, grounded) {
  if (!cinematicSpray(version) || grounded || event.mat || event.outcome!=="hit") return null;
  return event.type==="kick" ? kickContact : event.type==="punch" ? punchContact : null;
}

// Enlarge only the existing short-lived read accents on a strong, marked hit.
export function standingMarkedScale(cue, red, impulse, accent) {
  if (!cue || !red || !Number.isFinite(impulse) || impulse <= 1) return 1;
  return 1+.18*Math.min(1,(impulse-1)/.42)*accent;
}
