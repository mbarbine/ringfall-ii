// tests/highlight-capture-cleanup-fault.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

function fixture({failStart=false}={}){
  const startError=Error('encoder startup failed'), cleanupError=Error('track stop failed');
  const calls={video:0,clone:0,original:0};
  const results=[];
  let recorder;
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){recorder=this;this.state='inactive';this.listeners=new Map();}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){if(failStart)throw startError;this.state='recording';}
    stop(){this.state='inactive';this.emit('stop');}
    emit(type,event={}){this.listeners.get(type)?.(event);}
  }
  const original={stop(){calls.original++;},clone(){return {stop(){calls.clone++;}};}};
  const tracks=[{stop(){calls.video++;throw cleanupError;}}];
  const canvas={captureStream:()=>({getTracks:()=>tracks,addTrack:t=>tracks.push(t)})};
  const start=()=>recordCanvas(canvas,{Recorder,audioTracks:[original],onDone:(error,blob)=>results.push({error,blob})});
  return {start,startError,cleanupError,calls,results,recorder:()=>recorder};
}

test('startup failure preserves its cause and attempts cleanup of every owned track',()=>{
  const f=fixture({failStart:true});
  assert.throws(f.start,error=>error===f.startError);
  assert.deepEqual(f.calls,{video:1,clone:1,original:0});
  f.recorder().emit('error',{error:Error('late callback')});
  assert.deepEqual(f.results,[]);
});
test('cancellation settles once with its original reason despite a track cleanup failure',()=>{
  const f=fixture();const capture=f.start();
  capture.cancel('User canceled');capture.cancel();f.recorder().emit('stop');
  assert.deepEqual(f.calls,{video:1,clone:1,original:0});
  assert.equal(f.results.length,1);assert.equal(f.results[0].error.message,'User canceled');assert.equal(f.results[0].blob,null);
});
test('successful encoder output is not published as success after failed cleanup',()=>{
  const f=fixture();const capture=f.start();
  f.recorder().emit('dataavailable',{data:new Blob(['frames'])});capture.finish();
  f.recorder().emit('stop');capture.cancel();
  assert.deepEqual(f.calls,{video:1,clone:1,original:0});
  assert.equal(f.results.length,1);assert.match(f.results[0].error.message,/track cleanup failed/i);
  assert.equal(f.results[0].error.cause,f.cleanupError);assert.equal(f.results[0].blob,null);
});
