// tests/presentation-impact-finite.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent,deckGain} from '../src/impact-accent.js';

function accent(fields={},age=6){
 const event={t:21,defender:1,outcome:'hit',loss:2,zone:'head',...fields};
 const wrestler={slot:1,damageMap:{t:21}};
 return impactAccent({version:39,tick:21+age,events:[event]},wrestler);
}

test('malformed landing force falls back to recorded finite impulse',()=>{
 for(const landingForce of [NaN,Infinity,-Infinity,'0.9',{},false]){
  assert.deepEqual(accent({landingForce,impulse:.87}),accent({impulse:.87}));
 }
});

test('unusable force and impulse use the existing neutral accent',()=>{
 for(const impulse of [NaN,Infinity,-Infinity,'0.9',{},false]){
  const cue=accent({landingForce:NaN,impulse});
  assert.deepEqual(cue,accent());
  assert.ok(Number.isFinite(cue.pulse));
 }
});

test('finite force preserves precedence, authored bounds and exact cue values',()=>{
 for(const age of [0,1,6,12,24,35])for(const landingForce of [-1,0,.2,.87,1,1.5,9]){
  const force=Math.min(1.5,Math.max(.2,landingForce));
  assert.deepEqual(accent({landingForce,impulse:.9},age),{
   zone:'head',pulse:Math.sin(Math.PI*Math.sqrt(age/36))**2*Math.min(1,force),force,age
  });
 }
 assert.deepEqual(accent({landingForce:null,impulse:.87}),accent({impulse:.87}));
});

test('unconfirmed, stale and unrelated contacts remain silent',()=>{
 for(const fields of [{outcome:'miss'},{outcome:'block'},{loss:0},{defender:0},{t:20},{t:22}]){
  assert.equal(accent({...fields,landingForce:NaN}),null);
 }
 for(const age of [-1,36,100])assert.equal(accent({landingForce:NaN},age),null);
});

test('deck gain continues to reject invalid landing force and retain valid mass response',()=>{
 const e={outcome:'hit',loss:2,defender:1,landingForce:1.1};
 assert.ok(deckGain(e,[{}, {mass:181}])>deckGain(e,[{}, {mass:73}]));
 for(const landingForce of [NaN,Infinity,-Infinity,'0.9',null])
  assert.equal(deckGain({...e,landingForce},[{}, {mass:181}]),1);
});
