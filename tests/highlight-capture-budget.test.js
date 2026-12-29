// tests/highlight-capture-budget.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordCanvas} from '../src/clip-video.js';

function fixture(){
  const calls={capture:0,construct:0,start:0,stop:0,release:0};
  const results=[];
  let recorder;
  class Recorder {
    static isTypeSupported(type){return type==='video/webm';}
    constructor(){calls.construct++;recorder=this;this.state='inactive';this.listeners=new Map();}
    addEventListener(type,listener){this.listeners.set(type,listener);}
    start(){calls.start++;this.state='recording';}
    stop(){calls.stop++;this.state='inactive';this.emit('stop');}
    emit(type,event={}){this.listeners.get(type)?.(event);}
  }
  const canvas={captureStream(){calls.capture++;return {getTracks:()=>[{stop(){calls.release++;}}]};}};
  const start=options=>recordCanvas(canvas,{Recorder,onDone:(error,blob)=>results.push({error,blob}),...options});
  return {calls,results,start,recorder:()=>recorder};
}

for(const maxBytes of [NaN,Infinity,-Infinity,0,-1,1.5,Number.MAX_SAFE_INTEGER+1,'4',null]){
  test(`reject invalid capture budget ${String(maxBytes)} before allocation`,()=>{
    const f=fixture();
    assert.throws(()=>f.start({maxBytes}),/invalid video size limit/i);
    assert.deepEqual(f.calls,{capture:0,construct:0,start:0,stop:0,release:0});
    assert.deepEqual(f.results,[]);
  });
}

test('default and positive integer budgets preserve bounded exports',()=>{
  for(const options of [{},{maxBytes:4}]){
    const f=fixture(),capture=f.start(options);
    f.recorder().emit('dataavailable',{data:new Blob(['1234'])});capture.finish();
    assert.equal(f.results.length,1);assert.equal(f.results[0].error,null);assert.equal(f.results[0].blob.size,4);
    assert.deepEqual(f.calls,{capture:1,construct:1,start:1,stop:1,release:1});
  }
});

test('minimum positive budget rejects the first excess chunk and releases capture',()=>{
  const f=fixture();f.start({maxBytes:1});
  f.recorder().emit('dataavailable',{data:new Blob(['12'])});
  assert.equal(f.results.length,1);assert.match(f.results[0].error.message,/size limit exceeded/i);assert.equal(f.results[0].blob,null);
  assert.deepEqual(f.calls,{capture:1,construct:1,start:1,stop:1,release:1});
});
