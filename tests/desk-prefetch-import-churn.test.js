// tests/desk-prefetch-import-churn.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskPrefetch} from '../src/desk-prefetch.js';

function fixture(){
  const seen=[];let fail,imports=0,active=true;
  const prefetch=createDeskPrefetch({active:()=>active,schedule:run=>run(),loadRuntime:async()=>{
    if(++imports===1)return new Promise((_,reject)=>{fail=reject;});
    return async id=>seen.push(id);
  }});
  return {prefetch,seen,imports:()=>imports,fail:()=>fail(Error('First runtime load failed')),hide:()=>{active=false;}};
}

test('a genuinely new cast selected during failed import still warms',async()=>{
  const f=fixture(),first=f.prefetch.request({ids:['atlas']});
  await Promise.resolve();
  assert.equal(f.prefetch.request({ids:['dale']}),first);
  f.fail();await first;
  assert.equal(f.imports(),2);
  assert.deepEqual(f.seen,['dale']);
});
test('repeated selection notifications do not retry a failed import',async()=>{
  const f=fixture(),first=f.prefetch.request({ids:['atlas','dale']});
  await Promise.resolve();
  f.prefetch.request({ids:['dale','atlas','atlas']});
  f.fail();await first;
  assert.equal(f.imports(),1);
  assert.deepEqual(f.seen,[]);
});
test('a cleared or inactive cast does not retry a failed import',async()=>{
  for(const deactivate of [false,true]){
    const f=fixture(),first=f.prefetch.request({ids:['atlas']});
    await Promise.resolve();
    f.prefetch.request({ids:deactivate?['dale']:[]});
    if(deactivate)f.hide();
    f.fail();await first;
    assert.equal(f.imports(),1);
  }
});
test('a second import failure is absorbed without an automatic retry loop',async()=>{
  const seen=[];let fail,imports=0;
  const prefetch=createDeskPrefetch({schedule:run=>run(),loadRuntime:async()=>{
    if(++imports===1)return new Promise((_,reject)=>{fail=reject;});
    if(imports===2)throw Error('Still unavailable');
    return async id=>seen.push(id);
  }});
  const first=prefetch.request({ids:['atlas']});await Promise.resolve();
  prefetch.request({ids:['dale']});fail(Error('Initial failure'));await first;
  assert.equal(imports,2);assert.deepEqual(seen,[]);
  await prefetch.request({ids:['dale']});assert.equal(imports,3);assert.deepEqual(seen,['dale']);
});
