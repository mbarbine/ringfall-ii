// Confirmed spray accents remain bounded through malformed replay samples.
import assert from "node:assert/strict";
import test from "node:test";
import {sprayAccent,standingContactCue,standingMarkedScale,compactSprayStride} from "../src/impact-spray.js";

const accent=age=>sprayAccent(39,true,false,false,3,age);
const cue=standingContactCue(39,{type:"punch",outcome:"hit"},false);

test("future contacts cannot enlarge a droplet before impact",()=>{
  assert.equal(accent(-1/60),0);
  assert.equal(accent(-1),0);
});
test("nonfinite or nonnumeric presentation ages cannot emit accents",()=>{
  for(const age of [NaN,Infinity,-Infinity,undefined,null,"0.1"])assert.equal(accent(age),0);
});
test("invalid marked accents cannot escape the authored scale interval",()=>{
  for(const a of [-.1,1.1,NaN,Infinity,-Infinity,undefined,null,"0.5"])assert.equal(standingMarkedScale(cue,true,2,a),1);
});
test("missing contact data has no standing response",()=>{
  for(const event of [null,undefined])assert.equal(standingContactCue(39,event,false),null);
});
test("valid fractional ages retain the authored decay",()=>{
  for(const age of [0,.001,1/60,.18,.359,.36,.5])assert.equal(accent(age),Math.max(0,1-age/.36)**2);
});
test("legacy, guard, mist and compact sampling remain unchanged",()=>{
  assert.equal(sprayAccent(38,true,false,false,3,0),0);
  assert.equal(sprayAccent(39,true,true,false,3,0),0);
  assert.equal(sprayAccent(39,true,false,true,3,0),0);
  assert.equal(sprayAccent(39,true,false,false,4,0),0);
  assert.equal(compactSprayStride(39,true,25),3);
  assert.equal(compactSprayStride(38,true,25),1);
  assert.equal(compactSprayStride(39,false,25),1);
});
test("valid marked scale and contact categories preserve original authored response",()=>{
  for(const a of [0,.2,.5,1])for(const impulse of [.5,1,1.18,1.42,2]){
    const expected=impulse<=1?1:1+.18*Math.min(1,(impulse-1)/.42)*a;
    assert.equal(standingMarkedScale(cue,true,impulse,a),expected);
  }
  assert.equal(standingContactCue(39,{type:"kick",outcome:"block"},false),null);
  assert.equal(standingContactCue(38,{type:"punch",outcome:"hit"},false),null);
  assert.equal(standingContactCue(39,{type:"kick",outcome:"hit"},true),null);
  assert.equal(standingContactCue(39,{type:"punch",outcome:"hit",move:"uppercut"},false).height,1.32);
  assert.equal(standingContactCue(39,{type:"kick",outcome:"hit",zone:"leg"},false).height,.46);
});
