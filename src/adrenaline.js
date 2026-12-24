// src/adrenaline.js
// An explicitly recorded policy keeps historical cards and combat RNG intact.
import {sample} from "./initiative.js";
import {staminaCap} from "./kinetic-recovery.js";

const HZ=60;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const adrenalineDefaults=Object.freeze({
  version:1,enabled:true,durationSeconds:10,healthThreshold:25,
  fatigueThreshold:75,opponentHealthThreshold:50,triggerWindowSeconds:2,
});
export const adrenalineBounds=Object.freeze({
  durationSeconds:[1,30],healthThreshold:[1,100],fatigueThreshold:[1,100],
  opponentHealthThreshold:[1,100],triggerWindowSeconds:[0,5],
});
export function normalizeAdrenalineTuning(raw){
  if(!raw || typeof raw!=="object" || Array.isArray(raw) || raw.version!==1)return null;
  const tuning={version:1,enabled:raw.enabled!==false};
  for(const [key,[min,max]] of Object.entries(adrenalineBounds))
    tuning[key]=Number.isFinite(raw[key])?clamp(raw[key],min,max):adrenalineDefaults[key];
  return tuning;
}

const validFighter=f=>f && !f.eliminated && Number.isFinite(f.hp) && f.hp>0;
const marked=m=>m.version===39 && m.options?.adrenaline?.version===1 && m.options.adrenaline.enabled;
const active=(m,f,record=m.adrenaline)=>record?.used===true && record.slot===f?.slot &&
  m.phase==="live" && validFighter(f) && Number.isFinite(record.startTick) &&
  Number.isFinite(record.endTick) && m.tick>=record.startTick && m.tick<record.endTick;

// Public presentation needs only the activation interval, never the private
// pending roll or saved reserve. This also works on compact room snapshots.
export function adrenalineStatus(m,f){
  const record=m?.adrenaline,isActive=!!m && active(m,f,record);
  return {active:isActive,used:record?.used===true,
    remainingSeconds:isActive?(record.endTick-m.tick)/HZ:0,
    slot:record?.used===true?record.slot:null};
}

export function initializeAdrenaline(m,raw){
  const tuning=normalizeAdrenalineTuning(raw);
  if(!tuning)return;
  m.options.adrenaline=tuning;
  if(!tuning.enabled)return;
  const window=Math.round(tuning.triggerWindowSeconds*HZ);
  m.adrenaline={used:false,eligibleTicks:0,
    triggerAfterTicks:Math.floor(sample(m,{slot:0},0,0x41445231)*(window+1))};
}

// Existing action, movement, guard and CPU modules all consume stamina. Expose
// full effective stamina throughout immunity while keeping the actual reserve
// in ordinary serialized match data. A checkpoint clone retains that reserve;
// the adapter is restored before the next authority step, not serialized.
const adapters=new WeakMap();
function protectReserve(m,f,record){
  const installed=adapters.get(f);
  if(installed?.match===m && installed.record===record &&
      Object.getOwnPropertyDescriptor(f,"stamina")?.get===installed.get)return;
  const get=()=>active(m,f,record)?staminaCap(f):record.reserve;
  Object.defineProperty(f,"stamina",{enumerable:true,configurable:true,get,
    set(value){
      if(!active(m,f,record) && Number.isFinite(value))record.reserve=clamp(value,0,staminaCap(f));
    }});
  adapters.set(f,{match:m,record,get});
}
function releaseReserve(f,record){
  if(!f || !Number.isFinite(record.reserve))return;
  Object.defineProperty(f,"stamina",{enumerable:true,configurable:true,writable:true,
    value:clamp(record.reserve,0,staminaCap(f))});
  adapters.delete(f);
}

// Call after phase/HP changes as well as before commands. A result or an
// elimination cannot leave an immune reserve or a stale HUD countdown behind.
export function settleAdrenaline(m){
  const record=m.adrenaline;
  if(!marked(m) || !record?.used || record.restored)return;
  const f=m.players.find(player=>player.slot===record.slot);
  if(m.phase!=="live" || !validFighter(f))record.endTick=Math.min(record.endTick,m.tick);
  if(active(m,f,record))protectReserve(m,f,record);
  else {releaseReserve(f,record);record.restored=true;}
}

// A scored-fall reset legitimately restores ordinary reserve. It does not
// grant a second boost or restart the original ten-second simulation clock.
export function resetAdrenalineReserve(m){
  const record=m.adrenaline;
  if(!marked(m) || !record?.used || record.restored)return;
  const f=m.players.find(player=>player.slot===record.slot);
  if(!f)return;
  record.reserve=staminaCap(f);
  settleAdrenaline(m);
}

export function adrenalineEligible(m,f){
  if(!marked(m) || m.phase!=="live" || m.intermission || !validFighter(f))return false;
  const tuning=m.options.adrenaline,cap=staminaCap(f);
  if(f.hp>tuning.healthThreshold || !Number.isFinite(f.stamina) || !Number.isFinite(cap) || cap<=0 ||
      100*(1-clamp(f.stamina/cap,0,1))+1e-9<tuning.fatigueThreshold)return false;
  return m.players.some(p=>p!==f && validFighter(p) &&
    (m.options.mode!=="tag" || p.slot%2!==f.slot%2) && p.hp>=tuning.opponentHealthThreshold);
}

export function advanceAdrenaline(m,emit){
  if(!marked(m))return;
  settleAdrenaline(m);
  const record=m.adrenaline;
  if(!record || record.used || m.phase!=="live" || m.intermission)return;
  const eligible=m.players.filter(f=>adrenalineEligible(m,f));
  if(!eligible.length)return;
  if(record.eligibleTicks<record.triggerAfterTicks){record.eligibleTicks++;return;}
  // More than one wrestler can qualify in team/free-for-all play. Seeded
  // ranking keeps selection independent of array processing order.
  eligible.sort((a,b)=>sample(m,a,m.tick,0x41445232)-sample(m,b,m.tick,0x41445232) || a.slot-b.slot);
  const f=eligible[0];
  Object.assign(record,{used:true,slot:f.slot,startTick:m.tick,
    endTick:m.tick+Math.round(m.options.adrenaline.durationSeconds*HZ),
    reserve:clamp(f.stamina,0,staminaCap(f))});
  protectReserve(m,f,record);
  const event=emit(m,"adrenaline",f,null,"Adrenaline · fatigue immunity");
  Object.assign(event,{startTick:record.startTick,endTick:record.endTick,
    durationSeconds:(record.endTick-record.startTick)/HZ});
}
