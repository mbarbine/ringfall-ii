// src/athletic-motion.js
// Presentation-only, seekable gait and exertion envelopes. No random state or simulation writes.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const smooth=v=>{const t=clamp(v);return t*t*(3-2*t);};
// Use the authoritative heading on a seek or fresh sample. On sequential
// uncommitted gait frames, turn across the shortest arc at a bounded rate.
export function gaitTurn(current,target,elapsed,continuous){
  if(!Number.isFinite(target))return Number.isFinite(current)?current:0;
  if(!continuous||!Number.isFinite(current)||!Number.isFinite(elapsed)||elapsed<0||elapsed>12)return target;
  const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));
  const limit=.145*elapsed;
  return current+clamp(delta*(1-Math.exp(-elapsed*.42)),-limit,limit);
}
// Long-lived damage contributes modestly to presentation, never to authority.
export function regionalLegLoad(f,side,recent=0){
  const damage=f.damageMap?.leg?.[side<0?0:1];
  const lasting=Number.isFinite(damage)?smooth((damage-.24)/.76)*.72:0;
  return Math.max(lasting,clamp(Number.isFinite(recent)?recent:0));
}
export function athleticStep({phase,duty,stride,lift,speed,vx,vz,angle,side,legLoad=0}){
  const p=((phase%1)+1)%1,stance=clamp(duty,.3,.75);
  const length=clamp(stride,.25,2.8),height=clamp(lift,0,.35);
  const magnitude=Math.hypot(vx,vz);
  const x=magnitude>.015?vx/magnitude:Math.sin(angle);
  const z=magnitude>.015?vz/magnitude:Math.cos(angle);
  const forward=x*Math.sin(angle)+z*Math.cos(angle);
  const lateral=x*Math.cos(angle)-z*Math.sin(angle);
  const run=smooth((speed-2.75)/2.15),swing=p>=stance;
  const u=swing?(p-stance)/(1-stance):0;
  // The relative stride derivative is -length on both sides of touchdown.
  // At constant root velocity, the support boot remains fixed in world space.
  // At a stop or reversal, the directional vector may flip while almost
  // stationary. Collapse the step continuously rather than flipping its tip.
  const drive=smooth((Math.min(speed,magnitude)-.10)/.85);
  const along=length*drive*(stance*.5-p+(swing?smooth(u):0));
  const arc=Math.sin(Math.PI*u),wave=arc*arc;
  const injury=clamp(legLoad);
  const heel=run*Math.sin(Math.PI*smooth(u/.72))**2;
  const y=drive*(height*(1-.48*injury)*wave+.083*heel*(1-.40*injury))*(swing?1:0);
  const outward=.024*side*wave*drive;
  return {x:x*along+Math.cos(angle)*outward,z:z*along-Math.sin(angle)*outward,y,
    roll:drive*(forward*wave*((.44+.26*run)*(1-u)-.22*u)+forward*.32*heel)*(1-.25*injury),
    yaw:drive*(side*(.09+.05*(1-run))*wave+.22*lateral*wave),swing};
}
export function facialEffort(f,tick,reserve){
  const breath=clamp(1-reserve/.58);
  const pulse=.5+.5*Math.sin(tick*.098+(f.slot??0)*1.63);
  const active=["attack","throw","grip","lock","carrier","mat","cover"].includes(f.mode);
  const progress=clamp((f.age??0)/Math.max(1,f.duration??1));
  const effort=active?Math.sin(Math.PI*progress)**2:0;
  const exertion=effort*(["throw","carrier","lock"].includes(f.mode)?.65:.38);
  const travel=f.mode==="ready"?smooth(((f.speed??0)-1.1)/3.4):0;
  const jaw=clamp(.29*breath*(.30+.70*pulse)+.19*travel*pulse+exertion);
  const eyes=clamp(.16*breath+.33*exertion+.08*travel);
  return {jaw,eyes};
}

// A recorded reaction may persist after its active pose window.
export function ordinaryGait(f,tick){
  if(f.mode!=="ready"||!(f.speed>.1)||!Number.isFinite(f.gaitPhase)||f.exploring||f.launch||f.salute)return false;
  const reaction=f.reaction;
  return !reaction||tick-reaction.t>(reaction.duration??0)+(reaction.settle??12);
}
