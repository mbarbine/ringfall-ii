// tests/presentation-impact-accent-rules.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent} from '../src/impact-accent.js';

const hit={t:21,defender:1,outcome:'hit',loss:2,zone:'head',impulse:.87};
const future=Array.from({length:80},(_,i)=>({...hit,t:22+i}));
const read=(version,events=[hit],age=6)=>impactAccent({version,events,tick:21+age},{slot:1,damageMap:{t:21}});
const invalid=['39',[39],{valueOf:()=>39},39n,39.5,Number.MAX_SAFE_INTEGER+1,Infinity,-Infinity,NaN,null,undefined,true];

test('malformed rules versions cannot activate impact accents on live or rewound frames',()=>{
 for(const version of invalid)for(const events of [[hit],[hit,...future]])assert.equal(read(version,events),null);
});
test('rules versions cannot invoke coercion or interrupt rendering',()=>{
 for(const version of [Symbol('rules'),{valueOf(){throw Error('coercion');}}])assert.equal(read(version),null);
});
test('valid version boundaries preserve authored pulses exactly',()=>{
 for(const version of [0,1,38,39,40,Number.MAX_SAFE_INTEGER])for(const age of [0,.5,6,35,36])for(const events of [[hit],[hit,...future]]){
  const expected=version>=39&&age<36?{zone:'head',force:.87,age,pulse:Math.sin(Math.PI*Math.sqrt(age/36))**2*.87}:null;
  assert.deepEqual(read(version,events,age),expected);
 }
});
