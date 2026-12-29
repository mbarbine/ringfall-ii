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

test("a synchronous desk reset cannot release a running frame's exclusive slot",()=>{
 const b=createRuntimeBoundary(()=>{});let calls=0,nested;
 assert.equal(b.run("frame",()=>null,()=>{
   calls++;b.clear();nested=b.run("input",()=>null,()=>calls++);
 }),true);
 assert.equal(nested,false);assert.equal(calls,1);
 b.clear();assert.equal(b.run("frame",()=>null,()=>calls++),true);
 assert.equal(calls,2);
});

test("a desk reset during fault cleanup preserves the original stage attribution",()=>{
 const b=createRuntimeBoundary(()=>{});
 assert.equal(b.run("frame",()=>null,()=>{
   try{b.stage("simulation",()=>{throw Error("contact failure");});}
   finally{b.clear();}
 }),false);
 assert.equal(b.failure.stage,"simulation");
 assert.equal(b.failure.message,"contact failure");
});

test("a reporter cannot clear the fault latch or mask the original error",()=>{
 let nestedCalls=0,nested;
 const b=createRuntimeBoundary(()=>{
   b.clear();nested=b.run("input",()=>null,()=>nestedCalls++);
   throw Error("overlay unavailable");
 });
 assert.equal(b.run("frame",()=>null,()=>{throw Error("original fault");}),false);
 assert.equal(nested,false);assert.equal(nestedCalls,0);
 assert.equal(b.failure.message,"original fault");
 assert.equal(b.failure.reportError,"overlay unavailable");
 assert.equal(b.run("frame",()=>null,()=>nestedCalls++),false);
 b.clear();assert.equal(b.run("frame",()=>null,()=>nestedCalls++),true);
 assert.equal(nestedCalls,1);
});
