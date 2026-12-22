// tests/rig-geometry.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {poseCard} from '../src/ensemble.js';
import {meshPolicy} from '../src/support-map.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {measurePair,geometryStrikes,poseGeometry} from '../tools/rig-geometry.mjs';

test('rendering ringwear and measuring only bones produce the same transforms across contact',async()=>{
  const all=geometryStrikes(false),close=geometryStrikes(true);
  assert.ok(close.length>0 && close.length<all.length);
  for(const ids of [['chad','dale'],['chelsea','atlas'],['atlas','chelsea']]){
    await preload(ids);
    const full=ids.map(fittedActor),measured=ids.map(fittedActor);
    for(const actor of measured)actor.ringwear=null;
    let ticks=0;
    try{
      for(const [range,strikes] of [[.74,close.slice(0,2)],[1.1,all.filter(s=>['headbutt','jab','right_hook','front_kick','rio_roundhouse'].includes(s.id))]]){
        assert.equal(strikes.length,range===.74?2:5);
        const distances=measurePair(ids,full,strikes,[range],(actors,m)=>{
          poseCard(actors,m);
          poseGeometry(measured,m);
          for(const [i,actor] of actors.entries()){
            actor.root.updateWorldMatrix(true,true);
            for(const [name,bone] of Object.entries(actor.bones))
              assert.deepEqual(measured[i].bones[name].matrixWorld.elements,bone.matrixWorld.elements,ids+' '+name+' '+m.tick);
          }
          ticks++;
        },meshPolicy);
        assert.equal(distances.length,strikes.length);
      }
      assert.ok(ticks>70);
    }finally{for(const a of [...full,...measured])a.release()}
  }
});

test('rushing arms, short reach and high knees meet the receiver on the first damage frame in full gear',async()=>{
  const strikes=geometryStrikes(false);
  for(const [attacker,receiver,move,limit] of [
    ['holly_claw','john','running_uppercut',.21],
    ['john','holly_claw','running_uppercut',.21],
    ['john','holly_claw','diving_forearm',.21],
    ['john','mondo','diving_forearm',.21],
    ['dale','atlas','shining_wizard_kick',.21],
    ['britt','justin','jumping_knee',.215],
    ['gil','justin','high_punch',.215],
  ]){
    const ids=[attacker,receiver];
    await preload(ids);
    const actors=ids.map(fittedActor);
    try{
      const [gap]=measurePair(ids,actors,[strikes.find(s=>s.id===move)],[1.1],(pair,m)=>{
        poseCard(pair,m);
        if(m.players[0].hit){
          assert.ok(m.players[1].hp<100,move);
          assert.ok(m.events.some(e=>e.move===move && e.t===m.tick && e.outcome==='hit'),move);
        }
      },meshPolicy);
      assert.ok(gap<limit,ids+' '+move+' gap '+gap);
    }finally{for(const a of actors)a.release()}
  }
});
