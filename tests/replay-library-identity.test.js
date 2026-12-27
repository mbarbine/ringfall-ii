// tests/replay-library-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS,replayDescriptor} from '../src/replay-tape.js';
const start=1000000;
const tape=(createdAt=start,id='same')=>({schema:1,kind:'legacy-replay',id,v:39,createdAt,
  expiresAt:createdAt+REPLAY_RETENTION_MS,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
const deny=async()=>{throw Error('storage unavailable');};
const denied={put:deny,get:deny,list:deny};
const deferred=()=>{let resolve,reject;const promise=new Promise((ok,bad)=>{resolve=ok;reject=bad;});return {promise,resolve,reject};};
function durableStore(){
 const rows=new Map();
 return {rows,async put(t){const old=rows.get(t.id);if(old)return JSON.stringify(old)===JSON.stringify(t);rows.set(t.id,structuredClone(t));return true;},
  async get(id){return rows.has(id)?structuredClone(rows.get(id)):null;},async list(){return [...rows.values()].map(replayDescriptor);}};
}
function extend(t){t.createdAt+=1000;t.expiresAt+=1000;t.changes[0][1].act='punch';}
test('volatile save owns an immutable snapshot of the original command and retention window',async()=>{
 let now=start;const lib=createReplayLibrary({store:denied,now:()=>now});const input=tape();
 assert.deepEqual(await lib.save(input),{durable:false});extend(input);now=start+1000;
 const actual=await lib.get('same');assert.equal(actual.createdAt,start);assert.equal(actual.changes[0][1].act,'kick');
 now=start+REPLAY_RETENTION_MS;assert.equal(await lib.get('same'),null);
});
test('mutating a loaded volatile replay cannot renew or rewrite the saved tape',async()=>{
 let now=start;const lib=createReplayLibrary({store:denied,now:()=>now});await lib.save(tape());
 const loaded=await lib.get('same');extend(loaded);now+=1000;
 const again=await lib.get('same');assert.equal(again.expiresAt,start+REPLAY_RETENTION_MS);assert.equal(again.changes[0][1].act,'kick');
 now=start+REPLAY_RETENTION_MS;assert.equal(await lib.latest(),null);
});
test('a durable identity conflict never shadows the original tape or silently renews its deadline',async()=>{
 let now=start;const store=durableStore();await store.put(tape());const lib=createReplayLibrary({store,now:()=>now});
 now+=1000;await assert.rejects(lib.save(tape(now)),/identity conflict/i);
 const loaded=await lib.get('same');assert.equal(loaded.createdAt,start);assert.equal((await lib.list())[0].expiresAt,start+REPLAY_RETENTION_MS);
});
test('volatile duplicate identity is idempotent but incompatible same-id saves are rejected',async()=>{
 let now=start;const lib=createReplayLibrary({store:denied,now:()=>now});await lib.save(tape());await lib.save(tape());
 now+=1000;await assert.rejects(lib.save(tape(now)),/identity conflict/i);assert.equal((await lib.latest()).createdAt,start);
});
test('an async save does not allow caller mutation to cross the storage boundary',async()=>{
 const waiting=deferred(),input=tape(),now=start+1000;let submitted;
 const store={...denied,async put(value){await waiting.promise;submitted=structuredClone(value);return true;}};
 const lib=createReplayLibrary({store,now:()=>now});const save=lib.save(input);extend(input);waiting.resolve();
 assert.deepEqual(await save,{durable:true});assert.equal(submitted.createdAt,start);assert.equal(submitted.changes[0][1].act,'kick');
});
test('restored durable storage takes precedence over a conflicting fallback, for both list and get',async()=>{
 for(const listFirst of [true,false]){
  let available=false;const now=start+1000,store=durableStore();await store.put(tape());
  const lib=createReplayLibrary({now:()=>now,store:{put:deny,get:(...args)=>available?store.get(...args):deny(),list:(...args)=>available?store.list(...args):deny()}});
  await lib.save(tape(now));available=true;
  if(listFirst)assert.equal((await lib.list())[0].createdAt,start);
  assert.equal((await lib.get('same')).createdAt,start);
  available=false;assert.equal(await lib.get('same'),null);
 }
});
test('an identity conflict does not discard an unrelated usable fallback',async()=>{
 let now=start;const store=durableStore();await store.put(tape(start,'durable'));
 const lib=createReplayLibrary({store:{...store,put:t=>t.id==='other'?deny():store.put(t)},now:()=>now});
 await lib.save(tape(start,'other'));now+=1000;await assert.rejects(lib.save(tape(now,'durable')),/identity conflict/i);
 assert.equal((await lib.get('other')).id,'other');assert.equal((await lib.get('durable')).createdAt,start);
});
test('a failed store write resolving after expiry never installs a stale volatile tape',async()=>{
 let now=start;const waiting=deferred();const lib=createReplayLibrary({store:{...denied,put:()=>waiting.promise},now:()=>now});
 const saving=lib.save(tape());now+=REPLAY_RETENTION_MS;waiting.reject(Error('quota'));await saving;
 now=start+1;assert.equal(await lib.get('same'),null);
});
