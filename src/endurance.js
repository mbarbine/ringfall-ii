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
