// tests/highlight-film-shareable-trim.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {filmEditList} from '../src/film-edit-list.js';
import {readSharedHighlight,resolveSharedHighlight} from '../src/highlight-desk.js';

const options={recordedThrough:3000,href:'https://example.test/exhibition?a=1&b=2&live=1#desk',card:{ids:[1,2],rules:39,seed:7,venue:'arena',format:'singles'}};
const mark=(tick,lead)=>({start:tick-lead,tick,score:70,label:'Throw',kind:'Throw',subject:{type:'throw',slot:0,target:1}});
const film=(marks,cinematic=true)=>filmEditList({...options,marks,cinematic});

test('unshareable lead is excluded rather than exported with a tick-only replay',()=>{
  const invalid=mark(160,121),valid=mark(400,120);
  assert.deepEqual(film([invalid,valid]),film([valid]));
});

test('unshareable candidates do not consume the emitted clip budget',()=>{
  const invalid=mark(160,121);
  const valid=Array.from({length:18},(_,i)=>mark(400+i*140,20));
  const out=film([invalid,...valid],false);
  assert.equal(out.clips.length,18);
  assert.deepEqual(out.clips.map(c=>c.contact),valid.map(m=>m.tick));
});

test('maximum shareable lead and original replay reconstruction are preserved',()=>{
  const rows=[mark(160,120),mark(300,120)];
  const out=film(rows);
  assert.equal(out.clips.length,2);
  assert.equal(out.clips[1].sourceIn,214);
  for(const [i,clip] of out.clips.entries()){
    const cue=readSharedHighlight(new URL(clip.replay).searchParams);
    assert.ok(cue);
    assert.equal(cue.start,rows[i].start);
    assert.equal(cue.tick,clip.contact);
    assert.equal(cue.end,clip.sourceOut);
    assert.equal(resolveSharedHighlight(cue,rows,options.recordedThrough)?.label,clip.label);
  }
});
