// tests/highlight-film-unicode-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {filmEditList} from '../src/film-edit-list.js';

const card={ids:['chad','dale'],rules:39,seed:7,venue:'dome',format:'standard'};
const mark={start:20,tick:40,score:70,label:'Throw',kind:'Throw'};
const film=patch=>filmEditList({marks:[mark],recordedThrough:100,href:'https://example.test/exhibition.html',card:{...card,...patch},cinematic:false});
for(const [label,patch] of [
  ['first fighter',{ids:['chad\ud800','dale']}],
  ['second fighter',{ids:['chad','\udc00dale']}],
  ['venue',{venue:'dome\ud800'}],
  ['format',{format:'\udc00standard'}],
  ['strategy',{strategy:'classic\ud800'}],
])test(`rejects a lossy UTF-16 ${label} rather than exporting a different card`,()=>{
  assert.throws(()=>film(patch),TypeError);
});
test('well-formed Unicode identity survives URL serialization without normalization',()=>{
  const patch={ids:['é & +','e\u0301 🥊'],venue:'会場',format:'format/é',strategy:'classic-\ufffd'};
  const out=film(patch),p=new URL(out.clips[0].replay).searchParams;
  assert.deepEqual(out.card,{...card,...patch});
  assert.deepEqual([p.get('a'),p.get('b'),p.get('venue'),p.get('format'),p.get('strategy')],[...patch.ids,patch.venue,patch.format,patch.strategy]);
});
