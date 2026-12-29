// tests/highlight-malformed-trim.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {highlightFrame,highlightTickCost} from '../src/highlight-desk.js';
const clip={start:10,tick:20,end:30,kind:'Throw',subject:{type:'throw',slot:0,target:1}};
const invalid=[{start:NaN},{start:-1},{start:21},{tick:NaN},{tick:31},{tick:20.5},{end:NaN},{end:19},{end:Infinity},{start:20,tick:20,end:20}];
test('invalid recorded trims cannot direct rendering',()=>{
  for(const patch of invalid)for(const cinematic of [true,false])assert.equal(highlightFrame({...clip,...patch},20,cinematic),null,JSON.stringify(patch));
});
test('invalid recorded trims cannot impose retiming debt',()=>{
  for(const patch of invalid)assert.equal(highlightTickCost({...clip,...patch},20,true),1,JSON.stringify(patch));
});
test('valid terminal-contact and fractional render ticks retain behavior',()=>{
  assert.equal(highlightFrame(clip,20.5,true).phase,'contact');
  assert.ok(highlightTickCost(clip,20,true)>1);
  assert.equal(highlightFrame({...clip,tick:30},30,true).phase,'end');
  assert.equal(highlightTickCost({...clip,tick:30},30,true),1);
});
