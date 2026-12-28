// tests/replay-legacy-replacement.test.js — Recover newly observed dated legacy data without renewing it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS,replayAvailable,replayDescriptor} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const tape=(id,offset=0)=>({schema:1,kind:'legacy-replay',id,v:39,createdAt:start+offset,expiresAt:deadline+offset,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
function fixture(initial=null){
 let raw=initial&&JSON.stringify(initial),now=start+10,available=true,puts=0,hold=null;const rows=new Map();
 const legacyStorage={getItem:()=>raw,removeItem(){raw=null;},setItem(_key,value){raw=value;}};
 const store={async put(t){puts++;if(hold){const h=hold;hold=null;h.enter();await h.gate;}if(!available)throw Error('unavailable');rows.set(t.id,structuredClone(t));return true;},
  async get(id,at){const t=rows.get(id);if(t&&t.expiresAt<=at)rows.delete(id);return replayAvailable(t,at)?structuredClone(t):null;},
  async list(at){for(const [id,t] of rows)if(t.expiresAt<=at)rows.delete(id);return [...rows.values()].filter(t=>replayAvailable(t,at)).map(replayDescriptor);}};
 return {library:createReplayLibrary({store,legacyStorage,now:()=>now,maxRules:39}),rows,raw:()=>raw,replace:t=>{raw=JSON.stringify(t);},clock:at=>{now=at;},puts:()=>puts,available:v=>{available=v;},delay(){let enter,release;const started=new Promise(r=>{enter=r;}),gate=new Promise(r=>{release=r;});hold={enter,gate};return {started,release};}};
}
test('a dated recording arriving after an initially empty migration is recovered at its original deadline',async()=>{
 const f=fixture();assert.deepEqual(await f.library.list(),[]);const t=tape('late');f.replace(t);
 assert.deepEqual(await f.library.get(t.id),t);assert.equal(f.raw(),null);assert.equal(f.puts(),1);
 f.clock(deadline);assert.equal(await f.library.get(t.id),null);assert.equal(f.rows.size,0);
});
test('a dated replacement arriving during migration is preserved and recovered on a later access',async()=>{
 const f=fixture(tape('first')),h=f.delay(),pending=f.library.list();await h.started;
 const next=tape('replacement',1);f.replace(next);h.release();await pending;
 assert.equal(f.raw(),JSON.stringify(next));assert.deepEqual(await f.library.get(next.id),next);
 assert.equal(f.raw(),null);assert.equal(f.puts(),2);assert.equal(f.rows.size,2);
});
test('an unchanged failed dated migration is not retried on repeated reads',async()=>{
 const t=tape('retry'),f=fixture(t);f.available(false);assert.deepEqual(await f.library.get(t.id),t);
 await f.library.list();await f.library.get(t.id);assert.equal(f.puts(),1);assert.equal(f.raw(),JSON.stringify(t));
});
test('a late undated payload is preserved without assigning a fresh retention window',async()=>{
 const f=fixture();await f.library.list();const old={v:39,options:tape('old').options,changes:[[0,{act:'kick'}]]};f.replace(old);
 assert.deepEqual(await f.library.list(),[]);assert.equal(f.raw(),JSON.stringify(old));assert.equal(f.puts(),0);
});
test('a get started during migration recovers the dated replacement it observes',async()=>{
 const f=fixture(tape('first')),h=f.delay(),pending=f.library.list();await h.started;
 const next=tape('next',1);f.replace(next);const reading=f.library.get(next.id);h.release();await pending;
 assert.deepEqual(await reading,next);assert.equal(f.raw(),null);assert.equal(f.puts(),2);
});
test('concurrent callers recover a replacement once after the pending migration settles',async()=>{
 const f=fixture(tape('first')),h=f.delay(),pending=f.library.list();await h.started;
 const next=tape('next',1);f.replace(next);const reads=[f.library.get(next.id),f.library.get(next.id)];h.release();await pending;
 assert.deepEqual(await Promise.all(reads),[next,next]);assert.equal(f.puts(),2);assert.equal(f.raw(),null);
});
