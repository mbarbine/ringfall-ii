// tests/combat-fidelity-rig.test.js
// Exercise the actual fitted skins, authority and presentation sampler together.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Quaternion} from 'three';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {createMatch,step} from '../src/simulation.js';
import {roster,moveAt} from '../src/league.js';
import {exchangePaint,movingStrikePaint} from '../src/combat-clock.js';
import art from '../src/data/visuals.json' with {type:'json'};

const sources=new Map();
async function rig(id){
 const path=art.fighters[id].model;
 if(!sources.has(path)){
  const bytes=await readFile(new URL('../public'+path,import.meta.url));
  const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  sources.set(path,(await new GLTFLoader().parseAsync(data,'')).scene);
 }
 return buildActor(id,sources.get(path));
}
function skinProbe(actor){
 const mesh=actor.surfaces[0].mesh,skin=mesh.geometry.attributes.skinIndex,weight=mesh.geometry.attributes.skinWeight;
 assert.ok(mesh.isSkinnedMesh);
 // A moving unbound diagnostic skeleton is not evidence of a moving fighter.
 for(const bone of mesh.skeleton.bones)assert.equal(bone,actor.bones[bone.name]);
 const indices=[];
 for(const side of ['left','right']){
  const joint=mesh.skeleton.bones.indexOf(actor.bones[side+'Hand']);
  const hand=[];
  for(let i=0;i<skin.count&&hand.length<12;i++)
   if([0,1,2,3].some(k=>skin.getComponent(i,k)===joint&&weight.getComponent(i,k)>.5))hand.push(i);
  assert.equal(hand.length,12,actor.id+' has measurable skin for each hand');
  indices.push(...hand);
 }
 return ()=>{
  actor.root.updateMatrixWorld(true);mesh.skeleton.update();
  const origin=actor.bones.pelvis.getWorldPosition(new Vector3());
  const orientation=actor.bones.pelvis.getWorldQuaternion(new Quaternion()).invert();
  // Physical metres relative to the pelvis; whole-body travel and yaw do not count.
  return indices.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld)
   .sub(origin).applyQuaternion(orientation));
 };
}

test('all original fighters show a fitted-skin punch in both seats for hits, blocks and misses',async t=>{
 const rows=[];
 for(const {id} of roster){
  const other=id==='dale'?'chad':'dale';
  const [actor,partner]=await Promise.all([rig(id),rig(other)]);
  try{
   const measure=skinProbe(actor);
   for(const seat of [0,1])for(const outcome of ['hit','block','short']){
    const ids=seat?[other,id]:[id,other],actors=seat?[partner,actor]:[actor,partner];
    const m=createMatch({ids,rules:39,seed:17}),range=outcome==='short'?3.5:1.1;
    Object.assign(m.players[0],{x:-range/2,z:0,angle:Math.PI/2});
    Object.assign(m.players[1],{x:range/2,z:0,angle:-Math.PI/2});
    poseCard(actors,m);const initial=measure(),initialHP=m.players.map(f=>f.hp);
    const sampled=[],peak={distance:0,tick:null};
    for(let n=0;n<40;n++){
     step(m,{[seat]:n===0?{act:'punch',pressId:1}:{},[1-seat]:outcome==='block'?{guard:true}:{}});
     const f=m.players[seat],now=m.tick*1000/60;
     const cue=movingStrikePaint(m,null,null,now,true,0,1/60,seat)??
      exchangePaint(m,null,null,moveAt,now,true,0,1/60,seat);
     // A sparse 10-Hz view plus the actual due presentation cues. This does
     // not assert browser scheduling or GPU delivery from CPU geometry.
     if(m.tick%6===0||cue){
      poseCard(actors,m);const points=measure();
      assert.ok(points.every(p=>p.toArray().every(Number.isFinite)));
      if(f.mode==='attack'){
       const distance=Math.max(...points.map((p,i)=>p.distanceTo(initial[i])));
       if(distance>peak.distance)Object.assign(peak,{distance,tick:m.tick});
       sampled.push({instance:f.actionInstance,pressId:f.actionPressId,age:f.age});
      }
     }
    }
    const label=`${id}, seat ${seat}, ${outcome}`;
    const receipts=m.players[seat].inputReceipts.filter(r=>r.pressId===1&&r.status==='started');
    assert.equal(receipts.length,1,label+' has one authority start');
    assert.ok(sampled.length>=3,label+' has distinct posed samples');
    assert.ok(sampled.every(s=>s.instance===receipts[0].actionInstance&&s.pressId===1),label+' keeps its own visual instance');
    assert.ok(peak.distance>.10,label+' articulates the actual hand skin by more than 10 cm');
    const events=m.events.filter(e=>e.attacker===seat&&e.move===receipts[0].move&&e.outcome);
    assert.equal(events.length,1,label+' has exactly one resolved outcome');
    assert.equal(events[0].outcome,outcome,label);
    const loss=initialHP[1-seat]-m.players[1-seat].hp;
    assert.ok(Math.abs(loss-events[0].loss)<=.011,label+' HP agrees with the recorded outcome');
    assert.equal(m.players[seat].hp,initialHP[seat],label+' has no invented counter damage');
    if(outcome==='short')assert.equal(loss,0,label+' does no damage');
    else if(outcome==='hit')assert.ok(loss>0,label+' lands damage');
    assert.equal(m.players[seat].mode,'ready',label+' recovers');
    rows.push({id,seat,outcome,skinMotionM:peak.distance,samples:sampled.length,damage:loss});
   }
  }finally{actor.release();partner.release();}
 }
 assert.equal(rows.length,roster.length*6);
 t.diagnostic(JSON.stringify({cases:rows.length,roster:roster.length,
  minimumHandSkinMotionM:Math.min(...rows.map(r=>r.skinMotionM)),
  maximumHandSkinMotionM:Math.max(...rows.map(r=>r.skinMotionM)),
  minimumPresentedSamples:Math.min(...rows.map(r=>r.samples)),
  cpuFittedSkin:true,nativeGPU:false,liveBrowser:false}));
});
