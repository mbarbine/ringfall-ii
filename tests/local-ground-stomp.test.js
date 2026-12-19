// tests/local-ground-stomp.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {standingStomp,localStompChoice,stompPose} from "../src/local-ground-stomp.js";
const m={version:39,phase:"live"};
const f={mode:"ready",x:0,z:0,stamina:50,outside:false};
const p={mode:"down",outside:false};
const opt={body:{x:1,z:0}},input={act:"slam"};
const sample=(changes={})=>localStompChoice(changes.m??m,changes.f??f,changes.p??p,changes.input??input,changes.opt??opt,changes.enabled??true);
test("only explicit local ready same-floor stomp in reach is legal",()=>{
 assert.equal(sample(),"standing_stomp");
 for(const changed of [{enabled:false},{m:{...m,version:38}},{m:{...m,result:{}}},{f:{...f,stamina:13}},
 {p:{...p,mode:"ready"}},{p:{...p,outside:true}},{input:{act:"slam",guard:true}},
 {input:{act:"slam",run:true}},{input:{act:"kick"}},{opt:{body:{x:1.56,z:0}}},{opt:{body:{x:.39,z:0}}}])assert.equal(sample(changed),undefined);
});
test("boot preparation, contact fit and recovery are bounded",()=>{
 const start=stompPose(0),end=stompPose(standingStomp.end);
 for(const v of [...Object.values(start),...Object.values(end)])assert.equal(v,0);
 assert.equal(stompPose(standingStomp.contact).fit,1);
 assert.ok(stompPose(standingStomp.contact-6).lift>stompPose(standingStomp.contact).lift);
 for(let i=0;i<=500;i++){
  const pose=stompPose(i/10);
  for(const n of Object.values(pose))assert.ok(Number.isFinite(n)&&n>=0&&n<=1);
 }
});
