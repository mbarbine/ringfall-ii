// tests/opening-fence-result.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {waitForOpeningFrame} from '../src/opening-frame.js';

function fixture(t,{polls=[0x911A],advance=16,lost=false,noFence=false,cancelAfter=Infinity,throwPoll=false}={}){
  let now=0,waits=0,reads=0;
  const calls=[],fence={};
  t.mock.method(performance,'now',()=>now);
  t.mock.method(globalThis,'setTimeout',(resolve,ms)=>{
    assert.equal(ms,16);waits++;now+=advance;queueMicrotask(resolve);
  });
  const gl={SYNC_GPU_COMMANDS_COMPLETE:0x9117,ALREADY_SIGNALED:0x911A,TIMEOUT_EXPIRED:0x911B,CONDITION_SATISFIED:0x911C,WAIT_FAILED:0x911D,
    fenceSync(condition,flags){assert.equal(condition,0x9117);assert.equal(flags,0);calls.push('fence');return noFence?null:fence;},
    isContextLost(){return lost===true || (lost==='after-wait'&&waits>0);},
    flush(){calls.push('flush');},
    clientWaitSync(sync,flags,timeout){assert.equal(sync,fence);assert.equal(flags,0);assert.equal(timeout,0);calls.push('poll');if(throwPoll)throw Error('GPU poll failed');return polls[Math.min(reads++,polls.length-1)];},
    deleteSync(sync){assert.equal(sync,fence);calls.push('delete');}
  };
  return {gl,current:()=>waits<cancelAfter,calls};
}
for(const code of [0x911A,0x911C])test(`GPU completion enum ${code} is explicit`,async t=>{
  const f=fixture(t,{polls:[0x911B,code]});
  const result=await waitForOpeningFrame(f.gl,f.current);
  assert.deepEqual(f.calls,['fence','flush','poll','poll','delete']);
  assert.deepEqual(result,{status:'signaled',elapsedMs:32,polls:2});
});
test('WAIT_FAILED cannot be counted as signaled readiness',async t=>{
  const f=fixture(t,{polls:[0x911D]});const result=await waitForOpeningFrame(f.gl,f.current);
  assert.deepEqual(f.calls,['fence','flush','poll','delete']);
  assert.deepEqual(result,{status:'wait-failed',elapsedMs:16,polls:1});
});
test('unknown driver response remains unverified',async t=>{
  const f=fixture(t,{polls:[-1]});const result=await waitForOpeningFrame(f.gl,f.current);
  assert.deepEqual(f.calls,['fence','flush','poll','delete']);
  assert.deepEqual(result,{status:'unknown-result',elapsedMs:16,polls:1});
});
test('deadline fallback is distinct from completion, with original cadence retained',async t=>{
  const f=fixture(t,{polls:[0x911B],advance:4000});const result=await waitForOpeningFrame(f.gl,f.current);
  assert.deepEqual(f.calls,['fence','flush','poll','poll','poll','delete']);
  assert.deepEqual(result,{status:'deadline',elapsedMs:12000,polls:3});
});
test('a delayed timer can observe completion after the original deadline without certifying timely readiness',async t=>{
  const f=fixture(t,{polls:[0x911A],advance:13000});const result=await waitForOpeningFrame(f.gl,f.current);
  assert.deepEqual(f.calls,['fence','flush','poll','delete']);
  assert.deepEqual(result,{status:'signaled-late',elapsedMs:13000,polls:1});
});
test('an unavailable fence and unsupported synchronization cannot certify readiness',async t=>{
  const f=fixture(t,{noFence:true});
  assert.deepEqual(await waitForOpeningFrame(f.gl,f.current),{status:'fence-unavailable',elapsedMs:0,polls:0});
  assert.deepEqual(f.calls,['fence']);
  assert.deepEqual(await waitForOpeningFrame({},f.current),{status:'unsupported',elapsedMs:0,polls:0});
});
test('leaving after one yield does not poll or leak a fence',async t=>{
  const f=fixture(t,{cancelAfter:1});const result=await waitForOpeningFrame(f.gl,f.current);
  assert.deepEqual(f.calls,['fence','flush','delete']);
  assert.deepEqual(result,{status:'canceled',elapsedMs:16,polls:0});
});
test('context loss before fence creation and during wait is not completion',async t=>{
  const f=fixture(t,{lost:'after-wait'});const result=await waitForOpeningFrame(f.gl,f.current);
  assert.deepEqual(f.calls,['fence','flush','delete']);
  assert.deepEqual(result,{status:'context-lost',elapsedMs:16,polls:0});
});
test('initial context loss never creates a fence',async t=>{
  const f=fixture(t,{lost:true});const result=await waitForOpeningFrame(f.gl,f.current);
  assert.deepEqual(f.calls,[]);assert.deepEqual(result,{status:'context-lost',elapsedMs:0,polls:0});
});
test('a genuine poll exception still propagates and releases exactly once',async t=>{
  const f=fixture(t,{throwPoll:true});await assert.rejects(waitForOpeningFrame(f.gl,f.current),/GPU poll failed/);
  assert.deepEqual(f.calls,['fence','flush','poll','delete']);
});
