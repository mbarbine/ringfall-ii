// tests/mat-contact-paint.test.js
// Resolve presentation only from an existing authority contact record.
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangePaint,impactPaintGate,impactPaintDeadline} from '../src/combat-clock.js';
const dt=1/60,now=2000;
const moves=['ground','ground_punch','ground_head_bop','standing_stomp','knee_drop','seated_kick','rolling_elbow','senton','elbow_drop','leg_drop','head_plunge','pull_out'];
function fixture(move,seat,outcome,eventMove=move){
  const a={slot:seat,mode:'mat',action:move,target:1-seat,age:24,matPlay:{id:move}};
  const b={slot:1-seat,mode:'grounded',action:move,target:seat,age:24};
  const m={version:39,phase:'live',tick:100,players:seat?[b,a]:[a,b],events:[{mat:true,t:100,attacker:seat,defender:1-seat,move:eventMove,outcome}]};
  return {m,a,b};
}
const paint=(m,painting=false,credit=0,replay=null,network=null)=>exchangePaint(m,replay,network,{},now,painting,credit,dt);
for(const move of moves){
  test(`${move}: both seats preserve only the recorded contact or evade tick`,()=>{
    for(const seat of [0,1])for(const outcome of ['hit','block','evade']){
      const {m}=fixture(move,seat,outcome),before=structuredClone(m);
      const pose=paint(m);
      assert.deepEqual(pose,{resetInterpolation:true,hold:{game:m,tick:m.tick,at:now,strikePose:true}});
      assert.deepEqual(paint(m,true,0),{resetInterpolation:true,hold:null});
      assert.deepEqual(paint(m,true,dt*2),pose);
      assert.equal(impactPaintGate(pose.hold,m,false,now+impactPaintDeadline-1,false,true),'wait');
      assert.equal(impactPaintGate(pose.hold,m,false,now+impactPaintDeadline,false,true),'clear');
      assert.deepEqual(m,before,'never mutate recorded outcome, participants or cost');
      m.tick++;
      assert.equal(paint(m),null);assert.equal(impactPaintGate(pose.hold,m,false,now,false,true,true),'clear');
    }
  });
}
test('mounted contact uses the recorded move while the paired mount action remains active',()=>{
  for(const seat of [0,1])for(const eventMove of ['mount','mat_body_hook','mat_right','mat_left']){
    const {m}=fixture('mount',seat,'hit',eventMove);
    assert.equal(paint(m)?.resetInterpolation,true);
  }
});
test('no latch for stale, foreign, unpaired, non-contact or historical data; room and replay clocks stay isolated',()=>{
  const changes=[(m,a,b)=>m.events[0].t--,(m,a,b)=>m.events[0].t++,m=>m.events[0].mat=false,m=>m.events[0].attacker=1,m=>m.events[0].defender=0,m=>m.events[0].move='jab',m=>m.events[0].outcome=undefined,m=>m.events=[],(m,a)=>a.matPlay=null,(m,a)=>a.mode='ready',(m,a)=>a.target=undefined,m=>m.version=38,m=>m.phase='result'];
  for(const change of changes){const {m,a,b}=fixture('standing_stomp',0,'hit');change(m,a,b);assert.equal(paint(m),null);}
  const {m}=fixture('standing_stomp',0,'block');
  assert.equal(paint(m,false,0,{},null),null);assert.equal(paint(m,false,0,null,{}),null);
});
