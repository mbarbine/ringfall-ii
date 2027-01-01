// tests/presentation-render-counter-missing-start.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics} from '../src/render-metrics.js';

for(const [field,missing] of [['calls',undefined],['triangles',null],['points',undefined],['lines',null]]){
  test(`missing initial ${field} cannot fabricate a measured delta`,()=>{
    const info={autoReset:false,render:{frame:1,calls:100,triangles:200,points:30,lines:40}};
    const metrics=createRenderMetrics({info});
    info.render[field]=missing;
    metrics.begin();info.render.frame++;info.render[field]=9;metrics.end();
    assert.equal(info.autoReset,false);
    assert.equal(metrics.snapshot().presentation,null);
    metrics.begin();info.render.frame++;info.render[field]++;metrics.end();
    assert.equal(metrics.snapshot().presentation[field],1);
    metrics.dispose();
  });
}

test('renderer-owned reset establishes a valid zero baseline',()=>{
  const info={autoReset:true,render:{frame:1},reset(){Object.assign(this.render,{calls:0,triangles:0,points:0,lines:0});}};
  const metrics=createRenderMetrics({info});
  metrics.begin();info.render.frame++;info.render.calls=9;metrics.end();
  assert.deepEqual(metrics.snapshot().presentation,{renders:1,calls:9,triangles:0,points:0,lines:0});
  assert.equal(info.autoReset,true);metrics.dispose();
});
