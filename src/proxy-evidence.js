// src/proxy-evidence.js
const tiers = new Set(['rookie', 'normal', 'hard']);
// Mixed or unknown provenance must never be attributed to the last observed tier.
export function mergeProxyTier(previousCount, previousTier, incomingCount, incomingTier) {
  if (!incomingCount) return previousCount && tiers.has(previousTier) ? previousTier : null;
  if (!tiers.has(incomingTier)) return null;
  if (!previousCount) return incomingTier;
  return previousTier === incomingTier ? incomingTier : null;
}
