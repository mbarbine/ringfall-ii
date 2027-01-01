// tests/presentation-crowd-invalid-arrival.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {fanResponse} from '../src/crowd.js';
const seat={x:3,z:4,row:2,fan:{favorite:0,taste:0,section:1,sectionTempo:.145}};
const hit={n:1,t:20,x:0,z:0,power:.8,kind:'impact',supportSlot:0,opposedSlot:1,novelty:1,comeback:0};
const frame=(cues,rules=39,tick=55)=>({tick,cues,rules,anticipation:.2,tag:false});
const bad=fields=>({...hit,n:2,...fields});
for(const rules of [38,39]){
  test(`rules ${rules}: missing or nonfinite geometry cannot poison fan pose`,()=>{
    const expected=fanResponse(frame([hit],rules),seat,0);
    assert.equal(expected.event,1);
    for(const invalid of [bad({x:undefined}),bad({z:NaN}),bad({x:Infinity}),bad({x:Symbol('x')}),null]){
      for(const cues of [[invalid,hit],[hit,invalid]])assert.deepEqual(fanResponse(frame(cues,rules),seat,0),expected);
    }
  });
  test(`rules ${rules}: malformed clock and power cannot create an audible cue`,()=>{
    const expected=fanResponse(frame([hit],rules),seat,0);
    for(const invalid of [bad({t:NaN}),bad({t:'20'}),bad({t:100n}),bad({power:NaN}),bad({power:Infinity}),bad({power:'1'})]){
      for(const cues of [[invalid,hit],[hit,invalid]])assert.deepEqual(fanResponse(frame(cues,rules),seat,0),expected);
    }
  });
  test(`rules ${rules}: reused spectator workspace remains finite after malformed-only frame`,()=>{
    const out={};
    fanResponse(frame([hit],rules),seat,0,out);
    assert.deepEqual(fanResponse(frame([bad({x:NaN})],rules),seat,0,out),fanResponse(frame([],rules),seat,0));
    assert.deepEqual(fanResponse(frame([hit],rules),seat,0,out),fanResponse(frame([hit],rules),seat,0));
  });
}
