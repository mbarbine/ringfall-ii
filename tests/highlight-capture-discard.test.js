// tests/highlight-capture-discard.test.js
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
    emit(type,event={}){this.listeners.get(type)?.(event);}
  }
  const canvas={captureStream:()=>({getTracks:()=>[{stop(){released++;}}]})};
  const capture=recordCanvas(canvas,{Recorder,maxBytes:4,onDone:(error,blob)=>results.push({error,blob})});
  return {capture,recorder,results,released:()=>released};
}
for(const [name,discard,message] of [
  ['cancel',({capture})=>capture.cancel('User canceled'),'User canceled'],
  ['overflow',({recorder})=>recorder.emit('dataavailable',{data:new Blob(['12345'])}),'Video size limit exceeded'],
  ['cancel pending finish',({capture})=>{capture.finish();capture.cancel('Abandoned export');},'Abandoned export'],
  ['overflow pending finish',({capture,recorder})=>{capture.finish();recorder.emit('dataavailable',{data:new Blob(['12345'])});},'Video size limit exceeded'],
])test(`${name} releases discarded capture without waiting for encoder stop event`,()=>{
  const f=setup();f.recorder.emit('dataavailable',{data:new Blob(['1234'])});discard(f);
  assert.equal(f.recorder.calls,1);assert.equal(f.released(),1);
  assert.equal(f.results.length,1);assert.equal(f.results[0].error.message,message);assert.equal(f.results[0].blob,null);
  f.recorder.emit('dataavailable',{data:new Blob(['late'])});f.recorder.emit('error',{error:Error('late fault')});f.recorder.emit('stop');f.capture.finish();
  assert.equal(f.results.length,1);assert.equal(f.released(),1);assert.equal(f.recorder.calls,1);
});
test('successful finish still waits for the final encoder bytes',()=>{
  const f=setup();f.recorder.emit('dataavailable',{data:new Blob(['12'])});f.capture.finish();
  assert.equal(f.results.length,0);assert.equal(f.released(),0);
  f.recorder.emit('dataavailable',{data:new Blob(['34'])});f.recorder.emit('stop');
  assert.equal(f.results.length,1);assert.equal(f.results[0].error,null);assert.equal(f.results[0].blob.size,4);assert.equal(f.released(),1);
});
