// tests/gameplay-channel-recovery.test.js
// The persisted channel can be empty after a rejected booking. Subsequent alarms
// must re-enter the bounded booking path without dereferencing a missing card.
import test from 'node:test';
import assert from 'node:assert/strict';
import {rotateShow,changeover} from '../edge/channel.js';
import {currentRules,HZ} from '../src/simulation.js';

function fixture(){
 const events=[];
 const storage={state:null,alarm:null,async put(key,value){assert.equal(key,'channel');this.state=structuredClone(value);events.push('put');},
  async setAlarm(at){this.alarm=at;events.push('alarm');}};
 const calls=[];
 const book=(seed,history,strategy)=>{
  calls.push({seed,history:structuredClone(history),strategy});
  return {ids:['chad','dale'],venue:'dome',format:'standard',seed,rules:currentRules,strategy,ticks:HZ*30};
 };
 return {storage,events,calls,book};
}
const reject=()=>null;

test('a second rejected booking persists a bounded later retry',async()=>{
 const {storage,events}=fixture();let attempts=0;
 const first=await rotateShow(storage,1000,undefined,()=>{attempts++;return null;});
 assert.equal(first.current,null);assert.equal(first.next,null);
 assert.equal(storage.alarm,11000);
 const next=await rotateShow(storage,storage.alarm,structuredClone(storage.state),()=>{attempts++;return null;});
 assert.equal(next.current,null);assert.equal(next.next,null);assert.equal(next.failures,2);
 assert.equal(next.retries,2);assert.equal(next.sequence,2);assert.equal(attempts,2);
 assert.equal(storage.alarm,31000);assert.deepEqual(events,['put','alarm','put','alarm']);
});

test('a persisted empty channel can recover both cards without losing history or policy',async()=>{
 const {storage,events,calls,book}=fixture();
 const first=await rotateShow(storage,1000,{rules:currentRules,nonce:19,sequence:7,strategy:'counter',policyAt:77},reject);
 const now=storage.alarm;
 const recovered=await rotateShow(storage,now,structuredClone(storage.state),book);
 assert.equal(recovered.current.start,now);assert.equal(recovered.next.start,recovered.current.end);
 assert.equal(recovered.current.end,now+30000+changeover);
 assert.equal(recovered.nonce,19);assert.equal(recovered.sequence,first.sequence+2);
 assert.equal(recovered.strategy,'counter');assert.equal(recovered.policyAt,77);
 assert.equal(recovered.failures,0);assert.equal(recovered.retries,1);assert.equal(recovered.lastSuccessAt,now);
 assert.equal(storage.alarm,recovered.current.end);assert.equal(calls.length,2);
 assert.notEqual(calls[0].seed,calls[1].seed);assert.deepEqual(calls[1].history,[recovered.current]);
 assert.deepEqual(events,['put','alarm','put','alarm']);
});

test('repeated empty bookings retain the retry cap and one attempt per alarm',async()=>{
 const {storage}=fixture();let attempts=0,now=1000,state;
 for(let i=1;i<=10;i++){
  state=await rotateShow(storage,now,state,()=>{attempts++;return null;});
  assert.equal(state.failures,Math.min(i,6));assert.equal(state.retries,i);
  assert.equal(storage.alarm-now,Math.min(60000,5000*2**Math.min(i,6)));
  now=storage.alarm;state=structuredClone(storage.state);
 }
 assert.equal(attempts,10);assert.equal(state.sequence,10);
});

test('a complete active schedule remains unchanged on duplicate delivery and promotes next at its boundary',async()=>{
 const {storage,calls,book}=fixture();
 const first=await rotateShow(storage,1000,undefined,book);
 const repeat=await rotateShow(storage,2000,structuredClone(storage.state),book);
 assert.equal(calls.length,2);assert.deepEqual(repeat.current,first.current);assert.deepEqual(repeat.next,first.next);
 const promoted=await rotateShow(storage,first.current.end,structuredClone(storage.state),book);
 assert.equal(calls.length,3);assert.deepEqual(promoted.current,first.next);
 assert.deepEqual(promoted.past,[first.current]);assert.equal(promoted.next.start,first.next.end);
});
