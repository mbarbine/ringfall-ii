// tests/highlight-capture-start-failure.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

function failedStart({duringRelease=false}={}){
  const original=Error('encoder start failed');
  const results=[];
  let recorder, releases=0;
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){recorder=this;this.state='inactive';this.stops=0;this.listeners=new Map();}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){throw original;}
    stop(){this.stops++;this.state='inactive';this.emit('stop');}
    emit(type,event={}){this.listeners.get(type)?.(event);}
  }
  const canvas={captureStream:()=>({getTracks:()=>[{stop(){
    releases++;
    if(duringRelease)recorder.emit('error',{error:Error('cleanup callback')});
  }}]})};
  assert.throws(()=>recordCanvas(canvas,{Recorder,maxBytes:4,onDone:(error,blob)=>results.push({error,blob})}),error=>error===original);
  return {recorder,results,releases:()=>releases};
}

test('failed startup cannot deliver a late encoder error to the export owner',()=>{
  const f=failedStart();
  f.recorder.emit('error',{error:Error('late encoder fault')});
  f.recorder.emit('stop');
  assert.deepEqual(f.results,[]);assert.equal(f.releases(),1);assert.equal(f.recorder.stops,0);
});

test('failed startup cannot process an oversized late chunk or stop event',()=>{
  const f=failedStart();
  f.recorder.emit('dataavailable',{data:new Blob(['12345'])});
  f.recorder.emit('stop');
  assert.deepEqual(f.results,[]);assert.equal(f.releases(),1);assert.equal(f.recorder.stops,0);
});

test('failed startup closes before owned-track cleanup can reenter recorder listeners',()=>{
  const f=failedStart({duringRelease:true});
  assert.deepEqual(f.results,[]);assert.equal(f.releases(),1);assert.equal(f.recorder.stops,0);
});
