// src/combo-transition.js
// Presentation-only: preserve the outgoing solved pose across a confirmed
// string, but finish blending before the next authoritative contact window.
export function comboTransitionTicks({rules,previousMode,previousTarget,mode,
  target,kind,combo,tick,windTicks,base,committed,excluded}) {
  if(rules<39 || previousMode!=="attack" || mode!=="attack" || !committed || excluded ||
     !["P","K"].includes(kind) || !combo || previousTarget!==target || combo.target!==target ||
     !Number.isFinite(tick) || !Number.isFinite(combo.until) || combo.until<tick ||
     !Number.isFinite(windTicks) || windTicks<=0 || !Number.isFinite(base))return base;
  // The next strike is already authoritative. Spend only its existing
  // anticipation budget on visual continuity, never its contact frames.
  const preferred=kind==="K"?6:4.5;
  return Math.max(base,Math.min(preferred,Math.floor(windTicks)-2));
}
