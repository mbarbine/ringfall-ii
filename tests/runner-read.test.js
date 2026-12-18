import assert from "node:assert/strict";
import test from "node:test";
import {runnerRead} from "../src/runner-read.js";

const match={version:39,phase:"live"};
const fighter=(slot,fields={})=>({slot,x:0,z:0,vx:0,vz:0,
  outside:false,mode:"ready",stamina:100,...fields});
const rival=(slot,fields={})=>fighter(slot,{x:1.85,vx:-4,runTicks:18,...fields});

test("a runner closing or fleeing produces opposite cues for either seat/side",()=>{
  for(const slot of [0,1]){
    const sign=slot?-1:1;
    const f=Object.freeze(fighter(slot));
    const p=Object.freeze(rival(1-slot,{x:1.85*sign,vx:-4*sign}));
    assert.equal(runnerRead(Object.freeze(match),f,p).kind,"closing");
    assert.equal(runnerRead(match,f,{...p,vx:4*sign}).kind,"retreating");
    assert.equal(runnerRead(match,{...f,vx:-4*sign},p),undefined,"running together is not closing");
    const chasing=runnerRead(match,{...f,vx:6*sign},{...p,vx:3*sign});
    assert.match(chasing.cue,/^Closing on the runner/,"do not say the runner is charging when they flee");
  }
});

test("crossing cue requires a projected close pass, not just lateral velocity",()=>{
  const f=fighter(0);
  assert.equal(runnerRead(match,f,rival(1,{x:1.72,z:.34,vx:-3.7,vz:2.1})).kind,"crossing");
  assert.equal(runnerRead(match,f,rival(1,{x:1.6,z:.9,vx:0,vz:4})).kind,"retreating");
  assert.equal(runnerRead(match,f,rival(1,{x:2.7,z:.2,vx:-2.6,vz:2.75})),undefined);
});

test("slow movement, stale velocity and closed fights never give an attack cue",()=>{
  const f=fighter(0), p=rival(1);
  for(const rule of [{version:38},{phase:"intro"},{result:{}},{pin:{}},{lock:{}},{standCount:{}},{intermission:{}}])
    assert.equal(runnerRead({...match,...rule},f,p),undefined);
  for(const state of [{guard:true},{eliminated:true},{mode:"attack"},{stamina:4}])
    assert.equal(runnerRead(match,{...f,...state},p),undefined);
  for(const state of [{runTicks:0},{vx:0},{vx:NaN},{outside:true},{mode:"dodge"},
    {eliminated:true},{x:.4},{x:3}])
    assert.equal(runnerRead(match,f,{...p,...state}),undefined);
  let look;
  assert.equal(runnerRead(match,f,p,point=>(look=point,true)),undefined);
  assert.ok(Math.abs(look.x-.57)<1e-9,"observed trajectory has a bounded lookahead");
});

test("visible coast and rope return survive missing sprint counters without rewarding stale flags",()=>{
  const f=fighter(0);
  assert.equal(runnerRead(match,f,rival(1,{runTicks:0,coast:4})).kind,"closing");
  assert.equal(runnerRead(match,f,rival(1,{runTicks:0,rebound:34})).kind,"closing");
  assert.equal(runnerRead(match,f,rival(1,{runTicks:0,coast:4,vx:-.2})),undefined);
});
