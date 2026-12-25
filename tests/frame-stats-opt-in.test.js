// tests/frame-stats-opt-in.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import * as timing from '../src/frame-phase-timing.js';
test('disabled statistics never parse the URL, including a persisted toggle off',()=>{
 const requested=timing.createFrameStatsOptIn(()=>{throw Error('disabled diagnostics parsed the query');});
 for(let i=0;i<1000;i++)assert.equal(requested(false,'?stats=1'),false);
});
test('ordinary play with persisted statistics enabled parses once and stays disabled',()=>{
 let parses=0;
 const requested=timing.createFrameStatsOptIn(search=>{parses++;return new URLSearchParams(search).get('stats')==='1';});
 for(let i=0;i<10000;i++)assert.equal(requested(true,'?mode=singles'),false);
 assert.equal(parses,1);
});
test('live query and setting changes preserve exact URLSearchParams semantics',()=>{
 let parses=0;
 const requested=timing.createFrameStatsOptIn(search=>{parses++;return new URLSearchParams(search).get('stats')==='1';});
 for(const [enabled,search,expected] of [[true,'?stats=1',true],[false,'?stats=1',false],[true,'?stats=1',true],[true,'?stats=0&stats=1',false],[true,'?stats=%31',true],[true,'',false],[true,'',false],[false,'?stats=1',false],[true,'?stats=1',true]])assert.equal(requested(enabled,search),expected);
 assert.equal(parses,5);
});
