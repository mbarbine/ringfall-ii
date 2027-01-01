// A local input edge may arrive before the engine's sealed landing window.
// Reserve it only for this match, wrestler, throw instance and recipient.
// The recorder sees the normal command at dispatch, not this reservation.
import {canOfferLandingCall} from "./landing-call-preview.js";
import {actions} from "./mat-exchange.js";

const moveByAct={kung:"leg_drop",smack:"mount",headbutt:"head_plunge",fly:"senton"};
const reservations=new WeakMap();
function close(m,status,reason){
  const entry=reservations.get(m);
  if(!entry)return false;
  reservations.delete(m);
  entry.note?.(entry.command,status,reason);
  return true;
}
export const clearLocalLandingCall=m=>close(m,'canceled','input-reset');

export function pendingLandingCall(m,f){
  const entry=reservations.get(m);
  return entry?.owner===f.slot&&entry.instance===f.actionInstance&&f.mode==="throw"?entry.command:null;
}

function eligible(m,f,p){
  return m.version>=39&&m.phase==="live"&&m.options.mode==="singles"&&!m.lock&&!m.pin&&!m.standCount&&!m.intermission&&!m.result&&
    !f.eliminated&&f.mode==="throw"&&p?.mode==="thrown"&&!p.eliminated&&p.hp>0&&
    f.target===p.slot&&p.target===f.slot&&f.outside===p.outside;
}
function defer(cmd){
  const output={...cmd,act:null};
  for(const key of ["pressId","pressedAt","requestedAct"])delete output[key];
  return output;
}

export function releaseLocalLandingCall(m,f,p,cmd,note){
  const entry=reservations.get(m);
  // A retry is not a fresh action, even on the cancellation or release tick.
  // Keep continuous controls and compare press IDs only within the same seat.
  if(entry?.owner===f.slot&&cmd.act&&Number.isSafeInteger(cmd.pressId)&&cmd.pressId<=entry.command.pressId)cmd=defer(cmd);
  if(cmd.guard||cmd.neutral||!eligible(m,f,p)){
    if(entry)close(m,'canceled',cmd.neutral?'ownership':cmd.guard?'defense':'unavailable');
    return cmd;
  }
  const left=f.duration-f.age;
  if(cmd.act){
    if(entry)close(m,'canceled','replaced'); // a fresh action always wins over the saved one
    const id=Object.hasOwn(moveByAct,cmd.act)?moveByAct[cmd.act]:null;
    if(left>15&&left<=30&&Number.isSafeInteger(cmd.pressId)&&id&&
       f.stamina>=actions[id].cost&&canOfferLandingCall(m,f,p)){
      reservations.set(m,{owner:f.slot,target:p.slot,instance:f.actionInstance,targetInstance:p.actionInstance,command:{...cmd},note});
      note?.(cmd,'queued','throw-landing');
      return defer(cmd);
    }
    return cmd;
  }
  if(!entry)return cmd;
  if(entry.owner!==f.slot||entry.target!==p.slot||entry.instance!==f.actionInstance||entry.targetInstance!==p.actionInstance||
     left<=0||left>30||f.stamina<actions[moveByAct[entry.command.act]].cost||!canOfferLandingCall(m,f,p)){
    close(m,left<=0?'expired':'canceled',left<=0?'landing-expired':'landing-unavailable');
    return cmd;
  }
  if(left>15)return cmd;
  close(m,'dispatched');
  return {...entry.command};
}
