// tests/pwa-storage-disposal.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../src/pwa.js",import.meta.url),"utf8");
const start=source.indexOf("  async function storageInfo(");
const end=source.indexOf("  async function share()",start);
assert.ok(start>=0,"storage implementation must exist");
const excerpt=source.slice(start,end<0?undefined:end);
function setup(storage={}) {
  return new Function("storage",`let disposed=false,notifications=0;
    const state={persistent:null,storage:null,error:"previous",message:"previous"};
    const nav={storage};const snapshot=()=>structuredClone(state);
    const notify=()=>{if(!disposed)notifications++;};
    ${excerpt}
    return {storageInfo,state,dispose:()=>{disposed=true;},notifications:()=>notifications};
  `)(storage);
}
test("disposed controller does not request persistence or clear its state",async()=>{
  let calls=0;const x=setup({persist:async()=>{calls++;return true;}});x.dispose();
  await x.storageInfo({persist:true});assert.equal(calls,0);assert.equal(x.state.error,"previous");
});
test("disposal during persistence prevents further browser calls and stale publication",async()=>{
  let estimates=0;const x=setup({persist:async()=>{x.dispose();return true;},estimate:async()=>{estimates++;return {};}});
  await x.storageInfo({persist:true});assert.equal(estimates,0);assert.equal(x.state.persistent,null);assert.equal(x.state.message,"previous");
});
test("disposal during persistence query suppresses stale publication",async()=>{
  const x=setup({persisted:async()=>{x.dispose();return true;}});await x.storageInfo();assert.equal(x.state.persistent,null);
});
test("disposal during estimate suppresses late data and status",async()=>{
  const x=setup({persist:async()=>true,estimate:async()=>{x.dispose();return {usage:12,quota:100};}});
  await x.storageInfo({persist:true});assert.equal(x.state.storage,null);assert.equal(x.state.message,"previous");
});
test("ordinary persistence requests preserve activation order and publish results",async()=>{
  const calls=[];const x=setup({persist:async()=>{calls.push("persist");return true;},estimate:async()=>{calls.push("estimate");return {usage:12,quota:100};}});
  const result=await x.storageInfo({persist:true});assert.deepEqual(calls,["persist","estimate"]);assert.equal(result.persistent,true);assert.deepEqual(result.storage,{usage:12,quota:100});assert.equal(x.notifications(),1);
});
test("ordinary estimate failures remain visible",async()=>{
  const x=setup({estimate:async()=>{throw Error("denied");}});await x.storageInfo();assert.match(x.state.error,/denied/);assert.equal(x.notifications(),1);
});
