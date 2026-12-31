// A fresh local attack during the last few crossing ticks can be held
// until the wrestler has cleared the ropes. Only dispatched actions
// go into the normal match and recording pipelines.
const lateTicks=10;
const taps=new Set(["punch","kick","headbutt"]);
const labels=Object.freeze({punch:"Punch",kick:"Kick",headbutt:"Headbutt",grapple:"Grab"});
const moves=new Set(Object.keys(labels));
const upright=new Set(["ready","attack","stun","taunt","dodge","jump"]);
const drainModes=new Set(["ready","attack","rush"]);
const held=new WeakMap();
const cross=f=>f.mode==="ring-in"||f.mode==="ring-out";
const floor=f=>f.mode==="ring-out";
const identified=command=>Number.isSafeInteger(command.pressId);
const ordinary=command=>taps.has(command.act)&&identified(command);
const targetPosture=p=>upright.has(p.mode)?"standing":p.mode;

function close(m,status,reason){
 const entry=held.get(m);
 if(!entry)return false;
 held.delete(m);
 for(const row of entry.queue)row.note?.(row.command,status,reason);
 return true;
}
export const clearRopeFollowup=m=>close(m,'canceled','input-reset');
export function pendingRopeFollowup(m,f){
 const entry=held.get(m);
 return entry?.owner===f.slot&&(
   !entry.open&&entry.instance===f.actionInstance&&cross(f)||
   entry.open&&f.outside===entry.onFloor&&drainModes.has(f.mode)
 )?entry.queue[0]?.command.act??null:null;
}
export function ropeFollowupCoach(m,f){
 const action=pendingRopeFollowup(m,f);
 return action?`${labels[action]} queued after the ropes · Guard cancels`:null;
}
function idle(command){
 const {act,pressId,pressedAt,requestedAct,...aim}=command;
 return {...aim,act:null};
}
function reserve(entry,command,note,deadline){
 entry.queue.push({command:{...command},note,deadline});
 entry.lastPressId=command.pressId;
 note?.(command,'queued','rope-crossing');
}
function dispatch(m,entry){
 const row=entry.queue.shift();
 if(!entry.queue.length)held.delete(m);
 row.note?.(row.command,'dispatched');
 return {...row.command};
}
export function releaseRopeFollowup(m,f,p,command,note){
 let entry=held.get(m);
 // Quiet a retry before any cancellation can discard its press watermark.
 // A canceled reservation must never return the old edge as a fresh action.
 // Preserve continuous controls and do not compare IDs across owners.
 if(entry?.owner===f.slot&&command.act&&identified(command)&&command.pressId<=entry.lastPressId)command=idle(command);
 const allowed=m.version>=39&&m.phase==="live"&&m.options.mode==="singles"&&!m.pin&&!m.lock&&
   !m.standCount&&!m.intermission&&!m.result&&!f.eliminated&&!!p&&!p.eliminated;
 if(!allowed||command.guard||command.neutral){
   if(entry)close(m,'canceled',command.neutral?'ownership':command.guard?'defense':'unavailable');
   return command;
 }
 if(entry){
   const crossing=cross(f)&&entry.instance===f.actionInstance;
   const opening=f.mode==="ready"&&f.age===0&&f.actionInstance===entry.instance+1&&f.outside===entry.onFloor;
   const invalidTarget=entry.owner!==f.slot||entry.target!==p.slot||p.outside!==entry.onFloor;
   const expired=!entry.open&&m.tick>entry.until;
   const invalidMotion=entry.open?f.outside!==entry.onFloor||!drainModes.has(f.mode):!crossing&&!opening;
   const invalidTail=(entry.open&&!upright.has(p.mode))||
     (entry.posture!=null&&entry.posture!==targetPosture(p));
   if(invalidTarget||expired||invalidMotion||invalidTail){
     close(m,expired?'expired':'canceled',expired?'crossing-expired':invalidTarget||invalidTail?'target-changed':'interrupted');
     entry=null;
   }else{
     const pair=ordinary(command)&&entry.queue.every(row=>ordinary(row.command))&&upright.has(p.mode);
     if(command.act&&!pair){
       close(m,'canceled','replaced');entry=null;
     }else if(!entry.open&&crossing){
       if(!command.act)return command;
       // Reject an overflowing edge locally: forwarding a newer ID first
       // could invalidate the older reserved IDs at the authority.
       if(entry.queue.length>=lateTicks){
         entry.lastPressId=command.pressId;
         note?.(command,'rejected','queue-full');
         return idle(command);
       }
       reserve(entry,command,note,entry.until+lateTicks);
       return idle(command);
     }else{
       entry.open=true;
       while(entry.queue.length&&m.tick>entry.queue[0].deadline){
         const row=entry.queue.shift();row.note?.(row.command,'expired','crossing-expired');
       }
       if(!entry.queue.length){held.delete(m);return command;}
       // One command per ordinary authority tick. If a new deliberate tap
       // arrives while draining, preserve it behind the existing tail.
       if(command.act&&command.pressId>entry.lastPressId)reserve(entry,command,note,m.tick+lateTicks+1);
       return dispatch(m,entry);
     }
   }
 }
 if(command.act){
   const left=f.duration-f.age;
   if(cross(f)&&left>0&&left<=lateTicks&&p.outside===floor(f)&&
      moves.has(command.act)&&identified(command)){
     const until=m.tick+left+1;
     entry={owner:f.slot,target:p.slot,instance:f.actionInstance,onFloor:floor(f),until,open:false,queue:[],lastPressId:null,
       posture:ordinary(command)?targetPosture(p):null};
     held.set(m,entry);
     reserve(entry,command,note,until+lateTicks);
     return idle(command);
   }
 }
 return command;
}
