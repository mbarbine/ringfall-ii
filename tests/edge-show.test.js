// tests/edge-show.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { air,rotateShow,changeover } from "../edge/channel.js";
import { FightLab } from "../edge/fight-lab.js";
import { currentRules } from "../src/simulation.js";
import { labName } from "../edge/fight-lab.js";
import { channelName } from "../edge/channel.js";
import { labHealth,freshnessGrace } from "../edge/health.js";
import { rotation } from "../src/card-lab.js";

function memory() {
  const data=new Map();
  return {data,alarm:null,alarms:0,
    async get(k){return structuredClone(data.get(k));},
    async put(k,v){data.set(k,structuredClone(v));},
    async getAlarm(){return this.alarm;},
    async deleteAlarm(){this.alarm=null;},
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

test("obsolete object identities retire even after stored rules were overwritten",async()=>{
  const env={LAB:{idFromName:name=>name}};
  for(const kind of ["lab","show"]) {
    const store=memory();
    if(kind==="show")await store.put("channel",{kind:"show",rules:currentRules});
    await store.setAlarm(1000);
    const worker=new FightLab({id:kind==="show"?"broadcast-rules-19":"rules-19",storage:store},env);
    await worker.alarm();
    assert.equal(store.alarm,null);
    assert.equal((await store.get("retired")).kind,kind);
    assert.equal(store.data.has("cards"),false,"Retirement never simulates another card");
    const response=await worker.fetch(new Request("https://lab/"+(kind==="show"?"air":"current")));
    assert.equal(response.status,410);
    assert.equal(store.alarm,null,"Visitor reads cannot reactivate an old object");
  }
  for(const [id,path] of [[labName,"current"],[channelName,"air"]]) {
    const store=memory(),worker=new FightLab({id,storage:store},env);
    assert.equal((await worker.fetch(new Request("https://lab/"+path))).status,200);
    assert.ok(store.alarm>0,"Canonical objects still bootstrap");
  }
});

test("health distinguishes stale evidence, failed work and a fresh current epoch",()=>{
  const now=rotation*10;
  assert.equal(labHealth(null,{},now).status,"warming");
  assert.equal(labHealth({at:now-rotation-freshnessGrace-1},{},now).status,"stale");
  assert.equal(labHealth({at:now+60001},{},now).status,"stale");
  assert.equal(labHealth({at:now},{failures:1},now).status,"degraded");
  assert.equal(labHealth({at:now},{lastSuccessAt:now},now).status,"ready");
});

test("a retry of a saved evaluation clears publication failure without simulating it again",async()=>{
  const store=memory(),at=Math.floor(Date.now()/rotation)*rotation;
  const card={at,trial:{selected:"variety"},count:8,flagged:[]};
  await store.put("cards",[card]);
  let broken=true;
  const worker=new FightLab({storage:store},{LAB:{idFromName:name=>name,get:()=>({
    fetch:async()=>new Response(null,{status:broken?503:204})})}});
  await assert.rejects(worker.update(at),/Show policy update failed/);
  assert.equal((await store.get("health")).failures,1);
  assert.ok(store.alarm>Date.now());
  broken=false;
  await worker.update(at);
  assert.equal((await store.get("health")).failures,0);
  assert.deepEqual(await store.get("cards"),[card]);
});

test("stale Lab reads repair only a missing alarm without running evaluations",async()=>{
  const store=memory();
  await store.put("cards",[{at:0,count:8,flagged:[]}]);
  const worker=new FightLab({storage:store});
  const response=await (await worker.fetch(new Request("https://lab/current"))).json();
  assert.equal(response.health.status,"stale");
  assert.equal(response.latest.at,0);
  const alarm=store.alarm,calls=store.alarms;
  await worker.fetch(new Request("https://lab/current"));
  assert.equal(store.alarm,alarm);
  assert.equal(store.alarms,calls,"Stale reads cannot shorten retry backoff");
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
