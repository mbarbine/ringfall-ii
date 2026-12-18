import test from "node:test";
import assert from "node:assert/strict";
import {Input,inputCaptureHistoryLimit} from "../src/input.js";
const controls={x:1,z:0,guard:false,run:false};
const device=()=>Object.assign(Object.create(Input.prototype),{held:new Set(),touches:new Map(),edges:[],padButtons:[],resetStick(){},openTray(){}});
const press=(input,act="punch",cmd=controls)=>input.push(act,performance.now(),cmd);
const statuses=input=>input.recentCaptures().map(({status,reason})=>[status,reason]);
test("a quick burst exposes captured, dispatched and refused presses without replay fields",()=>{
  const input=device();
  for(let i=0;i<12;i++)press(input);
  assert.equal(input.edges.length,10);
  assert.deepEqual(statuses(input).slice(-3),[["captured",undefined],["rejected","queue-full"],["rejected","queue-full"]]);
  for(let id=1;id<=10;id++){
    assert.deepEqual(input.sample(null,39),{...controls,act:"punch",pressId:id});
    assert.equal(input.recentCaptures()[id-1].status,"dispatched");
  }
  assert.equal(input.sample(null,39).act,null);
});
test("authority enriches only dispatched presses and does not mutate the local trace",()=>{
  const input=device();press(input);press(input,"kick");input.sample(null,39);
  const fighter={inputReceipts:[{pressId:1,status:"queued",tick:4},{pressId:1,status:"started",tick:8},{pressId:2,status:"started",tick:10}]};
  const records=input.recentCaptures(fighter);
  assert.deepEqual(records[0].authority,{status:"started",reason:undefined,tick:8});
  assert.equal(records[1].authority,undefined);
  records[0].status="tampered";assert.equal(input.recentCaptures()[0].status,"dispatched");
});
test("focus loss drains queued actions and an unavailable special does not renumber accepted presses",()=>{
  const input=device();press(input,"kick");press(input,"headbutt");input.active=()=>false;
  assert.equal(input.sample(null,39).act,null);
  assert.deepEqual(statuses(input),[["canceled","input-inactive"],["canceled","input-inactive"]]);
  input.active=()=>true;assert.equal(input.sample(null,39).act,null);
  press(input,"call1");assert.deepEqual(statuses(input).at(-1),["rejected","call-unavailable"]);
  press(input);assert.equal(input.sample(null,39).pressId,3);
});
test("legacy defensive preemption retains the original command and diagnoses the discarded tap",()=>{
  const input=device();press(input);press(input,"dodge");
  assert.deepEqual(input.sample({mode:"attack",strikeKey:"P",age:0},20),{...controls,act:"dodge"});
  assert.deepEqual(statuses(input),[["canceled","legacy-interruption"],["dispatched",undefined]]);
});
test("capture history remains bounded and chronological",()=>{
  const input=device();
  for(let i=0;i<inputCaptureHistoryLimit+10;i++){press(input);input.sample(null,39);}
  const outcomes=input.recentCaptures();
  assert.equal(outcomes.length,inputCaptureHistoryLimit);assert.equal(outcomes[0].pressId,11);
  assert.equal(outcomes.at(-1).pressId,inputCaptureHistoryLimit+10);
});
