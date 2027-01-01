// tests/presentation-render-counter-integrity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics,renderMetricsText} from '../src/render-metrics.js';

function fixture(){
  const info={autoReset:false,render:{frame:1,calls:100,triangles:200,points:30,lines:40}};
  return {info,metrics:createRenderMetrics({info})};
}

for(const [field,value] of [['calls',1],['triangles',NaN],['points',undefined],['lines',Infinity],['calls',100.5],['triangles',Number.MAX_SAFE_INTEGER+1]]){
  test(`invalid ${field} counter (${value}) does not publish work or poison next frame`,()=>{
    const {info,metrics}=fixture();
    metrics.begin();info.render.frame++;info.render[field]=value;metrics.end();
    assert.equal(info.autoReset,false);
    assert.equal(metrics.snapshot().presentation,null);
    assert.doesNotMatch(renderMetricsText(metrics),/Draws/);
    Object.assign(info.render,{calls:100,triangles:200,points:30,lines:40});
    metrics.begin();info.render.frame++;info.render.calls+=3;metrics.end();
    assert.deepEqual(metrics.snapshot().presentation,{renders:1,calls:3,triangles:0,points:0,lines:0});
  });
}

test('negative initial accumulator cannot fabricate positive draw work',()=>{
  const {info,metrics}=fixture();info.render.calls=-5;
  metrics.begin();info.render.frame++;info.render.calls=4;metrics.end();
  assert.equal(metrics.snapshot().presentation,null);
});
