// tests/replay-durable-save-expiry.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary,indexedReplayStore} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const tape=(id,offset=0)=>({schema:1,kind:'legacy-replay',id,v:39,createdAt:start+offset,expiresAt:deadline+offset,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
// Transaction callback fixture, not native IndexedDB.
function fixture(initial,at=deadline){
 const rows=new Map(initial.map(t=>[t.id,t]));let now=at,cursors=0;
 const database={transaction(){
  let pending=0;const tx={objectStore:()=>store};
  const schedule=fn=>{pending++;queueMicrotask(()=>{fn();if(--pending===0)queueMicrotask(()=>tx.oncomplete());});};
  const store={get(id){const r={};schedule(()=>{r.result=rows.get(id);r.onsuccess();});return r;},
   add(t){rows.set(t.id,t);},delete(id){rows.delete(id);},openCursor(){cursors++;const r={},keys=[...rows.keys()];let i=0;
    const next=()=>schedule(()=>{const id=keys[i++];r.result=id===undefined?null:{value:rows.get(id),delete:()=>rows.delete(id),continue:next};r.onsuccess();});next();return r;}};
  return tx;
 }};
 const factory={open(){const r={result:database};queueMicrotask(()=>r.onsuccess());return r;}};
 const store=indexedReplayStore(factory);
 return {rows,store,library:createReplayLibrary({store,now:()=>now}),clock:v=>{now=v;},cursors:()=>cursors};
}
test('saving a new tape physically prunes unrelated expired durable rows without listing the library',async()=>{
 const f=fixture([tape('expired'),tape('live',10),tape('future',REPLAY_RETENTION_MS+10)]);
 assert.deepEqual(await f.library.save(tape('new',5)),{durable:true});
 assert.deepEqual([...f.rows.keys()],['live','future','new']);assert.equal(f.cursors(),1);
});
test('a conflicting save still removes expired rows and preserves the existing identity',async()=>{
 const f=fixture([tape('expired'),tape('same',10)]);
 await assert.rejects(f.library.save(tape('same',5)),/identity conflict/);
 assert.deepEqual([...f.rows.keys()],['same']);assert.equal(f.rows.get('same').createdAt,start+10);
});
test('a delayed durable sweep crossing another known deadline performs a bounded follow-up',async()=>{
 let now=deadline;const f=fixture([tape('expired'),tape('next',1),tape('live',10)]);
 const calls=[];const store={...f.store,async prune(at){calls.push(at);const result=await f.store.prune(at);now=deadline+1;return result;}};
 const lib=createReplayLibrary({store,now:()=>now});
 assert.deepEqual(await lib.save(tape('new',10)),{durable:true});
 assert.deepEqual(calls,[deadline,deadline+1]);assert.deepEqual([...f.rows.keys()],['live','new']);
});
test('the just-saved tape is not reported durable if it expires during the sweep',async()=>{
 let now=deadline;const f=fixture([tape('expired')]);
 const store={...f.store,async prune(at){const result=await f.store.prune(at);now=deadline+1;return result;}};
 const lib=createReplayLibrary({store,now:()=>now});
 assert.deepEqual(await lib.save(tape('new',1)),{durable:false});assert.equal(f.rows.size,0);
});
test('reading a live replay physically prunes unrelated expired durable rows',async()=>{
 const f=fixture([tape('expired'),tape('live',10),tape('future',REPLAY_RETENTION_MS+10)]);
 assert.equal((await f.library.get('live')).id,'live');
 assert.deepEqual([...f.rows.keys()],['live','future']);assert.equal(f.cursors(),1);
});
test('a missing replay read still prunes unrelated expired durable rows',async()=>{
 const f=fixture([tape('expired'),tape('live',10)]);
 assert.equal(await f.library.get('missing'),null);
 assert.deepEqual([...f.rows.keys()],['live']);assert.equal(f.cursors(),1);
});
test('a requested replay expiring during the read sweep is not returned',async()=>{
 let now=deadline;const f=fixture([tape('expired'),tape('requested',1),tape('live',10)]);
 const calls=[];const store={...f.store,async prune(at){calls.push(at);const result=await f.store.prune(at);now=deadline+1;return result;}};
 const lib=createReplayLibrary({store,now:()=>now});
 assert.equal(await lib.get('requested'),null);
 assert.deepEqual(calls,[deadline,deadline+1]);assert.deepEqual([...f.rows.keys()],['live']);
});
test('a failed read does not initiate another storage operation',async()=>{
 let calls=0;const store={async get(){throw Error('unavailable');},async prune(){calls++;}};
 const lib=createReplayLibrary({store,now:()=>deadline});
 assert.equal(await lib.get('missing'),null);assert.equal(calls,0);
});
// A rejected admission is still an observed retention boundary. Never write the
// rejected tape, but purge expired rows and preserve live/future identities.
for(const offset of [0,REPLAY_RETENTION_MS+1])test(`rejected save at offset ${offset} sweeps expired durable rows`,async()=>{
 const f=fixture([tape('expired'),tape('live',10),tape('future',REPLAY_RETENTION_MS+10)]);
 await assert.rejects(f.library.save(tape('rejected',offset)),/Replay is expired/);
 assert.deepEqual([...f.rows.keys()],['live','future']);assert.equal(f.cursors(),1);
});
test('rejected save sweeps deadlines crossed during the cleanup transaction',async()=>{
 let now=deadline;const f=fixture([tape('expired'),tape('next',1),tape('live',10)]);
 const calls=[];const store={...f.store,async prune(at){calls.push(at);const result=await f.store.prune(at);now=deadline+1;return result;}};
 const lib=createReplayLibrary({store,now:()=>now});
 await assert.rejects(lib.save(tape('rejected')), /Replay is expired/);
 assert.deepEqual(calls,[deadline,deadline+1]);assert.deepEqual([...f.rows.keys()],['live']);
});
// Preflight failures must still enforce retention, without admitting rejected data.
for(const [label,invalid,reason] of [
 ['invalid header',()=>({...tape('rejected',5),changes:null}),/Invalid replay header/],
 ['uncloneable input',()=>({...tape('rejected',5),extra:()=>{}}),{name:'DataCloneError'}],
])test(`${label} rejects without leaving expired durable or dated fallback records`,async()=>{
 const f=fixture([tape('expired'),tape('live',10),tape('future',REPLAY_RETENTION_MS+10)]);
 let raw=JSON.stringify(tape('legacy'));const legacyStorage={getItem:()=>raw,removeItem(){raw=null;}};
 const lib=createReplayLibrary({store:f.store,legacyStorage,now:()=>deadline});
 await assert.rejects(lib.save(invalid()),reason);
 assert.deepEqual([...f.rows.keys()],['live','future']);assert.equal(raw,null);assert.equal(f.cursors(),1);
});
test('preflight volatile identity conflict prunes unrelated expired durable rows without a put',async()=>{
 const f=fixture([tape('expired'),tape('live',10)]);let now=deadline-1,puts=0;
 const store={...f.store,async put(t){puts++;if(puts===1)throw Error('unavailable');return f.store.put(t);}};
 const lib=createReplayLibrary({store,now:()=>now});
 assert.deepEqual(await lib.save(tape('volatile',10)),{durable:false});
 // The original fallback is live across the expiry of the unrelated row.
 now=deadline;
 await assert.rejects(lib.save(tape('volatile',11)),/identity conflict/);
 assert.equal(puts,1);assert.deepEqual([...f.rows.keys()],['live']);assert.equal(f.cursors(),1);
 assert.equal((await lib.get('volatile')).createdAt,start+10);
});
test('invalid admission prunes known deadlines crossed during cleanup without storing input',async()=>{
 let now=deadline;const f=fixture([tape('expired'),tape('next',1),tape('live',10)]);
 const calls=[];const store={...f.store,async prune(at){calls.push(at);const result=await f.store.prune(at);now=deadline+1;return result;}};
 const lib=createReplayLibrary({store,now:()=>now});
 await assert.rejects(lib.save({...tape('rejected',10),changes:null}),/Invalid replay header/);
 assert.deepEqual(calls,[deadline,deadline+1]);assert.deepEqual([...f.rows.keys()],['live']);
});
// The final legacy cleanup observes the clock again after the durable result
// is decided. That observed deadline must apply to the result as well.
test('a deadline observed at final save cleanup cannot report durable retention',async()=>{
 const f=fixture([]);let samples=0;
 const lib=createReplayLibrary({store:f.store,now:()=>++samples<5?deadline-1:deadline});
 assert.deepEqual(await lib.save(tape('last')), {durable:false});
 assert.equal(f.rows.size,0);
});
test('final save cleanup at an older deadline preserves a newer recording',async()=>{
 const f=fixture([tape('newer',10)]);let samples=0;
 const lib=createReplayLibrary({store:f.store,now:()=>++samples<5?deadline-1:deadline});
 assert.deepEqual(await lib.save(tape('last')), {durable:false});
 assert.deepEqual([...f.rows.keys()],['newer']);
});
