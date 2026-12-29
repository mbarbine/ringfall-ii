// tests/replay-presentation-admission.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {replayPresentation,replayChapters} from '../src/replay-controls.js';
import {highlightFrame,highlightTickCost} from '../src/highlight-desk.js';
const base={start:20,tick:90,end:144};
const view={enabled:true,reduced:false,angle:'Auto',ar:false,speed:1};
const invalid=[{}, {start:20,tick:90}, ...[{start:-1},{start:91},{start:20.5},{tick:NaN},{tick:145},{end:Infinity},{end:19},{start:90,end:90},{end:Number.MAX_SAFE_INTEGER+1}].map(patch=>({...base,...patch}))];
const ordinary={cinematic:false,retime:false,wide:false};
test('malformed clips never take control of the ordinary replay camera or clock',()=>{
  for(const clip of invalid){
    assert.deepEqual(replayPresentation({...view,clip}),ordinary,JSON.stringify(clip));
    assert.equal(highlightFrame(clip,90,true),null);
    assert.equal(highlightTickCost(clip,90,true),1);
    assert.equal(replayChapters(clip,200),null);
  }
});
test('malformed clips do not force the wide view even with FX disabled or reduced motion',()=>{
  for(const clip of invalid)for(const patch of [{enabled:false},{reduced:true}])
    assert.deepEqual(replayPresentation({...view,...patch,clip}),ordinary);
});
test('valid private trims retain cinematic, terminal and manual-view behavior',()=>{
  for(const clip of [base,{start:0,tick:1000,end:25000},{start:20,tick:144,end:144}]){
    assert.deepEqual(replayPresentation({...view,clip}),{cinematic:true,retime:true,wide:true});
    assert.deepEqual(replayPresentation({...view,clip,reduced:true}),{cinematic:false,retime:false,wide:true});
    assert.deepEqual(replayPresentation({...view,clip,angle:'Crane'}),ordinary);
    assert.equal(replayChapters(clip,clip.end).contact,clip.tick);
    assert.equal(replayChapters(clip,clip.end-1),null);
    assert.equal(replayChapters(clip,Infinity),null);
  }
});
