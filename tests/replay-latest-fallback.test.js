// tests/replay-latest-fallback.test.js — Bound latest-replay selection to the original listing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayLibrary} from '../src/replay-library.js';
import {REPLAY_RETENTION_MS,replayDescriptor} from '../src/replay-tape.js';
const start=1000000;
const tape=(id,offset)=>({schema:1,kind:'legacy-replay',id,v:39,createdAt:start+offset,expiresAt:start+offset+REPLAY_RETENTION_MS,options:{ids:['chad','dale'],seed:42},changes:[[0,{act:'kick'}]],highlights:[]});
function fixture({missing=false,invalid=false,unsupported=false,allMissing=false}={}){
 const older=tape('older',0),newer=tape('newer',1),reads=[];let lists=0;
 const store={async list(){lists++;return [replayDescriptor(newer),replayDescriptor(older)];},async get(id){reads.push(id);if(allMissing||id==='newer'&&missing)return null;
  if(id==='newer'&&invalid)return {...newer,changes:[[0,null]]};
  if(id==='newer'&&unsupported)return {...newer,v:40};
  return id==='newer'?newer:older;
 }};
 return {library:createReplayLibrary({store,now:()=>start+2,maxRules:39}),reads,lists:()=>lists};
}
for(const mode of ['missing','invalid','unsupported'])test(`latest falls back when the newest listed tape is ${mode}`,async()=>{
 const f=fixture({[mode]:true});assert.equal((await f.library.latest())?.id,'older');assert.deepEqual(f.reads,['newer','older']);assert.equal(f.lists(),1);
});
test('latest stops after the first usable recording or the original snapshot is exhausted',async()=>{
 const live=fixture();assert.equal((await live.library.latest()).id,'newer');assert.deepEqual(live.reads,['newer']);
 const empty=fixture({allMissing:true});assert.equal(await empty.library.latest(),null);assert.deepEqual(empty.reads,['newer','older']);assert.equal(empty.lists(),1);
});
