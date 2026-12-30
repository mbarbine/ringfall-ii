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
  if(typeof active.get(match)==="object")throw Error("An offline study already owns this match");
  active.set(match,variant);
}

// Offline studies can tilt the existing tactical sampler for exactly one
// tick. No callbacks, command replacement, timing changes, or model in the
// match. The controller owns a fresh synthetic card and holds the only key.
export function openTacticalStudy(match) {
  if(currentRules!==39 || match.version!==currentRules || match.tick!==0 ||
     match.phase!=="live" || match.serial!==0 || match.options.mode!=="singles" ||
     match.options.format!=="standard" || match.options.cpuPolicy!=="brain-v1" ||
     match.options.strategy || match.players.length!==2 || active.has(match))
    throw Error("A fresh neutral CPU singles card is required");
  const state={tick:-1,read:0,bias:[null,null]};
  active.set(match,state);
  return Object.freeze({
    prepare(left,right) {
      if(active.get(match)!==state || state.tick>match.tick || match.phase!=="live")
        throw Error("Inactive or duplicate tactical step");
      const values=[left,right].map(signal=>{
        if(signal===null)return null;
        if(!Array.isArray(signal)||signal.length!==2)throw Error("Invalid tactical signal");
        const [kick,grab]=signal;
        if(!Number.isInteger(kick)||Math.abs(kick)>32||!Number.isInteger(grab)||Math.abs(grab)>24)
          throw Error("Invalid tactical bias");
        return Object.freeze({kickBias:kick/256,grabBias:grab/256});
      });
      state.bias=values;
      state.read=0;
      state.tick=match.tick+1;
    },
    // This reports use of the tactical sampler, never a start or a contact.
    reads:()=>active.get(match)===state && state.tick===match.tick ? state.read : 0,
    close(){if(active.get(match)===state)active.delete(match);}
  });
}

export function cadenceProbe(match,fighter) {
  const variant=active.get(match);
  if(!variant)return null;
  if(typeof variant==="object"){
    const slot=fighter.slot;
    if(variant.tick!==match.tick || match.players[slot]!==fighter ||
       fighter.mode!=="ready" || fighter.commit || fighter.pendingPresses?.length ||
       fighter.buffer || fighter.wire || fighter.reserveGoal || fighter.launch ||
       fighter.runTicks || fighter.rebound || fighter.combo?.code?.length ||
       match.pin || match.lock || match.standCount)return null;
    variant.read|=1<<slot;
    return variant.bias[slot];
  }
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
