// tests/highlight-capture-finalization-timeout.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

const deadline=30_000;
function setup(t,enable=true){
  if(enable)t.mock.timers.enable({apis:['setTimeout']});
  let recorder,released=0;
  const results=[];
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){recorder=this;this.state='inactive';this.calls=0;this.listeners=new Map();}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){this.state='recording';}
    stop(){this.calls++;this.state='inactive';}
    emit(type,event={}){this.listeners.get(type)?.(event);}
    data(value){this.emit('dataavailable',{data:new Blob([value])});}
  }
  const canvas={captureStream:()=>({getTracks:()=>[{stop(){released++;}}]})};
  const capture=recordCanvas(canvas,{Recorder,onDone:(error,blob)=>results.push({error,blob})});
  return {capture,recorder,results,released:()=>released};
}
test('missing final encoder event retires capture without publishing partial bytes',t=>{
  const f=setup(t);f.recorder.data('partial');f.capture.finish();
  t.mock.timers.tick(deadline-1);assert.equal(f.results.length,0);assert.equal(f.released(),0);
  t.mock.timers.tick(1);assert.equal(f.results.length,1);assert.match(f.results[0].error.message,/finalization timed out/i);
  assert.equal(f.results[0].blob,null);assert.equal(f.released(),1);
  f.recorder.data('late');f.recorder.emit('stop');f.capture.cancel();t.mock.timers.tick(deadline);
  assert.equal(f.results.length,1);assert.equal(f.released(),1);assert.equal(f.recorder.calls,1);
});
test('duplicate finish and final data cannot extend the bounded finalization window',t=>{
  const f=setup(t);f.capture.finish();t.mock.timers.tick(deadline-1);f.capture.finish();f.recorder.data('last');
  t.mock.timers.tick(1);assert.equal(f.results.length,1);assert.ok(f.results[0].error);assert.equal(f.released(),1);assert.equal(f.recorder.calls,1);
});
test('ordinary delayed successful export retains all bytes and clears deadline',t=>{
  const f=setup(t);f.recorder.data('a');f.capture.finish();t.mock.timers.tick(deadline-1);
  f.recorder.data('b');f.recorder.emit('stop');t.mock.timers.tick(deadline);
  assert.equal(f.results.length,1);assert.equal(f.results[0].error,null);assert.equal(f.results[0].blob.size,2);assert.equal(f.released(),1);
});
test('cancellation or encoder error supersedes the deadline',t=>{
  const f=setup(t);f.capture.finish();f.capture.cancel('Abandoned export');t.mock.timers.tick(deadline);
  assert.equal(f.results.length,1);assert.equal(f.results[0].error.message,'Abandoned export');assert.equal(f.released(),1);
  const g=setup(t,false);g.capture.finish();g.recorder.emit('error',{error:Error('Encoder fault')});t.mock.timers.tick(deadline);
  assert.equal(g.results.length,1);assert.equal(g.results[0].error.message,'Encoder fault');assert.equal(g.released(),1);
});
