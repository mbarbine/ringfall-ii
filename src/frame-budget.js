// src/frame-budget.js
// Drop the shadow pass quickly on overloaded devices. Recover quality slowly
// so a texture upload or a single long frame cannot cause visible oscillation.
export function frameBudget(phone = false) {
  return { cap:phone ? 1.6 : 1.85, shadows:true, slow:0, samples:0, average:1/60 };
}

export function adapt(budget, dt, phone) {
  if (!(dt > 0 && dt <= .12)) return false;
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
  } else if (budget.samples >= 100 && budget.average < .018) {
    budget.cap = Math.min(phone ? 1.65 : 2, cap + .1);
    if (cap >= 1.25) budget.shadows = true;
    budget.samples = 0;
  }
  return cap !== budget.cap || shadows !== budget.shadows;
}
