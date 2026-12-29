// tests/highlight-film-admission.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {filmEditList} from '../src/film-edit-list.js';
const mark={start:20,tick:40,score:70,label:'Throw',kind:'Throw',subject:{type:'throw',slot:0,target:1}};
const options={recordedThrough:300,href:'https://example.test/exhibition?a=1&b=2',card:{ids:[1,2],rules:39,seed:7,venue:'arena',format:'singles'}};
const film=(marks,cinematic=true)=>filmEditList({...options,marks,cinematic});
test('null and missing highlight rows cannot abort export',()=>{
  assert.deepEqual(film([null,mark,undefined]),film([mark]));
});
test('invalid intervals cannot consume the valid clip allowance',()=>{
  const invalid=Array.from({length:18},(_,tick)=>({...mark,tick,start:-1}));
  assert.deepEqual(film([...invalid,mark]),film([mark]));
});
test('valid chronological clips and manual timing remain unchanged',()=>{
  const late={...mark,start:100,tick:120,label:'Second'};
  const out=film([late,mark],false);
  assert.deepEqual(out.clips.map(c=>[c.sourceIn,c.contact,c.sourceOut]),[[20,40,94],[100,120,174]]);
  assert.equal(out.durationSeconds,2.467);
  assert.equal(new URL(out.clips[0].replay).searchParams.get('highlight'),'20-40-94');
});
test('valid clip cap and input ordering remain intact',()=>{
  const marks=Array.from({length:19},(_,i)=>({...mark,start:i*100,tick:i*100+20})).reverse();
  const out=filmEditList({...options,recordedThrough:2000,marks,cinematic:false});
  assert.equal(out.clips.length,18);
  assert.equal(out.clips.at(-1).contact,1720);
  assert.equal(marks[0].tick,1820);
});
