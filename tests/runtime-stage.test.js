// tests/runtime-stage.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRuntimeBoundary} from '../src/runtime-fault.js';
const state=()=>({tick:301,version:39,players:[{slot:0,mode:'attack',action:'uppercut',age:8}]});
for(const stage of ['simulation','render','hud','input','audio','diagnostics'])test('attributes '+stage+' to its own stage and preserves entry',()=>{
 const reports=[],b=createRuntimeBoundary(f=>reports.push(f));let calls=0;
 assert.equal(b.run('frame',state,()=>b.stage('presentation',()=>b.stage(stage,()=>{calls++;throw Error('fault');}))),false);
 assert.equal(b.failure.stage,stage);assert.equal(b.failure.entry,'frame');assert.equal(b.failure.tick,301);
 assert.equal(b.failure.message,'fault');assert.equal(reports.length,1);
 assert.equal(b.run('input',state,()=>calls++),false);assert.equal(calls,1);
 b.clear();assert.equal(b.run('frame',state,()=>b.stage(stage,()=>calls++)),true);assert.equal(calls,2);
});
test('nested stages preserve return values and cannot reenter the frame',()=>{
 const b=createRuntimeBoundary(()=>assert.fail('no error expected'));
 assert.equal(b.run('frame',state,()=>{
  assert.equal(b.stage('input',()=>42),42);
  assert.equal(b.run('input',state,()=>assert.fail('nested run')),false);
 }),true);
 assert.equal(b.stage('outside',()=>17),17);
});
test('recovered exception does not mislabel a later different exception',()=>{
 const b=createRuntimeBoundary(()=>{});
 b.run('frame',state,()=>{try{b.stage('input',()=>{throw Error('recovered');});}catch{}throw Error('later');});
 assert.equal(b.failure.stage,'frame');assert.equal(b.failure.message,'later');
});
test('primitive throws retain the innermost stage',()=>{
 const b=createRuntimeBoundary(()=>{});
 b.run('timer',state,()=>b.stage('input',()=>{throw null;}));
 assert.equal(b.failure.stage,'input');assert.equal(b.failure.message,'null');
});
test('diagnostic context and reporting faults cannot mask the original fault',()=>{
 const b=createRuntimeBoundary(()=>{throw Error('overlay unavailable');});
 assert.equal(b.run('frame',()=>{throw Error('snapshot unavailable');},()=>b.stage('render',()=>{throw Error('GPU');})),false);
 assert.equal(b.failure.stage,'render');assert.equal(b.failure.message,'GPU');assert.equal(b.failure.tick,null);
 assert.equal(b.failure.contextError,'snapshot unavailable');assert.equal(b.failure.reportError,'overlay unavailable');
});
