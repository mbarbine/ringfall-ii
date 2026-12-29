// tests/highlight-capture-ownership.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

class Recorder extends EventTarget {
  static isTypeSupported(type){return type==='video/webm';}
  constructor(){super();this.state='inactive';}
  start(){this.state='recording';}
  stop(){this.state='inactive';this.dispatchEvent(new Event('stop'));}
}
function setup(failAt=Infinity){
  const calls={video:0,original:0,clones:[0,0]};
  const video={stop(){calls.video++;}};
  const tracks=[video];
  const audioTracks=calls.clones.map((_,i)=>({
    stop(){calls.original++;},
    clone(){return {stop(){calls.clones[i]++;}};}
  }));
  let added=0;
  const canvas={captureStream:()=>({getTracks:()=>[...tracks],addTrack(track){
    if(++added===failAt)throw Error('stream admission failed');
    tracks.push(track);
  }})};
  return {canvas,tracks,audioTracks,calls};
}
test('failed first track admission releases the unattached audio clone',()=>{
  const {canvas,audioTracks,calls}=setup(1);
  assert.throws(()=>recordCanvas(canvas,{Recorder,audioTracks}),/stream admission failed/);
  assert.deepEqual(calls,{video:1,original:0,clones:[1,0]});
});
test('failed second track admission releases both admitted and unattached clones once',()=>{
  const {canvas,audioTracks,calls}=setup(2);
  assert.throws(()=>recordCanvas(canvas,{Recorder,audioTracks}),/stream admission failed/);
  assert.deepEqual(calls,{video:1,original:0,clones:[1,1]});
});
test('cancel releases all owned tracks even after a track leaves the export stream',()=>{
  const {canvas,tracks,audioTracks,calls}=setup();
  let callbacks=0;
  const capture=recordCanvas(canvas,{Recorder,audioTracks,onDone(error,blob){
    callbacks++;assert.match(error.message,/Recording canceled/);assert.equal(blob,null);
  }});
  tracks.pop();
  capture.cancel();capture.cancel();capture.finish();
  assert.equal(callbacks,1);
  assert.deepEqual(calls,{video:1,original:0,clones:[1,1]});
});
test('recorder construction failure releases the entire owned stream',()=>{
  const {canvas,audioTracks,calls}=setup();
  class BrokenRecorder extends Recorder { constructor(){super();throw Error('encoder failed');} }
  assert.throws(()=>recordCanvas(canvas,{Recorder:BrokenRecorder,audioTracks}),/encoder failed/);
  assert.deepEqual(calls,{video:1,original:0,clones:[1,1]});
});
