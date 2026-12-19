// src/ground-move-catalog.js
// Shared immutable definitions for the modern local ground-attack family.
// Direction is a call modifier, not a second press or an automatic hit.
const define=(name,label,cost,contact,end,damage,reach,range,event,impulse,kind,receiver)=>Object.freeze({
 name,label,cost,contact,end,damage,reach,range,event,impulse,kind,receiver:Object.freeze(receiver)
});
export const groundMoves=Object.freeze({
 standing_stomp:define("Standing body stomp","Stomp",14,24,49,12,.68,1.55,"kick",.88,"stomp",[.89,3,16,.15,.79]),
 knee_drop:define("Knee drop","Knee drop",16,28,61,15,.52,1.72,"dive-hit",1.04,"knee",[1.02,4,20,.18,.85]),
 seated_kick:define("Seated thrust kick","Seated kick",13,22,56,11,.86,1.82,"kick",.82,"seat",[.80,3,14,.35,.65]),
 rolling_elbow:define("Rolling elbow drop","Rolling elbow",19,34,76,18,.36,1.95,"dive-hit",1.20,"roll",[1.12,4,21,.55,.68])
});
const callAxes=Object.freeze([["standing_stomp",0,0],["knee_drop",0,1],["seated_kick",0,-1],["rolling_elbow",-1,0]]);
export function groundChoice(m,f,p,input,opt,enabled){
 if(!enabled||m.version!==39||m.phase!=="live"||m.result||m.pin||m.lock||m.standCount||m.intermission||
    !f||!p||!opt?.body||f.eliminated||p.eliminated||p.wake||
    f.mode!=="ready"||p.mode!=="down"||f.outside!==p.outside||
    input.act!=="slam"||input.guard||input.run||input.neutral)return;
 const x=input.x??0,z=input.z??0;
 if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(f.stamina))return;
 const id=Math.max(Math.abs(x),Math.abs(z))<.48?"standing_stomp":
   Math.abs(x)>=Math.abs(z)?"rolling_elbow":z>0?"knee_drop":"seated_kick";
 const move=groundMoves[id],d=Math.hypot(f.x-opt.body.x,f.z-opt.body.z);
 if(id!=="standing_stomp"&&Number.isFinite(p.duration)&&Number.isFinite(p.age)&&p.duration-p.age<move.contact+4)return;
 if(Number.isFinite(d)&&d>=.40&&d<=move.range&&f.stamina>=move.cost)return id;
}
export function groundCalls(m,f,p,opt,enabled){
 return callAxes.map(([id,x,z])=>{
   const command={act:"slam",x,z,guard:false,run:false};
   return {id,name:groundMoves[id].label,command,enabled:groundChoice(m,f,p,command,opt,enabled)===id};
 });
}
export function groundCPU(m,f,p,opt,roll,pick){
 if(!p||p.hp<24||f.stamina<20||!Number.isFinite(roll)||!Number.isFinite(pick))return;
 const power=f.stats?.power??70,tech=f.stats?.technique??70;
 const chance=Math.min(.60,.30+Math.max(0,power-70)*.006+Math.max(0,tech-70)*.004);
 if(roll>=chance)return;
 const legal=groundCalls(m,f,p,opt,true).filter(o=>o.enabled);
 const fresh=legal.filter(o=>!f.matHistory?.slice(-2).includes(o.id));
 const choices=fresh.length?fresh:legal;
 if(!choices.length)return;
 return choices[Math.min(choices.length-1,Math.max(0,Math.floor(pick*choices.length)))].command;
}
