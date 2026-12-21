// tools/flight-rigs.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from './grip-continuity.mjs';
import {pairs} from './ground-matrix.mjs';
import {flightSequence,routes} from './flight-sequence.js';
import {flightLandmarks} from './flight-landmarks.js';

export async function flightRig(id,{ids=['chad','dale'],slot=0,reduced=false,light=false,...opts}={}){
 await preload(ids);
 const actors=ids.map(fittedActor);
 actors.forEach(actor=>actor.lightRig=light);
 const r=flightSequence(id,{ids,slot,...opts});
 const samples=[];
 try{
  flightSequence(id,{ids,slot,...opts,observe(m){
   if(m.tick<Math.min(r.leap??r.press,r.press)-4||m.tick>Math.min(r.ready+2,r.contact+35))return;
   poseCard(actors,m,true,reduced);
   const row=flightLandmarks(actors[slot],actors[1-slot],id),prior=samples.at(-1);
   row.tick=m.tick;
   row.step=prior?Math.round(Math.hypot(...prior.hip.map((x,i)=>x-row.hip[i]))):0;
   assert.ok([row.step,row.clearance,row.gap,row.other].every(Number.isFinite));
   samples.push(row);
  }});
  const at=samples.find(s=>s.tick===r.contact),active=samples.filter(s=>s.tick>=r.press);
  assert.ok(at&&r.move===id&&r.where==='hit'&&r.recovered);
  return {id,owner:ids[slot],receiver:ids[1-slot],gap:at.gap,other:at.other,
   floor:Math.min(...active.map(s=>s.clearance)),step:Math.max(...active.map(s=>s.step))};
 }finally{actors.forEach(a=>a.release())}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=[],dir='docs/evidence/rendered/flight';
 mkdirSync(dir,{recursive:true});
 for(const ids of pairs){
  for(const slot of [0,1])for(const id of Object.keys(routes))rows.push(await flightRig(id,{ids,slot}));
  console.log(rows.length,...ids);
  writeFileSync(dir+'/rigs.json',JSON.stringify(rows)+'\n');
 }
}
