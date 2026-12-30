// tests/highlight-share-recorded-mark.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {HighlightDesk,exhibitionLink,readSharedHighlight,resolveSharedHighlight} from '../src/highlight-desk.js';

const desk=new HighlightDesk();
desk.observe(134,[{type:'throw',t:134,n:1,label:'Observed throw',slot:0,target:1}]);
const mark=desk.rows[0];
const cue=readSharedHighlight(exhibitionLink('https://example.test/exhibition.html',134,{start:44,tick:134,end:188}).searchParams);
const resolve=rows=>resolveSharedHighlight(cue,rows,188);
test('a null row cannot suppress a valid recorded highlight',()=>{
  assert.deepEqual(resolve([null,mark]),{...mark,end:188});
});
test('a sparse row cannot suppress a valid recorded highlight',()=>{
  assert.deepEqual(resolve([,mark]),{...mark,end:188});
});
test('missing or unrelated rows do not fabricate a recorded highlight',()=>{
  assert.equal(resolve([null,undefined,{start:45,tick:134}]),null);
});
test('ambiguous matching recorded subjects cannot select an arbitrary camera target',()=>{
  const conflicting={...mark,subject:{...mark.subject,slot:1,target:0}};
  assert.equal(resolve([mark,conflicting]),null);
});
test('the observed exact match preserves subject, bounds and original immutable data',()=>{
  const out=resolve(desk.rows);
  assert.deepEqual(out,{...mark,end:188});
  assert.equal(mark.end,undefined);
  assert.ok(Object.isFrozen(mark));
  assert.equal(resolveSharedHighlight(cue,desk.rows,187),null);
});
