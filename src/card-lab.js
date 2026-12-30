// src/card-lab.js
// Run the real match authority with empty seats. Measure successful contacts,
// not button counts, announcements or the size of the move catalogue.
import { roster, unlocked, venues } from "./league.js";
import { createMatch, currentRules, step, HZ } from "./simulation.js";
import { choreography } from "./movebook.js";
import { TurningPoints } from "./turning-point.js";
import { contactZone } from "./impact.js";
import {recordPattern} from "./show.js";
import { trialRounds } from "./trials.js";
import { activateCadenceProbe } from "./tactical-probe.js";
import { createMatchTelemetry, observeMatch, finishMatchRecord,
  createTelemetryAggregate, absorbRecord } from "./match-telemetry.js";

const pool=roster.filter(f=>unlocked(f)).map(f=>f.id);
const sites=Object.keys(venues);
const momentum=new Set(["reversal","escape","dive-hit","break","rope","corner-hit","combo","parry","switch","chain-slam"]);
const round=n=>Math.round(n*100)/100;
const matMoves=new Set(["senton","elbow_drop","leg_drop","head_plunge","mount","hair_drag","pull_out","mat_left","mat_right","mat_body_hook"]);

// A scheduled spectator job may share an isolate with input and frame
// delivery. Keep the whole simulation local and deterministic. Only the
// scheduler yields, never a room tick or a partially applied game event.
export const ticksPerTurn=32;
export function measureBout(options,tuning) {
  return boutRounds(options,false,tuning).next().value;
}

export function* boutRounds(options,scheduled,{experimentalCadence=false,cadenceVariant="cadence"}={}) {
  const m=createMatch(options);
  if(experimentalCadence)activateCadenceProbe(m,cadenceVariant);
  const telemetry=createMatchTelemetry();
  const chances=new TurningPoints();
  const ledger={starts:0,misses:0,grips:0,escapes:0,turns:0,repeatFamily:0,longest:0};
  const previousFamily=[],runs=[0,0],pattern=[];
  let parries=0, counters=0, highKicks=0, matHits=0, firstContact=null;
  const carries={attempts:0,escapes:0,reversals:0,landed:[]};
  const names=new Set(), families=new Set(), turns=new Set(), opening=[];
  const hits=[0,0], prior=[], moves=[], exchanges=[];
  let repeats=0, gap=0, last=0, blocks=0, changes=0, owner, moment=0, peak=0;
  // A standing ten-count can legitimately finish after the regulation clock.
  const cap=m.limit+(m.options.format==="brawl"?3600:0);
  // The scheduled workload must fail rather than spin on stalled authority.
  if(!Number.isSafeInteger(m.limit)||m.limit<=0||!Number.isSafeInteger(cap)||m.tick!==0||m.result!=null)
    throw Error("Invalid Fight Lab initial timing");
  while (!m.result && m.tick<cap) {
    if(scheduled && m.tick%ticksPerTurn===0)yield m.tick;
    const before=m.serial, beforeTick=m.tick;
    step(m);
    if(m.tick!==beforeTick+1)throw Error("Fight Lab authority tick did not advance exactly once");
    observeMatch(telemetry,m);
    chances.observe(m);
    if(before===m.serial) continue;
    for(const e of m.events) {
      if(e.n<=before) continue;
      const clean=e.outcome==="hit" && e.move;
      const beat=momentum.has(e.type);
      if(e.type==="grip")ledger.grips++;
      if(e.type==="escape")ledger.escapes++;
      if(e.type==="miss" || e.outcome==="evade")ledger.misses++;
      if(e.type==="switch" || e.type==="reversal")ledger.turns++;
      if(e.outcome || e.type==="grip")ledger.starts++;
      recordPattern(pattern,e);
      if(firstContact==null && (clean || e.outcome==="block" || e.type==="grip" || e.type==="parry"))
        firstContact=e.t;
      if(e.type==="hoist")carries.attempts++;
      if(e.carry && e.type==="escape")carries.escapes++;
      if(e.carry && e.type==="reversal")carries.reversals++;
      if(e.carry && clean)carries.landed.push(e.move);
      if(e.outcome==="block") blocks++;
      if(e.type==="parry")parries++;
      if(e.counter && clean)counters++;
      if(clean || beat || e.type==="grip" || e.outcome==="block") {
        gap=Math.max(gap,e.t-last);
        last=e.t;
      }
      if(beat) turns.add(e.type);
      if(!clean && !beat) continue;
      if(clean) {
        if(matMoves.has(e.move))matHits++;
        if(e.type==="kick" && contactZone(e.move)==="head")highKicks++;
        if(opening.length<4) opening.push(e.move);
        const slot=e.attacker;
        if(prior[slot]===e.move) repeats++;
        if(owner!=null && owner!==slot) changes++;
        owner=slot;
        prior[slot]=e.move;
        hits[slot]++;
        moves.push(e.move);
        names.add(e.move);
        const family=["throw","signature"].includes(e.type)?"lift-"+choreography(e.move):e.type+"-"+contactZone(e.move);
        families.add(family);
        if(previousFamily[slot]===family){ledger.repeatFamily++;runs[slot]++;}
        else runs[slot]=1;
        previousFamily[slot]=family;
        ledger.longest=Math.max(ledger.longest,runs[slot]);
      }
      exchanges.push({t:e.t,key:clean?e.move:e.type});
      while(exchanges[0].t<e.t-360)exchanges.shift();
      const intensity=new Set(exchanges.map(x=>x.key)).size+(beat?1:0);
      if(intensity>peak) { peak=intensity; moment=Math.max(0,exchanges[0].t-60); }
    }
  }
  if(!m.result || !m.players.every(p=>[p.x,p.z,p.hp,p.stamina].every(Number.isFinite)))
    throw Error("Invalid match "+JSON.stringify(options));
  const {ids,venue,seed,rules,difficulty}=m.options;
  const quiet=round(Math.max(gap,m.tick-last)/HZ);
  const seconds=round(m.tick/HZ), distinct=names.size;
  const share=round(repeats/Math.max(1,moves.length-2));
  const mistakes=[];
  const firstSeconds=round((firstContact??m.tick)/HZ);
  if(firstSeconds>5) mistakes.push("slow opening");
  if(quiet>14) mistakes.push("lull");
  if(distinct<7) mistakes.push("limited moves");
  if(share>.24) mistakes.push("repeat");
  if(seconds<30 || seconds>300) mistakes.push("duration");
  if(Math.min(...hits)<3) mistakes.push("one-sided");
  return {ids,venue,seed,rules,difficulty,seconds,firstSeconds,carries,ledger,pattern:pattern.join("-"),distinct,families:families.size,
    highKicks,throwKinds:[...families].filter(k=>k.startsWith("lift-")).length,
    repeats,share,changes,hits,blocks,parries,counters,point:chances.select(m),quiet,opening,turns:[...turns],moment,
    ticks:m.tick,format:m.options.format,strategy:experimentalCadence?cadenceVariant:m.options.strategy??"classic",matHits,
    lastMove:moves.at(-1)??null,winner:ids[m.result.winner]??null,
    finish:m.result.method,issues:mistakes,telemetry:finishMatchRecord(telemetry,m)};
}

export function chooseCard(bouts,history=[]) {
  // Cool down recently featured wrestlers and finishes, never increase
  // damage or rewrite live inputs to force a more exciting result.
  const eligible=bouts.filter(b=>!b.issues.length);
  const chances=eligible.filter(b=>b.point);
  const score=b=>Math.min(3,new Set(b.carries?.landed).size)+(b.carries?.reversals?1:0)+b.families*2+b.turns.length*2+Math.min(12,b.changes)+Math.min(18,b.distinct)
    -b.share*25-b.quiet*.35-history.slice(0,4).reduce((penalty,h,i)=>{
      const a=h.pick;
      if(!a)return penalty;
      return penalty+(4-i)*(b.ids.filter(id=>a.ids.includes(id)).length*3+
        (b.venue===a.venue?2:0)+(b.finish===a.finish?1:0)+(b.opening[0]===a.opening[0]?2:0));
    },0);
  return (chances.length?chances:eligible).sort((a,b)=>score(b)-score(a)||a.seed-b.seed)[0]??null;
}

export const rotation=6*60*60*1000;
export function runCard(stamp,history=[]) {
  return cardRounds(stamp,history,false).next().value;
}

export function* cardRounds(stamp,history,scheduled) {
  const cycle=Math.floor(stamp/rotation),bouts=[];
  const run=options=>boutRounds(options,scheduled);
  for(let i=0;i<8;i++){
    const first=(cycle*7+i)%pool.length;
    const second=(first+1+((cycle+3*i)%(pool.length-1)))%pool.length;
    const bout=yield* run({ids:[pool[first],pool[second]],venue:sites[(cycle+i)%sites.length],
      seed:Math.imul(cycle*8+i+1,0x9e3779b1)>>>0,rules:currentRules,difficulty:"hard"});
    bouts.push(bout);
  }
  const count=bouts.length;
  const mean=k=>round(bouts.reduce((sum,b)=>sum+b[k],0)/count);
  const telemetry=createTelemetryAggregate();
  for(const b of bouts)absorbRecord(telemetry,b.telemetry);
  const experiment=yield* trialRounds(cycle,bouts,history,run);
  return {trial:experiment,at:cycle*rotation,rules:currentRules,count,telemetry,distinct:mean("distinct"),
    share:mean("share"),quiet:mean("quiet"),families:mean("families"),changes:mean("changes"),
    withHighKick:bouts.filter(b=>b.highKicks>0).length,throwKinds:mean("throwKinds"),
    firstSeconds:mean("firstSeconds"),
    openings:new Set(bouts.map(b=>b.opening.join("/"))).size,
    carryKinds:new Set(bouts.flatMap(b=>b.carries.landed)).size,
    carryReversals:bouts.reduce((n,b)=>n+b.carries.reversals,0),matHits:bouts.reduce((n,b)=>n+b.matHits,0),
    parries:mean("parries"),counters:mean("counters"),pick:chooseCard(bouts,history),
    flagged:bouts.filter(b=>b.issues.length)};
}
