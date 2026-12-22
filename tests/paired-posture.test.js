// tests/paired-posture.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {Line3,Vector3} from 'three';
import {rearGermanWaist} from '../src/rear-german-waist.js';
import {rearSequence} from '../tools/rear-sequence.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {routes,strikeTake} from '../tools/standing-strike-review.mjs';
import {poseCard} from '../src/ensemble.js';
import {throwStage} from '../src/performance.js';
import {meshPolicy} from '../src/support-map.js';
import {equipmentPolicy} from '../src/held-combat.js';

const point=(actor,name)=>actor.bones[name].getWorldPosition(new Vector3());
const bend=(a,b,c)=>a.sub(b).angleTo(b.sub(c))*180/Math.PI;

test('a rear waist lock posts both feet and folds the knees through the arch on contrasting builds',async t=>{
 for(const ids of [['chad','dale'],['chelsea','wrecking_ball'],['dale_young','atlas']])for(const slot of [0,1]){
  await preload(ids);
  const actors=ids.map(fittedActor);
  // Check the full skeleton before the separate garment pass.
  for(const actor of actors)actor.ringwear=null;
  const owner=actors[slot],receiver=actors[1-slot];
  let seen=0,minBend=180,maxBend=0,headGap=Infinity,minHip=Infinity,highBoot=0;
  let clearance=Infinity,maxError=0,travel=0,last;
  try{
   const object=ids[0]==='chad'?'table':null;
   const result=rearSequence('german_suplex',{ids,slot,object,observe(m,b,a){
    if(m.tick<37 || m.tick>44 && a.mode!=='throw')return;
    poseCard(actors,{...m,options:{...m.options,equipmentPolicy,traversal:meshPolicy}});
    if(a.mode!=='throw')return;
    const stage=throwStage(a),head=point(owner,'head'),hip=point(receiver,'pelvis');
    const spine=new Line3(hip,point(receiver,'chest'));
    clearance=Math.min(clearance,spine.closestPointToPoint(head,true,new Vector3()).distanceTo(head));
    const current=[head,point(owner,'pelvis'),hip,point(receiver,'head')];
    if(last)for(const [i,p] of current.entries())travel=Math.max(travel,p.distanceTo(last[i]));
    last=current;
    if(stage>.15 && stage<.55)for(const c of owner.contacts){
     const w=rearGermanWaist(stage,c.side,c.side===owner.motion.lead);
     const target=receiver.root.worldToLocal(hip.clone()).add(new Vector3(w.x,w.y,w.z));
     maxError=Math.max(maxError,c.arm.tip.getWorldPosition(new Vector3()).distanceTo(receiver.root.localToWorld(target)));
    }
    if(stage<.62||stage>.81)return;
    seen++;
    const floor=owner.root.position.y;
    minHip=Math.min(minHip,point(owner,'pelvis').y-floor);
    headGap=Math.min(headGap,point(owner,'head').distanceTo(point(receiver,'head')));
    for(const side of ['left','right']){
     const foot=point(owner,side+'Foot');
     highBoot=Math.max(highBoot,foot.y-floor);
     const flex=bend(point(owner,side+'Thigh'),point(owner,side+'Shin'),foot);
     minBend=Math.min(minBend,flex);
     maxBend=Math.max(maxBend,flex);
    }
   }});
   const info=JSON.stringify({ids,slot,seen,minBend,maxBend,headGap,minHip,highBoot,clearance,maxError,travel});
   t.diagnostic(info);
   assert.ok(result.hit&&result.done&&seen>=5,info);
   assert.ok(clearance>.28 && maxError<.04 && travel<.29,info);
   assert.ok(minBend>25&&maxBend<128,info);
   assert.ok(minHip>.45 && headGap>.24 && highBoot<.21,info);
  }finally{actors.forEach(a=>a.release());}
 }
});

test('at one metre the fitted straight punch unfolds without locking the elbow or changing contact',async()=>{
 for(const seat of [0,1])for(const id of ['jab','high_punch','low_punch','heavy']){
  const take=await strikeTake(routes.find(row=>row[0]===id),{seat,light:true});
  const arm=take.side<0?3:6;
  const reach=i=>{
   const [a,b,c]=take.frames.find(row=>row.i===i).body.slice(arm,arm+3).map(v=>new Vector3(...v));
   return a.distanceTo(c)/(a.distanceTo(b)+b.distanceTo(c));
  };
  const at=reach(take.wind);
  assert.equal(take.action,id);
  assert.equal(take.events.filter(e=>e.outcome==='hit').length,1);
  assert.ok(at>.82 && at<.995 && at-reach(0)>.19,JSON.stringify({id,seat,at,load:reach(0)}));
 }
});
