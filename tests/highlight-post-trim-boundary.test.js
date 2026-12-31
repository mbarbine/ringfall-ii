// tests/highlight-post-trim-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {HighlightDesk,makeHighlightClip,highlightFrame,highlightTickCost} from '../src/highlight-desk.js';

const desk=new HighlightDesk();
desk.observe(120,[{type:'throw',t:120,n:1,label:'Observed throw',slot:0,target:1}]);
const clip=makeHighlightClip(desk.rows[0],140);

test('an integer seek beyond the recorded trim cannot retain a cinematic camera subject',()=>{
  assert.equal(highlightFrame(clip,clip.end+1,true),null);
});
test('interpolated playheads beyond the trim cannot retain highlight presentation',()=>{
  assert.equal(highlightFrame(clip,clip.end+.25,true),null);
});
test('ordinary viewing beyond the trim does not retain the completed highlight label',()=>{
  assert.equal(highlightFrame(clip,clip.end+1,false),null);
});
test('the exact terminal frame retains the completion cue and final camera',()=>{
  const frame=highlightFrame(clip,clip.end,true);
  assert.equal(frame.phase,'end');
  assert.equal(frame.rate,1);
  assert.equal(frame.shot.reviewAngle,3);
  assert.equal(highlightTickCost(clip,clip.end,true),1);
});
test('in-trim fractional frames retain their original cinematic pacing',()=>{
  const frame=highlightFrame(clip,clip.tick+.5,true);
  assert.equal(frame.phase,'contact');
  assert.ok(frame.rate<1);
  assert.equal(frame.shot.reviewAngle,3);
  assert.equal(highlightTickCost(clip,clip.end+.25,true),1);
});
