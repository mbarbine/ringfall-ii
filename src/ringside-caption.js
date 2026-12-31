// One ringside line for a recent event. The feed keeps ownership of all
// contact, decision and overflow messages. No command or match state writes.
import {fighters} from './league.js';
import {displayName} from './creations.js';

const duration=115;
const calls=new Set(['signature','break','reversal','submission','escape','pressure',
  'dive-hit','elimination','switch','throw','adrenaline']);

function line(pick,name,heat){
  switch(pick.type){
    case 'switch':return name+' slips behind. Watch the counter!';
    case 'pressure':return name+' has the clutch locked in!';
    case 'escape':return name+' fights free!';
    case 'submission':return name+' gets the tap!';
    case 'reversal':return name+' turns it around!';
    case 'signature':return name+' calls for '+pick.label+'!';
    default:return name+' · '+pick.label+(heat>=70?'! The house is on its feet!':'!');
  }
}

export function ringsideEvent(m,after){
  // A takeover must never announce an event from the discarded branch.
  // A delayed or interpolated room packet may also include a later event.
  return m.events.findLast(e=>e.n>after&&e.t<=m.tick&&m.tick-e.t<duration&&calls.has(e.type)&&
    Number.isInteger(e.slot)&&Object.hasOwn(fighters,m.players[e.slot]?.id)&&
    typeof e.label==='string'&&e.label.trim());
}

export function showRingsideCall(call,feed,m,heat,after,enabled){
  const pick=enabled&&m.options.mode!=='training'&&ringsideEvent(m,after);
  if(!pick){
    if(!call.hidden)call.hidden=true;
    return Infinity;
  }
  const name=displayName(m.players[pick.slot]);
  // Keep the phrase stable as crowd heat drifts between two calls.
  const previous=lines.get(call);
  if(!previous||previous.n!==pick.n||previous.t!==pick.t||previous.name!==name||
     previous.type!==pick.type||previous.label!==pick.label){
    const text=line(pick,name,heat);
    if(text!==call.textContent)call.textContent=text;
    lines.set(call,{n:pick.n,t:pick.t,name,type:pick.type,label:pick.label});
  }
  call.toggleAttribute('data-repeat',!feed.dataset.outcome&&pick===m.events.at(-1)&&
    feed.textContent===pick.label);
  if(call.hidden)call.hidden=false;
  return pick.t+duration;
}

const lines=new WeakMap();
