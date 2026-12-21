// src/context-readiness.js
// Presentation previews the ready tick; native movement and admission remain authoritative.
import {balance} from './league.js';
import {kinetic,recoveryRate,staminaCap} from './kinetic-recovery.js';

export function readyStamina(m,f,guard=false,aim={}){
  const blocking=guard&&f.stamina>1,mag=Math.hypot(aim.x??0,aim.z??0);
  // Every caller previews an action edge. Recovery-policy matches cannot use
  // passive standing regeneration to fund a command on its admission tick.
  const rate=kinetic(m)?recoveryRate({...f,guard:blocking},{...aim,guard,act:aim.act??'action'},Math.min(1,mag)):
    blocking?-balance.block.holdDrainPerSecond:aim.run&&mag?-3:12;
  return Math.min(staminaCap(f),Math.max(0,f.stamina+rate*(1/60)));
}

// With no steering, ordinary and kinetic braking reduce the current velocity.
// This upper bound avoids promising a nearby action across its admission edge.
export function neutralReadyTravel(f){
  return Math.hypot(f.vx??0,f.vz??0)/60;
}

// Both movement solvers steer between the current and requested velocities.
// Ignore injury slowdowns so this remains an upper bound for a live-stick
// primary control; named shortcuts keep their smaller neutral bound.
export function readyTravel(m,f,aim={}){
  const length=Math.min(1,Math.hypot(aim.x??0,aim.z??0));
  if(!length)return neutralReadyTravel(f);
  const tuning=m.options.movementTuning,live=m.version>=35&&m.options.mode!=='training';
  const speed=aim.run?tuning?.runSpeed??(live?5.25:4.8):tuning?.walkSpeed??(live?3.08:2.8);
  const requested=length*speed*(.78+f.stats.speed*.003)*(aim.guard&&f.stamina>1?.4:1);
  return Math.max(Math.hypot(f.vx??0,f.vz??0),requested)/60;
}
