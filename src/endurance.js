// src/endurance.js
// A fresh wrestler absorbs early hits. Losing balance, fatigue and accumulated
// damage make the same move more decisive later, without a forced finish time.
export function longForm(m) {
  return m.version >= 8 && m.options.mode !== "training" &&
    ["standard","brawl"].includes(m.options.format);
}
export function damageFactor(m,victim,signature=false) {
  if (!longForm(m)) return 1;
  const fatigue = Math.min(1,Math.max(0, 1-victim.stamina/60));
  const worn = (100-victim.hp)/100;
  const pressure = (100-victim.poise)/100;
  return Math.min(1,.245+.31*worn+.075*fatigue+.06*pressure+
    .18*Math.min(1,m.tick/5400) + (signature?.06:0));
}
