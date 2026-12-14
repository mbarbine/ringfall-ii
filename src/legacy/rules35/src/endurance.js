// src/endurance.js
// A fresh wrestler absorbs early hits. Losing balance, fatigue and accumulated
// damage make the same move more decisive later, without a forced finish time.
export function longForm(m) {
  return m.version >= 8 && m.options.mode !== "training" &&
    ["standard","brawl","ironman-5"].includes(m.options.format);
}
export function damageFactor(m,victim,signature=false) {
  if (!longForm(m)) return 1;
  const fatigue = Math.min(1,Math.max(0, 1-victim.stamina/60));
  const worn = (100-victim.hp)/100;
  const pressure = (100-victim.poise)/100;
  if (regulation(m)) {
    // Early contacts spend balance. A fatigued opponent becomes progressively
    // more vulnerable, with the biggest payoff on later signatures.
    return Math.min(1,.208+.255*worn+.055*fatigue+.045*pressure+
      .22*Math.min(1,m.tick/7200)+(signature?.045:0));
  }
  return Math.min(1,.245+.31*worn+.075*fatigue+.06*pressure+
    .18*Math.min(1,m.tick/5400) + (signature?.06:0));
}


// The five-minute match uses one continuous clock, including the changeover.
export const fallBreak = 96;
export const resetAt = 32;
export const timedFalls = format => format === "ironman" || format === "ironman-5";
export const countsFalls = format => format === "best-of-three" || timedFalls(format);

export function timeLimit(format, mode, rules) {
  if (format === "ironman") return 120;
  if (format === "sprint") return 60;
  if (format === "best-of-three") return 360;
  return rules >= 8 && mode !== "training" ? 300 : 180;
}

// Standard singles give both seats the same opening reserve. A pressured
// shoulder or hold can still be escaped manually to save stamina.
export const regulation = m => m.version >= 9 && m.options.format === "standard" &&
  (m.options.mode === "singles" || m.options.mode === "online");
export const reserveTicks = m => regulation(m) ? Math.max(0, 1800 - m.tick) : 0;
export const hasReserve = (m, p) => regulation(m) && (reserveTicks(m) > 0 || p.hp > 50);
