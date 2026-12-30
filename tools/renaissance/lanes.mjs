// Reproducible, public development controls only. No study registry,
// private input, arranged opening or blind evaluation partition.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createMatch,step,HZ} from '../../src/simulation.js';
import {equipment,lanePolicy,usesLanes} from '../../src/environment.js';
import {syntheticCard} from '../refinement-sparring.mjs';
import {crossesRail,reference} from './lull.mjs';

const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const venues=['yard','backstage','underground'];
const levels=['rookie','normal','hard'];
const pairs=[['chad','dale'],['atlas','chelsea'],['beer_bandit_bill','holly_claw'],
  ['wrecking_ball','vex'],['dale_young','thomas'],['justin','britt'],
  ['sonny','brick'],['nova','mondo'],['sonny_young','josh'],
  ['chad_young','steve'],['john','gil'],['beer_bandit_ted','holly_claw']];

export function laneCards(){
  const cards=[syntheticCard(reference)];
  for(const [i,ids] of pairs.entries())for(const [v,venue] of venues.entries()){
    const seed=(0x46525746+Math.imul(3*i+v+1,0x9e3779b9))>>>0;
    cards.push(syntheticCard({ids,venue,difficulty:levels[(i+v)%3],seed}));
  }
  return cards.flatMap(card=>[card,{...card,ids:card.ids.toReversed()}]);
}

// Use the original observer's segment test, independent of the new policy.
// Lift landings and gear impacts are retained separately since striking a
// solid or releasing over it is different from starting a hold through it.
function solidAt(m){
  for(const o of m.objects){
    const info=equipment[o.kind];
    if(!info||info.portable||o.outside||o.flight||o.brokenAt!=null||o.owner!=null)continue;
    if(crossesRail(m.players,{x:o.x,z:o.z,rx:info.rx,rz:info.rz}))return o.kind;
  }
  return null;
}
export function inspectLane(card,enabled){
  const m=createMatch({...structuredClone(card),...(enabled?{lanePolicy}:{})});
  if(usesLanes(m)!==enabled||m.version!==39||HZ!==60)throw Error('Lane scope mismatch');
  const hash=createHash('sha256');
  let quiet=0,last=0,contacts=0,misses=0,covers=0,crossingCovers=0,coverTicks=0,split=0,longestSplit=0;
  let crossingGrips=0,otherCrossings=0,secondSurfaces=0,grips=0,insideCover=false;
  const witnesses=[];
  function witness(kind,solid,e){
    if(witnesses.length<16)witnesses.push({tick:m.tick,kind,solid,move:e?.move??null,event:e?.type??null});
  }
  while(!m.result){
    const t=m.tick,n=m.serial;
    step(m);
    if(m.tick!==t+1||m.tick>m.limit||m.players.some(f=>![f.hp,f.x,f.z,f.vx,f.vz].every(Number.isFinite)))
      throw Error('Non-advancing or invalid authority');
    const solid=solidAt(m);
    if(!m.pin)insideCover=false;
    else if(solid){
      coverTicks++;
      if(!insideCover){witness('cover',solid);crossingCovers++;insideCover=true;}
    }
    const separated=solid&&!m.pin&&!m.lock&&m.players.every(p=>['attack','ready','dodge'].includes(p.mode));
    split=separated?split+1:0;
    longestSplit=Math.max(split,longestSplit);
    let next=n;
    for(const e of m.events){
      if(e.n<=n)continue;
      if(e.n!==++next||e.t!==m.tick)throw Error('Event stream drift');
      hash.update(JSON.stringify(e)+'\n');
      if(e.secondaryProp){
        if(!m.objects.some(o=>o.kind===e.secondaryProp&&o.brokenAt===m.tick))
          throw Error('Secondary surface without a matching response');
        secondSurfaces++;
        witness('secondary',e.secondaryProp,e);
      }
      if(e.type==='miss')misses++;
      if(e.type==='press')covers++;
      if(e.type==='grip'||e.outcome==='hit'||e.outcome==='block'){
        quiet=Math.max(quiet,m.tick-last);last=m.tick;contacts++;
        if(e.type==='grip')grips++;
        if(solid){
          if(e.type==='grip')crossingGrips++;else otherCrossings++;
          witness(e.type==='grip'?'grip':'impact',solid,e);
        }
      }
    }
    if(next!==m.serial)throw Error('Dropped event');
  }
  return {ticks:m.tick,quiet:Math.max(quiet,m.tick-last),longestSplit,contacts,misses,covers,
    crossingCovers,coverTicks,grips,crossingGrips,otherCrossings,secondSurfaces,witnesses,
    result:m.result.method,stateSha256:digest(m),eventsSha256:hash.digest('hex')};
}
export function compareLane(card){
  const baseline=inspectLane(card,false),candidate=inspectLane(card,true);
  for(const [enabled,expected] of [[false,baseline],[true,candidate]])
    if(digest(inspectLane(card,enabled))!==digest(expected))throw Error('Lane replay divergence');
  return {card,baseline,candidate,replayed:true};
}
export function summarizeLanes(results){
  const summary={};
  for(const side of ['baseline','candidate']){
    const rows=results.map(r=>r[side]);
    const quantile=(key,p)=>rows.map(r=>r[key]).sort((a,b)=>a-b)[Math.ceil(p*rows.length)-1];
    const sums=['ticks','contacts','misses','covers','crossingCovers','coverTicks','grips','crossingGrips','otherCrossings','secondSurfaces'];
    summary[side]={...Object.fromEntries(sums.map(k=>[k,rows.reduce((a,r)=>a+r[k],0)])),
      quietMedian:quantile('quiet',.5),quietP95:quantile('quiet',.95),quietMax:quantile('quiet',1),
      longestSplit:quantile('longestSplit',1)};
  }
  return {cards:results.length,replayed:results.every(r=>r.replayed),
    longer:results.filter(({baseline:a,candidate:b})=>b.quiet>a.quiet).length,
    shorter:results.filter(({baseline:a,candidate:b})=>b.quiet<a.quiet).length,
    changed:results.filter(({baseline:a,candidate:b})=>b.eventsSha256!==a.eventsSha256).length,...summary};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==2)throw Error('The diagnostic accepts no external recordings or flags');
  const rows=[];
  for(const card of laneCards()){
    const row=compareLane(card);
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  console.log(JSON.stringify({policy:lanePolicy,scope:'local development only',summary:summarizeLanes(rows)}));
}
