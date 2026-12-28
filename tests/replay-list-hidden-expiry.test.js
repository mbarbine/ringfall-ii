// tests/replay-list-hidden-expiry.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary,indexedReplayStore} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const tape=(id,offset)=>({schema:1,kind:'legacy-replay',id,v:39,createdAt:start+offset,expiresAt:deadline+offset,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
// Transaction callback fixture, not native IndexedDB.
function fixture(advances,initial=[tape('hidden',0),tape('next',10),tape('live',20)]){
 let now=start-1,cursors=0;const rows=new Map(initial.map(t=>[t.id,t]));
 const database={transaction(){
  let pending=0;const tx={objectStore:()=>store};
  const schedule=fn=>{pending++;queueMicrotask(()=>{fn();if(--pending===0)queueMicrotask(()=>{now=advances[cursors-1]??now;tx.oncomplete();});});};
  const store={openCursor(){cursors++;const r={},keys=[...rows.keys()];let i=0;
   const next=()=>schedule(()=>{const id=keys[i++];r.result=id===undefined?null:{value:rows.get(id),delete:()=>rows.delete(id),continue:next};r.onsuccess();});next();return r;}};
  return tx;
 }};
 const factory={open(){const r={result:database};queueMicrotask(()=>r.onsuccess());return r;}};
 return {rows,cursors:()=>cursors,clock:at=>{now=at;},library:createReplayLibrary({store:indexedReplayStore(factory),now:()=>now})};
}
test('a hidden future-dated row expiring during list is physically removed',async()=>{
 const f=fixture([deadline]);assert.deepEqual(await f.library.list(),[]);
 assert.deepEqual([...f.rows.keys()],['next','live']);assert.equal(f.cursors(),2);
});
test('a second hidden deadline crossed during cleanup is swept without removing a live row',async()=>{
 const f=fixture([deadline,deadline+10]);assert.deepEqual(await f.library.list(),[]);
 assert.deepEqual([...f.rows.keys()],['live']);assert.equal(f.cursors(),3);
});
test('an unchanged or advanced clock before all deadlines does not cause extra cursor scans',async()=>{
 const f=fixture([start+20]);assert.deepEqual(await f.library.list(),[]);
 assert.equal(f.rows.size,3);assert.equal(f.cursors(),1);
});

// Unrecognized keys may exist in old or damaged databases. They must not
// enter the desk or interfere with otherwise valid recordings.
test('a malformed string identity remains hidden until its original expiry',async()=>{
 const f=fixture([start], [tape('bad identity',0),tape('valid',0)]);
 assert.deepEqual(await f.library.list(),[]);
 assert.deepEqual((await f.library.list()).map(x=>x.id),['valid']);
 assert.equal(f.rows.size,2);
 f.clock(deadline);assert.deepEqual(await f.library.list(),[]);assert.equal(f.rows.size,0);
});
test('a malformed numeric identity stays hidden without preventing valid listings',async()=>{
 const f=fixture([start], [tape(42,0),tape('valid',1)]);
 await f.library.list();
 assert.deepEqual((await f.library.list()).map(x=>x.id),[]);
 assert.equal(f.rows.size,2);
 f.clock(start+1);assert.deepEqual((await f.library.list()).map(x=>x.id),['valid']);
 f.clock(deadline);assert.deepEqual((await f.library.list()).map(x=>x.id),['valid']);assert.deepEqual([...f.rows.keys()],['valid']);
});

// A broken descriptor is not evidence that its retention window expired.
for(const damaged of [{options:null},{highlights:null}]){
 test(`damaged ${Object.keys(damaged)[0]} remains hidden until its original expiry`,async()=>{
  const f=fixture([], [{...tape('damaged',0),...damaged},tape('valid',1)]);
  f.clock(start+1);
  assert.deepEqual((await f.library.list()).map(x=>x.id),['valid']);
  assert.deepEqual([...f.rows.keys()],['damaged','valid']);
  f.clock(deadline);
  assert.deepEqual((await f.library.list()).map(x=>x.id),['valid']);
  assert.deepEqual([...f.rows.keys()],['valid']);
 });
}
test('a hidden damaged descriptor crossed during a listing is swept at its original deadline',async()=>{
 const f=fixture([deadline],[{...tape('damaged',0),options:null},tape('valid',1)]);
 f.clock(start+1);
 assert.deepEqual((await f.library.list()).map(x=>x.id),['valid']);
 assert.deepEqual([...f.rows.keys()],['valid']);assert.equal(f.cursors(),2);
});
