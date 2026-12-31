// tests/presentation-impact-accent-sparse-seek.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactAccent} from '../src/impact-accent.js';
const hit={t:21,defender:1,outcome:'hit',loss:2,zone:'head',impulse:.87};
const future=Array.from({length:40000},(_,i)=>({...hit,t:22+i,zone:'leg'}));
const read=events=>impactAccent({version:39,tick:27,events},{slot:1,damageMap:{t:21}});
const expected=read([hit]);
function measure(history){
 let reads=0;
 const tape=new Proxy(history,{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}});
 return {cue:read(tape),reads};
}
test('a malformed near-tail boundary does not force a full rewind scan',()=>{
 for(const t of [null,NaN,Symbol('tick'),-1]){
  const tape=[hit,...future];tape[tape.length-16]={...hit,t};
  const {cue,reads}=measure(tape);
  assert.deepEqual(cue,expected);assert.ok(reads<100,`read ${reads} events`);
 }
});
test('sparse malformed binary probes preserve the contact with bounded reads',()=>{
 const tape=[hit,...future],mid=Math.floor((tape.length-16)/2);
 for(let i=mid;i<mid+8;i++)tape[i]=null;
 const {cue,reads}=measure(tape);assert.deepEqual(cue,expected);assert.ok(reads<100,`read ${reads} events`);
});
test('bounded probe exhaustion retains exact reverse fallback including a miss',()=>{
 for(const first of [hit,{...hit,outcome:'block'}]){
  const tape=[first,...future],mid=Math.floor((tape.length-16)/2);
  for(let i=mid;i<mid+32;i++)tape[i]={t:NaN};
  assert.deepEqual(read(tape),read([first]));
 }
});
test('holes among matching contacts retain the newest recorded damage and seat',()=>{
 const newest={...hit,zone:'body',landingForce:1.3};
 const tape=[hit,null,newest,{...hit,defender:0},null,...future];
 tape[Math.floor((tape.length-16)/2)]=null;
 assert.deepEqual(read(tape),read([hit,newest]));
 assert.deepEqual(read([null,hit,null]),expected);
});
