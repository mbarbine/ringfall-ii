// src/kick-performance.js
// Presentation offsets in the original facing plane, never authority changes.
const profiles=Object.freeze({
  snap:  [.025,.070,.115,-.035,.030,.13,.08,.075,20],
  drive: [.035,.085,.155,-.075,.045,.19,.13,.095,26],
  cut:   [.070,.045,.075,.040,.060,.09,-.20,.060,20],
  reap:  [.105,.055,.095,.065,.085,.12,-.32,.080,28],
  round: [.085,.095,.125,-.040,.085,.21,.12,.090,25],
  wheel: [.115,.110,.135,-.055,.100,.25,.17,.100,28],
  drop:  [.045,.080,.090,.085,.045,.14,.23,.085,26],
});
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=n=>{const t=clamp(n);return t*t*(3-2*t);};
const zero=()=>({x:0,y:0,z:0,poleX:0,pitch:0,roll:0});
export function kickRecovery(lane,zone,age,duration,wind,side,reach){
  if(!Object.hasOwn(profiles,lane)||![age,duration,wind,side,reach].every(Number.isFinite)||wind<=0||reach<=0||duration<=0)return zero();
  // Do not move the contact pose. Compress the return to the time actually
  // available before the next action, including short combo-linked kicks.
  const start=wind*60+11.4,end=duration-1;
  if(end<=start||age<=start||age>=end)return zero();
  const u=(age-start)/(end-start),w=smooth(u/.38)*(1-smooth((u-.38)/.62));
  const p=profiles[lane],s=side<0?-1:1,scale=clamp(reach/.9,.65,1.25);
  return {x:s*p[0]*w*scale,y:p[1]*w*scale*(zone==='leg'?.7:1),z:-p[2]*w*scale,
    poleX:s*p[3]*w,pitch:p[4]*w,roll:s*p[5]*w};
}

// A kick is framed from its confirmed event, never the player's button or
// an unconfirmed animation. Keep the current camera side; no additional cut.
export function kickCameraCue(event,tick,lane,phone=false){
  if(!event||event.pairRecovery||event.breakfall||!['hit','block'].includes(event.outcome)||
     !Object.hasOwn(profiles,lane)||!Number.isFinite(tick)||!Number.isFinite(event.t))return null;
  const age=tick-event.t,p=profiles[lane],length=p[8];
  if(age<0||age>=length)return null;
  const pulse=smooth(age/5)*(1-smooth((age-5)/(length-5)));
  const force=clamp(Number.isFinite(event.impulse)?event.impulse:.65,.3,1.35);
  const scale=pulse*force*(event.outcome==='block'?.32:1)*(phone?.55:1);
  const zone=event.zone,air=!!event.flight;
  const lift=air?.23:zone==='leg'?Math.min(-.14,p[6]):zone==='head'?Math.max(.10,p[6]):p[6]*.45;
  return {focusY:lift*scale,eyeY:(air?.19:zone==='leg'?-.27:-.09)*scale,dolly:p[7]*scale};
}
