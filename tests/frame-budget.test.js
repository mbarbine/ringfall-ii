// tests/frame-budget.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {observeFrameBudget, frameBudget} from "../src/frame-budget.js";
import {soundEvents} from "../src/sound.js";

test("selected quality survives isolated stalls, sustained pressure and recovery",()=>{
  for (const phone of [true,false]) for(const performance of [false,true]) {
    const budget=frameBudget(phone,performance);
    const selected={cap:budget.cap,shadows:budget.shadows,performance:budget.performance};
    const frames=[.12,...Array(25).fill(.016),...Array(100).fill(.12),
      ...Array(1500).fill(.015),...Array(200).fill(1/30),...Array(200).fill(1/15)];
    for(const dt of frames){
      observeFrameBudget(budget,dt);
      assert.deepEqual({cap:budget.cap,shadows:budget.shadows,performance:budget.performance},selected);
    }
    assert.equal(budget.samples,frames.length);
    assert.ok(budget.average>1/60 && Number.isFinite(budget.average));
    assert.equal(budget.slow,200);
  }
});

test("suspension and invalid samples cannot alter quality or corrupt timing telemetry",()=>{
  const budget=frameBudget(false);
  observeFrameBudget(budget,.12);
  const sample={average:budget.average,samples:budget.samples};
  for(const dt of [2,5,Infinity,NaN,0,-1]){
    observeFrameBudget(budget,dt);
    assert.equal(budget.cap,2);assert.equal(budget.shadows,true);
    assert.deepEqual({average:budget.average,samples:budget.samples},sample);
    assert.equal(budget.slow,0);
  }
  budget.samples=budget.slow=Number.MAX_SAFE_INTEGER;
  observeFrameBudget(budget,.12);
  assert.equal(budget.samples,Number.MAX_SAFE_INTEGER);
  assert.equal(budget.slow,Number.MAX_SAFE_INTEGER);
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
