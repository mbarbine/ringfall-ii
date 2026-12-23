// tests/asset-scheduler.test.js
// Foreground adoption moves existing queued work without changing concurrency or promise identity.
import test from "node:test";
import assert from "node:assert/strict";
import {AssetScheduler} from "../src/asset-scheduler.js";

function deferred() {
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
const turn=()=>new Promise(resolve=>setImmediate(resolve));

test("promoting a queued warm request runs it before medium-priority scene work",async()=>{
  const scheduler=new AssetScheduler(1),gate=deferred(),started=[];
  const active=scheduler.run(()=>{started.push("active");return gate.promise;},20);
  const warmedValue={original:true};
  const warm=scheduler.run(()=>{started.push("warm");return warmedValue;},-1);
  const venue=scheduler.run(()=>{started.push("venue");return "venue";},6);
  assert.ok(warm instanceof Promise);
  assert.equal(scheduler.promote(warm,12),true);
  assert.deepEqual(scheduler.stats(),{active:1,queued:2,completed:0,failed:0,peak:1,limit:1});
  gate.resolve("active");
  const values=await Promise.all([active,warm,venue]);
  await turn();
  assert.deepEqual(started,["active","warm","venue"]);
  assert.equal(values[1],warmedValue);
  assert.deepEqual(scheduler.stats(),{active:0,queued:0,completed:3,failed:0,peak:1,limit:1});
});

test("promotion is monotonic and preserves original FIFO ordering at equal priorities",async()=>{
  const scheduler=new AssetScheduler(1),gate=deferred(),started=[];
  const active=scheduler.run(()=>gate.promise);
  const first=scheduler.run(()=>started.push("first"),-1);
  const second=scheduler.run(()=>started.push("second"),5);
  const third=scheduler.run(()=>started.push("third"),5);
  assert.equal(scheduler.promote(first,5),true);
  assert.equal(scheduler.promote(second,5),false);
  assert.equal(scheduler.promote(second,4),false);
  assert.equal(scheduler.promote(first,NaN),false);
  assert.equal(scheduler.promote(first,Infinity),false);
  assert.equal(scheduler.promote(active,99),false,"running work is never restarted");
  assert.equal(scheduler.promote(Promise.resolve(),99),false);
  gate.resolve();
  await Promise.all([active,first,second,third]);
  assert.deepEqual(started,["first","second","third"]);
  assert.equal(scheduler.promote(first,99),false,"settled work is no longer queued");
});

test("a promoted rejection retains normal failure accounting and releases its slot",async()=>{
  const scheduler=new AssetScheduler(1),gate=deferred();
  const active=scheduler.run(()=>gate.promise);
  const expected=Error("optional source unavailable");
  const warm=scheduler.run(()=>{throw expected;},-1);
  const next=scheduler.run(()=>"next",6);
  const failed=assert.rejects(warm,error=>error===expected);
  assert.equal(scheduler.promote(warm,12),true);
  gate.resolve();
  await Promise.all([active,failed,next]);
  await turn();
  assert.deepEqual(scheduler.stats(),{active:0,queued:0,completed:2,failed:1,peak:1,limit:1});
});
