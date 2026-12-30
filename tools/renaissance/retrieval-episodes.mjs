// Fresh, synthetic examples only. No capture import, take, replay library,
// approved-asset assertion, model persistence or historical dataset.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createMatch,step} from '../../src/simulation.js';
import {createPoseHandoffAudit} from '../../src/pose-handoff-audit.js';
import {throwStage} from '../../src/performance.js';
import art from '../../src/data/visuals.json' with {type:'json'};
import {fittedActor,preload} from '../grip-continuity.mjs';
import {openExchange} from '../dockyard/episode.js';
import {bakeFrame} from '../dockyard/fit.js';
import {bindGeometry,measurePose} from '../dockyard/geometry.js';
import {narrowPhase} from '../dockyard/surface.mjs';
import {inspectHandVolume} from '../dockyard/skin-volume.js';
import {describe,digest,displacement,HORIZON,observeInitiator,observePhase,semanticKey} from './retrieval-model.mjs';

const rosters=[
  ['chad','dale'],['atlas','vex'],['nova','brick'],['thomas','sonny'],
  ['chelsea','wrecking_ball'],['steve','john'],['justin','mondo'],['beer_bandit_bill','beer_bandit_ted'],
  ['gil','josh']
];
export function protocol(){
  const plan=[];
  for(let g=0;g<8;g++)for(let v=0;v<4;v++){
    const split=g<4?'development':'holdout';
    plan.push({id:'r'+g+'-'+v,group:'r'+g,split,ids:[...rosters[g]],seat:v%2,
      reversal:v>=2,approach:true,wait:1+(g*7+v*9)%29});
  }
  // A third legal exchange gives the exact replay a plausible decoy. The
  // shared prefix is deliberate here and stays out of both learning splits.
  for(let i=0;i<3;i++)plan.push({id:'c'+i,group:'control',split:'control',ids:[...rosters[8]],
    seat:1,reversal:i===2,approach:true,wait:43});
  return plan;
}

export function rigIdentities(){
  const ids=rosters.flat();
  const records=ids.map(id=>{
    const path=art.fighters[id].model;
    if(!/^\/characters\/[a-z0-9._-]+\.glb$/.test(path))throw Error('Expected original game rig');
    const sha256=createHash('sha256').update(readFileSync('public'+path)).digest('hex');
    return {id,path,sha256};
  });
  for(const key of ['id','path','sha256'])
    if(new Set(records.map(r=>r[key])).size!==ids.length)throw Error('Repeated original rig');
  return records;
}

const upright=f=>['ready','held','grip','throw'].includes(f.mode);
const mask=heights=>heights.reduce((m,y,i)=>Math.abs(y)<=.006?m|(1<<i):m,0);
const slip=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const count=(counts,k,n=1)=>{counts[k]=(counts[k]??0)+n;};
function measure(row,players,actors,probes,previous,audit,counts){
  const {match}=row,holds=new Set();
  const geometry=measurePose(actors,probes,row,players);
  const contacts=geometry.map((g,i)=>{
    const f=match.players[i],heights=g.boots.map(b=>b.y),soles=mask(heights);
    if(![...heights,...g.handFloor].every(Number.isFinite))throw Error('Invalid fitted floor');
    if(Math.min(...heights)<-.001)holds.add('boot-penetration');
    if(Math.min(...g.handFloor)<-.001)holds.add('hand-penetration');
    if(Math.min(...(g.shinFloor??[]),...(g.tapeFloor??[]).filter(Number.isFinite),g.hairFloor??Infinity)<-.001)
      holds.add('landing-penetration');
    if(upright(f)&&!soles)holds.add('no-standing-sole');
    for(const [k,b] of g.boots.entries()){
      if(!(soles&(1<<k)))continue;
      if(b.outline.length<3)holds.add('uncertain-sole');
      const old=previous?.geometry[i].boots[k];
      if(old&&upright(f)&&upright(previous.players[i])&&Math.abs(old.y)<=.006&&
         Math.max(slip(b.heel,old.heel),slip(b.toe,old.toe))>.04)holds.add('sole-travel');
    }
    const carry=f.mode==='throw'&&throwStage(f)>=.32&&throwStage(f)<=.49;
    const waist=f.mode==='grip'&&f.rear&&f.age>=20&&f.age<=f.duration-10;
    if(carry||waist){
      if(g.hands.length!==2||new Set(g.hands.map(h=>h.side)).size!==2)holds.add('missing-load');
      if(!(g.supportArea.marginM>=.005))holds.add('bearing-support');
    }
    for(const hand of g.hands){
      const grip=players[i].grip.find(p=>p.name===hand.name&&p.side===hand.side);
      if(!waist&&(!grip||!(grip.residual<=.015)))holds.add('palm-residual');
      if(!(hand.gap<=.015))holds.add('sampled-grip-gap');
    }
    return {soles,palms:mask(g.handFloor),heights,hands:g.hands.map(h=>[h.name,h.side]),
      patches:players[i].grip.map(h=>[h.name,h.side,(h.weight??1)>=.95])};
  });
  for(const warning of audit.sample(match.tick,players))holds.add(warning.code);
  const loaded=contacts.some(c=>c.hands.length);
  if(loaded){
    count(counts,'loadedTicks');
    for(const hit of narrowPhase(probes,geometry)){
      count(counts,'hands');
      const arm=actors[hit.slot].contacts[Number(hit.side>0)].arm;
      const volume=inspectHandVolume(probes[1-hit.slot].skin,arm);
      if(hit.gap>.015)holds.add('triangle-grip-gap');
      if(hit.intersection)holds.add('crossing');
      if(volume.buried)holds.add('buried');
      if(volume.uncertain)holds.add('uncertain-volume');
    }
    if(!holds.size)count(counts,'clearLoadedTicks');
  }
  return {geometry,players,contacts,holds:[...holds].sort(),loaded};
}

// Retain only what compatiblePair needs. The digest additionally commits
// the exact full state at this tick, including randomness and input history.
function compatibilityView(m){
  const {mode,venue,seed}=m.options;
  const keys=['slot','id','mode','action','age','duration','actionInstance','target','outside',
    'rear','rack','x','z','angle','vx','vz'];
  return {version:m.version,phase:m.phase,tick:m.tick,options:{mode,venue,seed},
    players:m.players.map(p=>Object.fromEntries(keys.map(k=>[k,p[k]])))};
}

export async function fitEpisode(config,check=()=>{}){
  const {id,group,split,ids,seat,reversal}=config;
  if(ids.length!==2||ids[0]===ids[1]||ids.some(id=>!Object.hasOwn(art.fighters,id))||
    !config.approach||typeof reversal!=='boolean'||!['development','holdout','control'].includes(split))
    throw Error('Expected two original competitors');
  await preload(ids);
  const exchange=openExchange(config),actors=[],audit=createPoseHandoffAudit();
  const records=[],targets=new Map(),constantVelocity=new Map(),queue=[];
  const states=[],poses=[],quality={loadedTicks:0,clearLoadedTicks:0,hands:0},holds={},phases={};
  let phase,previous,layout,initiator=null;
  try{
    for(const id of ids){
      const actor=fittedActor(id);
      actor.qualification={};
      actors.push(actor);
    }
    const probes=actors.map(bindGeometry);
    while(true){
      check();
      const row=exchange.row,tick=row.match.tick;
      if(tick!==states.length||tick>=512)throw Error('Invalid episode clock');
      const authority=()=>digest([row.match,row.commands,row.events]);
      const authoritySha256=authority();
      states.push(authoritySha256);
      phase=observePhase(phase,row);
      initiator=observeInitiator(initiator,row);
      const players=bakeFrame(row,actors);
      const observed=measure(row,players,actors,probes,previous,audit,quality);
      if(authority()!==authoritySha256)throw Error('Fitting changed authority');
      poses.push(digest(players.map(p=>[p.bones,p.orientations,p.root])));
      const reasons=observed.holds.slice();
      if(!previous)reasons.push('no-history');
      else if(previous.holds.length)reasons.push('held-history');
      for(const reason of reasons)count(holds,reason);
      const stats=phases[phase]??={ticks:0,eligible:0,loaded:0,eligibleLoaded:0};
      stats.ticks++;
      if(observed.loaded)stats.loaded++;
      const key=semanticKey(row,initiator,phase,observed.contacts);
      const record={id:id+'/'+tick,group,split,phase,key,holds:reasons,loaded:observed.loaded,
        match:compatibilityView(row.match),authoritySha256};
      if(!reasons.length){
        const features=describe(row,players,previous.players,observed.contacts,phase,initiator);
        layout??=features.layout;
        if(JSON.stringify(layout)!==JSON.stringify(features.layout))throw Error('Layout drift');
        record.x=features.x;
        constantVelocity.set(record.id,displacement(previous.players,players).map(v=>v*HORIZON));
        stats.eligible++;
        if(observed.loaded)stats.eligibleLoaded++;
      }
      records.push(record);
      // Labels are delayed and kept out of gallery descriptors. A newly
      // observed hold censors the forecast window, never the search at t.
      queue.push({record,players});
      if(queue.length===HORIZON+1){
        const first=queue[0];
        if(queue.every(e=>!e.record.holds.length))
          targets.set(first.record.id,displacement(first.players,players));
        queue.shift();
      }
      if(exchange.done)break;
      previous=observed;
      exchange.advance(reversal&&exchange.grip!==null&&tick+1===exchange.grip+9);
    }
    const episode=exchange.finish();
    if(initiator!==seat||episode.reversal!==reversal||episode.hz!==60||!layout)
      throw Error('Unusable legal episode');
    // Independent authority replay from the recorded ordinary commands.
    const replay=createMatch(episode.options);
    for(const [t,row] of episode.frames.entries()){
      const serial=replay.serial;
      if(t)step(replay,structuredClone(row.commands));
      const events=t?replay.events.filter(e=>e.n>serial):replay.events;
      if(digest([replay,row.commands,events])!==states[t])throw Error('Divergent recording at '+t);
    }
    const receipt={...config,ticks:records.length,beat:episode.beat,both:episode.both,
      marks:episode.marks,replayed:states.length,commandsSha256:digest(episode.frames.map(f=>f.commands)),
      authoritySha256:digest(states),posesSha256:digest(poses),observationsSha256:digest(
        records.map(r=>[r.key,r.holds,r.x])),targetsSha256:digest([...targets.values()]),
      eligible:records.filter(r=>!r.holds.length).length,labels:targets.size,quality,holds,phases};
    return {layout,records,targets,constantVelocity,receipt};
  }finally{for(const actor of actors)actor.release();}
}
