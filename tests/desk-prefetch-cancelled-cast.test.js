// tests/desk-prefetch-cancelled-cast.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskPrefetch} from '../src/desk-prefetch.js';

function fixture(){
  const tasks=[],seen=[];
  let imports=0;
  const prefetch=createDeskPrefetch({schedule:run=>tasks.push(run),loadRuntime:async()=>{
    imports++;return async id=>seen.push(id);
  }});
  return {prefetch,tasks,seen,imports:()=>imports};
}

test('clearing the selection before deferred admission does not import the arena',async()=>{
  const {prefetch,tasks,seen,imports}=fixture();
  const first=prefetch.request({ids:['atlas']});
  const cleared=prefetch.request({ids:[]});
  assert.equal(cleared,first);
  tasks.shift()();await first;
  assert.equal(imports(),0);
  assert.deepEqual(seen,[]);
  const next=prefetch.request({ids:['dale']});
  tasks.shift()();await next;
  assert.deepEqual(seen,['dale']);
  assert.equal(imports(),1);
});

test('returning to an already warmed cast cancels an obsolete deferred import',async()=>{
  const {prefetch,tasks,seen,imports}=fixture();
  const first=prefetch.request({ids:['atlas']});
  tasks.shift()();await first;
  const next=prefetch.request({ids:['dale']});
  assert.equal(prefetch.request({ids:['atlas']}),next);
  tasks.shift()();await next;
  assert.equal(imports(),1);
  assert.deepEqual(seen,['atlas']);
});

test('returning to a mixed warmed and unwarmed cast still imports for the missing actor',async()=>{
  const {prefetch,tasks,seen,imports}=fixture();
  const first=prefetch.request({ids:['atlas']});tasks.shift()();await first;
  const next=prefetch.request({ids:['dale']});
  prefetch.request({ids:['atlas','chad']});tasks.shift()();await next;
  assert.equal(imports(),2);
  assert.deepEqual(seen,['atlas','chad']);
});
