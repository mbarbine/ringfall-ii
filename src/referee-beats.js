// src/referee-beats.js
import {smooth} from "./motion.js";
import {observedEventEnd} from "./crowd.js";
import {officialConcern,concernStrength} from "./crowd-life.js";

// Prioritize an official count over selling the last exchange. An official
// watches the receiving wrestler for a moment before returning to the pair.
function legacyBeat(m,reduced,pin) {
  if(pin || reduced || m.version<22)return;
  if(m.version>=25 && m.result?.winner!=null && m.showcase!=null) {
    const t=m.tick-m.result.tick;
    const call=smooth((t-17)/19);
    return {watch:m.players[m.result.winner],drift:0,recoil:0,signal:call,warn:0,
      check:0,lean:.15*(1-call),breath:Math.sin(m.tick*.07),scan:0};
  }
  const event=m.events.findLast(e=>e.t<=m.tick && (e.outcome==="hit" ||
    ["break","near-fall","escape","gear-hit","lift","rope-save","submission","reversal"].includes(e.type)));
  const age=event?m.tick-event.t:Infinity;
  const beat=(delay,peak,last)=>smooth((age-delay)/peak)*(1-smooth((age-delay-peak)/(last-peak)));
  const danger=["break","gear-hit","lift"].includes(event?.type);
  const wave=["near-fall","escape","rope-save","reversal","submission"].includes(event?.type);
  const down=m.players.find(p=>!p.eliminated && ["down","grounded","caught"].includes(p.mode));
  const contest=m.version>=25 && m.players.find(p=>p.mode==="trapped" || p.mode==="held");
  const pressure=contest?smooth(contest.age/14):0;
  const check=down?smooth(down.age/24)*smooth((down.duration-down.age)/21):.62*pressure;
  const recoil=beat(1,7,30)*(danger?1.15:wave?0:Math.min(1,(event?.impulse??.5)*.59));
  const warn=danger?beat(6,11,58):0;
  const signal=wave?beat(2,12,72):0;
  const drift=Math.sin(.026*m.tick+.21*m.options.seed);
  return {watch:check?(down||contest):age<42?m.players[event?.target]:null,
    drift,recoil,warn,signal,check,lean:.035*Math.sin(m.tick*.059)+.38*check-.22*recoil,
    breath:Math.sin(.069*m.tick), scan:Math.sin(.047*m.tick+.35)*.13};
}

const calls={
  "near-fall":{kind:"two",label:"Two count",rank:7,hold:126,subject:"slot"},
  "rope-save":{kind:"rope",label:"Rope escape",rank:6,hold:102,subject:"slot"},
  "pin-save":{kind:"release",label:"Count interrupted",rank:6,hold:96,subject:"target"},
  submission:{kind:"stop",label:"Submission",rank:8,hold:120,subject:"target"},
  elimination:{kind:"stop",label:"Eliminated",rank:8,hold:120,subject:"target"},
  round:{kind:"decision",label:"Fall awarded",rank:9,hold:126,subject:"slot"},
  "gear-hit":{kind:"caution",label:"Watch the equipment",rank:4,hold:90,subject:"slot"},
  "fan-in":{kind:"stop",label:"Clear the ring",rank:6,hold:112,subject:"slot"},
  escape:{kind:"release",label:"Hold released",rank:3,hold:78,subject:"slot"},
};
const impacts=new Set(["break","gear-hit","scenery-hit","throw","signature","dive-hit","corner-hit","surface"]);
const missed=new Set(["miss","evade","short","out-of-reach","whiff","block"]);
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;

function secondCount(events,index,event) {
  for(let i=index-1;i>=Math.max(0,index-64);i--) {
    const prior=events[i];
    if(prior.t>event.t || prior.t<event.t-180 || prior.slot!==event.target || prior.target!==event.slot)continue;
    if(prior.type==="cover" || prior.type==="press")break;
    if(prior.type==="count" && prior.label==="2")return true;
  }
  return false;
}

// A meaningful ruling survives a quick follow-up jab. Rebuild from a bounded
// event window on every sample so backward seeks need no mutable call queue.
export function refereeCall(m) {
  if(m.version<39 || m.pin)return null;
  const result=m.result;
  if(result && result.tick<=m.tick) {
    const winner=m.players[result.winner];
    const label=winner?(m.options.mode==="tag" && result.team!=null?"Team wins":"Winner"):"Match over";
    return {kind:winner?"decision":"stop",label,
      watch:winner??null,watchKind:winner?"fighter":null,t:result.tick,n:null,type:"result",age:m.tick-result.tick,
      strength:smooth((m.tick-result.tick-8)/24),persistent:true};
  }
  let selected=null,best=-Infinity;
  const events=m.events??[];
  const end=observedEventEnd(events,m.tick);
  for(let i=end-1;i>=Math.max(0,end-64);i--) {
    const event=events[i],spec=calls[event.type],age=m.tick-event.t;
    if(!spec || age<0 || age>=spec.hold || (event.pairRecovery || missed.has(event.outcome) || missed.has(event.contact?.outcome)))continue;
    // A run-in event names the beneficiary, not the person entering. Follow
    // that visitor only while its matching native appearance is still live.
    const visitor=event.type==="fan-in";
    const watch=visitor?m.visitor:m.players[event[spec.subject]];
    if(visitor && (!watch || watch.start!==event.t || (watch.end!=null && watch.end<=m.tick)))continue;
    if(!visitor && event.type!=="elimination" && watch?.eliminated)continue;
    // Explicit calls keep their priority while fading; equal calls prefer
    // the latest actual event, not array order or a future result packet.
    const score=spec.rank+Math.max(0,1-age/spec.hold);
    if(score<=best)continue;
    best=score;
    // A native escape on age 120 runs before that tick's second count is
    // emitted. The event name alone cannot authorize a two-finger ruling.
    const two=event.type!=="near-fall" || secondCount(events,i,event);
    selected={kind:two?spec.kind:"release",label:two?spec.label:"Shoulder up",watch:watch??null,
      watchKind:watch?(visitor?"visitor":"fighter"):null,
      t:event.t,n:event.n??i,type:event.type,age,
      strength:smooth((age-2)/12)*(1-smooth((age-spec.hold+26)/26)),persistent:false};
  }
  return selected;
}

// Presentation observes the recorded outcome. It never adds a foul, a count,
// an injury decision or a match result to the authoritative simulation.
export function refereeBeat(m,reduced,pin) {
  if(m.version<39)return legacyBeat(m,reduced,pin);
  if(pin)return;
  const call=refereeCall(m),events=m.events??[];
  let contact;
  const end=observedEventEnd(events,m.tick);
  for(let i=end-1;i>=Math.max(0,end-64);i--) {
    const event=events[i],age=m.tick-event.t;
    if(age<0 || age>45 || (event.pairRecovery || missed.has(event.outcome) || missed.has(event.contact?.outcome)))continue;
    if(event.outcome==="hit" || impacts.has(event.type)){contact=event;break;}
  }
  const observed=officialConcern(m),concern=observed?.fighter;
  const watch=call?call.watch:concern??m.players[contact?.target];
  // Reduced motion removes ornament and recoil, retaining useful held calls
  // and a still welfare check rather than suppressing officiating entirely.
  if(reduced && !call && !concern)return;
  const age=contact?m.tick-contact.t:Infinity;
  const recoil=reduced?0:smooth((age-1)/7)*(1-smooth((age-8)/22))*
    (impacts.has(contact?.type)?1.05:Math.min(1,finite(contact?.impulse,.5)*.59));
  const check=call?.type!=="result"?concernStrength(observed,reduced):0;
  const phase=finite(m.options?.seed)*.21;
  const drift=reduced?0:.32*Math.sin(phase)+.10*Math.sin(.009*m.tick+phase);
  const strength=call?.strength??0;
  const signal=call && call.kind!=="caution"?strength:0;
  const warn=call?.kind==="caution"?strength:0;
  return {watch,watchKind:call?call.watchKind:watch?"fighter":null,drift,recoil,warn,signal,check,lean:.30*check-.22*recoil,
    breath:reduced?0:Math.sin(.055*m.tick+phase),scan:0,
    call:call?.kind??(concern?"check":"watch"),label:call?.label??(concern?"Checking wrestler":"Watching the exchange"),
    gesture:strength,event:call?{t:call.t,n:call.n,type:call.type}:null,
    reduced:!!reduced};
}
