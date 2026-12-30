// tests/replay-history-isolation.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createHistoryCache} from "../src/replay-history-cache.js";

test("a replay consumer cannot rewrite the shared transition history of earlier frames",()=>{
 const copy=createHistoryCache(),ledger=[{tick:1,pose:{stepIn:{drive:{t:4}}}}];
 const first=copy(ledger),later=copy(ledger);
 assert.equal(first,later);
 assert.throws(()=>{later[0].pose.stepIn.drive.t=99;},TypeError);
 assert.equal(first[0].pose.stepIn.drive.t,4);
 assert.equal(ledger[0].pose.stepIn.drive.t,4);
});
test("a consumer cannot append, remove or replace an admitted input receipt",()=>{
 const copy=createHistoryCache(),ledger=[{tick:2,pressId:1,feedback:["accepted"]}];
 const earlier=copy(ledger),later=copy(ledger);
 assert.throws(()=>later.push({tick:3}),TypeError);
 assert.throws(()=>later.pop(),TypeError);
 assert.throws(()=>{later[0]={tick:7};},TypeError);
 assert.throws(()=>later[0].feedback.push("altered"),TypeError);
 assert.deepEqual(earlier,ledger);
});
test("a subsequent authority publication remains editable at the source and detaches its history",()=>{
 const copy=createHistoryCache(),ledger=[{tick:1,pose:{x:2}}],first=copy(ledger);
 ledger[0].pose.x=3;
 const next=copy([...ledger]);
 assert.equal(first[0].pose.x,2);assert.equal(next[0].pose.x,3);
 assert.notEqual(first,next);assert.equal(Object.isFrozen(ledger),false);
 assert.equal(Object.isFrozen(ledger[0].pose),false);
});
test("non-ledger objects keep the existing independent clone behavior",()=>{
 const copy=createHistoryCache(),pose={x:2},first=copy(pose),second=copy(pose);
 first.x=7;assert.equal(second.x,2);assert.equal(pose.x,2);
});
