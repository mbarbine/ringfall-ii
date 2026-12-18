// Render-only accent. The recorded tick, not the last paint, drives recoil.
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
const recent=19;
const realPowerbomb=event=>event.type==="throw" && event.move==="powerbomb" && event.outcome==="hit";
export function powerbombRecoil(f,m) {
  if(m.version<39 || f.eliminated)return 0;
  const strike=m.events.findLast(event=>event.attacker===f.slot && realPowerbomb(event) &&
    event.t<=m.tick && m.tick-event.t<recent);
  if(f.mode==="throw" && f.action==="powerbomb" && !f.releaseMove?.escape && f.duration>0 && !strike)
    return ease((f.age/f.duration-.76)/.24);
  if(!strike || !["ready","throw"].includes(f.mode) ||
      (f.mode==="throw" && f.action!=="powerbomb") || f.speed>.72 || f.guard)return 0;
  const age=m.tick-strike.t;
  return (1-ease(age/11))-.24*ease((age-8)/4)*(1-ease((age-13)/6));
}
export function powerbombReceiverScale(event,side) {
  if(!event || !realPowerbomb(event))return 1;
  return side===(event.side??1)?1.36:1.17;
}
