// tools/exchange-rigs.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from './grip-continuity.mjs';
import {pairs} from './ground-matrix.mjs';
import {Vector3} from 'three';
import {exchangeSequence,counters} from './exchange-sequence.js';
import {checkExchange} from './exchange-matrix.mjs';

// Joint distances are diagnostic. They cannot certify skin contact or
// distinguish an intended forearm from a glove using the silhouette alone.
const point=bone=>bone.getWorldPosition(new Vector3());
const mm=x=>Math.round(1000*x);
export async function exchangeRig(id,{ids=['chad','dale'],slot=0,light=false,reduced=false}={}){
 await preload(ids);
 const actors=ids.map(fittedActor);
 for(const actor of actors)actor.lightRig=light;
 let peak=0,seam=null,low=Infinity,last=null,gap=null,hit=null;
 try{
  const r=exchangeSequence(id,{ids,slot,observe(m,a,b){
   if(m.tick<34||hit&&m.tick>hit+12)return;
   poseCard(actors,m,true,reduced);
   const owner=actors[b.slot],target=actors[a.slot];
   const hip=point(target.bones.pelvis);
   const previous=last;
   if(last)peak=Math.max(peak,mm(hip.distanceTo(last)));
   last=hip;
   const e=m.events.findLast(ev=>ev.t===m.tick&&ev.counter&&ev.move===id);
   if(e){
    hit=e.t;
    if(e.type==='throw')seam=mm(hip.distanceTo(previous));
    if(e.type!=='throw'){
     const foot=e.type==='kick',zone=e.zone==='leg'?['leftShin','rightShin']:e.zone==='head'?['head']:['chest'];
     const side=foot?owner.kickingSide:owner.strikeSide;
     const striking=owner.contacts[side<0?0:1][foot?'leg':'arm'];
     gap=mm(Math.min(...zone.map(k=>point(striking.tip).distanceTo(point(target.bones[k])))));
    }
   }
   if(hit)low=Math.min(low,mm(Math.min(hip.y-.09,point(target.bones.head).y-.10,
    ...target.contacts.map(c=>point(c.leg.tip).y-c.ankle.y))-target.root.position.y));
  }});
  checkExchange(r);
  assert.ok(hit&&[peak,low,gap??0].every(Number.isFinite));
  return {id,ids,slot,peak,low,gap,seam};
 }finally{for(const actor of actors)actor.release()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=[],dir='docs/evidence/rendered/exchange';
 mkdirSync(dir,{recursive:true});
 for(const ids of pairs){
  for(const slot of [0,1])for(const id of Object.keys(counters))rows.push(await exchangeRig(id,{ids,slot}));
  console.log(ids.join('/'),rows.length,Math.max(...rows.map(r=>r.peak)),Math.min(...rows.map(r=>r.low)));
 }
 writeFileSync(dir+'/rigs.json',JSON.stringify(rows)+'\n');
}
