// tests/replay-cascading-expiry.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS,replayAvailable,replayDescriptor} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const tape=(id,offset)=>({schema:1,kind:'legacy-replay',id,v:39,createdAt:start+offset,expiresAt:deadline+offset,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
function fixture({failSweep=false}={}){
 let now=start+2000;const rows=new Map([tape('first',0),tape('second',1000),tape('third',2000)].map(x=>[x.id,x]));const calls=[];
 const store={async list(at){calls.push(at);if(failSweep&&calls.length===2)throw Error('storage unavailable');const result=[];
  for(const [id,row] of rows){if(at>=row.expiresAt)rows.delete(id);else if(replayAvailable(row,at))result.push(replayDescriptor(row));}
  if(calls.length===1)now=deadline;if(calls.length===2)now=deadline+1000;return result;
 },async get(){return null;}};
 return {rows,calls,library:createReplayLibrary({store,now:()=>now}),clock(at){now=at;}};
}
test('expiry during a cleanup sweep triggers another bounded sweep for the newly expired row',async()=>{
 const f=fixture();assert.deepEqual((await f.library.list()).map(x=>x.id),['third']);
 assert.deepEqual([...f.rows.keys()],['third']);assert.deepEqual(f.calls,[start+2000,deadline,deadline+1000]);
 f.clock(start+2000);assert.deepEqual((await f.library.list()).map(x=>x.id),['third']);
});
test('a failed sweep does not loop or expose expired descriptors; later access retries cleanup',async()=>{
 const f=fixture({failSweep:true});assert.deepEqual((await f.library.list()).map(x=>x.id),['third','second']);assert.equal(f.calls.length,2);
 f.clock(deadline+1000);assert.deepEqual((await f.library.list()).map(x=>x.id),['third']);assert.deepEqual([...f.rows.keys()],['third']);
});
