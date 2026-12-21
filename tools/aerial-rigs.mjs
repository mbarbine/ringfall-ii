// tools/aerial-rigs.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {poseCard} from '../src/ensemble.js';
import {moves} from '../src/league.js';
import {preload,fittedActor} from './grip-continuity.mjs';
import {pairs} from './ground-matrix.mjs';
import {calls,aerialSequence} from './aerial-sequence.js';
import {airLandmarks} from './aerial-landmarks.js';

export async function airRig(id,{light=false,reduced=false,print=false,ids=['chad','dale'],slot=0,scenario='standing',...opts}={}){
 await preload(ids);
 const actors=ids.map(fittedActor),owner=actors[slot],receiver=actors[1-slot];
 for(const a of actors)a.lightRig=light;
 const samples=[],hit=32+Math.ceil(moves[id].anticipationDuration*60);
 try{
  const r=aerialSequence(id,{...opts,ids,slot,scenario,observe(m,a,b){
   if(m.tick>hit+32||m.tick<25)return;
   poseCard(actors,m,true,reduced);
   const row=airLandmarks(owner,receiver,id);
   const dt=m.tick-hit,prev=samples.at(-1);
   row.dt=dt;
   row.hipStep=prev?Math.round(Math.hypot(...prev.hip.map((v,i)=>v-row.hip[i]))):0;
   assert.ok([row.hipStep,row.height,row.clearance,row.gap].every(Number.isFinite));
   if(print&&[-5,-1,0,2,5,10,16,24,30].includes(dt))console.log(dt,row.gap,row.tip.map((n,i)=>n-row.target[i]).join('/'),row.legGap,row.hipStep,row.clearance);
   samples.push(row);
  }});
  assert.ok(r.perched&&r.hit===hit&&r.ready&&r.recovered);
  const prior=samples.find(s=>s.dt===-1),at=samples.find(s=>s.dt===0),after=samples.filter(s=>s.dt>=0);
  return {id,owner:ids[slot],receiver:ids[1-slot],scenario,contactStep:Math.round(Math.hypot(...prior.tip.map((v,i)=>v-at.tip[i]))),legGap:at.legGap,gap:at.gap,approach:Math.min(...after.slice(0,7).map(r=>r.gap)),
   drop:at.height-Math.min(...after.map(r=>r.height)),minClearance:Math.min(...samples.map(s=>s.clearance)),peakStep:Math.max(...samples.filter(s=>s.dt>=-9).map(s=>s.hipStep))};
 }finally{actors.forEach(a=>a.release())}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=[];
 for(const [n,ids] of pairs.entries())for(const slot of [0,1])for(const id of Object.keys(calls))for(const scenario of ['standing','down']){
  rows.push(await airRig(id,{ids,slot,scenario,sx:slot?-1:1,sz:n%2?-1:1}));
  if(rows.length%16===0)console.log(rows.length);
 }
 mkdirSync('docs/evidence/rendered/aerial',{recursive:true});
 writeFileSync('docs/evidence/rendered/aerial/rigs.json',JSON.stringify(rows,null,1)+'\n');
}
