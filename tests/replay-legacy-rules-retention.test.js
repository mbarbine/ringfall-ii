// tests/replay-legacy-rules-retention.test.js — Retention is independent of playback compatibility.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const tape=(offset=0)=>({schema:1,kind:'legacy-replay',id:'legacy-last',v:40,createdAt:start+offset,expiresAt:deadline+offset,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
function fixture(value=tape(),at=start){
 let raw=JSON.stringify(value),now=at,puts=0,hold=null;
 const legacyStorage={getItem:()=>raw,removeItem(){raw=null;}};
 const wait=async()=>{if(hold){const h=hold;hold=null;h.enter();await h.gate;}};
 const store={async put(){puts++;throw Error('storage unavailable');},async list(){await wait();return [];},async get(){await wait();return null;}};
 const library=createReplayLibrary({store,legacyStorage,now:()=>now,maxRules:39});
 return {library,raw:()=>raw,puts:()=>puts,clock:v=>{now=v;},replace:v=>{raw=JSON.stringify(v);},delay(){let enter,release;const started=new Promise(r=>{enter=r;}),gate=new Promise(r=>{release=r;});hold={enter,gate};return {started,release};}};
}
test('a valid dated replay from newer rules is physically removed at its original deadline on first access',async()=>{
 const f=fixture(tape(),deadline);assert.deepEqual(await f.library.list(),[]);assert.equal(f.raw(),null);assert.equal(f.puts(),0);
});
for(const method of ['get','list'])test(`newer-rules fallback expires during delayed ${method}, without being restamped`,async()=>{
 const f=fixture();await f.library.list();assert.equal(f.raw(),JSON.stringify(tape()));
 const h=f.delay(),pending=f.library[method]('legacy-last');await h.started;f.clock(deadline);h.release();await pending;
 assert.equal(f.raw(),null);f.clock(start);assert.equal(await f.library.get('legacy-last'),null);assert.equal(f.puts(),0);
});
test('an unexpired newer-rules replacement survives a delayed cleanup and is never played or migrated',async()=>{
 const f=fixture();await f.library.list();const h=f.delay(),pending=f.library.list();await h.started;
 f.replace(tape(1));f.clock(deadline);h.release();assert.deepEqual(await pending,[]);assert.equal(f.raw(),JSON.stringify(tape(1)));assert.equal(f.puts(),0);
});
test('malformed dated and undated pre-upgrade records remain untouched by retention validation',async()=>{
 for(const value of [{...tape(),expiresAt:deadline-1},{...tape(),changes:[[0,null]]},{v:40,options:tape().options,changes:tape().changes}]){
  const f=fixture(value,deadline);assert.equal(await f.library.get('legacy-last'),null);assert.equal(f.raw(),JSON.stringify(value));assert.equal(f.puts(),0);
 }
});
