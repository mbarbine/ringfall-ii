// src/pose-motion-audit.js
const finite=Number.isFinite;
const modes=new Set(['attack','jump','throw','thrown']);
const names=['abdomen','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
const point=p=>Array.isArray(p)&&p.length===3&&p.every(finite);
const delta=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
// Read-only provisional diagnostics, independent of wall-clock frame rate.
export function createPoseMotionAudit(){
 const tracks=new Map();let samples=0,peakRelativeSpeed=0,frozen=0,fast=0;
 function reset(){tracks.clear();samples=peakRelativeSpeed=frozen=fast=0;}
 function sample(tick,players){
  const alerts=[],active=new Set();
  for(const p of players){
   if(!modes.has(p.mode)||!finite(p.instance)||!finite(tick)||!finite(p.age)||!point(p.bones?.pelvis)||!names.every(n=>point(p.bones[n])))continue;
   active.add(p.slot);
   const hip=p.bones.pelvis,relative=names.map(n=>p.bones[n].map((v,i)=>v-hip[i]));
   const key=[p.instance,p.mode,p.move].join(':');let r=tracks.get(p.slot);
   if(!r||r.key!==key||tick<r.tick||tick-r.tick>6||p.age<r.age){tracks.set(p.slot,{key,tick,age:p.age,relative,height:hip[1],still:0,frozen:false,fast:false});continue;}
   const dt=tick-r.tick;
   if(dt<.5)continue;
   const speeds=relative.map((v,i)=>delta(v,r.relative[i])*60/dt);
   const max=Math.max(...speeds);peakRelativeSpeed=Math.max(peakRelativeSpeed,max);samples++;
   const motion=Math.max(...relative.map((v,i)=>delta(v,r.relative[i])),Math.abs(hip[1]-r.height));
   r.still=motion<.001&&p.age>r.age?r.still+dt:0;
   if(r.still>=12&&!r.frozen){r.frozen=true;frozen++;alerts.push({code:'suspected-frozen-pose',slot:p.slot,tick,instance:p.instance,mode:p.mode,move:p.move,durationTicks:r.still});}
   if(max>18&&!r.fast){r.fast=true;fast++;alerts.push({code:'high-relative-joint-speed',slot:p.slot,tick,instance:p.instance,mode:p.mode,move:p.move,bone:names[speeds.indexOf(max)],metersPerSecond:max});}
   Object.assign(r,{tick,age:p.age,relative,height:hip[1]});
  }
  for(const slot of tracks.keys())if(!active.has(slot))tracks.delete(slot);
  return alerts;
 }
 return {sample,reset,report:()=>({samples,peakRelativeSpeed,frozen,fast})};
}
