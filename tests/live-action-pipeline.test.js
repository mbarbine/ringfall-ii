// tests/live-action-pipeline.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {dispatchLiveAction,resolveLiveMat} from "../src/live-action-pipeline.js";
function fixture(){
 const f={slot:0,mode:"ready",age:20,actionInstance:1},p={slot:1,mode:"ready",age:20};
 const m={tick:10,serial:1,players:[f,p],events:[]},receipts=[],amendments=[];
 const api={performAction:()=>{},startActionInstance:()=>{},amendActionInstance:()=>amendments.push(1),
  completeTransition:()=>{},inputReceipt:(actor,tick,cmd,status,reason,detail)=>{const row={pressId:cmd.pressId,tick,status,reason,...detail};receipts.push(row);(actor.inputReceipts??=[]).push(row);}};
 return {m,f,p,api,receipts,amendments};
}
test("explicit strike owns its instance, receipt, recent move and cleanup",()=>{
 const {m,f,p,api,receipts}=fixture();
 api.performAction=()=>{assert.equal(f.activePressId,7);Object.assign(f,{mode:"attack",action:"uppercut",age:0,target:1});};
 dispatchLiveAction(m,f,p,{act:"punch",pressId:7},true,api);
 assert.equal(receipts[0].status,"started");assert.equal(receipts[0].move,"uppercut");
 assert.equal(f.recentStrikes.at(-1),"uppercut");assert.equal(f.activePressId,null);
});
test("queued, refused and CPU actions preserve ownership without duplicate receipts",()=>{
 const {m,f,p,api,receipts}=fixture();
 api.performAction=()=>{f.buffer={act:"kick"};};
 dispatchLiveAction(m,f,p,{act:"kick",pressId:8},true,api);
 assert.equal(receipts[0].status,"queued");assert.equal(receipts[0].reason,"recovery");
 api.performAction=()=>{f.actionRefusal={reason:"stamina"};};
 dispatchLiveAction(m,f,p,{act:"kick",pressId:9},true,api);
 assert.equal(receipts[1].status,"rejected");assert.equal(receipts[1].reason,"stamina");
 dispatchLiveAction(m,f,p,{act:"kick"},false,api);assert.equal(receipts.length,2);
});
test("paired solver's existing terminal receipt is not overwritten",()=>{
 const {m,f,p,api,receipts}=fixture();
 api.advanceMat=()=>{assert.equal(f.activePressId,1);f.mode="mat";f.action="standing_stomp";
  api.inputReceipt(f,m.tick,{pressId:1},"started",undefined,{move:f.action});return 3;};
 assert.equal(resolveLiveMat(m,[{act:"slam",pressId:1},{}],true,api),3);
 assert.equal(receipts.length,1);assert.equal(receipts[0].move,"standing_stomp");
 assert.equal(f.activePressId,null);assert.equal(p.activePressId,null);
});
test("an exception cannot leak action ownership",()=>{
 const {m,f,p,api}=fixture();api.performAction=()=>{throw Error("fixture");};
 assert.throws(()=>dispatchLiveAction(m,f,p,{act:"kick",pressId:3},true,api),/fixture/);
 assert.equal(f.activePressId,null);
 api.advanceMat=()=>{throw Error("fixture");};
 assert.throws(()=>resolveLiveMat(m,[{act:"slam",pressId:2},{}],false,api),/fixture/);
 assert.equal(f.activePressId,null);assert.equal(p.activePressId,null);
});
