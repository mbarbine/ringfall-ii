// tests/presentation-render-counter-work.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics} from '../src/render-metrics.js';

function fixture(autoReset){
  const info={autoReset,render:{frame:0,calls:13,triangles:17,points:19,lines:23},reset(){Object.assign(this.render,{calls:0,triangles:0,points:0,lines:0});}};
  return {info,metrics:createRenderMetrics({info})};
}

test('fixed counter snapshots avoid temporary entry-array construction per submitted frame',()=>{
  const {info,metrics}=fixture(false);
  const original=Object.fromEntries;let allocations=0;
  try{
    Object.fromEntries=function(...args){allocations++;return original.apply(this,args);};
    for(let i=0;i<1200;i++){metrics.begin();info.render.frame++;info.render.calls++;metrics.end();}
  }finally{Object.fromEntries=original;}
  assert.equal(allocations,0);
});

for(const autoReset of [false,true])test(`counter deltas preserve pass count and snapshot isolation with autoReset=${autoReset}`,()=>{
  const {info,metrics}=fixture(autoReset);
  for(let i=0;i<1024;i++){
    metrics.begin();assert.equal(info.autoReset,false);
    const renders=i%3+1,calls=i%19,triangles=i*17,points=i%7,lines=i%11;
    Object.assign(info.render,{frame:info.render.frame+renders,calls:info.render.calls+calls,triangles:info.render.triangles+triangles,points:info.render.points+points,lines:info.render.lines+lines});
    metrics.end();assert.equal(info.autoReset,autoReset);
    const snap=metrics.snapshot();assert.deepEqual(snap.presentation,{renders,calls,triangles,points,lines});
    snap.presentation.calls=-1;assert.equal(metrics.snapshot().presentation.calls,calls);
  }
  metrics.begin();metrics.end();assert.equal(metrics.snapshot().presentation,null);
  metrics.begin();info.render.frame++;metrics.end(false);assert.equal(metrics.snapshot().presentation,null);
  metrics.dispose();assert.equal(info.autoReset,autoReset);
});
