// tools/clinch-rigs.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {Vector3,Line3} from 'three';
import {poseCard} from '../src/ensemble.js';
import {arcs} from '../src/infighting.js';
import {preload,fittedActor} from './grip-continuity.mjs';
import {pairs} from './ground-matrix.mjs';
import {clinchSequence,calls,rosterFor} from './clinch-sequence.js';

const point=bone=>bone.getWorldPosition(new Vector3());
const mm=x=>Math.round(x*1000);

// Measure the move that actually starts. Directional calls are style weighted.
export async function sample(call,opts={},light=false,reduced=false){
 const ids=opts.ids??rosterFor(call);
 await preload(ids);
 const actors=ids.map(fittedActor);
 for(const actor of actors)actor.lightRig=light;
 let entry,prev,hit,release,gap,head,travel=0,hip=0,hand=0,recoil=0,rest=0;
 try{
  const r=clinchSequence(call,{...opts,observe(m,b,a){
   if(m.tick>release+1||m.tick<12)return;
   poseCard(actors,m,true,reduced);
   const owner=actors[a.slot],target=actors[b.slot],beat=a.inside;
   const h=point(target.bones.head),p=point(owner.bones.pelvis),q=point(target.bones.pelvis);
   const joints=owner.contacts.map(c=>point(c.arm.tip));
   if(beat){
    const arc=arcs[beat.id],side=beat.side<0?0:1,limb=owner.contacts[side];
    release=beat.readyAt;
    if(m.tick===beat.t+arc.contact){
     const from=beat.id==='tie_headbutt'?point(owner.bones.head):arc.knee?point(limb.leg.lower):point(limb.arm.tip);
     const to=opts.block?point(target.contacts[1-side].arm.tip):arc.zone==='head'?h:
      new Line3(q,point(target.bones.chest)).closestPointToPoint(from,true,new Vector3());
     hit=m.tick;gap=mm(from.distanceTo(to));head=h;
    }
   }
   if(hit&&m.tick<=hit+6)recoil=Math.max(recoil,mm(h.distanceTo(head)));
   if(prev&&m.tick>=25){
    const delta=mm(h.distanceTo(prev.h));
    if(m.tick===25)entry=delta;
    travel=Math.max(travel,delta);
    hip=Math.max(hip,mm(p.distanceTo(prev.p)),mm(q.distanceTo(prev.q)));
    hand=Math.max(hand,...joints.map((j,i)=>mm(j.distanceTo(prev.joints[i]))));
    if(m.tick===release)rest=delta;
   }
   prev={p,q,h,joints};
  },finish:'grapple'});
  return {call,move:r.beats[0]?.move,ids,slot:r.slot,block:r.block,light,reduced,gap,entry,recoil,travel,hip,hand,rest};
 }finally{actors.forEach(a=>a.release())}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=[];
 for(const call in calls)for(const block of [false,true]){
  for(const light of [false,true])rows.push(await sample(call,{block},light,light));
 }
 if(!process.argv.includes('--quick')){
  for(const ids of pairs)for(const slot of [0,1])for(const call of ['tie_headbutt','collar_slap','clinching_knee','short_hook','tie_knee','gate_palm','lotus_knee','volta_hook','meia_knee','frame_cross','anchor_knee'])
   rows.push(await sample(call,{ids,slot}));
 }
 const dir='docs/evidence/rendered/clinch';
 mkdirSync(dir,{recursive:true});
 writeFileSync(dir+(process.argv.includes('--quick')?'/quick.json':'/rigs.json'),JSON.stringify(rows)+'\n');
}
