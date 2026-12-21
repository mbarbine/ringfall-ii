import {flightHeat} from "./flight-response.js";
import {diveProfile} from "./aerial-response.js";
import {cueArrival,cueOutcome} from "./phase-maturity.js";
// Both clients read the same recent event stream, including when a replay winds back.
const weights = {
  "grip-contest":6, "gear-clang":7, "gear-stop":7,
  "fan-in":13, "fan-aid":18, "fan-out":29, "fan-ko":23,
  switch:9, pressure:12, squeeze:5, submission:36,
  hoist: 7,
  "chain-slam": 18,
  "gear-throw": 7,
  "gear-hit": 10,
  "scenery-hit": 12,
  "gear-break": 13,
  takeoff: 8,
  "dive-hit": 22,
  "dive-miss": 8,
  punch: 3,
  kick: 5,
  block: 2,
  combo: 14,
  grip: 2,
  reversal: 19,
  lift: 6,
  throw: 13,
  signature: 26,
  rope: 6,
  buckles: 10,
  charge: 6,
  "pin-save": 23,
  "team-lift": 14,
  "team-finish": 28,
  "near-fall": 31,
  "over-rope": 12,
  "rope-save": 27,
  spill: 22,
  elimination: 25,
  "corner-hit": 19,
  "pad-crash": 13,
  break: 28,
  cover: 10,
  count: 7,
  escape: 19,
};
export function crowdHeat(events, tick) {
  let heat = 0,
    lastSlot = -1,
    lastKind = "",
    repeat = 0;
  for (const event of events) {
    const age = tick - event.t,
      weight = (weights[event.type]??0)+flightHeat(event)+(diveProfile(event)?.heat??0)+(event.riposte?11:event.pressure===3?17:0)+(event.mat && event.outcome==="hit" && event.type==="punch"?4:0);
    if (!weight || age < 0 || age > 600) continue;
    repeat =
      event.slot === lastSlot && event.type === lastKind ? repeat + 1 : 0;
    const changesHands = lastSlot >= 0 && event.slot !== lastSlot;
    heat +=
      (weight / (1 + 0.48 * repeat) + (changesHands ? 4 : 0)) *
      (1 - age / 600) ** 1.5;
    lastSlot = event.slot;
    lastKind = event.type;
  }
  return Math.min(100, Math.round(heat));
}
export const crowdCall = (heat) =>
  heat >= 78
    ? "Standing ovation"
    : heat >= 54
      ? "Crowd roaring"
      : heat >= 30
        ? "Crowd rising"
        : "";

const clamp=value=>Math.max(0,Math.min(1,value));
const recoilKinds=new Set(["throw","signature","dive-hit","chain-slam","team-finish","corner-hit","spill","elimination"]);
const extraCues={surface:17,clash:9,release:12,slip:6};
const gearKinds=new Set(["gear-hit","gear-break","gear-clang","gear-stop","scenery-hit","break","pad-crash"]);
const rallyKinds=new Set(["reversal","escape","rope-save","pin-save","fan-out"]);
const setupKinds=new Set(["lift","hoist","grip","cover","charge","team-lift"]);
export const crowdCueLimit=24;

// Inspect a fixed recent window once per frame. No input, hidden result or
// random draw enters presentation; replay seeks rebuild the same response.
export function crowdAttention(m,out={}) {
  const players=m.players,events=m.events??[],cues=out.cues??(out.cues=[]);
  out.tick=m.tick;out.rules=m.version;out.anticipation=0;out.celebrate=m.result?.winner!=null ? .85 : 0;
  let focus=players[m.result?.winner]??players[m.pin?.defender];
  let score=focus?2:0,count=0;
  for(const f of players) {
    if(f.eliminated)continue;
    const setup=f.mode==="perched" ? .66 : f.mode==="carrier" ? .55 :
      f.flight || f.mode==="dive" || f.mode==="rush" ? .8 : f.mode==="grip" ? .28 : 0;
    if(setup>out.anticipation)out.anticipation=setup;
    if(setup>score){focus=f;score=setup;}
  }
  if(m.pin)out.anticipation=Math.max(out.anticipation,.45+.4*clamp(m.pin.age/180));
  for(let i=events.length-1;i>=Math.max(0,events.length-64) && count<crowdCueLimit;i--) {
    const event=events[i],age=m.tick-event.t,weight=weights[event.type]??extraCues[event.type]??0;
    const accent=m.version>=39?flightHeat(event):0;
    if(age<0 || age>240 || !weight)continue;
    const who=players[event.target]??players[event.slot];
    if(!who)continue;
    const outcome=m.version>=39?cueOutcome(event):null;
    const kind=outcome??(event.outcome==="miss" || event.type==="dive-miss"?"miss":
      event.type==="near-fall"?"nearfall":event.type==="count"?"count":
      gearKinds.has(event.type)?"gear":recoilKinds.has(event.type)?"impact":
      rallyKinds.has(event.type)?"rally":event.type==="takeoff"?"flight":setupKinds.has(event.type)?"setup":"strike");
    const cue=cues[count]??(cues[count]={});
    const x=event.x??event.deck?.[0]??event.edge?.[0];
    const z=event.z??event.deck?.[1]??event.edge?.[1];
    Object.assign(cue,{t:event.t,n:event.n??i,kind,type:event.type,slot:event.attacker??event.slot,target:event.target,
      power:clamp((.18+(weight+accent)/38)*(m.version>=39?(kind==="miss"?.42:kind==="block"?.65:1):1)),x:Number.isFinite(x)?x:who.x,
      z:Number.isFinite(z)?z:who.z});
    count++;
    const interest=cue.power*Math.max(0,1-age/105);
    if(interest>score){score=interest;focus=who;}
  }
  cues.length=count;
  if(!focus) {
    const standing=players.filter(f=>!f.eliminated);
    out.x=standing.reduce((v,f)=>v+f.x,0)/Math.max(1,standing.length);
    out.z=standing.reduce((v,f)=>v+f.z,0)/Math.max(1,standing.length);
  } else {out.x=focus.x;out.z=focus.z;}
  return out;
}

// Individual sight-line delay and a short refractory period prevent every
// punch from synchronizing the entire audience. A larger event can interrupt.
export function fanResponse(frame,seat,phase,out={}) {
  out.kind="watch";out.strength=0;out.near=0;out.event=null;out.cue=null;
  const habit=(Math.sin(phase*2.71)+1)*.5;
  const cooldown=25+17*habit;
  let lastAt=-Infinity,lastPower=0;
  // A distant early event can arrive after a closer later event. Resolve
  // refractory periods in perceived order, not raw match-event order.
  const ordered=frame.rules>=39?[...frame.cues].sort((a,b)=>cueArrival(a,seat,habit)-cueArrival(b,seat,habit)||a.n-b.n):null;
  for(let i=frame.cues.length-1;i>=0;i--) {
    const event=ordered?ordered[frame.cues.length-1-i]:frame.cues[i],distance=Math.hypot(seat.x-event.x,seat.z-event.z);
    const arrival=cueArrival(event,seat,habit);
    if(frame.tick<arrival)continue;
    if(arrival-lastAt<cooldown && event.power<=lastPower*1.35)continue;
    lastAt=arrival;lastPower=event.power;
    const age=(frame.tick-arrival)/60;
    const envelope=Math.min(1,age*8)*Math.exp(-Math.max(0,age-.3)*2.3);
    const response=event.power*envelope*(.72+.28*habit);
    if(response<=out.strength)continue;
    out.kind=event.kind;out.strength=response;out.event=event.n;out.cue=event;
    out.near=clamp(1-distance/6.5);
  }
  out.anticipation=Math.max(frame.anticipation*(.55+.45*habit),out.kind==="setup"?out.strength*.7:0);
  return out;
}
