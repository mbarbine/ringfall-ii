// tests/highlight-capture-assembly-fault.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

function setup(){
  let recorder, released=0;
  const results=[];
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){recorder=this;this.state='inactive';this.listeners=new Map();}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){this.state='recording';}
    stop(){this.state='inactive';}
    emit(type,event={}){this.listeners.get(type)(event);}
  }
  const canvas={captureStream:()=>({getTracks:()=>[{stop(){released++;}}]})};
  const capture=recordCanvas(canvas,{Recorder,maxBytes:4,onDone:(error,blob)=>results.push({error,blob})});
  recorder.emit('dataavailable',{data:new Blob(['1234'])});
  capture.finish();
  return {recorder,capture,results,released:()=>released};
}

test('final blob assembly failure rejects export and releases tracks once',t=>{
  const {recorder,capture,results,released}=setup();
  const error=Error('final blob allocation failed');
  t.mock.method(globalThis,'Blob',function(){throw error;});
  assert.doesNotThrow(()=>recorder.emit('stop'));
  recorder.emit('stop');capture.cancel();
  assert.equal(results.length,1);assert.equal(results[0].error,error);
  assert.equal(results[0].blob,null);assert.equal(released(),1);
});

test('successful final assembly uses recorded bytes and releases once',()=>{
  const {recorder,results,released}=setup();
  recorder.emit('stop');recorder.emit('stop');
  assert.equal(results.length,1);assert.equal(results[0].error,null);
  assert.equal(results[0].blob.size,4);assert.equal(released(),1);
});

test('late duplicate stop does not attempt another final assembly',t=>{
  const {recorder,results,released}=setup();
  recorder.emit('stop');
  const construct=t.mock.method(globalThis,'Blob',function(){throw Error('duplicate allocation');});
  assert.doesNotThrow(()=>recorder.emit('stop'));
  assert.equal(construct.mock.callCount(),0);
  assert.equal(results.length,1);assert.equal(released(),1);
});
