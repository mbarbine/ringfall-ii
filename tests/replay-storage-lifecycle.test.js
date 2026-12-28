// tests/replay-storage-lifecycle.test.js — Exercise delayed and abandoned IndexedDB opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedReplayStore} from '../src/replay-library.js';

function fixture(){
  const requests=[];
  const store=indexedReplayStore({open(name,version){
    assert.equal(name,'ringfall2-replays');assert.equal(version,1);
    const request={};requests.push(request);return request;
  }});
  function database(){
    let closed=false,closes=0,transactions=0;
    const db={
      get closes(){return closes;},get transactions(){return transactions;},
      close(){closed=true;closes++;},
      terminate(){closed=true;db.onclose?.();},
      transaction(name,mode){
        if(closed)throw Error('Database connection is closed');
        assert.equal(name,'tapes');assert.equal(mode,'readwrite');transactions++;
        const tx={objectStore(){return {get(){
          const r={result:undefined};
          queueMicrotask(()=>{r.onsuccess();tx.oncomplete();});return r;
        }};}};return tx;
      },
    };return db;
  }
  const read=()=>store.get('missing',1);
  const success=(request,db=database())=>{request.result=db;request.onsuccess();return db;};
  return {requests,read,success,database};
}

test('simultaneous readers share an open and continue using its connection',async()=>{
  const f=fixture(),a=f.read(),b=f.read();assert.equal(f.requests.length,1);
  const db=f.success(f.requests[0]);assert.deepEqual(await Promise.all([a,b]),[null,null]);
  assert.equal(await f.read(),null);assert.equal(f.requests.length,1);assert.equal(db.transactions,3);
});
test('a blocked open that succeeds late closes the abandoned connection without invalidating its replacement',async()=>{
  const f=fixture(),first=f.read(),request=f.requests[0];request.onblocked();
  await assert.rejects(first,/upgrade blocked/);
  const second=f.read(),live=f.success(f.requests[1]);assert.equal(await second,null);
  const abandoned=f.success(request);assert.equal(abandoned.closes,1);
  abandoned.onversionchange?.();assert.equal(await f.read(),null);
  assert.equal(f.requests.length,2);assert.equal(live.closes,0);assert.equal(live.transactions,2);
});
test('unexpected IndexedDB closure clears the cached connection and reopens on next access',async()=>{
  const f=fixture(),first=f.read(),old=f.success(f.requests[0]);assert.equal(await first,null);
  old.terminate();const next=f.read();void next.catch(()=>{});
  assert.equal(f.requests.length,2);
  const fresh=f.success(f.requests[1]);assert.equal(await next,null);assert.equal(fresh.transactions,1);
});
test('stale version-change events cannot invalidate a newer connection',async()=>{
  const f=fixture(),first=f.read(),old=f.success(f.requests[0]);assert.equal(await first,null);
  old.onversionchange();const second=f.read(),live=f.success(f.requests[1]);assert.equal(await second,null);
  old.onversionchange();const third=f.read();void third.catch(()=>{});
  assert.equal(f.requests.length,2);assert.equal(await third,null);assert.equal(live.transactions,2);
});
test('ordinary open failure clears the cache so a retry can succeed',async()=>{
  const f=fixture(),first=f.read();f.requests[0].error=Error('storage denied');f.requests[0].onerror();
  await assert.rejects(first,/storage denied/);
  const second=f.read();assert.equal(f.requests.length,2);f.success(f.requests[1]);assert.equal(await second,null);
});

test('a closing connection rejects the current operation and reopens on the next access',async()=>{
  const f=fixture(),first=f.read(),old=f.success(f.requests[0]);assert.equal(await first,null);
  old.transaction=()=>{throw new DOMException('Connection is closing','InvalidStateError');};
  await assert.rejects(f.read(),{name:'InvalidStateError'});assert.equal(f.requests.length,1);
  const next=f.read();void next.catch(()=>{});assert.equal(f.requests.length,2);
  const fresh=f.success(f.requests[1]);assert.equal(await next,null);assert.equal(fresh.transactions,1);
});
test('concurrent operations on a closing connection fail without automatic reopen or stale reuse',async()=>{
  const f=fixture(),first=f.read(),old=f.success(f.requests[0]);assert.equal(await first,null);
  old.transaction=()=>{throw new DOMException('Connection is closing','InvalidStateError');};
  const results=await Promise.allSettled([f.read(),f.read()]);
  assert.deepEqual(results.map(r=>[r.status,r.reason?.name]),[['rejected','InvalidStateError'],['rejected','InvalidStateError']]);
  assert.equal(f.requests.length,1);const next=f.read();void next.catch(()=>{});assert.equal(f.requests.length,2);
  f.success(f.requests[1]);assert.equal(await next,null);
});
test('a transaction error unrelated to connection state does not invalidate a usable database',async()=>{
  const f=fixture(),first=f.read(),db=f.success(f.requests[0]);assert.equal(await first,null);
  const original=db.transaction;db.transaction=()=>{throw new DOMException('Missing store','NotFoundError');};
  await assert.rejects(f.read(),{name:'NotFoundError'});db.transaction=original;
  assert.equal(await f.read(),null);assert.equal(f.requests.length,1);
});
