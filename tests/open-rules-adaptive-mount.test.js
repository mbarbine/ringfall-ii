// tests/open-rules-adaptive-mount.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {mountDecision,defenseDecision,openRulesMountCPU} from "../src/open-rules-mount-cpu.js";
const mat={mode:"mat",age:50,stamina:40,stats:{technique:95},slot:0,
  matPlay:{id:"mount",landed:true,freestyle:true,freeCount:2,impact:30,impacts:[{body:true}]}};
const defender={...mat,mode:"grounded",age:35,slot:1,matPlay:{...mat.matPlay,block:true}};
test("CPU mounts mix confirmed strikes and technique-dependent holds, then disengage",()=>{
  assert.deepEqual(mountDecision(mat,.2),{act:"grapple"});
  assert.deepEqual(mountDecision(mat,.5),{act:"smack"});
  assert.deepEqual(mountDecision({...mat,matPlay:{...mat.matPlay,block:true}},.2),{act:"punch"});
  assert.deepEqual(mountDecision({...mat,matPlay:{...mat.matPlay,freeCount:3}},.2),{act:"dodge"});
  assert.deepEqual(mountDecision({...mat,stamina:6},.2),{act:"dodge"});
  assert.deepEqual(mountDecision({...mat,matPlay:{...mat.matPlay,freeHold:{at:20}},age:55}),{act:"dodge"});
  assert.deepEqual(mountDecision({...mat,matPlay:{...mat.matPlay,bridge:{}}}),{});
});
test("CPU defense reacts to committed windup and confirmed block only",()=>{
  assert.deepEqual(defenseDecision(defender,.1),{act:"grapple",guard:true});
  assert.deepEqual(defenseDecision({...defender,age:34},.1),{});
  assert.deepEqual(defenseDecision({...defender,stamina:8},.1),{});
  assert.deepEqual(defenseDecision({...defender,matPlay:{...defender.matPlay,freeStrike:{at:39}}},.1),{guard:true});
  assert.deepEqual(defenseDecision({...defender,matPlay:{...defender.matPlay,freeStrike:{at:42}}},.1),{guard:false});
  assert.deepEqual(defenseDecision({...defender,matPlay:{...defender.matPlay,bridge:{}}}),{});
});
test("local policy is deterministic and leaves other states to ordinary bot",()=>{
  const m={tick:200,options:{seed:123}};
  assert.deepEqual(openRulesMountCPU(mat,m),openRulesMountCPU(mat,m));
  assert.equal(openRulesMountCPU({...mat,mode:"ready"},m),undefined);
  assert.equal(openRulesMountCPU({...mat,matPlay:null},m),undefined);
});
