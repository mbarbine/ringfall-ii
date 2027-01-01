// tests/replay-history-nonplain.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createHistoryCache} from "../src/replay-history-cache.js";

for(const [kind,make,mutate,read] of [
 ["Map",()=>new Map([["x",{value:1}]]),v=>{v.get("x").value=7;},v=>v.get("x").value],
 ["Set",()=>new Set([1]),v=>v.add(7),v=>v.size],
 ["Date",()=>new Date(1),v=>v.setTime(7),v=>v.getTime()],
 ["typed array",()=>new Uint8Array([1]),v=>{v[0]=7;},v=>v[0]],
]){
 test(`mutable ${kind} cannot amend another frame through the history cache`,()=>{
  const copy=createHistoryCache(),ledger=[{tick:1,pose:{extra:make()}}];
  const earlier=copy(ledger),later=copy(ledger);
  mutate(later[0].pose.extra);
  assert.equal(read(earlier[0].pose.extra),1);
  assert.equal(read(copy(ledger)[0].pose.extra),1);
  assert.equal(read(ledger[0].pose.extra),1);
 });
}

test("cyclic plain history remains sealed and shared without repeated clones",()=>{
 let clones=0;
 const copy=createHistoryCache(value=>{clones++;return structuredClone(value);});
 const ledger=[{tick:1}];ledger[0].history=ledger;
 const first=copy(ledger);
 assert.equal(first,copy(ledger));
 assert.equal(first[0].history,first);
 assert.throws(()=>{first[0].tick=2;},TypeError);
 assert.equal(clones,1);
});
