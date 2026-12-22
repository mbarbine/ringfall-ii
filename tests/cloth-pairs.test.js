// tests/cloth-pairs.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {poseCard} from '../src/ensemble.js';
import {supportGrip} from '../src/grip-fit.js';
import {segmentGap} from '../src/joint-constraints.js';
import {throwStage} from '../src/performance.js';
import {meshPolicy} from '../src/support-map.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {gripSequence} from '../tools/grip-sequence.mjs';
import {measureCloth} from '../tools/cloth-intersections.mjs';

const current=m=>({...m,options:{...m.options,traversal:meshPolicy}});
const position=bone=>bone.getWorldPosition(new Vector3());

for(const [ids,slot] of [[['britt','justin'],0],[['gil','vex'],1]]){
  test('turning load clears the carrier and keeps both grips · '+ids[slot],async()=>{
    await preload(ids);
    const actors=ids.map(fittedActor),owner=actors[slot],other=actors[1-slot];
    const goal=new Vector3();
    let hands=0,steps=0;
    try{
      // Inspect fitted joints every tick, independently of cloth rendering.
      const wear=actors.map(a=>a.ringwear);
      for(const actor of actors)actor.ringwear=null;
      try{
        gripSequence('Throw',{ids,slot,until:85,observe(i,m,f){
          poseCard(actors,current(m));
          if(f.mode!=='throw'||throwStage(f)<.32||throwStage(f)>.55)return;
          const pelvis=position(owner.bones.pelvis),chest=position(owner.bones.chest);
          const soles=owner.contacts.map(c=>position(c.leg.tip).y-owner.root.position.y-c.ankle.y);
          assert.ok(Math.min(...soles)<.02,'both boots airborne at '+m.tick);
          if(Math.max(...soles)>.025)steps++;
          for(const [index,c] of owner.contacts.entries()){
            assert.ok(supportGrip(goal,owner,other,f,index));
            const hand=position(c.arm.tip);
            assert.ok(goal.distanceTo(hand)<.06,'missed grip at '+m.tick);
            assert.ok(segmentGap(hand,pelvis,chest)>.158,'buried wrist at '+m.tick);
            hands++;
          }
        }});
      }finally{actors.forEach((a,i)=>a.ringwear=wear[i]);}
      assert.equal(hands,32);
      assert.ok(steps>0);
    }finally{actors.forEach(a=>a.release());}
  });
}

test('a deep carry clears both outfits and a legacy draw restores the original skin weights',async()=>{
  const ids=['wrecking_ball','chelsea'];
  await preload(ids);
  const actors=ids.map(fittedActor);
  const attributes=actors[1].ringwear.cloth.geometry.attributes;
  const weights=attributes.skinWeight.array.slice(),indices=attributes.skinIndex.array.slice();
  let contacts=0,last;
  try{
    const result=gripSequence('Powerbomb',{ids,until:60,observe(i,m){
      if(i%3)return;
      last=m;
      poseCard(actors,current(m));
      if(i<18)return;
      const pair=actors.map(a=>a.ringwear.contact.pairContacts);
      assert.equal(pair[0],pair[1]);
      contacts+=pair[0];
      assert.deepEqual(measureCloth(actors),{self:0,waist:0,pair:0},'tick '+m.tick);
    }});
    assert.ok(contacts>0);
    assert.deepEqual(result.m,gripSequence('Powerbomb',{ids,until:60}).m);
    poseCard(actors,last);
    assert.deepEqual(attributes.skinWeight.array,weights);
    assert.deepEqual(attributes.skinIndex.array,indices);
    poseCard(actors,current(last),true,true);
    assert.ok(actors.every(a=>!a.ringwear.contact.sweep&&!a.ringwear.contact.pairContacts));
  }finally{actors.forEach(a=>a.release());}
});
