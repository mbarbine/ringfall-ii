// tools/rope-ride-rigs.mjs
import {Vector3} from 'three';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {preload,fittedActor} from './grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {ropeSequence} from './rope-sequence.js';
import {rideSequence,rideScenes} from './ride-sequence.js';
import {pairs} from './ground-matrix.mjs';

const point=bone=>bone.getWorldPosition(new Vector3());
const mm=distance=>Math.round(distance*1000);
const rows=[];
const all=process.argv.includes('--roster');
const cards=all?pairs:[['chad','dale'],['chelsea','wrecking_ball'],['atlas','nova']];
for(const ids of cards){
 await preload(ids);
 for(const slot of [0,1])for(const type of ['splash','slip','hold','guard']){
  const mounted=type==='hold'||type==='guard';
  const args=mounted?rideScenes[type==='hold'?2:3][1]:{corner:true,slip:type==='slip'?175:0};
  const actors=ids.map(fittedActor);
  let prev,frames=0,heads=Infinity,chests=Infinity,hips=Infinity,wrist=0,step=0,load=0,start;
  try{
   (mounted?rideSequence:ropeSequence)({...args,slot,ids,observe(m,b,a){
    const t=m.tick;
    if(t>(mounted?80:216))return;
    const before=JSON.stringify(m);
    poseCard(actors,m,false);
    assert.equal(JSON.stringify(m),before);
    if(t<(mounted?35:175))return;
    const rider=actors[a.slot],other=actors[b.slot];
    const distance=name=>mm(point(rider.bones[name]).distanceTo(point(other.bones[name])));
    const hip=point(other.bones.pelvis),hands=actors.flatMap(r=>r.contacts.map(c=>point(c.arm.tip)));
    heads=Math.min(heads,distance('head'));
    chests=Math.min(chests,distance('chest'));
    hips=Math.min(hips,distance('pelvis'));
    if(prev){
     wrist=Math.max(wrist,...hands.map((hand,i)=>mm(hand.distanceTo(prev.hands[i]))));
     step=Math.max(step,mm(hip.distanceTo(prev.hip)));
    }
    if(mounted&&t===46)start=point(rider.bones.chest);
    if(mounted&&t===49)load=mm(point(rider.bones.chest).distanceTo(start));
    prev={hip,hands};
    frames++;
   }});
   const row={ids,slot,type,frames,heads,chests,hips,wrist,step,load};
   assert.equal(frames,mounted?46:42);
   assert.ok([heads,chests,hips,wrist,step,load].every(Number.isFinite));
   rows.push(row);
  }finally{actors.forEach(a=>a.release())}
 }
}
for(const name of ['splash','slip','hold','guard']){
 const group=rows.filter(r=>r.type===name);
 const ranges=Object.fromEntries(['heads','chests','hips','wrist','step','load'].map(k=>{
  const v=group.map(x=>x[k]);return [k,[Math.min(...v),Math.max(...v)]];
 }));
 console.log(name,group.length,JSON.stringify(ranges));
}
if(all)writeFileSync('docs/evidence/rendered/ride/rigs.json',JSON.stringify(rows)+'\n');
