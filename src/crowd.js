import {flightHeat} from "./flight-response.js";
import {diveProfile} from "./aerial-response.js";
import {cueArrival,cueOutcome} from "./phase-maturity.js";
import {crowdMood,crowdSupports} from "./crowd-personality.js";
// Both clients read the same recent event stream, including when a replay winds back.
// Only authored event IDs may contribute weight; inherited object keys are not cues.
const weights = {
  __proto__: null,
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
  parry: 9,
  miss: 2,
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
  if (!Number.isFinite(tick)) return 0;
  let heat = 0,
    lastSlot = -1,
    lastKind = "",
    repeat = 0;
  for (const event of events) {
    const eventTick = event?.t;
    if (!Number.isFinite(eventTick)) continue;
    const age = tick - eventTick;
    // Expired and future events cannot contribute heat or repeat state.
    if (age < 0 || age > 600) continue;
    const outcome=observedOutcome(event),
      weight = ((weights[event.type]??0)+flightHeat(event)+(diveProfile(event)?.heat??0)+(event.riposte?11:event.pressure===3?17:0)+(event.mat && event.outcome==="hit" && event.type==="punch"?4:0))*(outcome==="miss"?.24:outcome==="block"?.55:1);
    if (!weight) continue;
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
const extraCues={__proto__:null,surface:17,clash:9,release:12,slip:6};
const gearKinds=new Set(["gear-hit","gear-break","gear-clang","gear-stop","scenery-hit","break","pad-crash"]);
const rallyKinds=new Set(["reversal","escape","rope-save","pin-save","fan-out"]);
const setupKinds=new Set(["lift","hoist","grip","cover","charge","team-lift"]);
export const crowdCueLimit=24;
export const crowdHistoryLimit=128;
const storyCache=new WeakMap(),arrivalCache=new WeakMap();
const observedOutcome=event=>cueOutcome(event)??cueOutcome(event.contact??{});
const defensiveEvent=event=>event.type==="block" || event.type==="parry";
const actingSlot=event=>event.attacker??(defensiveEvent(event)?event.target:event.slot);
const receivingSlot=event=>event.defender??(defensiveEvent(event)?event.slot:event.target);

// Native receipts are tick ordered. Locate the displayed prefix before
// applying the fixed history budget, so a rewind keeps its own recent cues.
// Live frames take the constant-time path; cold seeks use logarithmic reads.
export function observedEventEnd(events,tick) {
  let low=0,high=events.length;
  if(!high || events[high-1].t<=tick)return high;
  while(low<high) {
    const mid=low+Math.floor((high-low)/2);
    if(events[mid].t<=tick)low=mid+1;
    else high=mid;
  }
  return low;
}

// Short, observed history gives an exchange its meaning. Repeating a move
// loses novelty; a wrestler answering sustained pressure earns a comeback
// response. Neither rule predicts contact or alters a match statistic.
function exchangeStory(m,out,end) {
  let scratch=storyCache.get(out);
  if(!scratch){scratch={entries:[],counts:new Map(),balance:[]};storyCache.set(out,scratch);}
  const {entries,counts,balance}=scratch,events=m.events??[];
  counts.clear();balance.length=m.players.length;balance.fill(0);
  const first=Math.max(0,end-crowdHistoryLimit);
  let previous=m.tick-600;
  for(let i=first;i<end;i++) {
    const event=events[i],age=m.tick-event.t,entry=entries[i-first]??(entries[i-first]={});
    entry.novelty=1;entry.comeback=0;
    if(age<0 || age>600)continue;
    const slot=actingSlot(event),target=receivingSlot(event);
    const outcome=observedOutcome(event),weight=weights[event.type]??extraCues[event.type]??0;
    if(!weight || !m.players[slot])continue;
    const decay=Math.exp(-Math.max(0,event.t-previous)/360);
    for(let j=0;j<balance.length;j++)balance[j]*=decay;
    previous=event.t;
    const key=slot+":"+(event.move??event.type)+":"+(outcome??"contact");
    const repeats=counts.get(key)??0;
    counts.set(key,repeats+1);
    if(!["count","near-fall","rope-save","escape"].includes(event.type))
      entry.novelty=Math.max(.36,1/(1+.24*repeats));
    const resolved=!outcome && (event.outcome==="hit" || recoilKinds.has(event.type) || rallyKinds.has(event.type));
    if(resolved) {
      entry.comeback=clamp((-balance[slot]-9)/36);
      const gain=Math.min(20,weight)*(event.outcome==="hit"?1:.6);
      balance[slot]+=gain;
      if(m.players[target] && target!==slot)balance[target]-=gain;
    }
  }
  scratch.first=first;
  return scratch;
}

// Sustained, visible tension fills the space between resolved events. Never
// manufacture an impact/count or use health, pending input or outcome RNG.
export function visibleTension(m) {
  if((m.phase && m.phase!=="live") || m.intermission || m.result?.tick<=m.tick)return null;
  const players=m.players,tag=m.options?.mode==="tag";
  const visible=f=>f && !f.eliminated && Number.isFinite(f.x) && Number.isFinite(f.z);
  const rivals=(a,b)=>visible(a) && visible(b) && a!==b && a.outside===b.outside &&
    (!tag || a.slot%2!==b.slot%2);
  // A real cover, submission or referee count owns the quiet dramatic beat.
  const hold=m.pin??m.lock??m.standCount;
  if(hold) {
    const a=players[hold.attacker??hold.owner],b=players[hold.defender];
    if(rivals(a,b)) {
      const age=Number.isFinite(hold.age)?Math.max(0,hold.age):0;
      return {kind:m.pin?"cover":m.lock?"hold":"standing-count",danger:b.slot,
        power:.45+.4*clamp(age/180),x:b.x,z:b.z};
    }
  }
  let best=null;
  // At most six pairs on a four-wrestler card. Choose one visible situation.
  for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++) {
    const a=players[i],b=players[j];
    if(!rivals(a,b))continue;
    const d=Math.hypot(a.x-b.x,a.z-b.z);
    const down=a.mode==="down"&&b.mode==="ready"?a:b.mode==="down"&&a.mode==="ready"?b:null;
    let kind,power,danger=null,x=(a.x+b.x)/2,z=(a.z+b.z)/2;
    if(down && d<2.7) {
      kind="recovery";power=.32+.3*clamp(1-d/2.7);danger=down.slot;x=down.x;z=down.z;
    }else if(a.mode==="ready" && b.mode==="ready" && d<2.2) {
      kind="standoff";power=.1+.27*clamp(1-d/2.2)+((a.guard||b.guard)?.12:0);
    }else continue;
    if(!best || power>best.power)best={kind,power,danger,x,z};
  }
  return best;
}

// Inspect a fixed recent window once per frame. No input, hidden result or
// random draw enters presentation; replay seeks rebuild the same response.
export function crowdAttention(m,out={}) {
  const players=m.players,events=m.events??[],cues=out.cues??(out.cues=[]);
  const modern=m.version>=39,end=modern?observedEventEnd(events,m.tick):events.length;
  const story=modern?exchangeStory(m,out,end):null;
  const winner=m.result?.winner!=null && m.result.tick<=m.tick?m.result.winner:null;
  out.tick=m.tick;out.rules=m.version;out.anticipation=0;out.winner=winner;
  out.tag=m.options?.mode==="tag";
  out.winnerTeam=out.tag && winner!=null?([0,1].includes(m.result.team)?m.result.team:winner%2):null;
  out.celebrate=winner!=null?.85*(1-Math.exp(-Math.max(0,m.tick-m.result.tick)/18))*Math.exp(-Math.max(0,m.tick-m.result.tick-210)/300):0;
  out.seed=m.options?.seed??0;out.inspected=0;
  let focus=players[winner]??players[m.pin?.defender];
  let score=focus?2:0,count=0;
  for(const f of players) {
    if(f.eliminated)continue;
    const setup=f.mode==="perched" ? .66 : f.mode==="carrier" ? .55 :
      f.flight || f.mode==="dive" || f.mode==="rush" ? .8 : f.mode==="grip" ? .28 : 0;
    if(setup>out.anticipation)out.anticipation=setup;
    if(setup>score){focus=f;score=setup;}
  }
  if(m.pin) {
    // Match visibleTension: missing or nonfinite age is the initial cover.
    const age=Number.isFinite(m.pin.age)?m.pin.age:0;
    out.anticipation=Math.max(out.anticipation,.45+.4*clamp(age/180));
  }
  if(modern) {
    const tension=out.tension=visibleTension(m);
    if(tension) {
      out.anticipation=Math.max(out.anticipation,tension.power);
      if(tension.power>score){focus=tension;score=tension.power;}
    }
  }else if(Object.hasOwn(out,"tension"))delete out.tension;
  for(let i=end-1;i>=Math.max(0,end-(modern?crowdHistoryLimit:64)) && count<crowdCueLimit;i--) {
    const event=events[i],age=m.tick-event.t,weight=weights[event.type]??extraCues[event.type]??0;
    const accent=m.version>=39?flightHeat(event):0;
    if(age<0 || age>240 || !weight)continue;
    out.inspected++;
    const slot=actingSlot(event),target=receivingSlot(event);
    const who=players[target]??players[slot];
    if(!who)continue;
    const outcome=modern?observedOutcome(event):null;
    const kind=outcome??(event.outcome==="miss" || event.type==="dive-miss"?"miss":
      event.type==="near-fall"?"nearfall":event.type==="count"?"count":
      gearKinds.has(event.type)?"gear":recoilKinds.has(event.type)?"impact":
      rallyKinds.has(event.type)?"rally":event.type==="takeoff"?"flight":setupKinds.has(event.type)?"setup":"strike");
    const cue=cues[count]??(cues[count]={});
    const x=event.x??event.deck?.[0]??event.edge?.[0];
    const z=event.z??event.deck?.[1]??event.edge?.[1];
    const memory=story?.entries[i-story.first],novelty=memory?.novelty??1,comeback=memory?.comeback??0;
    Object.assign(cue,{t:event.t,n:event.n??i,kind,type:event.type,slot,target,
      supportSlot:kind==="block"?target:slot,opposedSlot:kind==="block"?slot:target,novelty,comeback,
      power:clamp((.18+(weight+accent)/38)*(modern?(kind==="miss"?.42:kind==="block"?.65:1):1)*(.56+.44*novelty)+.21*comeback),
      x:Number.isFinite(x)?x:who.x,z:Number.isFinite(z)?z:who.z});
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

// Only finite numeric cue fields can enter the perceived arrival clock.
const validFanCue=cue=>cue && Number.isFinite(cue.t) && Number.isFinite(cue.x) &&
  Number.isFinite(cue.z) && Number.isFinite(cue.power);

// Individual sight-line delay and a short refractory period prevent every
// punch from synchronizing the entire audience. A larger event can interrupt.
export function fanResponse(frame,seat,phase,out={}) {
  out.kind="watch";out.strength=0;out.near=0;out.event=null;out.cue=null;
  out.mood="watch";out.support=false;out.favorite=seat.fan?.favorite??null;out.engagement=1;
  out.celebrate=0;out.comeback=0;out.rhythm=0;
  const habit=(Math.sin(phase*2.71)+1)*.5;
  const cooldown=25+17*habit;
  let lastAt=-Infinity,lastPower=0;
  // A distant early event can arrive after a closer later event. Resolve
  // refractory periods in perceived order, not raw match-event order.
  const modern=frame.rules>=39,length=Math.min(crowdCueLimit,frame.cues.length);
  let ordered,arrived=length;
  if(modern) {
    ordered=arrivalCache.get(out);
    if(!ordered){ordered={index:new Uint8Array(crowdCueLimit),time:new Float64Array(crowdCueLimit)};arrivalCache.set(out,ordered);}
    // Each arrival is evaluated once. Reuse this insertion-sort workspace
    // instead of allocating and sorting a cue array for every spectator.
    arrived=0;
    for(let i=0;i<length;i++) {
      const cue=frame.cues[i];
      if(!validFanCue(cue))continue;
      const arrival=cueArrival(cue,seat,habit);
      // A cue not yet heard cannot affect this seat’s refractory period.
      if(!Number.isFinite(arrival)||frame.tick<arrival)continue;
      let j=arrived++;
      while(j>0 && (ordered.time[j-1]>arrival || ordered.time[j-1]===arrival && frame.cues[ordered.index[j-1]].n>frame.cues[i].n)) {
        ordered.index[j]=ordered.index[j-1];ordered.time[j]=ordered.time[j-1];j--;
      }
      ordered.index[j]=i;ordered.time[j]=arrival;
    }
  }
  for(let i=0;i<arrived;i++) {
    const event=frame.cues[ordered?ordered.index[i]:length-1-i];
    if(!modern && !validFanCue(event))continue;
    const arrival=ordered?ordered.time[i]:cueArrival(event,seat,habit);
    if(!modern && (!Number.isFinite(arrival)||frame.tick<arrival))continue;
    if(arrival-lastAt<cooldown && event.power<=lastPower*1.35)continue;
    lastAt=arrival;lastPower=event.power;
    const age=(frame.tick-arrival)/60;
    const envelope=Math.min(1,age*8)*Math.exp(-Math.max(0,age-.3)*2.3);
    const taste=seat.fan?.taste;
    const interest=taste===0 && ["flight","impact"].includes(event.kind) || taste===1 && ["block","rally"].includes(event.kind) ||
      taste===2 && ["count","nearfall"].includes(event.kind) || taste===3 && event.kind==="gear";
    const response=event.power*envelope*(.72+.28*habit)*(modern && interest?1.13:1);
    if(response<=out.strength)continue;
    out.kind=event.kind;out.strength=response;out.event=event.n;out.cue=event;
    out.near=clamp(1-Math.hypot(seat.x-event.x,seat.z-event.z)/6.5);
  }
  out.anticipation=Math.max(frame.anticipation*(.55+.45*habit),out.kind==="setup"?out.strength*.7:0);
  if(modern) {
    const cue=out.cue,fan=seat.fan;
    out.mood=crowdMood(cue,fan,frame.tag);
    out.support=!!cue && crowdSupports(fan?.favorite,cue.supportSlot,frame.tag);
    out.engagement=.55+.45*(cue?.novelty??1);
    out.comeback=cue?.comeback??0;
    out.rhythm=.5+.5*Math.sin((frame.tick-(cue?.t??0))*(fan?.sectionTempo??.15)+(fan?.section??0)*.43+phase*.09);
    if(frame.winner!=null && frame.celebrate>0) {
      const winning=frame.tag?Number.isInteger(fan?.favorite)&&fan.favorite%2===frame.winnerTeam:
        crowdSupports(fan?.favorite,frame.winner);
      out.support=winning;
      out.celebrate=frame.celebrate*(winning?1:.19);
      out.mood=winning?"celebrate":"respect";
      out.strength=Math.max(out.strength,out.celebrate);
    } else if(!cue && frame.tension) {
      // A supporter worries for the endangered wrestler; other sections
      // lean in. This is a pose, not an event receipt or an earned cheer.
      const tension=frame.tension;
      const near=clamp(1-Math.hypot(seat.x-tension.x,seat.z-tension.z)/22);
      const loyalty=clamp(fan?.loyalty??.75);
      const worried=crowdSupports(fan?.favorite,tension.danger,frame.tag);
      out.near=near;
      out.mood=worried?"worry":"anticipate";
      out.strength=tension.power*(.4+.6*near)*(.65+.35*habit)*(worried?(.65+.35*loyalty):.55);
    } else if(!cue && out.anticipation>.15)out.mood="anticipate";
  }
  return out;
}
