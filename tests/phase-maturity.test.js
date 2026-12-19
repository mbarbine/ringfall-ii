// tests/phase-maturity.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {readVisits,renderDimensions,resolutionDecision,cueOutcome,cueArrival} from "../src/phase-maturity.js";
test("save migration preserves only valid known progress and custom owner IDs",()=>{
 const input=JSON.parse('{"__proto__":{"cups":999},"chad":{"wins":["yard","yard","bad"],"spots":"dome","cups":-2,"drills":["gym/iron","bad"],"position":{"x":2,"z":3,"angle":0},"track":"gym"},"custom-123":{"cups":2},"dale":null}');
 const result=readVisits(input);
 assert.deepEqual(Object.keys(result),["chad","custom-123"]);
 assert.deepEqual(result.chad.wins,["yard"]);assert.deepEqual(result.chad.spots,[]);
 assert.equal(result.chad.cups,0);assert.deepEqual(result.chad.drills,["gym/iron"]);
 assert.equal(result["custom-123"].cups,2);assert.deepEqual(result.chad.position,{x:2,z:3,angle:0});
 assert.deepEqual(Object.keys(readVisits(null)),[]);
});
test("adaptive resolution waits for sustained load and remains bounded",()=>{
 assert.deepEqual(renderDimensions(2000,.5),[640,360]);
 assert.equal(resolutionDecision(1,Array(89).fill(40)),1);
 assert.equal(resolutionDecision(1,Array(120).fill(32)),.875);
 assert.equal(resolutionDecision(.5,Array(120).fill(32)),.5);
 assert.equal(resolutionDecision(.75,Array(120).fill(16.67)),.875);
 assert.equal(resolutionDecision(1,[...Array(119).fill(16.67),1000]),1);
});
test("misses and blocks do not masquerade as clean contact and arrival is distance-aware",()=>{
 for(const outcome of ["miss","evade","short","out-of-reach","whiff"])assert.equal(cueOutcome({outcome}),"miss");
 assert.equal(cueOutcome({outcome:"block"}),"block");assert.equal(cueOutcome({outcome:"hit"}),null);
 assert.ok(cueArrival({t:0,x:20,z:0},{x:0,z:0},0)>cueArrival({t:10,x:0,z:0},{x:0,z:0},0));
});
