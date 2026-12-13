// tests/edge-show.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { air,rotateShow,changeover } from "../edge/channel.js";
import { FightLab } from "../edge/fight-lab.js";
import { currentRules } from "../src/simulation.js";

function memory() {
  const data=new Map();
  return {data,alarm:null,alarms:0,
    async get(k){return structuredClone(data.get(k));},
    async put(k,v){data.set(k,structuredClone(v));},
    async getAlarm(){return this.alarm;},
    async setAlarm(n){this.alarm=n;this.alarms++;}};
}
function booking() {
  const calls=[];
  const run=(seed,history,strategy)=>{
    calls.push({seed,history:structuredClone(history),strategy});
    return {ids:["chad","dale"],venue:"dome",format:"standard",seed,
      rules:currentRules,strategy,ticks:3600,winner:"dale",finish:"Pinfall",
      opening:["jab","right_hook"],lastMove:"powerbomb"};
  };
  return {calls,run};
}

test("channel alarms reuse booked seeds on duplicate delivery and refill once at a boundary",async()=>{
  const store=memory(),book=booking(),now=100000;
  const first=await rotateShow(store,now,undefined,book.run);
  assert.equal(book.calls.length,2);
  assert.equal(first.current.end,now+60000+changeover);
  assert.equal(first.next.start,first.current.end);
  const again=await rotateShow(store,now+1000,await store.get("channel"),book.run);
  assert.equal(book.calls.length,2);
  assert.deepEqual(again.current,first.current);
  assert.deepEqual(again.next,first.next);
  const following=await rotateShow(store,first.current.end,again,book.run);
  assert.equal(book.calls.length,3);
  assert.deepEqual(following.current,first.next);
  assert.equal(following.past.length,1);
  assert.equal(store.alarm,first.next.end);
});

test("late wakeups bound catch-up work and public cards reveal no outcome",async()=>{
  const store=memory(),book=booking();
  const state=await rotateShow(store,1000,undefined,book.run);
  const now=state.next.end+86400000;
  const late=await rotateShow(store,now,state,book.run);
  assert.equal(book.calls.length,4,"Only current and next are regenerated");
  assert.equal(late.current.start,now);
  assert.equal(late.past.length,2);
  const response=await air(store,now);
  assert.equal(response.headers.get("cache-control"),"no-store");
  const data=await response.json();
  assert.deepEqual(Object.keys(data.current).sort(),[
    "ids","venue","format","seed","rules","difficulty","strategy","start","end"].sort());
  assert.ok(!JSON.stringify(data).includes("winner"));
  assert.ok(!JSON.stringify(data).includes("Pinfall"));
});

test("empty channels retry with bounded alarms instead of selecting rejected bouts",async()=>{
  const store=memory();
  const state=await rotateShow(store,1000,undefined,()=>null);
  assert.equal(state.current,null);
  assert.equal(state.next,null);
  assert.ok(store.alarm>1000 && store.alarm<=61000);
  const read=await air(store,1000);
  assert.equal((await read.json()).current,null);
});

test("policy updates are serialized, reject unknown strategies and ignore stale evaluations",async()=>{
  const store=memory(),worker=new FightLab({storage:store});
  const post=(strategy,at)=>worker.fetch(new Request("https://show/policy",{
    method:"POST",body:JSON.stringify({strategy,at})}));
  await Promise.all([post("variety",2000),post("pressure",1000)]);
  assert.equal((await store.get("channel")).strategy,"variety");
  assert.equal(store.alarms,1);
  assert.equal((await post("unbounded",3000)).status,400);
  assert.equal((await store.get("channel")).strategy,"variety");
});

test("viewer reads preserve retry backoff and repair a lost boundary alarm",async()=>{
  const store=memory(),book=booking();
  const state=await rotateShow(store,1000,undefined,book.run);
  store.alarm=null;
  await air(store,2000);
  assert.equal(store.alarm,state.current.end);
  await store.put("channel",{kind:"show",rules:currentRules,failures:6});
  store.alarm=62000;
  const count=store.alarms;
  await Promise.all(Array.from({length:20},()=>air(store,2000)));
  assert.equal(store.alarm,62000);
  assert.equal(store.alarms,count,"Audience requests cannot schedule retry storms");
});
