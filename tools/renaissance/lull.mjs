// Fixed, public synthetic development fixture. No registry or learned model.
// The original CPU control runs first. Only detached copies receive inputs.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createMatch,step,cleanInput,HZ} from '../../src/simulation.js';
import {fighters} from '../../src/league.js';
import {equipment} from '../../src/environment.js';
import {spar,syntheticCard} from '../refinement-sparring.mjs';

export const reference=Object.freeze({
  revision:'71b03cc014cb814a008d141cc21005298d4c3676',slot:'2026-12-30T00:00:00Z',
  partition:'league-development-validation',fixture:10,seat:1,
  ids:Object.freeze(['beer_bandit_ted','gil']),seed:1666373210,venue:'backstage',difficulty:'normal'
});
const seats=[0,1],history=120,maxInputs=90,horizon=480;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const round=x=>Math.round(1e6*x)/1e6;
const beat=e=>e.type==='grip'||e.outcome==='hit'||e.outcome==='block';
const count=(rows,predicate)=>rows.filter(predicate).length;
const histogram=values=>Object.fromEntries([...new Set(values)].sort().map(v=>[v,count(values,x=>x===v)]));
const point=p=>({x:round(p.x),z:round(p.z),mode:p.mode});
const actor=e=>e.attacker??e.slot;
const event=e=>({tick:e.t,kind:e.type,outcome:e.outcome??null,move:e.move??null,seat:actor(e)});
const range=([a,b])=>Math.hypot(a.x-b.x,a.z-b.z);
const radius=f=>Math.min(.4,Math.max(.32,fighters[f.id].physics.shoulderWidthM/2+.055));
const available=f=>f.mode==='ready'&&!f.wire&&!f.buffer&&!f.pendingPresses?.length&&!f.commit&&
  !f.combo?.code?.length&&!f.runTicks&&!f.rebound&&!f.launch&&!f.reserveGoal&&!f.guard;

function barricade(m){
  const rail=m.objects.find(o=>o.kind==='rail');
  if(!rail||rail.owner!=null||rail.brokenAt!=null||rail.flight||
    m.players.some(p=>p.outside!==rail.outside))return null;
  return {...rail,rx:equipment.rail.rx,rz:equipment.rail.rz};
}

// A line between horizontal authority roots, not a rendered limb or a hit
// test. Use equipment extents, matching the standing clearance projection.
export function crossesRail([a,b],rail,margin=0){
  if(!rail)return false;
  let lo=0,hi=1;
  for(const [key,half] of [['x',rail.rx+margin],['z',rail.rz+margin]]){
    const d=b[key]-a[key],origin=a[key]-rail[key];
    if(Math.abs(d)<1e-9){
      if(Math.abs(origin)>half)return false;
      continue;
    }
    const left=(-half-origin)/d,right=(half-origin)/d;
    lo=Math.max(lo,Math.min(left,right));hi=Math.min(hi,Math.max(left,right));
    if(lo>hi)return false;
  }
  return true;
}

// Observe the two normalized, scheduled commands as the local pair map
// returns, before later resolution consumes them. Never re-call bot() to
// inspect its proposal, since that would consume draws and mutate intent.
// No prototype, authority module or unrelated match is touched. Reject any
// drift from the independently executed, uninstrumented control.
function watchCommands(players){
  let next=null;
  Object.defineProperty(players,'map',{configurable:true,value(...args){
    const out=Array.prototype.map.apply(this,args);
    if(out.length===2&&out.every(v=>v?.cpu===true&&Object.hasOwn(v,'act'))){
      if(next)throw Error('Ambiguous scheduled command observation');
      next=out.map(v=>({...v}));
    }
    return out;
  }});
  return {
    consume(){
      if(!next)throw Error('Missing scheduled command observation');
      const commands=next;
      next=null;
      return commands;
    },
    close(){delete players.map;}
  };
}

function advance(m,commands){
  const tick=m.tick,serial=m.serial;
  step(m,commands);
  if(m.tick!==tick+1||m.tick>m.limit||m.players.some(p=>![p.x,p.z,p.vx,p.vz,p.hp].every(Number.isFinite)))
    throw Error('Unexpected lull authority state');
  const events=m.events.filter(e=>e.n>serial);
  if(events.length!==m.serial-serial||events.some((e,i)=>e.n!==serial+i+1||e.t!==m.tick))
    throw Error('Incomplete lull event stream');
  return events;
}

function observe(card,control){
  const m=createMatch(structuredClone(card)),watch=watchCommands(m.players);
  const frames=[],events=[],digest=createHash('sha256');
  let separated=0,snapshot,checkpoint;
  try{
    while(!m.result){
      const rows=advance(m),commands=watch.consume(),rail=barricade(m);
      for(const e of rows){
        events.push({...event(e),contact:beat(e)});
        digest.update(JSON.stringify(e)+'\n');
      }
      const cross=crossesRail(m.players,rail);
      const split=cross&&m.players.every(p=>Math.abs(p.z-rail.z)>=rail.rz)&&
        (m.players[0].z-rail.z)*(m.players[1].z-rail.z)<0;
      separated=split&&!m.pin&&m.players.every(p=>['attack','dodge','ready'].includes(p.mode))?
        separated+1:0;
      if(!snapshot&&separated>=history&&!m.intermission&&!m.lock&&!m.standCount&&m.players.every(available)){
        snapshot=structuredClone(m);
        if(Object.hasOwn(snapshot.players,'map'))throw Error('Observation leaked into fork');
      }
      if(snapshot&&m.tick===snapshot.tick+horizon)checkpoint=hash(m);
      const players=m.players.map(p=>({mode:p.mode,action:p.action,age:p.age,hp:p.hp,x:p.x,z:p.z,
        vz:p.vz,vx:p.vx,atFace:!!rail&&Math.abs(p.x-rail.x)<=rail.rx&&
          Math.abs(Math.abs(p.z-rail.z)-rail.rz-radius(p))<1e-6,
        inside:!!rail&&Math.abs(p.x-rail.x)<rail.rx&&Math.abs(p.z-rail.z)<rail.rz}));
      frames.push({tick:m.tick,commands,players,cross,split,range:range(players),pin:m.pin?.age??null,
        entry:m.pin?.entry===0?m.pin.path?.duration:null});
    }
  }finally{watch.close();}
  if(control.ticks!==m.tick||control.eventsSha256!==digest.digest('hex')||control.stateSha256!==hash(m))
    throw Error('Scheduled command observation changed the ordinary CPU control');
  if(!snapshot||!checkpoint)throw Error('Sustained split and complete observation window required');
  return {snapshot,checkpoint,events,frames};
}

function longestGap(events,ticks){
  let previous={tick:0,kind:'bell'},gap={ticks:0};
  for(const e of [...events.filter(e=>e.contact),{tick:ticks,kind:'end'}]){
    if(e.tick-previous.tick>gap.ticks)gap={from:previous,to:e,ticks:e.tick-previous.tick};
    previous=e;
  }
  return gap;
}

function roleEvidence(active,frames,misses,slot,rail){
  const commands=active.map(row=>row.commands[slot]);
  const at=frame=>frame.players[slot];
  let travelled=0;
  for(const row of active){
    const previous=at(frames[row.tick-2]),current=at(row);
    travelled+=Math.hypot(current.x-previous.x,current.z-previous.z);
  }
  return {slot,id:reference.ids[slot],scheduled:commands.length,
    movingCommands:count(commands,c=>Math.hypot(c.x,c.z)>0),
    guardCommands:count(commands,c=>c.guard),acts:histogram(commands.map(c=>c.act).filter(Boolean)),
    modes:histogram(active.map(row=>at(row).mode)),
    atRailFace:count(active,row=>at(row).atFace),
    inwardAtFaceWithZeroVz:count(active,row=>{
      const f=at(row);
      return f.mode==='ready'&&f.atFace&&Math.abs(f.vz)<1e-6&&row.commands[slot].z*(rail.z-f.z)>0;
    }),
    rootTravelMetres:round(travelled),hpChange:round(at(active.at(-1)).hp-at(active[0]).hp),
    misses:histogram(misses.filter(e=>e.seat===slot).map(e=>e.outcome))};
}

function diagnosis(control,{frames,events,snapshot}){
  const gap=longestGap(events,control.ticks);
  if(gap.ticks!==control.quiet)throw Error('Contact interval differs from sparring');
  const inside=events.filter(e=>e.tick>gap.from.tick&&e.tick<gap.to.tick);
  const press=inside.find(e=>e.kind==='press'),escape=inside.find(e=>e.kind==='escape');
  const frame=tick=>frames[tick-1];
  const ready=frames.find(row=>row.tick>escape?.tick&&row.players.every(p=>p.mode==='ready'));
  if(!ready||!press||snapshot.tick<ready.tick||snapshot.tick>=gap.to.tick)
    throw Error('Expected cover, escape and sustained development split');
  const active=frames.filter(row=>row.tick>ready.tick&&row.tick<gap.to.tick);
  const misses=inside.filter(e=>e.kind==='miss'&&e.tick>ready.tick);
  const path=frames.filter(row=>row.tick>=press.tick&&row.tick<=press.tick+frame(press.tick).entry);
  const penetrations=path.filter(row=>row.players[press.seat].inside);
  const rail=barricade(snapshot),before=frame(gap.to.tick-1),after=frame(gap.to.tick);
  return {gap:{...gap,seconds:round(gap.ticks/HZ)},press:{tick:press.tick,seat:press.seat,
      duration:frame(press.tick).entry,secured:path.at(-1).tick,
      from:path[0].players.map(point),to:path.at(-1).players.map(point),
      rootInsideRailTicks:penetrations.map(row=>row.tick),escape:escape.tick,
      ready:ready.tick,readyPositions:ready.players.map(point)},
    rail:{x:rail.x,z:rail.z,rx:rail.rx,rz:rail.rz,bodyRadii:snapshot.players.map(radius)},
    postEscape:{from:active[0].tick,to:active.at(-1).tick,ticks:active.length,
      segmentCrossesRail:count(active,r=>r.cross),oppositeSides:count(active,r=>r.split),
      bothReady:count(active,r=>r.players.every(p=>p.mode==='ready')),
      minimumRange:round(Math.min(...active.map(r=>r.range))),misses:histogram(misses.map(e=>e.outcome)),
      scheduledSha256:hash(active.map(row=>row.commands)),
      roles:seats.map(slot=>roleEvidence(active,frames,misses,slot,rail))},
    nextContact:{tick:after.tick,priorPositions:before.players.map(point),priorRange:round(before.range),
      priorSegmentCrossesRail:before.cross,commands:after.commands,positions:after.players.map(point),
      segmentCrossesRail:after.cross},
    tracedTicks:frames.length,observedStateAndEventsVerified:true};
}

// One seat receives legal stick axes only. Match the straight-line control
// to the measured number of steering ticks on each detour. Both give the
// seat back to the CPU on interruption or at the steering limit.
function route(snapshot,slot,around){
  const rail=barricade(snapshot),[a,b]=snapshot.players;
  const f=snapshot.players[slot],side=Math.sign(f.z-rail.z),edge=Math.sign(a.x+b.x-2*rail.x)||1;
  const x=rail.x+edge*(rail.rx+radius(f)+.10),z=rail.z+side*(rail.rz+radius(f)+.08);
  let corner=false;
  return m=>{
    const own=m.players[slot],other=m.players[1-slot];
    if(!available(own)||m.pin||m.lock||m.standCount||!barricade(m))return null;
    if(around&&!crossesRail(m.players,rail,.04)&&side*(own.z-rail.z)<=-rail.rz)return null;
    if(Math.abs(own.x-x)<.04)corner=true;
    const dx=(around?x:other.x)-own.x,dz=(around?(corner?2*rail.z-z:z):other.z)-own.z;
    const scale=Math.max(.15,Math.hypot(dx,dz));
    const input=cleanInput({x:dx/scale,z:dz/scale},m.version);
    return {x:input.x,z:input.z};
  };
}

function branch(snapshot,slot,steer,limit,tape){
  const m=structuredClone(snapshot),inputs=[],events=[];
  let done=false,cleared=null,first=null;
  while(!m.result&&m.tick<snapshot.tick+horizon){
    const i=m.tick-snapshot.tick;
    const cmd=tape?tape[i]:!done&&i<limit?steer(m):null;
    if(cmd)inputs.push(cmd);else done=true;
    const rows=advance(m,cmd?{[slot]:cmd}:{});
    const cross=crossesRail(m.players,barricade(m));
    if(!cross)cleared??=m.tick;
    for(const e of rows){
      events.push(event(e));
      if(!first&&beat(e))first={...event(e),delay:e.t-snapshot.tick,segmentCrossesRail:cross};
    }
  }
  return {inputs,first,cleared,endTick:m.tick,result:m.result,eventsSha256:hash(events),stateSha256:hash(m)};
}

function trial(snapshot,slot,around,limit){
  const result=branch(snapshot,slot,route(snapshot,slot,around),limit);
  const {inputs,...summary}=result;
  const replay=branch(snapshot,slot,null,0,inputs);
  if(hash(replay)!==hash(result))throw Error('Movement-only branch did not replay');
  return {...summary,inputTicks:inputs.length,axesSha256:hash(inputs),
    axesOnly:inputs.every(c=>Object.keys(c).join(',')==='x,z'&&Math.abs(c.x)<=1&&Math.abs(c.z)<=1),
    replayVerified:true};
}

function ordinary({ticks,quiet,issues,hits,eventsSha256,stateSha256,winner,finish,ids}){
  return {ids,ticks,quiet,issues,hits,eventsSha256,stateSha256,winner,finish};
}

export function inspectDevelopmentLull(){
  const card=syntheticCard(reference),control=spar(card).receipt;
  const reciprocal=spar({...card,ids:card.ids.toReversed()}).receipt;
  const observed=observe(card,control),{snapshot,checkpoint}=observed;
  const unchanged=branch(snapshot,null,null,0);
  if(unchanged.stateSha256!==checkpoint)throw Error('Untouched detached control drift');
  const evidence=diagnosis(control,observed),identity=hash(snapshot);
  const forks=seats.map(slot=>{
    const detour=trial(snapshot,slot,true,maxInputs);
    const direct=trial(snapshot,slot,false,detour.inputTicks);
    return {slot,matchedOwnership:direct.inputTicks===detour.inputTicks,detour,direct};
  });
  if(hash(snapshot)!==identity)throw Error('Detached experiment changed source state');
  return {reference,control:ordinary(control),reciprocal:ordinary(reciprocal),...evidence,
    experiment:{tick:snapshot.tick,stateSha256:identity,history,maxInputs,horizon,
      unchanged:{...unchanged,checkpointVerified:true},forks},
    scope:'One validation card and reversed order. Direction-only ownership forks change the CPU draw path. No qualification or policy change.'};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==2)throw Error('The lull diagnostic takes no external inputs');
  console.log(JSON.stringify(inspectDevelopmentLull(),null,2));
}
