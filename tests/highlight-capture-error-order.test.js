// tests/highlight-capture-error-order.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

function setup(){
  let recorder, released=0;
  const results=[];
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){recorder=this;this.state='inactive';this.calls=0;this.listeners=new Map();}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){this.state='recording';}
    stop(){this.calls++;this.state='inactive';}
    emit(type,event={}){this.listeners.get(type)(event);}
  }
  const canvas={captureStream:()=>({getTracks:()=>[{stop(){released++;}}]})};
  const capture=recordCanvas(canvas,{Recorder,maxBytes:4,onDone:(error,blob)=>results.push({error,blob})});
  return {recorder,capture,results,released:()=>released};
}
for(const [label,reject,reason] of [
  ['cancellation',({capture})=>capture.cancel('User canceled export'),'User canceled export'],
  ['overflow',({recorder})=>recorder.emit('dataavailable',{data:new Blob(['12345'])}),'Video size limit exceeded'],
  ['final-chunk overflow',({capture,recorder})=>{capture.finish();recorder.emit('dataavailable',{data:new Blob(['12345'])});},'Video size limit exceeded'],
])test(`late encoder error cannot replace ${label}`,()=>{
  const state=setup();reject(state);
  state.recorder.emit('error',{error:Error('late encoder fault')});
  state.recorder.emit('stop');state.capture.cancel('later cleanup');
  assert.equal(state.results.length,1);assert.equal(state.results[0].error.message,reason);
  assert.equal(state.results[0].blob,null);assert.equal(state.released(),1);assert.equal(state.recorder.calls,1);
});
test('encoder error still rejects a pending successful export',()=>{
  const {recorder,capture,results,released}=setup();
  recorder.emit('dataavailable',{data:new Blob(['1234'])});capture.finish();
  const error=Error('encoder fault');recorder.emit('error',{error});recorder.emit('stop');
  assert.equal(results.length,1);assert.equal(results[0].error,error);assert.equal(results[0].blob,null);assert.equal(released(),1);
});
test('encoder error without a supplied cause rejects active capture',()=>{
  const {recorder,results,released}=setup();recorder.emit('error');recorder.emit('stop');
  assert.equal(results.length,1);assert.equal(results[0].error.message,'Video encoder failed');assert.equal(results[0].blob,null);assert.equal(released(),1);
});
