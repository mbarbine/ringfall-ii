// tests/desk-prefetch.test.js
// Exercise selection churn, inactive play, and failure recovery without a renderer or network.
import test from "node:test";
import assert from "node:assert/strict";
import {createDeskPrefetch} from "../src/desk-prefetch.js";

const deferred=()=>{
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
};
const nextTurn=()=>new Promise(resolve=>setImmediate(resolve));

test("landing defers optional work until the desk can finish its current task",async()=>{
  const tasks=[],events=[];
  const warmup=createDeskPrefetch({schedule:run=>tasks.push(run),
    loadRuntime:async()=>{events.push("module");return async id=>events.push(id);}});
  const done=warmup.request({ids:["atlas","chelsea"],designs:[{base:"atlas"},{base:"chelsea"}]});
  assert.deepEqual(events,[]);
  assert.equal(tasks.length,1);
  tasks.shift()();
  await done;
  assert.deepEqual(events,["module","atlas","chelsea"]);
});

test("selection changes before the task starts discard stale speculative opponents",async()=>{
  const tasks=[],seen=[];
  const warmup=createDeskPrefetch({schedule:run=>tasks.push(run),loadRuntime:async()=>async id=>seen.push(id)});
  const first=warmup.request({ids:["atlas","chelsea"]});
  const current=warmup.request({ids:["chad","dale"]});
  assert.equal(first,current);
  assert.equal(tasks.length,1);
  tasks[0]();await current;
  assert.deepEqual(seen,["chad","dale"]);
});

test("an in-flight source finishes but only the latest cast supplies subsequent work",async()=>{
  const first=deferred(),seen=[];
  let active=0,peak=0;
  const warmup=createDeskPrefetch({schedule:run=>run(),loadRuntime:async()=>async id=>{
    seen.push(id);active++;peak=Math.max(peak,active);
    if(id==="atlas")await first.promise;
    active--;
  }});
  const done=warmup.request({ids:["atlas","chelsea"]});
  await nextTurn();
  assert.deepEqual(seen,["atlas"]);
  warmup.request({ids:["chad","dale","chad"]});
  first.resolve();await done;
  assert.deepEqual(seen,["atlas","chad","dale"]);
  assert.equal(peak,1,"background actors are prepared one at a time");
});

test("Start or a hidden document prevents additional warming and returning to the desk resumes it",async()=>{
  const first=deferred(),seen=[];
  let onDesk=true;
  const warmup=createDeskPrefetch({active:()=>onDesk,schedule:run=>run(),loadRuntime:async()=>async id=>{
    seen.push(id);if(id==="atlas")await first.promise;
  }});
  const done=warmup.request({ids:["atlas","chelsea"]});
  await nextTurn();onDesk=false;first.resolve();await done;
  assert.deepEqual(seen,["atlas"]);
  await warmup.request({ids:["atlas","chelsea"]});
  assert.deepEqual(seen,["atlas"]);
  onDesk=true;await warmup.request({ids:["atlas","chelsea"]});
  assert.deepEqual(seen,["atlas","chelsea"]);
});

test("a direct entry before the scheduled task never imports an unused desk renderer",async()=>{
  let onDesk=true,imports=0;
  const tasks=[];
  const warmup=createDeskPrefetch({active:()=>onDesk,schedule:run=>tasks.push(run),
    loadRuntime:async()=>{imports++;return async()=>{};}});
  const done=warmup.request({ids:["chad","dale"]});
  onDesk=false;tasks[0]();await done;
  assert.equal(imports,0);
});

test("a failed background asset does not block its partner or retain a failed warmup",async()=>{
  const seen=[];
  let fail=true;
  const warmup=createDeskPrefetch({schedule:run=>run(),loadRuntime:async()=>async id=>{
    seen.push(id);if(id==="chad"&&fail){fail=false;throw Error("Temporary model failure");}
  }});
  await warmup.request({ids:["chad","dale"]});
  assert.deepEqual(seen,["chad","dale"]);
  await warmup.request({ids:["chad","dale"]});
  assert.deepEqual(seen,["chad","dale","chad"]);
});

test("failed optional module import is absorbed and a later request can retry",async()=>{
  let imports=0;const seen=[];
  const warmup=createDeskPrefetch({schedule:run=>run(),loadRuntime:async()=>{
    if(++imports===1)throw Error("Chunk unavailable");
    return async id=>seen.push(id);
  }});
  await warmup.request({ids:["chad"]});
  assert.deepEqual(seen,[]);
  await warmup.request({ids:["chad"]});
  assert.equal(imports,2);
  assert.deepEqual(seen,["chad"]);
});

test("shared custom bases warm once while original portrait variants remain distinct",async()=>{
  const seen=[];
  const warmup=createDeskPrefetch({schedule:run=>run(),loadRuntime:async()=>async(id,creation)=>seen.push([id,!!creation])});
  await warmup.request({ids:["chad","chad","","chad"],designs:[{base:"chad"},{base:"chad"},null,null]});
  await warmup.request({ids:["chad"],designs:[{base:"chad",color:"#112233"}]});
  assert.deepEqual(seen,[["chad",true],["chad",false]]);
});

test("an empty cast and an unavailable scheduler cannot break the desk",async()=>{
  let calls=0;
  const warmup=createDeskPrefetch({schedule:()=>{throw Error("Task unavailable");},loadRuntime:async()=>{calls++;}});
  await warmup.request();
  await warmup.request({ids:["chad"]});
  assert.equal(calls,0);
});
