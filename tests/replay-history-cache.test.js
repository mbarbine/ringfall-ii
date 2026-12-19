// tests/replay-history-cache.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createHistoryCache} from "../src/replay-history-cache.js";
test("unchanged published history is cloned once across 300 simulation ticks",()=>{
 let clones=0;
 const copy=createHistoryCache(v=>{clones++;return structuredClone(v)});
 let ledger=[{tick:1,pose:{x:2}}],first=copy(ledger);
 for(let i=0;i<300;i++)assert.equal(copy(ledger),first);
 assert.equal(clones,1);
 assert.notEqual(first,ledger);assert.notEqual(first[0].pose,ledger[0].pose);
 ledger=[...ledger,{tick:301,pose:{x:3}}];
 const second=copy(ledger);
 assert.equal(clones,2);assert.notEqual(first,second);assert.equal(first.length,1);assert.equal(second.length,2);
 ledger=[{...ledger[0],pose:{x:99}},ledger[1]];
 const third=copy(ledger);assert.equal(clones,3);
 assert.equal(first[0].pose.x,2);assert.equal(second[0].pose.x,2);assert.equal(third[0].pose.x,99);
});
