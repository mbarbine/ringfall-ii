// tests/replay-library-expiry-race.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary,indexedReplayStore} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS,replayAvailable,replayDescriptor} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const tape=(id='old',createdAt=start)=>({schema:1,kind:'legacy-replay',id,v:39,createdAt,
  expiresAt:createdAt+REPLAY_RETENTION_MS,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
const deferred=()=>{let resolve;const promise=new Promise(ok=>{resolve=ok;});return {promise,resolve};};
function fixture(){
 const rows=new Map(),calls=[];let now=start,offline=false,waitPut=null,waitGet=null,waitList=null;
 const online=()=>{if(offline)throw Error('storage unavailable');};
 const store={
  async put(value){online();const wait=waitPut;waitPut=null;if(wait)await wait.promise;online();
   const old=rows.get(value.id);if(old)return JSON.stringify(old)===JSON.stringify(value);
   rows.set(value.id,structuredClone(value));return true;},
  async get(id,at){online();calls.push(['get',id,at]);const old=rows.get(id);let value=null;
   if(old){if(replayAvailable(old,at))value=structuredClone(old);else rows.delete(id);}
   const wait=waitGet;waitGet=null;if(wait){wait.entered.resolve();await wait.promise;}online();return value;},
  async list(at){online();calls.push(['list',at]);const result=[];
   for(const [id,old] of rows){if(replayAvailable(old,at))result.push(replayDescriptor(old));else rows.delete(id);}
   const wait=waitList;waitList=null;if(wait){wait.entered.resolve();await wait.promise;}online();return result;}
 };
 return {rows,calls,store,library:createReplayLibrary({store,now:()=>now}),
  clock:value=>{now=value;},offline:value=>{offline=value;},
  holdPut(){return waitPut=deferred();},holdGet(){return waitGet={...deferred(),entered:deferred()};},holdList(){return waitList={...deferred(),entered:deferred()};}};
}
test('a successful durable write completing at expiry is purged and never reported retained',async()=>{
 const f=fixture(),wait=f.holdPut(),saving=f.library.save(tape());
 f.clock(deadline);wait.resolve();assert.deepEqual(await saving,{durable:false});
 assert.equal(f.rows.size,0);f.clock(start+1);assert.equal(await f.library.get('old'),null);
});
test('expiry observed after a delayed durable read triggers cleanup without reviving after rollback',async()=>{
 const f=fixture();await f.store.put(tape());await f.library.list();
 const wait=f.holdGet(),reading=f.library.get('old');await wait.entered.promise;
 f.clock(deadline);wait.resolve();assert.equal(await reading,null);assert.equal(f.rows.size,0);
 f.clock(start+1);assert.equal(await f.library.get('old'),null);
});
test('an expired row arriving in a delayed list is physically pruned while a newer tape is retained',async()=>{
 const f=fixture();await f.store.put(tape());await f.store.put(tape('new',start+1000));f.clock(start+1000);
 await f.library.list();const wait=f.holdList(),listing=f.library.list();await wait.entered.promise;
 f.clock(deadline);wait.resolve();assert.deepEqual((await listing).map(x=>x.id),['new']);
 assert.deepEqual([...f.rows.keys()],['new']);f.clock(start+1001);assert.deepEqual((await f.library.list()).map(x=>x.id),['new']);
});
test('an observed deadline during a storage outage cannot revive durable bytes on clock rollback',async()=>{
 const f=fixture();await f.store.put(tape());await f.library.list();f.clock(deadline);f.offline(true);
 assert.equal(await f.library.get('old'),null);assert.equal(f.rows.size,1);
 f.clock(start+1);f.offline(false);assert.equal(await f.library.get('old'),null);assert.equal(f.rows.size,0);
});

// Minimal asynchronous adapter fixture exercising the production transaction
// callbacks. This is not a browser or actual IndexedDB implementation.
function indexedFixture(initial){
 const rows=new Map(initial.map(value=>[value.id,structuredClone(value)]));
 const db={transaction(){
  const tx={objectStore(){return store;}};let pending=0;
  const schedule=fn=>{pending++;queueMicrotask(()=>{fn();if(--pending===0)queueMicrotask(()=>tx.oncomplete());});};
  const store={get(id){const req={};schedule(()=>{req.result=rows.get(id);req.onsuccess();});return req;},
   delete(id){rows.delete(id);},openCursor(){const req={},keys=[...rows.keys()];let i=0;
    const next=()=>schedule(()=>{const id=keys[i++];req.result=id===undefined?null:{value:rows.get(id),delete:()=>rows.delete(id),continue:next};req.onsuccess();});next();return req;}};
  return tx;
 }};
 const factory={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
 return {rows,store:indexedReplayStore(factory)};
}
test('an older cleanup cutoff hides but does not delete a future-dated valid replacement',async()=>{
 const f=indexedFixture([tape('replacement',deadline+1),tape('expired')]);
 assert.equal(await f.store.get('replacement',deadline),null);
 assert.deepEqual(await f.store.list(deadline),[]);
 assert.deepEqual([...f.rows.keys()],['replacement']);
 assert.equal((await f.store.get('replacement',deadline+1)).id,'replacement');
});
