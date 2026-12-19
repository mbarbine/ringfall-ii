// tests/runtime-fault.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createRuntimeBoundary} from "../src/runtime-fault.js";
test("a partial combat tick is never retried and frame pump can recover at the desk",()=>{
 const reports=[],b=createRuntimeBoundary(f=>reports.push(f));
 let calls=0;const state={tick:301,version:39,players:[{slot:0,mode:"attack",action:"uppercut",age:8}]};
 assert.equal(b.run("simulation",()=>state,()=>{calls++;throw Error("broken contact")}),false);
 assert.equal(b.failure.tick,301);assert.equal(b.failure.fighters[0].move,"uppercut");
 assert.equal(b.failure.message,"broken contact");assert.equal(reports.length,1);
 assert.equal(b.run("frame",()=>state,()=>{calls++}),false);
 assert.equal(calls,1);b.clear();
 assert.equal(b.run("frame",()=>state,()=>{calls++}),true);
 assert.equal(calls,2);assert.equal(b.failure,null);
});
test("nested entry never double steps the authority",()=>{
 const b=createRuntimeBoundary(()=>{throw Error("unexpected report")});let calls=0;
 assert.equal(b.run("frame",()=>null,()=>{
   calls++;assert.equal(b.run("input",()=>null,()=>calls++),false);
 }),true);
 assert.equal(calls,1);
});
