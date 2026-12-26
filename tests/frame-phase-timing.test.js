// tests/frame-phase-timing.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePhaseSamples,createFrameCaptureLifecycle,measureFramePhase,framePhaseCaption} from '../src/frame-phase-timing.js';
import {createRuntimeBoundary} from '../src/runtime-fault.js';

test('all timer and render work is summed once into each frame interval',()=>{
  const samples=new FramePhaseSamples();
  samples.record('simulation',2);
  samples.record('hud',1);
  samples.record('simulation',3);
  samples.record('arena',20);
  samples.record('hud',4);
  assert.equal(samples.summary(),null);
  samples.frame();
  samples.frame();
  assert.deepEqual(samples.summary(),{frames:2,phases:{
    simulation:{calls:2,meanMs:2.5,p95Ms:5},
    arena:{calls:1,meanMs:10,p95Ms:20},
    hud:{calls:2,meanMs:2.5,p95Ms:5},
  }});
});

test('rolling frame window and reset bound samples and discard pending old work',()=>{
  const samples=new FramePhaseSamples();
  for(let i=1;i<=200;i++){
    samples.record('arena',i);samples.frame();
  }
  assert.deepEqual(samples.summary().phases.arena,{calls:180,meanMs:110.5,p95Ms:191});
  const detached=samples.summary();
  detached.phases.arena.calls=999;
  assert.equal(samples.summary().phases.arena.calls,180);
  samples.record('hud',1000);
  samples.reset();
  assert.equal(samples.summary(),null);
  samples.frame();
  assert.deepEqual(samples.summary().phases.hud,{calls:0,meanMs:0,p95Ms:0});
});

test('invalid durations are rejected while a timed zero differs from no calls',()=>{
  const samples=new FramePhaseSamples();
  for(const ms of [-1,NaN,Infinity,'1',undefined])assert.equal(samples.record('arena',ms),false);
  assert.equal(samples.record('unknown',1),false);
  assert.equal(samples.record('arena',0),true);
  samples.frame();
  assert.deepEqual(samples.summary().phases.arena,{calls:1,meanMs:0,p95Ms:0});
  assert.match(framePhaseCaption(samples.summary()),/local sim none · arena 0\.0\/0\.0 · HUD none/);
  assert.match(framePhaseCaption(samples.summary()),/CPU\/submission wall ms\/frame \(mean\/p95\)/);
  assert.equal(framePhaseCaption(null),'');
  for(const limit of [0,-1,181,1.5,Infinity])assert.throws(()=>new FramePhaseSamples(limit),RangeError);
  assert.equal(samples.record('arena',Number.MAX_VALUE),true);
  assert.equal(samples.record('arena',Number.MAX_VALUE),false);
});

test('disabled measurement calls no clock or recorder and preserves return identity',()=>{
  const result={value:1};let calls=0;
  const fail=()=>{throw Error('disabled instrumentation ran');};
  assert.equal(measureFramePhase(false,{record:fail},'simulation',()=>{calls++;return result;},fail),result);
  assert.equal(calls,1);
});

test('inactive presentations cannot charge old CPU or GPU windows to resumed live frames',()=>{
  for(const reason of ['entrance','impact replay','pause','graphics restoration','stats off']){
    const samples=new FramePhaseSamples();
    const gpu={pending:[],measured:[]};
    let resets=0,now=0,clockCalls=0;
    const capture=createFrameCaptureLifecycle(()=>{
      resets++;samples.reset();gpu.pending=[];gpu.measured=[];
    });
    const clock=()=>{clockCalls++;return now;};
    const draw=(active,ms)=>measureFramePhase(capture(active),samples,'arena',()=>{now+=ms;},clock);
    draw(true,4);samples.frame();
    samples.record('simulation',7);
    gpu.pending.push('old query');gpu.measured.push(11);

    assert.equal(capture(false),false,reason);
    assert.equal(samples.summary(),null,reason);
    assert.deepEqual(gpu,{pending:[],measured:[]},reason);
    const stoppedClocks=clockCalls;
    for(let i=0;i<12;i++)draw(false,100);
    assert.equal(clockCalls,stoppedClocks,reason+' must stay timer-free');
    assert.equal(resets,2,reason+' must not reset on each inactive draw');

    draw(true,3);samples.frame();
    assert.equal(resets,3,reason);
    assert.deepEqual(samples.summary(),{frames:1,phases:{
      simulation:{calls:0,meanMs:0,p95Ms:0},
      arena:{calls:1,meanMs:3,p95Ms:3},
      hud:{calls:0,meanMs:0,p95Ms:0},
    }},reason);
  }
});

test('unchanged active state preserves input-timer work and rolling frame history',()=>{
  const samples=new FramePhaseSamples();let resets=0;
  const capture=createFrameCaptureLifecycle(()=>{resets++;samples.reset();});
  assert.equal(capture(true),true);
  samples.record('simulation',2);
  assert.equal(capture(true),true);
  samples.record('arena',5);samples.frame();
  samples.record('simulation',3);
  assert.equal(capture(true),true);
  samples.record('arena',7);samples.frame();
  assert.equal(resets,1);
  assert.deepEqual(samples.summary(),{frames:2,phases:{
    simulation:{calls:2,meanMs:2.5,p95Ms:3},
    arena:{calls:2,meanMs:6,p95Ms:7},
    hud:{calls:0,meanMs:0,p95Ms:0},
  }});
});

test('immediate stop and resume discard pending work even without an intervening frame',()=>{
  const samples=new FramePhaseSamples();let resets=0;
  const capture=createFrameCaptureLifecycle(()=>{resets++;samples.reset();});
  assert.equal(capture(false),false);assert.equal(resets,0);
  capture(true);samples.record('arena',80);
  capture(false);capture(true);
  samples.record('arena',2);samples.frame();
  assert.equal(resets,3);
  assert.deepEqual(samples.summary().phases.arena,{calls:1,meanMs:2,p95Ms:2});
});

test('timed work preserves results and nested runtime fault attribution without retries',()=>{
  const samples=new FramePhaseSamples();
  const times=[10,12,20,25];let index=0,calls=0,reported;
  const clock=()=>times[index++];
  assert.equal(measureFramePhase(true,samples,'arena',()=>{calls++;return 42;},clock),42);
  const fault=new Error('original simulation fault');
  const boundary=createRuntimeBoundary(failure=>{reported=failure;});
  assert.equal(boundary.run('input-timer',()=>({tick:15,version:39,players:[]}),()=>
    measureFramePhase(true,samples,'simulation',()=>boundary.stage('simulation',()=>{calls++;throw fault;}),clock)),false);
  assert.equal(calls,2);
  assert.equal(index,4);
  assert.equal(reported.stage,'simulation');
  assert.equal(reported.entry,'input-timer');
  assert.equal(reported.message,fault.message);
  samples.frame();
  assert.deepEqual(samples.summary().phases.simulation,{calls:1,meanMs:5,p95Ms:5});
  assert.deepEqual(samples.summary().phases.arena,{calls:1,meanMs:2,p95Ms:2});
  assert.throws(()=>measureFramePhase(false,samples,'hud',()=>{throw fault;},clock),error=>error===fault);
});

// Optional statistics must never execute a combat operation twice, suppress
// it, or replace its error. Missing timing evidence remains explicitly incomplete.
test('a failing start clock cannot suppress a simulation step',()=>{
  const samples=new FramePhaseSamples(),result={tick:1};let calls=0;
  assert.equal(measureFramePhase(true,samples,'simulation',()=>{calls++;return result;},()=>{throw Error('clock unavailable');}),result);
  assert.equal(calls,1);
  samples.frame();
  assert.equal(samples.summary().unavailable,1);
  assert.equal(samples.summary().phases.simulation.calls,0);
});

test('an unavailable closing clock preserves the original runtime error and its stage',()=>{
  const samples=new FramePhaseSamples();let reads=0,calls=0;
  const clock=()=>{if(++reads===2)throw Error('closing clock unavailable');return 10;};
  const boundary=createRuntimeBoundary(()=>{});
  assert.equal(boundary.run('input-timer',()=>({tick:15,version:39}),()=>
    measureFramePhase(true,samples,'simulation',()=>boundary.stage('simulation',()=>{calls++;throw Error('original contact fault');}),clock)),false);
  assert.equal(calls,1);
  assert.equal(boundary.failure.stage,'simulation');
  assert.equal(boundary.failure.message,'original contact fault');
  samples.frame();
  assert.equal(samples.summary().unavailable,1);
});

test('a failed recorder cannot turn a completed operation into a runtime fault',()=>{
  const samples=new FramePhaseSamples();let calls=0,reads=0;
  samples.record=()=>{throw Error('recorder unavailable');};
  const boundary=createRuntimeBoundary(()=>{});
  assert.equal(boundary.run('animation-frame',()=>({tick:15}),()=>
    measureFramePhase(true,samples,'hud',()=>boundary.stage('hud',()=>++calls),()=>++reads)),true);
  assert.equal(calls,1);
  assert.equal(boundary.failure,null);
  samples.frame();
  assert.equal(samples.summary().unavailable,1);
  assert.match(framePhaseCaption(samples.summary()),/incomplete.*1 unavailable/);
});

test('invalid measurements remain incomplete until the next capture reset',()=>{
  const samples=new FramePhaseSamples();let calls=0;
  for(const [start,end] of [[NaN,1],[0,Infinity],[10,9]]){
    const times=[start,end];
    assert.equal(measureFramePhase(true,samples,'arena',()=>++calls,()=>times.shift()),calls);
  }
  samples.frame();
  assert.equal(samples.summary().unavailable,3);
  assert.equal(samples.summary().phases.arena.calls,0);
  const times=[10,14];
  measureFramePhase(true,samples,'arena',()=>++calls,()=>times.shift());
  samples.frame();
  assert.equal(samples.summary().unavailable,3);
  assert.equal(samples.summary().phases.arena.calls,1);
  samples.reset();samples.frame();
  assert.equal(samples.summary().unavailable,undefined);
  assert.doesNotMatch(framePhaseCaption(samples.summary()),/incomplete/);
});
