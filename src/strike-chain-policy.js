// src/strike-chain-policy.js
// An explicit strike is another beat, not permission to discard earlier beats.
// Grip/lift overrides retain their existing contextual tail-replacement policy.
export function replacesStrikeTail(command) {
  return ['slam','drag'].includes(command.requestedAct??command.act);
}
