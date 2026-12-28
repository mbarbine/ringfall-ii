// tests/replay-legacy-clock-rollback.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS,replayAvailable,replayDescriptor} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const legacy={v:39,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]]};
const dated={...legacy,schema:1,kind:'legacy-replay',id:'legacy-last',createdAt:start,expiresAt:deadline,highlights:[]};
function fixture(input,clock){
 let raw=JSON.stringify(input),writes=0;const rows=new Map();
 const storage={getItem:()=>raw,setItem(_key,value){raw=value;},removeItem(){raw=null;}};
 const store={async put(tape){writes++;rows.set(tape.id,structuredClone(tape));return true;},
  async get(id,at){const row=rows.get(id);if(row&&at>=row.expiresAt)rows.delete(id);return replayAvailable(row,at)?structuredClone(row):null;},
  async list(at){return [...rows.values()].filter(row=>replayAvailable(row,at)).map(replayDescriptor);}};
 return {library:createReplayLibrary({store,legacyStorage:storage,now:clock}),raw:()=>raw,writes:()=>writes};
}
test('a future-dated fallback is deferred intact until its original creation time',async()=>{
 let now=start-1;const f=fixture(dated,()=>now);
 assert.deepEqual(await f.library.list(),[]);assert.equal(f.raw(),JSON.stringify(dated));assert.equal(f.writes(),0);
 assert.equal(await f.library.get(dated.id),null);assert.equal(f.raw(),JSON.stringify(dated));
 now=start;assert.deepEqual(await f.library.get(dated.id),dated);assert.equal(f.raw(),null);assert.equal(f.writes(),1);
 now=deadline;assert.equal(await f.library.get(dated.id),null);
});
test('a deferred fallback that crosses its original deadline is removed without a write',async()=>{
 let now=start-1;const f=fixture(dated,()=>now);
 await f.library.list();assert.equal(f.raw(),JSON.stringify(dated));
 now=deadline;assert.equal(await f.library.get(dated.id),null);assert.equal(f.raw(),null);assert.equal(f.writes(),0);
});
test('an undated pre-upgrade tape uses the first observed monotonic migration time',async()=>{
 let calls=0;const f=fixture(legacy,()=>calls++===0?deadline:start-1);
 const row=await f.library.get('legacy-last');assert.equal(row?.createdAt,deadline);assert.equal(row.expiresAt,deadline+REPLAY_RETENTION_MS);assert.equal(f.writes(),1);
});
