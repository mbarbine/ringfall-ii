// tests/highlight-playhead-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {highlightFrame,highlightTickCost,HighlightDesk,makeHighlightClip} from '../src/highlight-desk.js';
const desk=new HighlightDesk();
desk.observe(2,[{type:'throw',t:2,n:1,label:'Opening throw',slot:0,target:1}]);
const clip=makeHighlightClip(desk.rows[0],40);

test('pre-trim frames have no chapter, camera subject or pacing effect',()=>{
  for(const tick of [-2,-0.25])assert.equal(highlightFrame(clip,tick,true),null);
});
test('invalid playheads cannot inject nonfinite rates or camera shots',()=>{
  for(const tick of [NaN,Infinity,-Infinity,null,undefined,'2']){
    assert.equal(highlightFrame(clip,tick,true),null);
    assert.equal(highlightFrame(clip,tick,false),null);
  }
});
test('invalid and pre-trim debt calculations use ordinary tick cost',()=>{
  for(const tick of [-2,-0.25,NaN,Infinity,-Infinity,null,undefined,'2'])assert.equal(highlightTickCost(clip,tick,true),1);
});
test('fractional in-trim interpolation preserves contact camera and smooth rate',()=>{
  const frame=highlightFrame(clip,1.5,true);
  assert.equal(frame.phase,'contact');assert.equal(frame.shot.reviewAngle,3);
  assert.ok(frame.rate>.44&&frame.rate<1);
  assert.ok(highlightTickCost(clip,1,true)>1);
  assert.deepEqual(highlightFrame(clip,1.5,false),{phase:'contact',rate:1,shot:null});
});
test('exact terminal frame retains the completion state without slowing debt',()=>{
  assert.equal(highlightFrame(clip,clip.end,true).phase,'end');
  assert.equal(highlightFrame(clip,clip.end,true).rate,1);
  assert.equal(highlightTickCost(clip,clip.end,true),1);
  assert.equal(highlightTickCost(null,0,true),1);
  assert.equal(highlightFrame(null,0,true),null);
});
