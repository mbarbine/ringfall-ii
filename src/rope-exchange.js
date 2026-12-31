// src/rope-exchange.js
import {ropeControl} from './grip-policy.js';
import {moves} from './league.js';

// Forward travel during the clothesline is about 53 cm. Keep the runner
// moving until the existing active window can reach a stationary opponent.
export const returnStart=1.47;
export const returnWindow=2.25;
export const returnTicks=10;
export function returnAvailable(f,p){
 return f.mode==='whipped' && f.whip?.returning && p && f.target===p.slot &&
  !p.eliminated && f.outside===p.outside && !['down','out','covered','grounded'].includes(p.mode);
}
export function canSplash(f,p){
 return f.mode==='ready' && p?.mode==='cornered' && p.target===f.slot && !p.eliminated &&
  f.outside===p.outside && f.stamina>=9 && Math.hypot(f.x-p.x,f.z-p.z)<=11;
}
export function canSlip(rusher, drill) {
  if (rusher?.mode !== "rush" || rusher.rush?.check && rusher.rush.direct) return false;
  const remaining = rusher.duration - rusher.age;
  return remaining >= 3 && remaining <= (drill === "slip" ? 37 : 22);
}
// The attacker's half of the same clock: a rush may be checked (pulled up
// short) only while it is actually moving and still outside the defender's
// slip window, so a check and a slip can never race the same arrival.
export function canCheckRush(rusher) {
  if (rusher?.mode !== "rush" || rusher.rush?.check && rusher.rush.direct) return false;
  return rusher.age >= 7 && rusher.duration - rusher.age >= 23;
}
// A press on the displayed frame arrives on the following authority tick.
// Current singles owns one rush clock. Training and the older cards still
// observe the rusher before or after its turn, in player order.
export function slipOnPress(m,f,p=m.players[f.target]){
 if(f.mode!=='cornered'||p?.slot!==f.target||p?.mode!=='rush'||p.rush?.check)return false;
 const age=ropeControl(m)?p.age+1:p.age+Number(p.slot<f.slot);
 return canSlip({...p,age},m.options?.mode==='training'?m.options.drill:null);
}
export function checkOnPress(m,f){
 return m.version>=39&&f.mode==='rush'&&!!f.rush&&!f.rush.check&&canCheckRush({...f,age:f.age+1});
}
// In a corner the two rope runs are the only open lanes. The receiver
// exits across the rush and the attacker plants along the other rope.
export function cornerLanes(f,angle){
 const x=-Math.sign(f.x),z=-Math.sign(f.z);
 const alongX=Math.abs(Math.sin(angle))>=Math.abs(Math.cos(angle));
 return alongX?{dx:0,dz:z,backX:x,backZ:0}:{dx:x,dz:0,backX:0,backZ:z};
}
export function ropeAdvice(m,f,p){
 if(!ropeControl(m)||!p||f.eliminated||p.eliminated||m.phase!=='live'||m.pin||m.lock||m.standCount||m.intermission||m.result)return;
 if(f.mode==='whipped'){
  if(f.whip?.corner)return {cue:'Heading for the post · Watch the rush'};
  if(f.returnPress)return {cue:'Return queued · Guard cancels'};
  if(!returnAvailable(f,p))return {cue:'Watch for the rebound'};
  if(f.stamina<moves.rebound.staminaCost)return {cue:'Out of breath · No return strike'};
  const gap=Math.hypot(f.x-p.x,f.z-p.z);
  if(gap>returnWindow+Math.min(5.8/60,f.whip.remaining))return {cue:'Wait for the clothesline window'};
  return {cue:'Punch or Kick · Return clothesline',name:'Clothesline',act:'punch',strike:true};
 }
 if(f.mode==='rush'){
  if(f.rush?.check)return {cue:'Stopping short of the pads'};
  if(checkOnPress(m,f))return {cue:'Dodge to stop short',name:'Stop short',act:'dodge'};
  return {cue:'Corner splash'};
 }
 if(f.mode==='cornered'){
  if(slipOnPress(m,f,p))
   return {cue:'Dodge now · Slip the splash',name:'Slip',act:'dodge'};
  return {cue:'Cornered · Watch the rush'};
 }
 if(f.mode==='ready' && p.mode==='cornered' && p.target===f.slot){
  if(!canSplash(f,p))return {cue:f.stamina<9?'Recover before the splash':'Move closer to the corner'};
  return {cue:'Punch or Kick · Corner splash',name:'Splash',act:'punch',strike:true};
 }
}
