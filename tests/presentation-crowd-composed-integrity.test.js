// tests/presentation-crowd-composed-integrity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {fanResponse} from '../src/crowd.js';
import {applyFanEmotion} from '../src/crowd-personality.js';

const seat={x:3,z:4,row:2,fan:{favorite:0,taste:0,section:1,sectionTempo:.145}};
const hit={n:1,t:20,x:0,z:0,power:.8,kind:'impact',supportSlot:0,opposedSlot:1,novelty:1,comeback:0};
const frame=(cues,rules=39)=>({tick:55,cues,rules,anticipation:.2,tag:false});
const pose=()=>({left:.1,right:.2,leftForward:.4,rightForward:.5,leftElbow:.3,rightElbow:.4,leftYaw:.1,rightYaw:-.1,lean:.02,crouch:.05,rock:.03});

for(const rules of [38,39])test(`rules ${rules}: malformed cue does not disrupt composed spectator pose or next frame`,()=>{
  const workspace={};
  const render=cues=>applyFanEmotion(pose(),fanResponse(frame(cues,rules),seat,0,workspace));
  const expected=render([hit]);
  for(const invalid of [null,{...hit,n:2,x:NaN},{...hit,n:2,power:Infinity},{...hit,n:2,t:'20'}]){
    assert.deepEqual(render([invalid,hit]),expected);
    assert.deepEqual(render([hit,invalid]),expected);
    assert.deepEqual(render([hit]),expected);
  }
  assert.ok(Object.values(expected).every(Number.isFinite));
});

test('malformed presentation gain cannot poison a real crowd readout',()=>{
  const read=fanResponse(frame([hit]),seat,0);
  assert.equal(read.mood,'applaud');
  const expected=applyFanEmotion(pose(),read,0);
  for(const gain of [NaN,Infinity,-Infinity,'invalid',null]){
    const actual=applyFanEmotion(pose(),read,gain);
    assert.deepEqual(actual,expected);
    assert.ok(Object.values(actual).every(Number.isFinite));
    assert.deepEqual(applyFanEmotion(pose(),read,gain,true),pose());
  }
});
