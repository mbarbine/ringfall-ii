// tests/fresh-strike.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {strikeBaseline,freshStrike} from './browser/fresh-strike.mjs';
const row=(seq,extra={})=>({seq,pressId:seq,actionInstance:seq,act:'kick',status:'started',frames:3,motion:.15,...extra});
const audit=(...rows)=>({invalid:0,rows});
const base=strikeBaseline(audit(row(1)));
test('stale visible kick cannot qualify a new physical press',()=>{
 assert.equal(freshStrike(audit(row(1)),base,'kick'),null);
 assert.equal(freshStrike(audit(row(1),row(2,{frames:0,motion:0})),base,'kick'),null);
 assert.equal(freshStrike(audit(row(1),row(2,{status:'rejected'})),base,'kick'),null);
});
test('exact new kick receipt qualifies only with its own motion',()=>{
 const current=row(2);
 assert.equal(freshStrike(audit(row(1),current),base,'kick'),current);
 assert.equal(freshStrike(audit(current),base,'kick'),current,'rolling history may evict previous rows');
 assert.equal(freshStrike(audit(current),strikeBaseline(audit(current)),'kick'),null);
});
test('wrong action, duplicate press or action instance cannot qualify',()=>{
 for(const bad of [row(2,{act:'punch'}),row(2,{pressId:1}),row(2,{actionInstance:1}),row(2,{actionInstance:null})])assert.equal(freshStrike(audit(bad),base,'kick'),null);
 assert.equal(freshStrike(audit(row(2),row(3,{act:'punch',actionInstance:2})),base,'kick'),null);
 assert.equal(freshStrike(audit(row(2),row(3)),base,'kick'),null);
});
test('invalid audit or nonfinite motion cannot qualify',()=>{
 assert.equal(freshStrike({invalid:1,rows:[row(2)]},base,'kick'),null);
 for(const motion of [NaN,Infinity,.02])assert.equal(freshStrike(audit(row(2,{motion})),base,'kick'),null);
 assert.equal(freshStrike(audit(row(2,{frames:1})),base,'kick'),null);
});
