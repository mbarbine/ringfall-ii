// tests/gameplay-channel-alarm-backoff.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {air,rotateShow} from '../edge/channel.js';
import {currentRules,HZ} from '../src/simulation.js';

function storage(){
 return {state:undefined,alarm:null,writes:0,puts:0,
  async get(key){assert.equal(key,'channel');return structuredClone(this.state);},
  async put(key,state){assert.equal(key,'channel');this.state=structuredClone(state);this.puts++;},
  async getAlarm(){return this.alarm;},async setAlarm(at){this.alarm=at;this.writes++;}};
}
const reject=()=>null;
const bout=seed=>({ids:['chad','dale'],venue:'dome',format:'standard',seed,ticks:HZ});
async function read(s,now,expected){
 const response=await air(s,now),body=await response.json();
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal(s.alarm,expected);assert.equal(body.health.nextAttemptAt,expected);
 return body;
}

test('missing wake-up after a failed booking restores the persisted retry deadline',async()=>{
 const s=storage();let attempts=0;
 const before=await rotateShow(s,1000,undefined,()=>{attempts++;return null;});
 const deadline=s.alarm;assert.equal(deadline,11000);s.alarm=null;
 const writes=s.writes,puts=s.puts;
 const body=await read(s,2000,deadline);
 assert.equal(body.health.status,'stale');assert.equal(body.current,null);
 assert.deepEqual(s.state,before);assert.equal(s.puts,puts);assert.equal(attempts,1);
 for(let i=0;i<20;i++)await read(s,2001+i,deadline);
 assert.equal(s.writes,writes+1);
});

test('capped retry survives alarm loss and a stale past alarm',async()=>{
 const s=storage();let now=1000,state;
 for(let i=0;i<6;i++){state=await rotateShow(s,now,state,reject);now=s.alarm;}
 const deadline=s.alarm;assert.equal(deadline-state.updatedAt,60000);
 for(const alarm of [null,state.updatedAt-40000]){
  s.alarm=alarm;await read(s,state.updatedAt+1000,deadline);
 }
 assert.equal(s.state.failures,6);assert.equal(s.state.retries,6);
});

test('when the next card is missing, restore the earlier live-card boundary',async()=>{
 const s=storage();let attempts=0;
 const state=await rotateShow(s,1000,undefined,seed=>++attempts===1?bout(seed):null);
 assert.equal(state.current.end,7000);assert.equal(state.next,null);assert.equal(s.alarm,7000);
 s.alarm=null;const body=await read(s,2000,7000);
 assert.equal(body.health.status,'degraded');assert.equal(body.current.end,7000);assert.equal(attempts,2);
});

test('overdue retry, fresh bootstrap, and malformed persisted timestamp recover promptly',async()=>{
 const s=storage();await rotateShow(s,1000,undefined,reject);s.alarm=null;
 await read(s,12000,12100);
 const fresh=storage();await read(fresh,1000,1100);
 for(const updatedAt of [null,-1,Infinity,'1000']){
  const invalid=storage();invalid.state={kind:'show',rules:currentRules,failures:6,updatedAt};
  await read(invalid,1000,1100);
 }
});

test('clock rollback cannot postpone a repaired retry beyond its current delay',async()=>{
 const s=storage();await rotateShow(s,100000,undefined,reject);s.alarm=null;
 await read(s,1000,11000);
});

test('complete active schedule still repairs the original card boundary',async()=>{
 const s=storage(),state=await rotateShow(s,1000,undefined,bout);
 s.alarm=null;await read(s,2000,state.current.end);
 assert.equal(s.state.failures,0);
});

test('a repaired near-term live-card boundary is not delayed by the bootstrap grace',async()=>{
 const s=storage();let attempts=0;
 const state=await rotateShow(s,1000,undefined,seed=>++attempts===1?bout(seed):null);
 s.alarm=null;await read(s,state.current.end-1,state.current.end);
});
