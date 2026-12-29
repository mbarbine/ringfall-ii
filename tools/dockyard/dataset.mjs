// Private media and player tapes have no admission path in this exporter.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {Quaternion,Vector3} from 'three';
import {fittedActor,preload} from '../grip-continuity.mjs';
import {simulate} from './episode.js';
import {audit,bakeReplay,joints,links,rigCache} from './fit.js';

const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const diff=(a,b)=>a.map((x,i)=>(x-b[i])*60);
function spin(a,b){
  const q=new Quaternion(...a).multiply(new Quaternion(...b).invert()).normalize();
  const v=new Vector3(q.x,q.y,q.z);
  const angle=2*Math.atan2(v.length(),Math.abs(q.w));
  return v.normalize().multiplyScalar((q.w<0?-60:60)*angle).toArray();
}
export function features(p,prev){
  const velocities={},accelerations={},angular={};
  for(const j of joints){
    velocities[j]=prev?diff(p.bones[j],prev.bones[j]):null;
    accelerations[j]=prev?.velocities[j]?diff(velocities[j],prev.velocities[j]):null;
    angular[j]=prev?spin(p.orientations[j],prev.orientations[j]):null;
  }
  return {...p,velocities,accelerations,angular};
}

export async function collect(options={},revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()){
  const ep=simulate(options),ids=ep.options.ids;
  await preload(ids);
  const actors=ids.map(fittedActor),cache=rigCache(actors);
  try{
    const baseline=ep.frames.map(row=>digest(row.match));
    for(const _ of bakeReplay(ep,actors,cache)){} // Drain the shared chronological bake.
    return episodeData(ep,revision,baseline);
  }finally{actors.forEach(a=>a.release());}
}

export function episodeData(ep,revision,baseline){
  const original=[],corrected=[],samples=[],ids=ep.options.ids;
  const key=digest(ep.options);
  for(const row of ep.frames){
    const {match,commands,events,phase,players,fixed}=row;
    const before=baseline[match.tick];
    if(digest(match)!==before)throw Error('Presentation mutated authority');
    original.push({match,players});
    corrected.push({match,players:fixed});
    const tick=match.tick;
    const receipts=match.players.flatMap(p=>(p.inputReceipts??[]).filter(r=>r.tick===tick)
      .map(r=>({...r,slot:p.slot})));
    samples.push({tick,seconds:tick/60,phase,commands,events,receipts,authority:before,
      nextTick:tick===ep.frames.length-1?null:tick+1,
      participants:players.map((p,i)=>features({...p,role:i===ep.seat?'initiator':'receiver'},
        samples.at(-1)?.participants[i])),
      corrected:fixed.map(p=>({edits:p.edits,soleGapM:p.soleGapM,bones:p.bones,orientations:p.orientations}))});
  }
  const data={schema:'frwf2.dockyard.episode.v1',revision,source:'engine-simulation',
    training_eligible:false,split:'development',sourceGroup:key,participants:ids,
    options:ep.options,seat:ep.seat,reversal:ep.reversal,approach:ep.approach,
    units:'right-handed world XYZ, Y up, m, s, xyzw, rad/s',hz:60,joints,links,
    provenance:{bones:'fitted procedural',orientation:'solver',support:'assumed',
      contact:'event.contact when present, otherwise unknown',grip:'solver residual',
      corrected:'review-only IK',kinematics:'backward differences, missing history is null',
      physicalForce:null,sourceMedia:null,confidence:null},
    ready:ep.ready,beat:ep.beat,marks:ep.marks,quality:{engine:audit(original),corrected:audit(corrected)},samples};
  data.id=digest([key,ep.seat,ep.reversal]);
  data.sha256=digest(data);
  return data;
}

export function validateEpisodes(episodes){
  const seen=new Set(),groups=new Map();
  for(const e of episodes){
    const {sha256,...payload}=e;
    if(e.schema!=='frwf2.dockyard.episode.v1'||e.source!=='engine-simulation'||e.hz!==60||
       e.training_eligible!==false||!['development','holdout'].includes(e.split)||
       !/^[a-f0-9]{40}$/.test(e.revision)||!e.participants.every(id=>typeof id==='string')||
       e.sourceGroup!==digest(e.options)||e.id!==digest([e.sourceGroup,e.seat,e.reversal])||
       e.options.ids.join('/')!==e.participants.join('/')||seen.has(e.id))throw Error('Invalid or duplicate episode');
    seen.add(e.id);
    for(const k of [e.sourceGroup,...e.participants]){
      if(groups.has(k)&&groups.get(k)!==e.split)throw Error('Split leakage');
      groups.set(k,e.split);
    }
    const ep=simulate({seat:e.seat,reversal:e.reversal,approach:e.approach,ids:e.participants});
    if(digest(ep.options)!==e.sourceGroup||ep.frames.length!==e.samples.length||
       ep.beat!==e.beat||digest(ep.ready)!==digest(e.ready))throw Error('Wrong card or duration');
    for(const [t,r] of e.samples.entries()){
      const frame=ep.frames[t];
      if(t!==r.tick||r.seconds!==t/60||r.participants.length!==2||r.corrected.length!==2||
         r.authority!==digest(frame.match)||digest(r.events)!==digest(frame.events)||
         digest(r.commands)!==digest(frame.commands)||r.phase!==frame.phase||
         r.nextTick!==(t===e.samples.length-1?null:t+1))throw Error('Broken authority lineage');
      for(const [i,p] of r.participants.entries()){
        if(p.id!==e.participants[i]||p.slot!==i)throw Error('Identity mismatch');
        const finite=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
        for(const j of joints){
          for(const pose of [p,r.corrected[i]]){
            const q=pose.orientations[j];
            if(!finite(pose.bones[j],3)||!finite(q,4)||Math.abs(Math.hypot(...q)-1)>.001)
              throw Error('Invalid fitted transform');
          }
          for(const [k,first] of [['velocities',1],['accelerations',2],['angular',1]])
            if(t<first?p[k][j]!==null:!finite(p[k][j],3))throw Error('Invalid derivatives');
        }
      }
    }
    if(digest(payload)!==sha256)throw Error('Evidence digest mismatch');
  }
  return seen.size;
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const dir=process.argv[2]??'test-results/dockyard';
  await mkdir(dir,{recursive:true});
  const records=[];
  for(const reversal of [false,true])for(const seat of [0,1]){
    const e=await collect({seat,reversal});
    records.push(e);
    const path=dir+'/'+(reversal?'reversal':'slam')+'-'+seat+'.json';
    validateEpisodes([e]);
    await writeFile(path,JSON.stringify(e)+'\n',{flag:'wx'});
    console.log(path,e.sha256,e.beat,e.ready,'peak estimated gap, mm',
      ...Object.values(e.quality).map(q=>(1000*q.peakGapM).toFixed(3)));
  }
  console.log('Validated',validateEpisodes(records),'offline episodes');
}
