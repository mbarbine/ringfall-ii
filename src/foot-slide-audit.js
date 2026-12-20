// src/foot-slide-audit.js
const finite=Number.isFinite;
const point=p=>Array.isArray(p)&&p.length===3&&p.every(finite);
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
// Only ordinary, marked support phases qualify. These are diagnostics, not collision tests.
export function createFootSlideAudit(){
 const tracks=new Map();let comparisons=0,warnings=0,peakSlide=0,peakTargetError=0;
 function reset(){tracks.clear();comparisons=warnings=peakSlide=peakTargetError=0;}
 function sample(tick,players){
  const active=new Set(),alerts=[];
  for(const p of players){
   if(p.mode!=='ready'||p.eliminated||!Number.isSafeInteger(p.slot)||!Number.isSafeInteger(p.instance)||![tick,p.x,p.z,p.angle,p.speed,p.vx,p.vz].every(finite))continue;
   for(const mark of p.fit?.gaitSupport??[]){
    const side=mark.side,bone=p.bones?.[side===-1?'leftFoot':'rightFoot'];
    if(![-1,1].includes(side)||!point(bone)||!point(mark.goal)||!finite(mark.phase)||mark.phase<0||mark.phase>=1||p.speed<1)continue;
    const key=p.slot+':'+side,prev=tracks.get(key),heading=Math.atan2(p.vx,p.vz),dt=tick-prev?.tick;
    active.add(key);
    if(prev&&dt>=0&&dt<.5)continue;
    const next={tick,phase:mark.phase,id:p.id,instance:p.instance,outside:p.outside,x:p.x,z:p.z,angle:p.angle,heading,bone:[...bone],origin:[...bone],reported:false};
    tracks.set(key,next);
    peakTargetError=Math.max(peakTargetError,Math.hypot(...bone.map((v,i)=>v-mark.goal[i])));
    if(!prev||dt<0||dt>3||prev.id!==p.id||prev.instance!==p.instance||prev.outside!==p.outside||mark.phase<prev.phase||Math.abs(delta(p.angle,prev.angle))>.12||Math.abs(delta(heading,prev.heading))>.15||Math.hypot(p.x-prev.x,p.z-prev.z)>.5)continue;
    next.origin=prev.origin;next.reported=prev.reported;comparisons++;
    const slide=Math.hypot(bone[0]-next.origin[0],bone[2]-next.origin[2]);peakSlide=Math.max(peakSlide,slide);
    if(slide>.12&&!next.reported){next.reported=true;warnings++;alerts.push({code:'suspected-support-foot-slide',slot:p.slot,side,tick,instance:p.instance,slide});}
   }
  }
  for(const key of tracks.keys())if(!active.has(key))tracks.delete(key);
  return alerts;
 }
 return {sample,reset,report:()=>({comparisons,warnings,peakSlide,peakTargetError})};
}
