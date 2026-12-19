// A fresh local attack during the last few crossing ticks can be held
// until the wrestler has cleared the ropes. Only the dispatched action
// goes into the normal match and recording pipelines.
const lateTicks=10;
const moves=new Set(["punch","kick","grapple"]);
const held=new WeakMap();
const cross=f=>f.mode==="ring-in"||f.mode==="ring-out";
const floor=f=>f.mode==="ring-out";

export const clearRopeFollowup=m=>held.delete(m);
export function pendingRopeFollowup(m,f){
 const entry=held.get(m);
 return entry?.owner===f.slot&&entry.instance===f.actionInstance&&cross(f)?entry.command.act:null;
}
function idle(command){
 const {act,pressId,pressedAt,requestedAct,...aim}=command;
 return {...aim,act:null};
}
export function releaseRopeFollowup(m,f,p,command){
 const entry=held.get(m);
 const allowed=m.version>=39&&m.phase==="live"&&m.options.mode==="singles"&&!m.pin&&!m.lock&&
   !m.standCount&&!m.intermission&&!m.result&&!f.eliminated&&!!p&&!p.eliminated;
 if(!allowed||command.guard||command.neutral){
   if(entry)held.delete(m);
   return command;
 }
 if(command.act){
   if(entry)held.delete(m); // a newer action always wins
   const left=f.duration-f.age;
   if(cross(f)&&left>0&&left<=lateTicks&&p.outside===floor(f)&&
      moves.has(command.act)&&Number.isSafeInteger(command.pressId)){
     held.set(m,{owner:f.slot,target:p.slot,instance:f.actionInstance,
       onFloor:floor(f),until:m.tick+left+1,command:{...command}});
     return idle(command);
   }
   return command;
 }
 if(!entry)return command;
 if(entry.owner!==f.slot||entry.target!==p.slot||m.tick>entry.until||p.outside!==entry.onFloor){
   held.delete(m);
   return command;
 }
 if(cross(f)&&entry.instance===f.actionInstance)return command;
 held.delete(m);
 if(f.mode==="ready"&&f.age===0&&f.actionInstance===entry.instance+1&&f.outside===entry.onFloor)
   return {...entry.command};
 return command;
}
