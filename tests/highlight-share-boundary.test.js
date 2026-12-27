// tests/highlight-share-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {HighlightDesk,exhibitionLink,readSharedHighlight,resolveSharedHighlight} from '../src/highlight-desk.js';
const href='https://frwf.example/exhibition.html?seed=87&a=chad&b=dale&live=1&secret=x#private';
const clip={start:44,tick:134,end:188};
const invalid=[{start:-1,tick:2,end:10},{start:0,tick:121,end:175},{start:1,tick:2,end:57},{start:1,tick:3,end:2},{start:1,tick:1,end:1},{start:1.5,tick:2,end:3},{start:0,tick:1,end:Infinity},{start:21500,tick:21600,end:21601},{end:10}];
test('the public link generator never emits a highlight trim its own parser rejects',()=>{
  for(const cue of invalid){const url=exhibitionLink(href,90,cue);assert.equal(url.searchParams.has('highlight'),false,JSON.stringify(cue));assert.equal(url.searchParams.get('tick'),'90');assert.equal(url.searchParams.has('secret'),false);}
});
test('invalid trim and invalid tick leave only a public card link',()=>{
  const url=exhibitionLink(href,-1,{start:0,tick:121,end:175});assert.equal(url.searchParams.has('highlight'),false);assert.equal(url.searchParams.has('tick'),false);assert.equal(url.hash,'');
});
test('ambiguous live-mode flags cannot admit shared highlights',()=>{
  for(const suffix of ['&live=1','&live=0'])assert.equal(readSharedHighlight(new URLSearchParams('live=0&highlight=44-134-188'+suffix)),null);
});
test('direct resolver calls enforce public trim and recorded-through boundaries too',()=>{
  const make=(start,tick)=>({start,tick,kind:'Throw',label:'Observed throw',subject:null});
  for(const cue of [invalid[1],invalid[7]])assert.equal(resolveSharedHighlight(cue,[make(cue.start,cue.tick)],cue.end),null);
  assert.equal(resolveSharedHighlight(clip,[make(44,134)],NaN),null);
  assert.equal(resolveSharedHighlight(clip,null,188),null);
});
test('valid exact public trim round trips at the replay limit without changing the source mark',()=>{
  const d=new HighlightDesk();d.observe(21546,[{type:'throw',t:21546,n:1,label:'Observed throw',slot:0,target:1}]);
  const mark=d.rows[0],cue=Object.freeze({start:mark.start,tick:mark.tick,end:21600});
  const url=exhibitionLink(href,cue.tick,cue);assert.deepEqual(readSharedHighlight(url.searchParams),cue);
  const resolved=resolveSharedHighlight(cue,d.rows,21600);assert.equal(resolved.end,21600);assert.equal(resolved.subject.target,1);assert.equal(mark.end,undefined);
});
