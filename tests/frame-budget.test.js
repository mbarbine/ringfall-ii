// tests/frame-budget.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {adapt, frameBudget} from "../src/frame-budget.js";
import {soundEvents} from "../src/sound.js";

test("adaptive graphics survives isolated stalls and responds to sustained lag in four frames",()=>{
  for (const phone of [true,false]) {
    const budget=frameBudget(phone);
    const cap=budget.cap;
    adapt(budget,.12,phone);
    for (let i=0;i<25;i++) adapt(budget,.016,phone);
    assert.equal(cap,budget.cap);
    for(let i=0;i<4;i++) adapt(budget,.12,phone);
    assert.equal(budget.cap,.65);
    assert.equal(budget.shadows,false);
    for(let i=0;i<99;i++) adapt(budget,.015,phone);
    assert.equal(budget.cap,.65);
    for(let i=0;i<1500;i++)adapt(budget,.015,phone);
    assert.equal(budget.shadows,true);
    assert.equal(budget.cap,phone?1.65:2);
  }
  const stable=frameBudget(true);
  for(let i=0;i<200;i++) adapt(stable,1/30,true);
  assert.ok(stable.cap>=1 && stable.shadows);
});

test("scheduled fall bells remain silent until their requested cue",()=>{
  const starts=[];
  const param={setValueAtTime(){}, exponentialRampToValueAtTime(){}};
  const audio={
    createGain(){return {gain:param,connect(){}};},
    createOscillator(){return {frequency:param,connect:g=>g,start:t=>starts.push(t),stop(){}};}
  };
  assert.equal(soundEvents(audio,[{type:"round"}],42),true);
  assert.deepEqual(starts,[42,42.14]);
});

test("a pursued lift cues the plant and scuff without announcing a landing",()=>{
  const starts=[];
  const param={setValueAtTime(){},exponentialRampToValueAtTime(){}};
  const unit=()=>({frequency:param,gain:param,connect:n=>n,start:t=>starts.push(t),stop(){}});
  const audio={sampleRate:8000,createOscillator:unit,createGain:unit,createBiquadFilter:unit,
    createBufferSource:unit,createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)})};
  assert.equal(soundEvents(audio,[{type:"lift"}],4),false);
  assert.deepEqual(starts,[]);
  assert.equal(soundEvents(audio,[{type:"lift",pursued:true}],5),false);
  assert.deepEqual(starts,[5,5.018]);
});
