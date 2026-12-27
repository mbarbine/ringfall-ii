// tests/replay-legacy-migration-expiry.test.js — Exercise the unstamped legacy migration path.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS,replayAvailable,replayDescriptor} from '../src/replay-tape.js';

const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const legacy=JSON.stringify({v:39,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]]});
function fixture({rejectPut=false,conflict=false,replaceAtCleanup=false}={}){
  let now=start,raw=legacy,release,entered;
  const gate=new Promise(resolve=>{release=resolve;});
  const started=new Promise(resolve=>{entered=resolve;});
  const rows=new Map(),reads=[];
  const legacyStorage={getItem:()=>raw,setItem(){throw Error('Storage quota');},removeItem(){raw=null;}};
  const store={
    async put(tape){
      entered();await gate;
      if(rejectPut)throw Error('Database unavailable');
      if(conflict)return false;
      rows.set(tape.id,structuredClone(tape));return true;
    },
    async get(id,at){
      reads.push([id,at]);
      if(replaceAtCleanup&&id==='legacy-last'&&at>=deadline&&rows.has(id)){
        const row=rows.get(id);rows.set(id,{...row,createdAt:deadline-1,expiresAt:2*deadline-start-1});
      }
      const row=rows.get(id);
      if(!row)return null;
      if(replayAvailable(row,at))return structuredClone(row);
      if(at>=row.expiresAt)rows.delete(id);
      return null;
    },
    async list(at){return [...rows.values()].filter(row=>replayAvailable(row,at)).map(replayDescriptor);},
  };
  const library=createReplayLibrary({store,legacyStorage,now:()=>now});
  return {library,rows,reads,started,release,clock:value=>{now=value;},raw:()=>raw};
}

test('an unstamped legacy write completing at its original deadline is physically pruned even during an unrelated get',async()=>{
  const f=fixture(),reading=f.library.get('other');await f.started;
  f.clock(deadline);f.release();assert.equal(await reading,null);
  assert.equal(f.raw(),null);assert.equal(f.rows.size,0);
  assert.ok(f.reads.some(([id,at])=>id==='legacy-last'&&at===deadline));
  f.clock(start+1);assert.equal(await f.library.get('legacy-last'),null);
});
test('migration expiry cleanup preserves a concurrent unexpired replacement',async()=>{
  const f=fixture({replaceAtCleanup:true}),reading=f.library.get('other');await f.started;
  f.clock(deadline);f.release();await reading;
  assert.ok(f.reads.some(([id,at])=>id==='legacy-last'&&at===deadline));
  assert.equal(f.rows.get('legacy-last').createdAt,deadline-1);
});
test('an unstamped migration completed before expiry preserves its single original deadline',async()=>{
  const f=fixture(),reading=f.library.get('legacy-last');await f.started;
  f.clock(start+1);f.release();const row=await reading;
  assert.equal(row.createdAt,start);assert.equal(row.expiresAt,deadline);assert.equal(f.raw(),null);
  assert.equal(f.rows.size,1);
});
for(const options of [{rejectPut:true},{conflict:true}])test('an unpersisted legacy migration leaves original bytes intact and unavailable: '+Object.keys(options)[0],async()=>{
  const f=fixture(options),reading=f.library.get('legacy-last');await f.started;
  f.release();assert.equal(await reading,null);assert.equal(f.raw(),legacy);assert.equal(f.rows.size,0);
});
