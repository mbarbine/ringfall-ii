// tests/desk-prefetch-scheduler-recovery.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskPrefetch} from '../src/desk-prefetch.js';

test('a fresh selection immediately after a failed scheduler admission can warm',async()=>{
  const seen=[];let schedules=0;
  const prefetch=createDeskPrefetch({schedule:run=>{if(++schedules===1)throw Error('scheduler unavailable');run();},
    loadRuntime:async()=>async id=>seen.push(id)});
  const first=prefetch.request({ids:['atlas']});
  const second=prefetch.request({ids:['dale']});
  await Promise.all([first,second]);
  assert.equal(schedules,2);
  assert.deepEqual(seen,['dale']);
});

test('scheduler reentrancy shares the already reserved work slot',async()=>{
  let prefetch,joined,schedules=0,imports=0;const seen=[];
  prefetch=createDeskPrefetch({schedule:run=>{
    if(++schedules===1)joined=prefetch.request({ids:['dale']});
    run();
  },loadRuntime:async()=>{imports++;return async id=>seen.push(id);}});
  const first=prefetch.request({ids:['atlas']});
  await Promise.all([first,joined]);
  assert.equal(first,joined);
  assert.equal(schedules,1);
  assert.equal(imports,1);
  assert.deepEqual(seen,['dale']);
});

test('a scheduler that throws after calling back cannot warm stale work or clear a newer slot',async()=>{
  const seen=[];let schedules=0,imports=0;
  const prefetch=createDeskPrefetch({schedule:run=>{run();if(++schedules===1)throw Error('scheduler failed');},
    loadRuntime:async()=>{imports++;return async id=>seen.push(id);}});
  const first=prefetch.request({ids:['atlas']});
  const second=prefetch.request({ids:['dale']});
  await Promise.all([first,second]);
  assert.equal(schedules,2);
  assert.equal(imports,1);
  assert.deepEqual(seen,['dale']);
});

test('a failed scheduler does not automatically retry and a late callback stays inert',async()=>{
  let callback,schedules=0,imports=0;
  const prefetch=createDeskPrefetch({schedule:run=>{schedules++;callback=run;throw Error('no scheduler');},
    loadRuntime:async()=>{imports++;return async()=>{};}});
  await prefetch.request({ids:['atlas']});
  callback();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(schedules,1);
  assert.equal(imports,0);
});
