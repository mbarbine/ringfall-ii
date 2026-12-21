// src/signature-cue.js
import {moves} from './league.js';
import {engaged} from './grip-policy.js';

// Keep the earned route ahead of the hype spend, just as gripThrow does.
export const bookedPower=(m,f)=>m.version>=39 && !f.rear && !!f.gripLink && f.gripLink!=='inside';

export function signatureCue(m,f,guard=false){
 if(m.version<39 || f.hype<75 || f.eliminated || m.result || m.pin || m.lock || m.standCount || m.intermission)return;
 const move=moves['signature_'+f.id];
 if(!move)return;
 if(f.mode==='ready')return f.stamina>=move.staminaCost?move:null;
 if(f.mode!=='grip'||guard||bookedPower(m,f))return;
 const p=m.players[f.target];
 if(p?.mode!=='held'||p.target!==f.slot||p.outside!==f.outside||p.eliminated)return;
 return engaged(m,f,p)||f.stamina>=move.staminaCost?move:null;
}

// The next input is resolved after age advances. Short releases and
// shoulder carries never enter this particular reversal window.
export function liftCounter(m,f){
 if(m.version<39||f.mode!=='thrown'||f.fromCarry||f.duration<55||f.eliminated||
    m.result||m.intermission||m.pin||m.lock||m.standCount)return;
 const owner=m.players[f.target];
 if(owner?.mode!=='throw'||owner.target!==f.slot||owner.eliminated)return;
 const age=Math.floor(f.age)+1;
 return age<5?'watch':age<=12?'open':undefined;
}
