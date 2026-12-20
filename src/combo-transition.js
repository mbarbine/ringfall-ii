// src/combo-transition.js
// Presentation-only: preserve the outgoing solved pose across a confirmed
// string, but finish blending before the next authoritative contact window.
export function comboTransitionTicks({rules,previousMode,previousTarget,mode,
  target,kind,combo,tick,windTicks,base,committed,excluded,explicitHandoff=false,
  previousSpecialMotion=false,previousOutside,outside}) {
  const linked=!!combo && combo.target===target && Number.isFinite(combo.until) && combo.until>=tick;
  if(rules<39 || previousMode!=="attack" || mode!=="attack" || !committed || excluded || previousSpecialMotion || previousOutside!==outside ||
     !["P","K"].includes(kind) || (!linked && !explicitHandoff) || previousTarget!==target || target==null ||
     !Number.isFinite(tick) || !Number.isFinite(windTicks) || windTicks<=0 || !Number.isFinite(base))return base;
  // A separately accepted strike may follow a miss, block or headbutt even
  // without combo credit. Blend its pose, not its authority or damage.
  const preferred=kind==="K"?6:4.5;
  return Math.max(base,Math.min(preferred,Math.floor(windTicks)-2));
}

export function explicitStrikeHandoff(previous,next,tick){
  const dt=tick-previous.tick;
  return previous.mode==='attack' && next.mode==='attack' &&
    ['P','K'].includes(previous.strikeKey) && ['P','K'].includes(next.strikeKey) &&
    Number.isSafeInteger(previous.actionPressId) && Number.isSafeInteger(next.actionPressId) &&
    Number.isSafeInteger(previous.actionInstance) && previous.actionInstance>=0 &&
    Number.isSafeInteger(next.actionInstance) && next.actionInstance>=0 &&
    previous.actionPressId!==next.actionPressId && previous.actionInstance!==next.actionInstance &&
    previous.target!=null && previous.target===next.target && previous.outside===next.outside &&
    !previous.specialMotion && Number.isFinite(dt) && dt>0 && dt<=4;
}
