// tests/highlight-film-clip-budget.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {filmEditList} from '../src/film-edit-list.js';

const mark=(tick,label=String(tick))=>({start:Math.max(0,tick-20),tick,score:70,label,kind:'Throw',subject:{type:'throw',slot:0,target:1}});
const film=(marks,cinematic=false)=>filmEditList({marks,recordedThrough:3000,href:'https://example.test/exhibition?a=1&b=2',card:{ids:[1,2],rules:39,seed:7,venue:'arena',format:'singles'},cinematic});

test('overlapping candidates do not exhaust the emitted clip budget',()=>{
  const early=Array.from({length:18},(_,i)=>mark(40+i));
  const later=Array.from({length:20},(_,i)=>mark(200+i*100));
  const out=film([...early,...later]);
  assert.equal(out.clips.length,18);
  assert.deepEqual(out.clips.map(c=>c.contact),[40,...later.slice(0,17).map(m=>m.tick)]);
  assert.ok(out.clips.every((c,i)=>!i||c.sourceIn>=out.clips[i-1].sourceOut));
});

test('chronological contact order and exact timing survive duplicate candidates in cinematic export',()=>{
  const distinct=Array.from({length:18},(_,i)=>mark(40+i*100));
  const duplicate={...distinct[0],score:1,label:'Lower-ranked duplicate'};
  const marks=[...distinct,duplicate].reverse();
  const before=structuredClone(marks);
  assert.deepEqual(film(marks,true),film(distinct,true));
  assert.deepEqual(marks,before);
});
