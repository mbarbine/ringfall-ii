// Offline qualification only. A match-local token is deliberately absent from
// createMatch options, replay packets, ranking, Worker cards and policy promotion.
import {currentRules} from "./league.js";
import {contactZone} from "./impact.js";
import {adaptiveProfile} from "./adaptive-personality.js";

const active=new WeakMap();
const variants=new Set(["cadence","cadence-local","personality"]);
const freshness=[.82,.45,.22,.10,.05];

export function activateCadenceProbe(match,variant="cadence") {
  if(match.version!==currentRules||match.tick!==0||match.options.mode!=="singles"||
     match.players.length!==2||match.options.strategy) {
    throw Error("Cadence needs a fresh, two-seat current-rules neutral-policy match");
  }
  if(!variants.has(variant))throw Error("Unknown offline Cadence variant");
  active.set(match,variant);
}

export function cadenceProbe(match,fighter) {
  const variant=active.get(match);
  if(!variant)return null;
  if(variant==="personality"){
    const rival=match.players.find(p=>p.slot!==fighter.slot&&!p.eliminated);
    const read=fighter.intentMemory?.find(row=>row.slot===rival?.slot);
    return adaptiveProfile({id:fighter.id,slot:fighter.slot,tick:match.tick,stamina:fighter.stamina,
      events:match.events,read,zoneOf:contactZone});
  }
  if(variant==="cadence-local") {
    // The authority already alternates attacks after tactics selects one.
    // Let it own attack-kind changes; this probe only reshuffles qualified
    // same-kind, same-zone attempts after our own latest landed contact.
    const last=match.events.findLast(e=>e.attacker===fighter.slot&&e.outcome==="hit"&&e.move);
    if(!last || match.tick-last.t>360 || !["punch","kick"].includes(last.type))return null;
    const zone=contactZone(last.move);
    return {kickBias:0,closeGap:false,penalty:(act,target)=>act===last.type&&target===zone ? .92 : 0};
  }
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
