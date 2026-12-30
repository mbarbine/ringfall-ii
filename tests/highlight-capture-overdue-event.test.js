// tests/highlight-capture-overdue-event.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

const deadline=30_000;
function setup(t){
  // Move wall time independently of timer delivery, as with a suspended page.
  t.mock.timers.enable({apis:['Date'],now:100_000});
  let recorder,released=0;
  const results=[];
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){recorder=this;this.state='inactive';this.listeners=new Map();}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){this.state='recording';}
    stop(){this.state='inactive';}
    emit(type,event={}){this.listeners.get(type)?.(event);}
    data(value){this.emit('dataavailable',{data:new Blob([value])});}
  }
  const capture=recordCanvas({captureStream:()=>({getTracks:()=>[{stop(){released++;}}]})},
    {Recorder,onDone:(error,blob)=>results.push({error,blob})});
  t.after(()=>capture.cancel());
  return {capture,recorder,results,released:()=>released};
}
test('overdue stop event cannot publish bytes before delayed timeout callback',t=>{
  const f=setup(t);f.recorder.data('partial');f.capture.finish();
  t.mock.timers.setTime(100_000+deadline);f.recorder.emit('stop');
  assert.equal(f.results.length,1);assert.match(f.results[0].error?.message??'',/finalization timed out/i);
  assert.equal(f.results[0].blob,null);assert.equal(f.released(),1);
});
test('overdue data retires capture without waiting for stop or timer delivery',t=>{
  const f=setup(t);f.capture.finish();t.mock.timers.setTime(100_000+deadline+1);
  f.recorder.data('late');assert.equal(f.results.length,1);assert.match(f.results[0].error.message,/finalization timed out/i);
  assert.equal(f.results[0].blob,null);assert.equal(f.released(),1);
  f.recorder.emit('stop');assert.equal(f.results.length,1);
});
test('final data and stop just before deadline still publish exact bytes',t=>{
  const f=setup(t);f.recorder.data('a');f.capture.finish();t.mock.timers.setTime(100_000+deadline-1);
  f.recorder.data('b');f.recorder.emit('stop');assert.equal(f.results.length,1);
  assert.equal(f.results[0].error,null);assert.equal(f.results[0].blob.size,2);assert.equal(f.released(),1);
});
