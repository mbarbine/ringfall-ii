// tests/replay-chapter-position.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {replayChapters,replayChapterAt} from '../src/replay-controls.js';

const chapters=replayChapters({start:20,tick:90,end:144},240);

test('seeking before the clip does not advertise an active setup chapter',()=>{
  for(const tick of [0,19])assert.equal(replayChapterAt(chapters,tick),null);
  assert.equal(replayChapterAt(chapters,20),'setup');
});

test('missing, fractional, negative and nonfinite playhead positions have no active chapter',()=>{
  for(const tick of [undefined,null,NaN,Infinity,-Infinity,-1,20.5,'90',Number.MAX_SAFE_INTEGER+1])
    assert.equal(replayChapterAt(chapters,tick),null,String(tick));
});

test('contact-first and terminal-contact clips retain their recorded chapter boundaries',()=>{
  const contactFirst=replayChapters({start:90,tick:90,end:92},92);
  assert.equal(replayChapterAt(contactFirst,89),null);
  assert.equal(replayChapterAt(contactFirst,90),'contact');
  assert.equal(replayChapterAt(contactFirst,92),'aftermath');
  const terminal=replayChapters({start:20,tick:90,end:90},90);
  assert.equal(replayChapterAt(terminal,19),null);
  assert.equal(replayChapterAt(terminal,89),'setup');
  assert.equal(replayChapterAt(terminal,90),'contact');
  assert.equal(replayChapterAt(null,90),null);
});
