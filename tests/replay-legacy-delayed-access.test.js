// tests/replay-legacy-delayed-access.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const tape=(offset=0)=>({schema:1,kind:'legacy-replay',id:'legacy-last',v:39,createdAt:start+offset,expiresAt:deadline+offset,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
function fixture(method,replacement=false){
 let now=start,raw=JSON.stringify(tape()),delay=false,entered,release;
 const gate=new Promise(resolve=>{release=resolve;}),started=new Promise(resolve=>{entered=resolve;});
 const legacyStorage={getItem:()=>raw,removeItem(){raw=null;}};
 const store={async put(){throw Error('storage unavailable');},async list(){if(delay&&method==='list'){entered();await gate;}return [];},async get(){if(delay&&method==='get'){entered();await gate;}return null;}};
 const library=createReplayLibrary({store,legacyStorage,now:()=>now});
 return {library,started,raw:()=>raw,arm(){delay=true;},expire(){now=deadline;if(replacement)raw=JSON.stringify(tape(1));release();},rollback(){now=start;}};
}
for(const method of ['list','get']){
 test(`dated fallback expires physically during a delayed ${method}`,async()=>{
  const f=fixture(method);await f.library.list();assert.ok(f.raw());f.arm();
  const read=f.library[method]('other');await f.started;f.expire();assert.deepEqual(await read,method==='list'?[]:null);
  assert.equal(f.raw(),null);f.rollback();assert.equal(await f.library.get('legacy-last'),null);
 });
 test(`delayed ${method} preserves a concurrent unexpired fallback replacement`,async()=>{
  const f=fixture(method,true);await f.library.list();f.arm();const read=f.library[method]('other');await f.started;f.expire();await read;
  assert.equal(JSON.parse(f.raw()).createdAt,start+1);
 });
}
