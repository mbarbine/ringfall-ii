// tests/opening-frame.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {waitForOpeningFrame,createTouchFrameYield} from '../src/opening-frame.js';

test('only slow touch draws yield once after presentation without delaying another card',()=>{
  const gate=createTouchFrameYield(),card={};
  gate.submitted(card,.25);
  assert.equal(gate.defer(card,300),false);
  gate.submitted(card,1.2);
  assert.equal(gate.defer(card,1500),true);
  assert.equal(gate.defer(card,1544),true);
  assert.equal(gate.defer(card,1545),false);
  assert.equal(gate.defer(card,1560),false);
  for(const other of [null,{}]){
    gate.submitted(card,.26);
    assert.equal(gate.defer(other,1800),false);
    assert.equal(gate.defer(card,1801),false);
  }
});

function device(){
  const calls=[],fence={};
  const gl={
    SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,
    fenceSync(condition,flags){
      assert.equal(condition,1);
      assert.equal(flags,0);
      calls.push('fence');
      return fence;
    },
    isContextLost(){return !!this.lost},
    flush(){calls.push('flush')},
    clientWaitSync(sync,flags,timeout){
      assert.equal(sync,fence);
      assert.equal(flags,0);
      assert.equal(timeout,0);
      calls.push('poll');
      return calls.length===3?this.TIMEOUT_EXPIRED:3;
    },
    deleteSync(sync){assert.equal(sync,fence);calls.push('delete')},
  };
  return {gl,calls};
}

test('opening waits asynchronously for the arena without blocking the input thread',async()=>{
  const {gl,calls}=device();
  const done=waitForOpeningFrame(gl,()=>true);
  assert.deepEqual(calls,['fence','flush']);
  await done;
  assert.deepEqual(calls,['fence','flush','poll','poll','delete']);
});

for(const reason of ['leave','loss'])test('opening releases its fence on '+reason,async()=>{
  const {gl,calls}=device();
  let current=true;
  const done=waitForOpeningFrame(gl,()=>current);
  if(reason==='loss')gl.lost=true;
  else current=false;
  await done;
  assert.deepEqual(calls,['fence','flush','delete']);
});

test('unsupported sync and failed polls never trap the loading screen',async()=>{
  const {gl,calls}=device();
  await waitForOpeningFrame({},()=>true);
  await waitForOpeningFrame({...gl,fenceSync:()=>null},()=>true);
  assert.deepEqual(calls,[]);
  gl.clientWaitSync=()=>-1;
  await waitForOpeningFrame(gl,()=>true);
  assert.deepEqual(calls,['fence','flush','delete']);
});
