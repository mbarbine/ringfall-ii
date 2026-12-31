// tests/recovery-entry-regression.test.js
// Exercise the current application entry functions, not copied runtime implementations.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRuntimeBoundary} from '../src/runtime-fault.js';
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
function section(start,end){
  const i=main.indexOf(start),j=main.indexOf(end,i+start.length);
  assert.ok(i>=0&&j>i,'application section missing: '+start);
  return main.slice(i,j);
}
const entry=section('function frame(){','function networkAvailable(')
  +section('function serviceInput(){','function serviceInputWork(')
  +section('window.addEventListener("pagehide",','window.addEventListener("blur",');
function fixture(fault){
  const calls=[],reports=[],listeners=new Map();
  const hit=name=>{calls.push(name);if(fault===name)throw Error(name);};
  const boundary=createRuntimeBoundary(f=>reports.push(f));
  const env={runtimeBoundary:boundary,match:{tick:42,version:39,players:[]},ground:null,
    replayPlayback:null,resultReplayDeadline:null,pageRetired:false,
    window:{addEventListener:(name,callback)=>listeners.set(name,callback)},
    saveGroundPosition:()=>hit('save'),releaseRoomInput:()=>hit('release'),
    sound:true,quietMatch:()=>hit('quiet'),ws:{close:()=>hit('disconnect')},
    inputTimer:13,clearInterval:id=>hit('timer-'+id),epoch:4,retry:{},
    unbindArena:()=>hit('unbind'),arena:{},retireSurface:()=>hit('dispose'),
    arenaRuntime:{close:dispose=>dispose()},
    graphicsBlocked:false,screen:'game',requestAnimationFrame:()=>hit('raf'),
    syncFrameCapture:()=>hit('metrics'),graphicsLost:()=>{hit('graphics');return false;},
    syncCombatLiveness:()=>hit('liveness'),combatLiveness:{sample:kind=>hit(kind)},
    performance:{now:()=>0},drawFrame:()=>hit('draw'),serviceInputWork:()=>hit('work')};
  const api=new Function(...Object.keys(env),entry+'\nreturn {frame,serviceInput};')(...Object.values(env));
  return {...api,boundary,reports,calls,hide:persisted=>listeners.get('pagehide')({persisted})};
}
for(const [method,fault,stage] of [
  ['frame','metrics','frame-metrics'],['frame','graphics','graphics-check'],
  ['frame','liveness','liveness'],['frame','frame','liveness'],
  ['serviceInput','metrics','frame-metrics'],['serviceInput','liveness','liveness'],
  ['serviceInput','input','liveness']
]){
  test(method+' contains '+fault+' and does not retry the damaged match',()=>{
    const f=fixture(fault);
    assert.doesNotThrow(()=>f[method]());
    assert.equal(f.boundary.failure?.stage,stage);
    assert.equal(f.boundary.failure?.tick,42);
    assert.equal(f.reports.length,1);
    const before=f.calls.length;
    f.frame();f.serviceInput();
    assert.deepEqual(f.calls.slice(before),['raf']);
  });
}
test('healthy frame and input timer retain ordered operations',()=>{
  const f=fixture();
  f.frame();f.serviceInput();
  assert.deepEqual(f.calls,['raf','metrics','graphics','liveness','frame','draw','metrics','liveness','work','input']);
  assert.equal(f.boundary.failure,null);
});
test('a cached page retains the input timer and rendering until final exit',()=>{
  const f=fixture();
  f.hide(true);
  assert.deepEqual(f.calls,['save','release','quiet','disconnect']);
  f.calls.length=0;
  f.frame();f.serviceInput();
  assert.deepEqual(f.calls,['raf','metrics','graphics','liveness','frame','draw','metrics','liveness','work','input']);
  f.calls.length=0;
  f.hide(false);
  assert.deepEqual(f.calls,['save','release','quiet','disconnect','timer-13','unbind','dispose']);
  f.calls.length=0;
  f.hide(false);
  f.frame();f.serviceInput();
  assert.deepEqual(f.calls,[]);
  assert.equal(f.boundary.failure,null);
});
test('a failing departure still silences queued timer and animation work',()=>{
  const f=fixture('save');
  assert.throws(()=>f.hide(false),/save/);
  f.serviceInput();f.frame();
  assert.deepEqual(f.calls,['save','timer-13','unbind','dispose']);
});

const loss=section('function loseGraphics(){','function abandonGraphicsRecovery(){');
for(const fault of ['input','music','crowd','effects','liveness','metrics','notice']){
  test('WebGL loss attempts mandatory cleanup after '+fault+' fails',()=>{
    const calls=[],reports=[],listeners=new Map();
    const hit=name=>{calls.push(name);if(name===fault)throw Error(name);};
    const boundary=createRuntimeBoundary(f=>reports.push(f));
    const env={runtimeBoundary:boundary,match:{tick:8,players:[]},ground:null,
      $:()=>({addEventListener:(name,fn)=>listeners.set(name,fn)}),
      arena:{renderer:{getContext:()=>({isContextLost:()=>true})}},
      syncFrameCapture:()=>hit('metrics'),suspendCombatLiveness:()=>hit('liveness'),
      updateGraphicsNotice:()=>hit('notice'),music:{pause:()=>hit('music')},
      crowd:{pause:()=>hit('crowd')},sound:true,audioCtx:{},muteEffects:()=>hit('effects'),
      releaseRoomInput:()=>hit('input'),console:{warn(){}}};
    const state=new Function(...Object.keys(env),'let restorePending=true,graphicsBlocked=false,graphicsLosses=0,credit=5,localPrevious={},replacementReady=false;\n'+loss+'\nreturn ()=>({graphicsBlocked,graphicsLosses,credit,localPrevious});')(...Object.values(env));
    let canceled=false;
    const event={preventDefault(){canceled=true;}};
    assert.doesNotThrow(()=>listeners.get('webglcontextlost')(event));
    assert.equal(canceled,true);
    assert.equal(reports.length,1);
    assert.deepEqual(state(),{graphicsBlocked:true,graphicsLosses:1,credit:0,localPrevious:null});
    for(const name of ['input','music','crowd','effects','liveness','metrics'])assert.equal(calls.filter(x=>x===name).length,1,name);
    listeners.get('webglcontextlost')(event);
    assert.equal(reports.length,1);
  });
}
