// tests/replay-cursor-isolation.test.js — Pin admitted commands across playback ticks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayCursor} from '../src/replay-tape.js';

test('future command edits cannot change an admitted cursor',()=>{
  const tape={schema:1,kind:'command-replay',changes:[[0,{}],[2,{act:'kick'}]]};
  const cursor=createReplayCursor(tape);
  assert.deepEqual(cursor(0),{});
  tape.changes[1][1].act='punch';
  tape.changes.push([3,{act:'slam'}]);
  assert.deepEqual(cursor(1),{});
  assert.deepEqual(cursor(2),{act:'kick'});
  assert.deepEqual(cursor(3),{act:'kick'});
});
test('legacy nested command mutations cannot leak into later ticks',()=>{
  const tape={changes:[[0,{target:{x:2},buttons:['kick']}]]};
  const cursor=createReplayCursor(tape);
  const command=cursor(0);
  command.target.x=9;command.buttons.push('punch');
  assert.deepEqual(cursor(1),{target:{x:2},buttons:['kick']});
  assert.deepEqual(tape.changes[0][1],{target:{x:2},buttons:['kick']});
});
test('legacy equal-tick commands retain final-row semantics and skipped ticks fail',()=>{
  const cursor=createReplayCursor({changes:[[0,{act:'kick'}],[0,{act:'punch'}],[2,{}]]});
  assert.throws(()=>cursor(1),/consecutive/);
  assert.deepEqual(cursor(0),{act:'punch'});
  assert.deepEqual(cursor(1),{act:'punch'});
  assert.deepEqual(cursor(2),{});
});
