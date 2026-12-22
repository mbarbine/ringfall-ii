// tests/table-material.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {gripPolicy} from '../src/grip-policy.js';
import {landings} from '../src/carry.js';
import {landingContact,landingObstacle} from '../src/material-impact.js';

// Measure real break-to-floor intervals, including releases that clear the board.
const leads={powerbomb:14,running_powerslam:13,death_valley_driver:17,gorilla_press_slam:19,jackhammer:22};
function yard(seat,index){
  const lane=landings[index];
  const m=createMatch({mode:'singles',venue:'yard',ids:seat?['dale','chad']:['chad','dale'],
    seed:17,gripPolicy,spacing:'footwork-v3',directRoutes:'ring-v2'});
  const a=m.players[seat], b=m.players[1-seat];
  Object.assign(a,{x:m.table.x,z:m.table.z-1.7,angle:0});
  Object.assign(b,{x:m.table.x,z:m.table.z-.7,angle:Math.PI});
  const inputs={1:{act:'grapple'},4:{act:'prop'},33:{act:lane.act,guard:index>=4}};
  const tick=()=>step(m,{[seat]:inputs[m.tick+1]??{},[1-seat]:{}});
  return {m,a,b,tick};
}

for(const [index,lane] of landings.entries())for(const seat of [0,1]){
  test(`Yard table response · ${lane.id} from seat ${seat+1}`,()=>{
    const {m,a,b,tick}=yard(seat,index);
    const lead=leads[lane.id];
    let frames=0;
    while(m.tick<155){
      tick();
      if(!b.landed || b.mode!=='down' || frames>=12)continue;
      const hit=landingContact(m.events,b.slot,m.tick,b.age);
      assert.equal(hit?.move,lane.id);
      assert.equal(m.tick-hit.t,frames++);
      const breaks=m.events.filter(e=>e.type==='break');
      assert.equal(breaks.length,lead?1:0);
      if(lead){
        assert.equal(breaks[0].moveId,'env_table_crash');
        assert.equal(hit.t-breaks[0].t,lead);
      }
      assert.equal(landingObstacle(m.events,hit)?.kind,lead?'table':undefined);
    }
    assert.equal(frames,12);
    assert.equal(m.events.filter(e=>e.type==='throw').length,1);
    assert.equal(a.mode,'ready');
  });
}

test('descent is confined to the recorded throw, even with interleaved events',()=>{
  const hit=Object.freeze({type:'throw',attacker:0,defender:1,t:111,airTicks:48,outcome:'hit'});
  const board=Object.freeze({type:'break',slot:0,target:1,t:97,prop:'table',moveId:'env_table_crash'});
  const lift={type:'lift',slot:2,target:1,t:98};
  const other={...lift,target:3};
  const events=Object.freeze([board,other,hit]);
  assert.equal(landingObstacle(events,hit).kind,'table');
  for(const airTicks of [0,13,undefined,-1,NaN,Infinity,48.5,'48'])
    assert.equal(landingObstacle(events,{...hit,airTicks}),null);
  for(const change of [{t:70},{t:115},{slot:2},{target:3},{prop:'chair',moveId:'env_chair_crash'}])
    assert.equal(landingObstacle([{...board,...change},hit],hit),null);
  for(const type of ['lift','throw'])
    assert.equal(landingObstacle([board,{...lift,type},hit],hit),null);
  assert.equal(landingObstacle([{...board,t:111,prop:'chair',moveId:'env_chair_crash'},hit],hit).kind,'chair');
});

test('recorded table identity changes fitted recoil only with motion enabled',async()=>{
  const {fittedActor}=await import('../tools/grip-continuity.mjs');
  const {poseCard}=await import('../src/ensemble.js');
  const {Vector3}=await import('three');
  for(const seat of [0,1]){
    const {m,b,tick}=yard(seat,0);
    const frames=[];
    while(m.tick<123){
      tick();
      if(m.tick>=109)frames.push(structuredClone(m));
    }
    // Hide only the event tag in the presentation control. Keep identical
    // authority, broken table state, damage, clocks and fighter positions.
    function poses(mask,reduced){
      const actors=m.players.map(f=>fittedActor(f.id));
      try{
        return frames.map(snapshot=>{
          const copy=structuredClone(snapshot);
          if(mask)delete copy.events.find(e=>e.moveId==='env_table_crash').moveId;
          poseCard(actors,copy,true,reduced);
          return ['head','chest','leftHand','rightFoot'].map(key=>
            actors[b.slot].bones[key].getWorldPosition(new Vector3()));
        });
      }finally{for(const a of actors)a.release()}
    }
    for(const reduced of [false,true]){
      const table=poses(false,reduced),control=poses(true,reduced);
      const gaps=table.map((joints,i)=>Math.max(...joints.map((v,j)=>v.distanceTo(control[i][j]))));
      assert.ok(gaps.every(Number.isFinite));
      assert.deepEqual(gaps.slice(0,2),[0,0]);
      if(reduced)assert.equal(Math.max(...gaps),0);
      else assert.ok(Math.max(...gaps)>.001);
    }
  }
});
