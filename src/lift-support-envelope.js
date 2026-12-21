// src/lift-support-envelope.js
// Retain reach correction through the authored load-bearing interval;
// smoothly return the receiver to the unmodified release trajectory.
export function liftSupportFade(stage) {
  if(!Number.isFinite(stage))return 0;
  const t=Math.max(0,Math.min(1,(stage-.56)/.12));
  return 1-t*t*(3-2*t);
}
