// tests/chair-counter-receipts.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceSeat} from '../src/held-combat.js';

function fixture(slot,age,act,guard=true,stamina=80){
  const owner={slot,mode:'seating',age,x:0,z:0,outside:true,stamina:90};
  const rider={slot:1-slot,mode:'seated',age,x:0,z:1,outside:true,stamina,angle:0};
  const m={version:39,tick:101+age,options:{traversal:'climb-v1'},
    players:slot?[rider,owner]:[owner,rider],objects:[{kind:'chair',uses:3,
      seat:{t:100,owner:slot,rider:1-slot,angle:0,startX:0,startZ:0,turn:0}}]};
  const inputs={[slot]:{act,pressId:11},[1-slot]:{act:'grapple',guard,pressId:22}};
  const receipts=[],events=[];
  const api={state(f,mode,duration,targetAction,target){Object.assign(f,{mode,duration,age:0,target});},
    ready(f){f.mode='ready';},inputReceipt(f,t,cmd,status,reason){receipts.push([f.slot,t,cmd.pressId,cmd.act,status,reason]);},
    emit(m,type,f,p){const e={type,slot:f.slot,target:p.slot};events.push(e);return e;}};
  return {m,owner,rider,inputs,receipts,events,api};
}

for(const slot of [0,1])for(const age of [30,42])for(const act of ['punch','kick']){
  test(`chair counter accounts for simultaneous ${act}, seat ${slot}, age ${age}`,()=>{
    const {m,owner,rider,inputs,receipts,events,api}=fixture(slot,age,act);
    assert.equal(advanceSeat(m,inputs,api),3);
    assert.deepEqual(receipts.filter(r=>r[0]===slot),[[slot,m.tick,11,act,'rejected','busy']]);
    assert.deepEqual(receipts.filter(r=>r[0]===1-slot),[[1-slot,m.tick,22,'grapple','started','chair-counter']]);
    assert.equal(owner.mode,'stun');assert.equal(owner.duration,27);assert.equal(owner.stamina,90);
    assert.equal(rider.mode,'chair-turn');assert.equal(rider.duration,16);assert.equal(rider.stamina,72);
    assert.equal(m.objects[0].seat,null);assert.equal(m.objects[0].uses,3);
    assert.deepEqual(events,[{type:'chair-counter',slot:1-slot,target:slot,prop:'chair'}]);
    assert.equal(advanceSeat(m,inputs,api),0);assert.equal(receipts.length,2);
  });
}

test('counter without an owner action emits only the rider receipt',()=>{
  const {m,inputs,receipts,api}=fixture(0,35,null);
  assert.equal(advanceSeat(m,inputs,api),3);
  assert.deepEqual(receipts,[[1,m.tick,22,'grapple','started','chair-counter']]);
});

test('unavailable counter retains ordinary busy rejection for both presses',()=>{
  for(const [age,guard,stamina] of [[29,true,80],[43,true,80],[35,false,80],[35,true,7]]){
    const {m,rider,inputs,receipts,events,api}=fixture(0,age,'kick',guard,stamina);
    assert.equal(advanceSeat(m,inputs,api),3);
    assert.deepEqual(receipts,[[0,m.tick,11,'kick','rejected','busy'],[1,m.tick,22,'grapple','rejected','busy']]);
    assert.equal(rider.mode,'seated');assert.equal(rider.stamina,stamina);
    assert.ok(m.objects[0].seat);assert.ok(!events.some(e=>e.type==='chair-counter'));
  }
});

for(const slot of [0,1])test(`escape still accounts for both edges, seat ${slot}`,()=>{
  const {m,owner,rider,inputs,receipts,events,api}=fixture(slot,9,'punch');
  inputs[1-slot].act='dodge';
  assert.equal(advanceSeat(m,inputs,api),3);
  assert.deepEqual(receipts,[[slot,m.tick,11,'punch','rejected','busy'],[1-slot,m.tick,22,'dodge','started','escape']]);
  assert.equal(owner.mode,'stun');assert.equal(owner.duration,15);
  assert.equal(rider.mode,'ready');assert.equal(rider.stamina,80);
  assert.equal(m.objects[0].seat,null);assert.equal(m.objects[0].uses,3);
  assert.deepEqual(events,[{type:'escape',slot:1-slot,target:slot}]);
});
