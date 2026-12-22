// tools/ground-rigs.mjs
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {groundSequence,routes} from './ground-sequence.js';
import {landmarks} from './ground-landmarks.js';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from './grip-continuity.mjs';
import {pairs} from './ground-matrix.mjs';
import {actions} from '../src/mat-exchange.js';
import assert from 'node:assert/strict';

export async function auditRig(ids,slot,id,light=false,side=1,scenario='clean'){
 await preload(ids);
 const actors=ids.map(fittedActor);
 actors.forEach(a=>a.lightRig=light);
 const owner=actors[slot],receiver=actors[1-slot],samples=[];
 receiver.qualification={};
 let activeLimbs=0;
 const contact=id==='pull_out'?actions[id].end-9:actions[id].contact;
 try{
  const run=groundSequence(id,{ids,slot,side,scenario,observe(m,a,b){
   if(m.tick>contact+9)return;
   poseCard(actors,m);
   activeLimbs=Math.max(activeLimbs,receiver.qualification.matLimbs??0);
   if(m.tick<=contact)return;
   const row=landmarks(owner,receiver,id);
   assert.ok([row.head,row.hip,...row.hands,...row.feet].every(Number.isFinite));
   samples.push(row);
  }});
  assert.ok(run.started && run.ready && run.recovered && samples.length===9);
  const first=samples[0],peak=key=>Math.max(...samples.map(r=>r[key]));
  return {id,owner:ids[slot],receiver:ids[1-slot],side,activeLimbs,gap:first.gap,
   headRise:peak('head')-first.head,hipRise:peak('hip')-first.hip,
   heelSplit:Math.max(...samples.map(r=>Math.abs(r.feet[0]-r.feet[1])))};
 }finally{actors.forEach(a=>a.release())}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=[];
 for(const [n,ids] of pairs.entries())for(const slot of [0,1])for(const id of Object.keys(routes)){
  rows.push(await auditRig(ids,slot,id,false,(n+slot)%2?1:-1));
  if(rows.length%22===0)console.log(rows.length);
 }
 writeFileSync('docs/evidence/rendered/ground/rigs.json',JSON.stringify(rows,null,1)+'\n');
}
