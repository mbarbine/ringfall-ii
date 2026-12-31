// tests/highlight-film-required-card.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {filmEditList} from '../src/film-edit-list.js';

const card={ids:['chad','dale'],rules:39,seed:7,venue:'dome',format:'standard'};
const mark={start:20,tick:40,score:70,label:'Throw',kind:'Throw'};
const film=patch=>filmEditList({marks:[mark],recordedThrough:100,href:'https://example.test/exhibition.html',card:{...card,...patch},cinematic:false});
for(const [name,patch] of [
  ['missing fighter',{ids:['chad',undefined]}],
  ['sparse fighter',{ids:new Array(2)}],
  ['missing rules',{rules:undefined}],
  ['missing seed',{seed:undefined}],
  ['out-of-range seed',{seed:4294967296}],
  ['missing venue',{venue:null}],
  ['empty format',{format:''}],
  ['non-scalar strategy',{strategy:{name:'counter'}}],
])test(`rejects ${name} rather than exporting a different recorded card`,()=>{
  assert.throws(()=>film(patch),TypeError);
});
test('explicit zero seed, legacy strategy default and valid numeric fixture IDs are preserved',()=>{
  const out=film({seed:0,ids:[1,2]});
  const p=new URL(out.clips[0].replay).searchParams;
  assert.equal(p.get('seed'),'0');assert.equal(p.get('a'),'1');assert.equal(p.get('b'),'2');
  assert.equal(p.get('strategy'),'classic');assert.equal(p.get('rules'),'39');
});
