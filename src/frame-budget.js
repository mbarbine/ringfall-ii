// src/frame-budget.js
// Drop the shadow pass quickly on overloaded devices. Recover quality slowly
// so a texture upload or a single long frame cannot cause visible oscillation.
export function frameBudget(phone = false, performance = false) {
  return { cap:performance ? 1 : phone ? 1.65 : 2, shadows:!performance, performance, slow:0, samples:0, average:1/60 };
}

export function adapt(budget, dt, phone) {
  // Sustained severe stalls must count; ignore background-tab suspension gaps.
  if (!Number.isFinite(dt) || dt<=0 || dt>1) {budget.slow=0;return false;}
  dt=Math.min(dt,.12);
  const {cap, shadows} = budget;
  budget.average += .09 * (dt - budget.average);
  budget.samples++;
  budget.slow = dt > .058 ? budget.slow + 1 : 0;
  if (budget.slow >= 4) {
    budget.cap = Math.min(cap, dt >= .1 ? .65 : .9);
    budget.shadows = false;
    budget.slow = budget.samples = 0;
  } else if (budget.samples >= 24 && budget.average > .03) {
    const floor = budget.average > .041 ? .75 : 1.1;
    budget.shadows = shadows && (cap > 1 || floor > 1);
    budget.cap = Math.min(cap, Math.max(floor, cap - .25));
    budget.samples = 0;
  } else if (!budget.performance && cap<1 && budget.samples>=100 && budget.average<.023) {
    // A short compile or upload can drop Auto to .65. Recover native
    // detail on a sustained 45–55 fps display before restoring shadows.
    budget.cap=Math.min(1,cap+.1);
    budget.samples=0;
  } else if (budget.samples >= 100 && budget.average < .018) {
    budget.cap = Math.min(budget.performance ? 1 : phone ? 1.65 : 2, cap + .1);
    if (!budget.performance && cap >= 1.25) budget.shadows = true;
    budget.samples = 0;
  }
  return cap !== budget.cap || shadows !== budget.shadows;
}
