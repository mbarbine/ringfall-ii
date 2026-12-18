// Offline qualification only. A match-local token is deliberately absent from
// createMatch options, replay packets, ranking, Worker cards and policy promotion.
import {currentRules} from "./league.js";
import {contactZone} from "./impact.js";

const active=new WeakSet();
const freshness=[.82,.45,.22,.10,.05];

export function activateCadenceProbe(match) {
  if(match.version!==currentRules||match.tick!==0||match.options.mode!=="singles"||
     match.players.length!==2||match.options.strategy) {
    throw Error("Cadence needs a fresh, two-seat current-rules neutral-policy match");
  }
  active.add(match);
}

export function cadenceProbe(match,fighter) {
  if(!active.has(match))return null;
  const recent=[];
  let lastBeat;
  for(let i=match.events.length-1;i>=0;i--) {
    const event=match.events[i];
    if(lastBeat==null&&(event.outcome==="hit"||event.outcome==="block"||
       event.type==="grip"||event.type==="parry"))lastBeat=event.t;
    if(recent.length<freshness.length&&event.outcome==="hit"&&event.move&&
       event.attacker===fighter.slot&&match.tick-event.t<=720)recent.push(event);
    if(recent.length===freshness.length&&lastBeat!=null)break;
  }
  // React only to landed moves, not button presses, misses or future input.
  const kickBias=recent[0]?.type==="kick"?-.38:recent[0]?.type==="punch"?.38:0;
  const pressure=new Map();
  for(const [i,event] of recent.entries()) {
    if(event.type!=="punch"&&event.type!=="kick")continue;
    const key=event.type+"-"+contactZone(event.move);
    pressure.set(key,(pressure.get(key)??0)+freshness[i]);
  }
  return {
    kickBias,
    // Only shorten lateral drift during genuine lulls, with stamina in hand.
    closeGap:match.tick-(lastBeat??0)>165&&fighter.stamina>30,
    penalty:(act,zone)=>2.75*(pressure.get(act+"-"+zone)??0)
  };
}
