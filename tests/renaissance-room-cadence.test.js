import test from 'node:test';
import assert from 'node:assert/strict';
import {cadence,clockTag,readPulse,socketCadence,readBooking,showTag} from '../tools/renaissance/room-cadence.mjs';
import {RingRoom} from '../tools/renaissance/room-clock-worker.mjs';
import {RingRoom as Authority} from '../edge/worker.js';
import {createMatch} from '../src/simulation.js';

test('worker cadence keeps rare callbacks and flags separate clock regressions',()=>{
  const lines=[],mark=cadence(row=>lines.push(readPulse('[dev] '+clockTag+JSON.stringify(row))));
  mark(0,5000,0,0);mark(33,5033,1,0);mark(66,5066,3,0);
  mark(4699.125,9699,5,0);
  mark(4699.125,10000,17,1);
  mark(4698.3,10001,17,1);
  mark(9720,15040,17,1);
  assert.equal(lines.length,5);
  assert.deepEqual(lines[1],{sequence:2,wall:9699,tick:5,micros:4633125,dt:4633,absent:0,clockBack:0});
  assert.deepEqual(lines.map(r=>r.clockBack),[0,0,0,1,1]);
  assert.equal(lines[2].micros,0);
  assert.equal(lines[2].dt,301);
});
test('reporter admits only bounded numeric intervals',()=>{
  for(const bad of ['','room=abc','[1,2,3,4,5,6,7]','[0,1,2,3,4,0,0]',
    '[1,2,3,4,5,0,0,0]','[1,2,3,"anything",5,0,0]','[1,2,3,4,5,0,0]extra',
    '[1,2,3,4,5,0,0]\nsecret','[1,2,3,4,5,0,9007199254740992]', '0'.repeat(2000)])
    assert.equal(readPulse(clockTag+bad),null);
  assert.equal(readPulse('unrelated [1,2,3,4,5,0,0]'),null);
});
test('wire observation distinguishes delayed packets from a burst of recovered ticks and remains bounded',()=>{
  const c=socketCadence();
  c.frame(1000,7244);c.frame(5633,7248);c.frame(5634,7252);
  const sample=c.read();
  assert.deepEqual(sample.gaps,[{from:7244,to:7248,ms:4633,at:5633}]);
  sample.gaps[0].ms=0;
  for(let i=0;i<180;i++)c.frame(6134+i*500,7256+4*i);
  const after=c.read();
  assert.equal(after.total,183);assert.equal(after.reversals,0);
  assert.equal(after.maximum,4633);assert.equal(after.gaps[0].ms,4633);
  assert.equal(after.gaps.length,128);assert.equal(after.omitted,53);
});
test('failed instrumentation cannot extend leases or replace the room stepper',()=>{
  const original=new Authority({},{}),observed=new RingRoom({},{});
  for(const room of [original,observed]){
    room.match=createMatch({mode:'online',ids:['chad','dale']});
    room.inputs=[{x:1},{x:-1}];room.receivedAt=[40,540];room.presses=[[],[]];
  }
  observed.pulse=()=>{throw Error('closed observer');};
  for(const now of [1000,1040,1540]){
    original.expireInputs(now);observed.expireInputs(now);
    for(const k of ['match','inputs','receivedAt','presses'])assert.deepEqual(observed[k],original[k]);
  }
  assert.equal(observed.sendFrame,original.sendFrame);
  assert.equal(observed.fetch,original.fetch);
});

test('only bounded numeric completed channel attempts enter the observation',()=>{
  assert.deepEqual(readBooking('[dev] '+showTag+'[10,20,7,100,120,0]'),
    {start:10,end:20,sequence:7,current:100,next:120,failures:0});
  assert.equal(readBooking(showTag+'[10,20,8,0,0,1]').failures,1);
  for(const row of ['[12,11,1,13,14,0]','[10,12,1,20,18,0]','[10,20,5,0,0,0]',
    '[10,20,5,0,0,7]','[10,20,5,30,40,0,1]','[10,20,5,30,40,0] private','[1,2,3,4,5,"0"]'])
    assert.equal(readBooking(showTag+row),null);
});
