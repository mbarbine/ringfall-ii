// tests/corner-cable-contact.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createMatch,step} from '../src/simulation.js';
import {venues} from '../src/league.js';
import {cornerContactTargets} from '../src/corner-contact-targets.js';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';

// Measure the resolved wrist at the actual cable, independently of the
// blended solver goal. A nonzero fit weight alone can hide a missed reach.
for(const id of ['atlas','chelsea','chad','wrecking_ball']){
 test(id+' reaches both cable spans and releases the hands at the top',async()=>{
  const ids=[id,'dale'],v=venues.dome;
  await preload(ids);
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const m=createMatch({mode:'singles',venue:'dome',seed:17,ids});
   const [f,p]=m.players,rigs=ids.map(fittedActor),actor=rigs[0];
   actor.qualification={};
   try{
    Object.assign(f,{x:sx*(v.x-.22),z:sz*(v.z-.22),angle:Math.atan2(-sx,-sz)});
    Object.assign(p,{x:0,z:0});
    poseCard(rigs,m);
    const nearest=new Map([[-1,Infinity],[1,Infinity]]);
    let supported=0;
    for(let tick=0;tick<=20;tick++){
     step(m,{0:tick?{}:{act:'action'},1:{}});
     assert.equal(f.mode,'perched');
     poseCard(rigs,m);
     const contacts=actor.qualification.cornerSupport;
     const marks=cornerContactTargets(v,f,actor.motion.lead);
     for(const {side,arm} of actor.contacts){
      const {x,y,z}=marks.find(mark=>mark.side===side).hand;
      const wrist=arm.tip.getWorldPosition(new Vector3());
      const gap=wrist.distanceTo(new Vector3(x,y,z));
      if(contacts.some(c=>c.kind==='hand' && c.side===side && c.weight>0)){
       nearest.set(side,Math.min(nearest.get(side),gap));
       if(gap<.033 && contacts.some(c=>c.kind==='boot' && c.weight>.5))supported++;
      }
     }
    }
    assert.ok(supported>0,'no wrist within 33 mm of a cable during a supported step');
    for(const gap of nearest.values())assert.ok(gap<.09,'wrist never reached its span, gap '+gap);
    assert.deepEqual(actor.qualification.cornerSupport.map(c=>c.kind),['boot','boot']);
   }finally{for(const rig of rigs)rig.release()}
  }
 });
}

test('outer edge of the climb zone plants both boots and releases smoothly into a dive',()=>{
 const ids=['chad','dale'],v=venues.dome;
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const m=createMatch({mode:'singles',venue:'dome',seed:17,ids});
  const [f,p]=m.players,rigs=ids.map(fittedActor),actor=rigs[0];
  try{
   Object.assign(f,{x:sx*(v.x-.63),z:sz*(v.z-.63),angle:Math.atan2(-sx,-sz)});
   Object.assign(p,{x:0,z:0});
   for(let tick=0;tick<=21;tick++){
    step(m,{0:tick?{}:{act:'action'},1:{}});
    poseCard(rigs,m);
   }
   assert.equal(f.mode,'perched');
   const marks=cornerContactTargets(v,f,actor.motion.lead);
   for(const c of actor.contacts){
    const t=marks.find(m=>m.side===c.side).foot;
    const goal=new Vector3(t.x,t.y+c.ankle.y,t.z);
    assert.ok(c.leg.tip.getWorldPosition(new Vector3()).distanceTo(goal)<.04);
   }
   const last=actor.root.position.clone();
   step(m,{0:{act:'kick'},1:{}});
   assert.equal(f.mode,'attack');
   poseCard(rigs,m);
   assert.ok(actor.root.position.distanceTo(last)<.15);
  }finally{rigs.forEach(a=>a.release());}
 }
});
