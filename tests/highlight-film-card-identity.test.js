// tests/highlight-film-card-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {filmEditList} from '../src/film-edit-list.js';

const card={ids:['chad','dale'],rules:39,seed:7,venue:'dome',format:'standard'};
const mark={start:20,tick:40,score:70,label:'Throw',kind:'Throw'};
const film=(href,overrides={})=>filmEditList({marks:[mark],recordedThrough:100,href,card:{...card,...overrides},cinematic:false});
const params=out=>new URL(out.clips[0].replay).searchParams;

test('missing URL card arguments are reconstructed from the recorded card',()=>{
  const out=film('https://example.test/exhibition.html');
  assert.deepEqual(Object.fromEntries(params(out)),{live:'0',highlight:'20-40-94',a:'chad',b:'dale',rules:'39',seed:'7',venue:'dome',format:'standard',strategy:'classic'});
});
test('stale or duplicate URL card arguments cannot select another bout',()=>{
  const out=film('https://example.test/exhibition.html?a=atlas&a=other&b=mondo&seed=99&rules=7&venue=other&format=brawl&strategy=counter&secret=bad#private',{strategy:'pressure'});
  const url=new URL(out.clips[0].replay),p=url.searchParams;
  assert.equal(p.getAll('a').length,1);
  for(const [key,value] of Object.entries({a:'chad',b:'dale',seed:'7',rules:'39',venue:'dome',format:'standard',strategy:'pressure',live:'0',highlight:'20-40-94'}))assert.equal(p.get(key),value,key);
  assert.equal(p.has('secret'),false);assert.equal(url.hash,'');
});
test('the default strategy and zero seed are pinned rather than inherited',()=>{
  const out=film('https://example.test/exhibition.html?strategy=counter&seed=99',{seed:0});
  assert.equal(params(out).get('strategy'),'classic');assert.equal(params(out).get('seed'),'0');
  assert.equal(out.card.strategy,'classic');
});
