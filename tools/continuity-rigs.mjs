// tools/continuity-rigs.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from './grip-continuity.mjs';
import {pairs} from './ground-matrix.mjs';
import {continuitySequence,returns,targets} from './continuity-sequence.js';
import {checkExchange} from './exchange-matrix.mjs';

const point=bone=>bone.getWorldPosition(new Vector3());
const mm=x=>Math.round(1000*x);

// Measure consecutive rendered joints. A short joint distance is not evidence
// of skin contact. Keep flight, landing and post-impact windows separate.
export async function sample(id,ids,slot,light=false,reduced=false,worn=false){
 await preload(ids);
 const actors=ids.map(fittedActor);
 for(const actor of actors)actor.lightRig=light;
 const prop=targets.includes(id);
 let last,hit,peak=0,head=0,turn=0,gap=null,seam=null,feet=0,landing=0,low=Infinity;
 try{
  const r=continuitySequence(id,{ids,slot,worn,observe(m,a,b){
   if(!prop&&m.tick<34||hit&&m.tick>hit+20)return;
   poseCard(actors,m,true,reduced);
   const owner=actors[b.slot],target=actors[a.slot];
   const hip=point(target.bones.pelvis),crown=point(target.bones.head);
   const q=target.bones.pelvis.getWorldQuaternion(new Quaternion());
   const boots=target.contacts.map(c=>point(c.leg.tip));
   const e=m.events.findLast(ev=>ev.t===m.tick&&ev.outcome==='hit'&&ev.defender===a.slot);
   if(e){
    hit=e.t;
    if(e.type==='throw')seam=mm(hip.distanceTo(last.hip));
    else{
     const foot=e.type==='kick',zone=foot?['leftShin','rightShin']:['head'];
     const side=foot?owner.kickingSide:owner.strikeSide;
     const striking=owner.contacts[side<0?0:1][foot?'leg':'arm'];
     gap=mm(Math.min(...zone.map(k=>point(striking.tip).distanceTo(point(target.bones[k])))));
    }
   }
   if(last&&(hit||a.mode==='thrown')){
    peak=Math.max(peak,mm(hip.distanceTo(last.hip)));
    head=Math.max(head,mm(crown.distanceTo(last.crown)));
    turn=Math.max(turn,Math.round(q.angleTo(last.q)*1800/Math.PI)/10);
    const step=Math.max(...boots.map((p,i)=>mm(p.distanceTo(last.boots[i]))));
    feet=Math.max(feet,step);
    if(hit){
     if(m.tick<=hit+5)landing=Math.max(landing,step);
     low=Math.min(low,mm(Math.min(hip.y-.09,crown.y-.10,
      ...boots.map((p,i)=>p.y-target.contacts[i].ankle.y))-target.root.position.y));
    }
   }
   last={hip,crown,q,boots};
  }});
  if(prop){
   assert.ok(r.done&&r.events.some(e=>e.prop===id),JSON.stringify(r));
  }else checkExchange(r);
  assert.ok(hit&&[peak,head,turn,low,feet,landing,gap??0,seam??0].every(Number.isFinite));
  return {id,ids,slot,light,reduced,worn,peak,head,turn,feet,landing,low,gap,seam};
 }finally{for(const actor of actors)actor.release()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir='docs/evidence/rendered/continuity';
 mkdirSync(dir,{recursive:true});
 const rows=[];
 for(const ids of pairs){
  for(const slot of [0,1])for(const id of returns)rows.push(await sample(id,ids,slot));
  console.log(ids.join('/'),rows.length);
 }
 for(const ids of [['atlas','chelsea'],['chelsea','wrecking_ball']]){
  for(const slot of [0,1]){
   for(const id of targets)rows.push(await sample(id,ids,slot));
   for(const id of [...returns,...targets]){
    rows.push(await sample(id,ids,slot,true));
    rows.push(await sample(id,ids,slot,false,true));
   }
   rows.push(await sample('return_sweep_kick',ids,slot,false,false,true));
  }
 }
 writeFileSync(dir+'/rigs.json',JSON.stringify(rows)+'\n');
}
