// tests/strike-contact-paint.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangePaint,impactPaintGate,impactPaintDeadline,movingStrikePaint} from '../src/combat-clock.js';
const dt=1/60,now=2000;
const moves={jab:{anticipationDuration:.1},roundhouse:{anticipationDuration:.2}};
function fixture(key,slot,outcome){
 const action=key==='P'?'jab':'roundhouse';
 const f={slot,mode:'attack',strikeKey:key,action,age:Math.ceil(moves[action].anticipationDuration*60),hit:outcome!=='miss'};
 const m={version:39,tick:70,phase:'live',players:[{slot:0,mode:'ready'},{slot:1,mode:'ready'}],events:[]};
 m.players[slot]=f;
 if(f.hit)m.events.push({t:m.tick,attacker:slot,outcome});
 return {m,f};
}
const paint=(m,painting=false,credit=0,seat=0,replay=null,network=null)=>exchangePaint(m,replay,network,moves,now,painting,credit,dt,seat);
for(const key of ['P','K'])for(const slot of [0,1])for(const outcome of ['hit','block','miss']){
 test(`${key} seat ${slot} ${outcome}: keep contact/full extension when catch-up could skip it`,()=>{
  const {m,f}=fixture(key,slot,outcome),before=structuredClone(m);
  const result=paint(m,false,0,slot);
  assert.equal(result?.resetInterpolation,true);
  assert.deepEqual(result.hold,{game:m,tick:m.tick,at:now,strikePose:true});
  assert.equal(impactPaintGate(result.hold,m,false,now+impactPaintDeadline-1,false,true),'wait');
  assert.equal(impactPaintGate(result.hold,m,false,now+impactPaintDeadline,false,true),'clear');
  assert.deepEqual(paint(m,true,0,slot),{resetInterpolation:true,hold:null},'no new wait on an already due render');
  assert.deepEqual(paint(m,true,2*dt,slot),result,'preserve due catch-up credit');
  assert.equal(paint(m,false,0,slot,{},null),null);
  assert.equal(paint(m,false,0,slot,null,{}),null);
  assert.equal(paint({...m,version:38},false,0,slot),null);
  assert.equal(paint({...m,phase:'result'},false,0,slot),null);
  assert.deepEqual(m,before,'presentation cannot alter authority or events');
  m.tick++;f.age++;
  assert.equal(paint(m,false,0,slot),null,'later recovery cannot latch the old pose');
  assert.equal(impactPaintGate(result.hold,m,false,now,false,true,true),'clear','old latch expires on the next tick');
 });
}
test('same-tick mixed contact produces only one latch and no synthetic events',()=>{
 const {m}=fixture('P',0,'hit'),{f}=fixture('K',1,'block');m.players[1]=f;m.events.push({t:m.tick,attacker:1,outcome:'block'});
 const before=structuredClone(m);
 assert.deepEqual(paint(m),{resetInterpolation:true,hold:{game:m,tick:m.tick,at:now,strikePose:true}});
 assert.deepEqual(m,before);
});
test('no latch for stale/foreign contact or unknown move; guard behavior is retained',()=>{
 const {m,f}=fixture('K',0,'hit');m.events[0].attacker=1;
 assert.equal(paint(m),null);m.events[0].attacker=0;m.events[0].t--;
 assert.equal(paint(m),null);f.hit=false;f.action='unregistered';
 assert.equal(paint(m),null);f.mode='ready';f.guard=true;f.guardStart=m.tick-3;
 assert.equal(paint(m)?.resetInterpolation,true);
});
test('moving punch and kick keep their original first-motion handoff',()=>{
 for(const key of ['P','K'])for(const slot of [0,1]){
  const {m,f}=fixture(key,slot,'miss');f.age=1;
  assert.deepEqual(movingStrikePaint(m,null,null,now,true,0,dt,slot),{resetInterpolation:true,hold:null});
  assert.equal(movingStrikePaint(m,null,null,now,false,0,dt,slot)?.hold.strikePose,true);
 }
});
