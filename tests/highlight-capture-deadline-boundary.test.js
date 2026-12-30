// tests/highlight-capture-deadline-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

const start=100_000,deadline=30_000;
function setup(t){
  t.mock.timers.enable({apis:['Date'],now:start});
  let recorder,released=0;
  const results=[];
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){recorder=this;this.state='inactive';this.listeners=new Map();this.stops=0;}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){this.state='recording';}
    stop(){this.stops++;this.state='inactive';}
    emit(type,event={}){this.listeners.get(type)?.(event);}
  }
  const capture=recordCanvas({captureStream:()=>({getTracks:()=>[{stop(){released++;}}]})},
    {Recorder,onDone:(error,blob)=>results.push({error,blob})});
  t.after(()=>capture.cancel());
  recorder.emit('dataavailable',{data:new Blob(['recorded'])});
  capture.finish();
  return {capture,recorder,results,released:()=>released};
}
function assertExpired(f){
  assert.equal(f.results.length,1);
  assert.match(f.results[0].error?.message??'',/finalization timed out/i);
  assert.equal(f.results[0].blob,null);
  assert.equal(f.released(),1);
  assert.equal(f.recorder.stops,1);
}
test('duplicate finish after expiry retires resources even when timer delivery is delayed',t=>{
  const f=setup(t);t.mock.timers.setTime(start+deadline);
  f.capture.finish();assertExpired(f);
  f.recorder.emit('stop');assertExpired(f);
});
test('assembly that crosses the original deadline cannot publish a completed blob',t=>{
  const f=setup(t),NativeBlob=globalThis.Blob;
  t.mock.timers.setTime(start+deadline-1);
  t.mock.method(globalThis,'Blob',function(parts,options){
    const blob=new NativeBlob(parts,options);
    t.mock.timers.setTime(start+deadline);return blob;
  });
  f.recorder.emit('stop');assertExpired(f);
});
test('assembly completed before expiry preserves original bytes and settles once',async t=>{
  const f=setup(t);t.mock.timers.setTime(start+deadline-1);
  f.recorder.emit('stop');f.capture.finish();
  assert.equal(f.results.length,1);assert.equal(f.results[0].error,null);
  assert.equal(await f.results[0].blob.text(),'recorded');assert.equal(f.released(),1);
});
