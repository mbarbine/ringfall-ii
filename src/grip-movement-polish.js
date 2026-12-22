// src/grip-movement-polish.js
import {ringside} from "./ringside-kit.js";
import {engaged} from "./grip-policy.js";
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function controlledHeading(current,desired,speed,traction,dt=1/60){
 if(![current,desired,speed,traction,dt].every(Number.isFinite)||dt<=0||traction<=0)return current;
 const delta=Math.atan2(Math.sin(desired-current),Math.cos(desired-current));
 const limit=(10-5*clamp(speed/6,0,1))*clamp(traction,.5,1.6)*dt;
 return current+clamp(delta,-limit,limit);
}
// The pad and tray must agree when Guard changes the active grip release.
// Dependencies are passed in to keep the selector independent of the engine.
export function gripSlamOption(m,f,p,payable,moves,guard=false){
 if(m.version<39||m.phase!=='live'||m.lock||m.pin||m.standCount||m.intermission||
    f?.mode!=='grip'||p?.mode!=='held'||f.target!==p.slot||p.target!==f.slot||
    f.eliminated||p.eliminated||f.outside!==p.outside)return null;
 const command={act:'slam',x:0,z:0,guard:false,run:false};
 if(guard && ringside(m)){
   if(f.rear && (m.options.format==='brawl'||f.outside||m.players.length!==2))return null;
   const id=f.rear?'clutch':'slam';
   const enabled=engaged(m,f,p)||f.stamina>=moves[id].staminaCost;
   return {name:enabled?moves[id].displayName:'Slam · Low stamina',command:{...command,guard:true},enabled};
 }
 if(f.rear)return null;
 const id=payable(m,f,command);
 return {name:id&&moves[id]?'Slam · '+moves[id].displayName:'Slam · Low stamina',command,enabled:!!(id&&moves[id])};
}
// Once the authored switch ends, clearance and later inputs own the roots.
export function rearTurnActive(f,rules){
 return !!f?.turnStart&&(rules<39||Number.isFinite(f.age)&&f.age>=0&&f.age<=19);
}
