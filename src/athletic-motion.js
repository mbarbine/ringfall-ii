// src/athletic-motion.js
// Presentation-only, seekable gait and exertion envelopes. No random state or simulation writes.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const smooth=v=>{const t=clamp(v);return t*t*(3-2*t);};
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
  const along=length*(stance*.5-p+(swing?smooth(u):0));
  const arc=Math.sin(Math.PI*u),wave=arc*arc;
  const injury=clamp(legLoad);
  const heel=run*Math.sin(Math.PI*smooth(u/.72))**2;
  const y=(height*(1-.30*injury)*wave+.083*heel)*(swing?1:0);
  const outward=.024*side*wave;
  return {x:x*along+Math.cos(angle)*outward,z:z*along-Math.sin(angle)*outward,y,
    roll:forward*wave*((.44+.26*run)*(1-u)-.22*u)+forward*.32*heel,
    yaw:side*(.09+.05*(1-run))*wave+.22*lateral*wave,swing};
}
export function facialEffort(f,tick,reserve){
  const breath=clamp(1-reserve/.58);
  const pulse=.5+.5*Math.sin(tick*(.105+.06*breath)+(f.slot??0)*1.63);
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
