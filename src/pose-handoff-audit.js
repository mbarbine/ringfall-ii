// src/pose-handoff-audit.js
const finite=Number.isFinite;
const names=['abdomen','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
const point=p=>Array.isArray(p)&&p.length===3&&p.every(finite);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function samplePose(p,tick){
 if(p.eliminated||!Number.isSafeInteger(p.slot)||!Number.isSafeInteger(p.instance)||p.instance<0||
    ![tick,p.x,p.z,p.angle,p.age].every(finite)||!point(p.bones?.pelvis)||!names.every(n=>point(p.bones[n])))return null;
 const hip=p.bones.pelvis,c=Math.cos(p.angle),s=Math.sin(p.angle);
 const local=names.map(n=>{const [x,y,z]=p.bones[n].map((v,i)=>v-hip[i]);return [c*x-s*z,y,s*x+c*z];});
 return {tick,age:p.age,id:p.id,instance:p.instance,mode:p.mode,move:p.move??null,outside:!!p.outside,x:p.x,z:p.z,height:hip[1],local};
}
// Compare adjacent final poses across action boundaries. Unlike the existing
// per-action audit, this measures the exact point where pose ownership changes.
export function createPoseHandoffAudit(){
 const tracks=new Map();let comparisons=0,warnings=0,peakLocalSpeed=0,peakVerticalSpeed=0;
 function reset(){tracks.clear();comparisons=warnings=peakLocalSpeed=peakVerticalSpeed=0;}
 function sample(tick,players){
  const alerts=[],active=new Set();
  for(const p of players){
   const next=samplePose(p,tick);if(!next)continue;
   active.add(p.slot);const prev=tracks.get(p.slot),dt=tick-prev?.tick;
   if(prev&&dt>=0&&dt<.5)continue;
   tracks.set(p.slot,next);
   if(!prev||dt<0||dt>3||prev.id!==next.id||prev.outside!==next.outside||Math.hypot(next.x-prev.x,next.z-prev.z)>.75)continue;
   if(prev.instance===next.instance&&prev.mode===next.mode&&prev.move===next.move)continue;
   comparisons++;
   const speeds=next.local.map((v,i)=>distance(v,prev.local[i])*60/dt);
   const localSpeed=Math.max(...speeds),verticalSpeed=Math.abs(next.height-prev.height)*60/dt;
   peakLocalSpeed=Math.max(peakLocalSpeed,localSpeed);peakVerticalSpeed=Math.max(peakVerticalSpeed,verticalSpeed);
   if(localSpeed>18||verticalSpeed>12){
    warnings++;alerts.push({code:'suspected-pose-handoff-snap',slot:p.slot,tick,from:{instance:prev.instance,mode:prev.mode,move:prev.move},to:{instance:next.instance,mode:next.mode,move:next.move},deltaTicks:dt,bone:names[speeds.indexOf(localSpeed)],localMetersPerSecond:localSpeed,verticalMetersPerSecond:verticalSpeed});
   }
  }
  for(const slot of tracks.keys())if(!active.has(slot))tracks.delete(slot);
  return alerts;
 }
 return {sample,reset,report:()=>({comparisons,warnings,peakLocalSpeed,peakVerticalSpeed})};
}
