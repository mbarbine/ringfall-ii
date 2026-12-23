// src/frame-budget.js
// Track bounded presentation-step pressure while preserving selected quality.
export function frameBudget(phone = false, performance = false) {
  return {cap:performance ? 1 : phone ? 1.65 : 2, shadows:!performance,
    performance, slow:0, samples:0, average:1/60};
}

export function observeFrameBudget(budget, dt) {
  // This is not raw frame latency; the gameplay evidence clock records that.
  // Background suspension is not a rendering sample. Neither a real stall
  // nor a later recovery is permission to change pixels, shadows or effects.
  if (!Number.isFinite(dt) || dt<=0 || dt>1) {budget.slow=0;return;}
  const sample=Math.min(dt,.12);
  budget.average+=.09*(sample-budget.average);
  budget.samples=Math.min(Number.MAX_SAFE_INTEGER,budget.samples+1);
  budget.slow=sample>.058?Math.min(Number.MAX_SAFE_INTEGER,budget.slow+1):0;
}
