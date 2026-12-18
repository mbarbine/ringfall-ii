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
