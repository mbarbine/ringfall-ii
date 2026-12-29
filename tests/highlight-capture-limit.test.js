// tests/highlight-capture-limit.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

function setup({throwOnStop=false}={}){
  let recorder, released=0;
  const results=[];
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){recorder=this;this.state='inactive';this.calls=0;this.listeners=new Map();}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){this.state='recording';}
    stop(){this.calls++;if(throwOnStop)throw Error('encoder stop failed');this.state='inactive';}
    data(size){this.listeners.get('dataavailable')({data:new Blob([new Uint8Array(size)])});}
    stopped(){this.state='inactive';this.listeners.get('stop')();}
  }
  const canvas={captureStream:()=>({getTracks:()=>[{stop(){released++;}}]})};
  const capture=recordCanvas(canvas,{Recorder,maxBytes:4,onDone:(error,blob)=>results.push({error,blob})});
  return {recorder,capture,results,released:()=>released};
}
test('overflow stop failure settles once and releases owned tracks',()=>{
  const {recorder,capture,results,released}=setup({throwOnStop:true});
  assert.doesNotThrow(()=>recorder.data(5));
  assert.equal(results.length,1);assert.match(results[0].error.message,/encoder stop failed/);
  assert.equal(results[0].blob,null);assert.equal(released(),1);
  capture.cancel();recorder.stopped();assert.equal(results.length,1);assert.equal(released(),1);
});
test('canceled recording ignores late oversized chunks and keeps cancellation reason',()=>{
  const {recorder,capture,results,released}=setup();
  capture.cancel('User canceled capture');recorder.data(5);recorder.stopped();
  assert.equal(recorder.calls,1);assert.equal(results.length,1);
  assert.equal(results[0].error.message,'User canceled capture');assert.equal(released(),1);
});
test('final oversized chunk invalidates an explicit finish without duplicate stop',()=>{
  const {recorder,capture,results,released}=setup();
  capture.finish();recorder.data(5);recorder.stopped();
  assert.equal(recorder.calls,1);assert.equal(results.length,1);
  assert.match(results[0].error.message,/Video size limit exceeded/);assert.equal(results[0].blob,null);assert.equal(released(),1);
});
test('exact-limit capture remains valid',()=>{
  const {recorder,capture,results,released}=setup();
  recorder.data(2);capture.finish();recorder.data(2);recorder.stopped();
  assert.equal(results[0].error,null);assert.equal(results[0].blob.size,4);assert.equal(released(),1);
});

test('repeated cancellation preserves the first terminal rejection',()=>{
  const {recorder,capture,results,released}=setup();
  capture.cancel('Original user cancellation');capture.cancel('Later cleanup');capture.finish();recorder.stopped();
  assert.equal(recorder.calls,1);assert.equal(results.length,1);
  assert.equal(results[0].error.message,'Original user cancellation');assert.equal(results[0].blob,null);assert.equal(released(),1);
});
test('overflow rejection survives later cleanup cancellation',()=>{
  const {recorder,capture,results,released}=setup();
  recorder.data(5);capture.cancel('Later cleanup');recorder.stopped();
  assert.equal(recorder.calls,1);assert.equal(results.length,1);
  assert.equal(results[0].error.message,'Video size limit exceeded');assert.equal(results[0].blob,null);assert.equal(released(),1);
});
test('pending finish may be canceled once but never revived or replaced',()=>{
  const {recorder,capture,results,released}=setup();
  recorder.data(2);capture.finish();capture.cancel('Abandoned export');capture.cancel('Later cleanup');capture.finish();recorder.data(2);recorder.stopped();
  assert.equal(recorder.calls,1);assert.equal(results.length,1);
  assert.equal(results[0].error.message,'Abandoned export');assert.equal(results[0].blob,null);assert.equal(released(),1);
});
