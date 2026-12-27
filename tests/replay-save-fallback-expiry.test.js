// tests/replay-save-fallback-expiry.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const start=1000000,deadline=start+REPLAY_RETENTION_MS;
const tape=(id,offset=0)=>({schema:1,kind:'legacy-replay',id,v:39,createdAt:start+offset,expiresAt:deadline+offset,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
function fixture({offline=false,expired=false}={}){
  let now=expired?deadline:deadline-1,raw=JSON.stringify(tape('legacy')),release;
  const gate=new Promise(resolve=>{release=resolve;});
  const store={async put(){await gate;if(offline)throw Error('storage unavailable');return true;}};
  const legacyStorage={getItem:()=>raw,removeItem(){raw=null;}};
  const library=createReplayLibrary({store,legacyStorage,now:()=>now});
  return {library,raw:()=>raw,release,expire(replace=false){now=deadline;if(replace)raw=JSON.stringify(tape('replacement',1));release();}};
}
test('save prunes an already expired dated fallback before waiting for storage',async()=>{
  const f=fixture({expired:true}),saving=f.library.save(tape('new',1));
  const during=f.raw();f.release();await saving;assert.equal(during,null);
});
for(const offline of [false,true]){
  test(`save prunes a dated fallback expiring during ${offline?'failed':'successful'} durable write`,async()=>{
    const f=fixture({offline}),saving=f.library.save(tape('new',1));f.expire();
    assert.deepEqual(await saving,{durable:!offline});assert.equal(f.raw(),null);
  });
  test(`save preserves a concurrent unexpired fallback during ${offline?'failed':'successful'} durable write`,async()=>{
    const f=fixture({offline}),saving=f.library.save(tape('new',1));f.expire(true);
    assert.deepEqual(await saving,{durable:!offline});assert.equal(JSON.parse(f.raw()).id,'replacement');
  });
}
