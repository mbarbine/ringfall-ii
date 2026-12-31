// tests/presentation-impact-accent-loss.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent,deckGain} from '../src/impact-accent.js';

const hit={t:21,defender:1,outcome:'hit',loss:2,zone:'head',impulse:.87,landingForce:1.2};
const read=events=>impactAccent({version:39,tick:27.5,events},{slot:1,damageMap:{t:21}});
const players=[{}, {mass:181}];
const invalid=[true,'2',[2],{valueOf:()=>2},2n,Infinity,-Infinity,NaN,Symbol('loss'),{valueOf:()=>{throw Error('coercion');}},null,undefined,0,-1];

test('only finite positive recorded damage creates an accent',()=>{
 for(const loss of invalid)assert.equal(read([{...hit,loss}]),null);
});
test('malformed damage cannot mask the preceding genuine contact on live or rewound frames',()=>{
 const expected=read([hit]);
 const future=Array.from({length:80},(_,i)=>({...hit,t:22+i}));
 for(const loss of invalid)for(const tail of [[],future])
  assert.deepEqual(read([hit,{...hit,loss,zone:'leg',landingForce:1.5},...tail]),expected);
});
test('missing event history and missing deck event remain neutral',()=>{
 for(const events of [undefined,null,{},''])assert.equal(read(events),null);
 assert.equal(deckGain(null,players),1);
});
test('malformed losses cannot add deck displacement',()=>{
 for(const loss of invalid)assert.equal(deckGain({...hit,loss},players),1);
});
test('finite positive loss retains exact authored pulse, seek and deck response',()=>{
 const expected={zone:'head',pulse:Math.sin(Math.PI*Math.sqrt(6.5/36))**2,force:1.2,age:6.5};
 const deck=Math.max(.86,Math.min(1.16,1+.15*(181/105-1)+.12*(1.2-1)));
 for(const loss of [Number.MIN_VALUE,.01,.5,2,100,Number.MAX_VALUE]){
  const e={...hit,loss};
  assert.deepEqual(read([e]),expected);
  assert.equal(deckGain(e,players),deck);
  assert.equal(deckGain({...e,outcome:'block'},players),1);
 }
});
