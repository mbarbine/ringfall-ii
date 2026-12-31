// tests/presentation-gpu-impact-malformed-contact.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {impactSamples} from "../src/gpu-impact-samples.js";
const event={n:7,t:20,type:"dive-hit",outcome:"hit",mat:true,impulse:1,defender:0};
const packet={event,origin:{x:0,y:.055,z:0},floor:0};
const malformed=()=>[["rolling_elbow"],{toString:()=>"rolling_elbow"},{[Symbol.toPrimitive](){throw Error("coercion");}}];

test("non-string ground move identity cannot select an authored particle profile",()=>{
 const expected=impactSamples(packet,22);
 for(const move of malformed())assert.deepEqual(impactSamples({...packet,event:{...event,move}},22),expected);
 assert.notDeepEqual(impactSamples({...packet,event:{...event,move:"rolling_elbow"}},22),expected);
});
test("missing impact packet is neutral",()=>{
 for(const p of [null,undefined])assert.deepEqual(impactSamples(p,22),[]);
});
