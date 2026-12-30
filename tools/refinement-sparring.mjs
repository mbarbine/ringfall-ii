// Run both seats through the real rules and CPU sampler. All learning state
// is external to the match, including reaction-delay history and diagnostics.
import {createHash} from 'node:crypto';
import {createMatch,currentRules,HZ,step} from '../src/simulation.js';
import {fighters,venues} from '../src/league.js';
import {archetypeOf} from '../src/cpu-personalities.js';
import {tierParams,currentDifficultyTableVersion} from '../src/cpu-difficulty-table.js';
import {openTacticalStudy} from '../src/tactical-probe.js';
import {gripPolicy} from '../src/grip-policy.js';
import {createMatchTelemetry,observeMatch,finishMatchRecord} from '../src/match-telemetry.js';
import {FEATURE_SCALE,validObservation} from './refinement-policy.js';

const clamp=x=>Math.min(1,Math.max(0,x));
const quantize=x=>Math.round(FEATURE_SCALE*Math.max(-1,Math.min(1,x)))||0;
const round=x=>Math.round(1e6*x)/1e6;
const seats=[0,1];
const family=f=>f.mode==='grip'?2:f.mode==='attack'?
  (f.strikeKey==='P'?0:f.strikeKey==='K'?1:null):null;

export function syntheticCard({ids,seed,venue,difficulty}){
  if(HZ!==60||currentRules!==39||!Array.isArray(ids)||ids.length!==2||
    !ids.every(id=>typeof id==='string'&&Object.hasOwn(fighters,id))||ids[0]===ids[1]||
    !Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||
    typeof venue!=='string'||!Object.hasOwn(venues,venue)||
    !['rookie','normal','hard'].includes(difficulty))throw Error('Invalid learning card');
  return {ids:[...ids],seed,venue,difficulty,rules:39,mode:'singles',format:'standard',
    cpuPolicy:'brain-v1',difficultyTable:currentDifficultyTableVersion,
    spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy};
}

// Snapshot at the same four-tick cadence as the visible intent model. No
// controls, queue contents, seat index, identity or RNG state enter X.
function features(m,f,rival,style){
  const dx=rival.x-f.x,dz=rival.z-f.z,d=Math.hypot(dx,dz)||.001;
  const closing=((f.vx-rival.vx)*dx+(f.vz-rival.vz)*dz)/d;
  const read=f.intentMemory?.find(row=>row.slot===rival.slot&&row.t<=m.tick);
  let last=0,strikes=0,failed=0,grips=0,opposing=0,beat=null;
  for(let i=m.events.length-1;i>=0;i--){
    const e=m.events[i];
    if(e.t>m.tick)continue;
    if(e.t<m.tick-720)break;
    if(e.type==='grip'||e.outcome==='hit'||e.outcome==='block')beat??=e.t;
    const ours=(e.attacker??e.slot)===f.slot;
    if(ours&&e.type==='grip')grips++;
    if(!['punch','kick'].includes(e.type)||!['hit','miss','block'].includes(e.outcome))continue;
    if(!ours){opposing++;continue;}
    if(!strikes)last=e.type==='kick'?1:-1;
    strikes++;
    if(e.outcome!=='hit')failed++;
  }
  return [1,(d-1.25)/1.5,closing/5,f.stamina/50-1,
    (read?.rush??.25)-.25,(read?.retreat??.25)-.25,
    (read?.shell??.25)-.25,(read?.pace??.25)-.25,
    last,failed/(strikes+2),grips/(grips+strikes+1),opposing/6,
    (m.tick-(beat??0))/360,style.family==='kick'?1:style.family==='punch'?-1:0,
    style.patience/3,style.risk*2-1].map(quantize);
}

export function delayedObservations(match){
  const {difficultyTable,difficulty}=match.options;
  // Even the most patient persona (+3) and mood (+2) can use this record.
  const delay=tierParams(difficultyTable,difficulty).reactionDelayTicks+5;
  const styles=match.players.map(f=>archetypeOf(f.id));
  const history=Array.from({length:delay+1},()=>[null,null]);
  let tick=-1,last;
  return {
    delay,
    next(){
      if(match.tick!==tick+1)throw Error('Noncontiguous learning observation');
      tick=match.tick;
      if(tick%4===0){
        last=seats.map(i=>features(match,match.players[i],match.players[1-i],styles[i]));
        if(!last.every(validObservation))throw Error('Invalid visible combat state');
      }
      history[tick%history.length]=last;
      return history[(tick+1)%history.length];
    }
  };
}

function sameCard(m,card){
  return m.version===card.rules && Object.keys(card).every(k=>k==='ids'?
    m.options.ids.length===2&&m.options.ids.every((id,i)=>id===card.ids[i]):
    m.options[k]===card[k])&&m.players.length===2&&m.players.every((f,i)=>f.slot===i&&f.id===card.ids[i]);
}

function validTrace(trace){
  if(!Array.isArray(trace)||trace.length>36000)return false;
  let last=-1;
  for(const entry of trace){
    if(!Array.isArray(entry)||entry.length!==4)return false;
    const [tick,slot,kick,grab]=entry;
    if(!Number.isInteger(tick)||tick<1||tick>36000||!seats.includes(slot)||
       tick*2+slot<=last||!Number.isInteger(kick)||Math.abs(kick)>32||
       !Number.isInteger(grab)||Math.abs(grab)>24)return false;
    last=tick*2+slot;
  }
  return true;
}

// Demonstrations record accepted family starts, not predicted moves. Signals
// merely tilt existing decisions. Outcomes always come from step(match).
export function spar(card,{policies=[null,null],examples=null,decisions=null,replay=null,check=()=>{}}={}){
  const options=syntheticCard(card),m=createMatch(structuredClone(options));
  if(!sameCard(m,options)||m.tick!==0||m.result!==null||!Number.isInteger(m.limit)||
    m.limit<=0||m.limit>36000)throw Error('Unexpected learning authority');
  if(!Array.isArray(policies)||policies.length!==2||
     replay!==null&&(!validTrace(replay)||policies.some(Boolean)))throw Error('Invalid study replay');
  const probe=openTacticalStudy(m),vision=delayedObservations(m),telemetry=createMatchTelemetry();
  const digest=createHash('sha256'),trace=[],seen=[0,0],started=[0,0];
  const previous=[null,null],limit=m.limit;
  let cursor=0,first=null,beat=0,quiet=0,repeat=0,blocks=0;
  try{
    while(!m.result&&m.tick<limit){
      check();
      const t=m.tick+1,serial=m.serial,inputs=vision.next();
      const signals=seats.map(i=>inputs[i]&&m.players[i].mode==='ready'&&policies[i]?
        policies[i].infer(inputs[i]):null);
      while(replay&&replay[cursor]?.[0]===t){
        const [,slot,kick,grab]=replay[cursor++];
        signals[slot]=[kick,grab];
      }
      probe.prepare(signals[0],signals[1]);
      step(m);
      if(m.tick!==t||!sameCard(m,options)||m.limit!==limit||
        !m.players.every(f=>[f.x,f.z,f.hp,f.stamina,f.vx,f.vz].every(Number.isFinite)))
        throw Error('Changed card identity, nonfinite state or stalled learning match');
      const reads=probe.reads();
      for(const i of seats){
        if(!(reads&(1<<i))||!inputs[i])continue;
        seen[i]++;
        if(signals[i]){
          trace.push([t,i,...signals[i]]);
          if(decisions)decisions.push([...inputs[i]]);
        }
        const f=m.players[i],label=family(f);
        if(label===null||f.actionStartedAt!==t)continue;
        started[i]++;
        if(examples)examples.push({x:[...inputs[i]],label});
      }
      if(m.serial===serial)continue;
      observeMatch(telemetry,m);
      let n=serial;
      for(const e of m.events){
        if(e.n<=serial)continue;
        if(e.n!==++n||e.t!==t)throw Error('Noncontiguous learning events');
        digest.update(JSON.stringify(e)+'\n');
        if(e.outcome==='hit'||e.outcome==='block'||e.type==='grip'){
          first??=t;
          quiet=Math.max(quiet,t-beat);beat=t;
        }
        if(e.outcome==='block'&&e.move)blocks++;
        if(e.outcome==='hit'&&e.move){
          const slot=e.attacker??e.slot;
          if(!seats.includes(slot))throw Error('Unknown contact source');
          if(previous[slot]===e.move)repeat++;
          previous[slot]=e.move;
        }
      }
      if(n!==m.serial)throw Error('Lost learning events');
    }
    if(!m.result||m.result.tick!==m.tick||![0,1,null].includes(m.result.winner)||
       !m.result.method||m.phase!=='result')throw Error('Invalid learning terminal state');
    if(replay&&JSON.stringify(trace)!==JSON.stringify(replay))throw Error('Unused replay signals');
    const record=finishMatchRecord(telemetry,m);
    const stats=record.fighters.map(f=>f.stats);
    const hits=stats.map(s=>s.landed);
    const landed=hits[0]+hits[1];
    const attempts=stats.reduce((n,f)=>n+Object.values(f.attempts).reduce((a,b)=>a+b,0),0);
    const distinct=new Set(stats.flatMap(f=>Object.keys(f.hits))).size;
    const opportunities=hits.reduce((n,k)=>n+Math.max(0,k-1),0);
    quiet=Math.max(quiet,m.tick-beat);
    const firstTicks=first??m.tick;
    const issues=[];
    if(quiet>14*HZ)issues.push('lull');
    if(firstTicks>5*HZ)issues.push('slow opening');
    if(Math.min(...hits)<3)issues.push('one-sided');
    if(distinct<7)issues.push('limited moves');
    if(repeat/Math.max(1,opportunities)>.24)issues.push('repeat');
    const metrics={
      novelty:opportunities?1-repeat/opportunities:0,
      repertoire:clamp(distinct/15),
      rhythm:1-clamp((quiet-3*HZ)/(12*HZ)),
      exchange:landed?1-Math.abs(hits[0]-hits[1])/landed:0,
      contact:clamp((landed+blocks)/Math.max(1,attempts))
    };
    const utility=round(.25*metrics.novelty+.25*metrics.repertoire+.2*metrics.rhythm+
      .2*metrics.exchange+.1*metrics.contact-.1*issues.length);
    check();
    return {receipt:{...options,ticks:m.tick,hits,blocks,attempts,repeat,opportunities,
      distinct,quiet,firstTicks,winner:options.ids[m.result.winner]??null,finish:m.result.method,
      issues,utility,observed:seen,started,delayTicks:vision.delay,signalCount:trace.length,
      traceSha256:createHash('sha256').update(JSON.stringify(trace)).digest('hex'),
      eventsSha256:digest.digest('hex'),stateSha256:createHash('sha256').update(JSON.stringify(m)).digest('hex')},
      trace};
  }finally{probe.close();}
}
