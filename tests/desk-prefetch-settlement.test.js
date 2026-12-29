// tests/desk-prefetch-settlement.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskPrefetch} from '../src/desk-prefetch.js';

test('a new selection during completion of the last warmup is not lost', async()=>{
  const seen=[];
  let subsequent;
  const prefetch=createDeskPrefetch({schedule:run=>run(),loadRuntime:async()=>async id=>{
    seen.push(id);
    if(id==='atlas')queueMicrotask(()=>queueMicrotask(()=>{subsequent=prefetch.request({ids:['dale']});}));
  }});
  await prefetch.request({ids:['atlas']});
  await subsequent;
  assert.deepEqual(seen,['atlas','dale']);
});
