// src/pair-motion-audit.js
const finite=Number.isFinite;
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export function boundedPalmCorrection(distance,weight){
 if(!finite(distance)||!finite(weight)||distance<=0||weight<=0)return 0;
 return Math.min(1,weight,.09/distance);
}
// Count actual authority samples, not repeated renders of the same tick.
export function createPairMotionAudit(){
 const tracks=new Map();let alerts=0,maxTravel=0,maxReversals=0;
 function reset(){tracks.clear();alerts=maxTravel=maxReversals=0;}
 function sample(m){
  const active=new Set(),found=[];
  if(m.version<39||m.phase!=='live'){tracks.clear();return found;}
  for(const f of m.players){
   if(!['grip','lock'].includes(f.mode)||f.eliminated||f.rear&&f.mode==='grip'&&f.age<=19)continue;
   const p=m.players.find(p=>p.slot===f.target);
   if(!p||p.eliminated||p.target!==f.slot||p.outside!==f.outside||p.mode!==(f.mode==='grip'?'held':'trapped'))continue;
   if(![f.x,f.z,p.x,p.z,m.tick,f.actionInstance,p.actionInstance].every(finite))continue;
   const dx=p.x-f.x,dz=p.z-f.z;
   if(Math.hypot(dx,dz)<.05)continue;
   const key=[f.slot,p.slot,f.mode,f.actionInstance,p.actionInstance].join(':');active.add(key);
   const angle=Math.atan2(dx,dz);let r=tracks.get(key);
   if(!r||m.tick<r.tick||m.tick-r.tick>12){tracks.set(key,{tick:m.tick,angle,travel:0,net:0,reversals:0,sign:0,reported:false});continue;}
   if(m.tick===r.tick)continue;
   const delta=angleDelta(angle,r.angle);r.tick=m.tick;r.angle=angle;r.travel+=Math.abs(delta);r.net+=delta;
   if(Math.abs(delta)>.02){const sign=Math.sign(delta);if(r.sign&&r.sign!==sign)r.reversals++;r.sign=sign;}
   maxTravel=Math.max(maxTravel,r.travel);maxReversals=Math.max(maxReversals,r.reversals);
   if(!r.reported&&(r.travel>2.4||r.reversals>=5&&r.travel>.8)){
    r.reported=true;alerts++;found.push({code:'excessive-pair-rotation',tick:m.tick,slot:f.slot,target:p.slot,mode:f.mode,instance:f.actionInstance,travel:r.travel,net:r.net,reversals:r.reversals});
   }
  }
  for(const key of tracks.keys())if(!active.has(key))tracks.delete(key);
  return found;
 }
 return {sample,reset,report:()=>({alerts,maxTravel,maxReversals})};
}
