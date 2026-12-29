// tests/presentation-cue-scan.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';
const a={x:-.6,z:0,mode:'ready',hp:100,outside:false},b={...a,x:.6};
const cue=(events,tick=105)=>exchangeCinema({version:39,tick,events},[a,b]);
function counted(events){
  let reads=0;
  const proxy=new Proxy(events,{get(target,key,receiver){
    if(typeof key==='string'&&/^\d+$/.test(key))reads++;
    return Reflect.get(target,key,receiver);
  }});
  return {proxy,reads:()=>reads};
}
test('a full 24-record history without a camera event is visited only once',()=>{
  const events=Array.from({length:24},(_,i)=>({type:'step',t:81+i}));
  const observed=counted(events);
  assert.deepEqual(cue(observed.proxy),cue([]));
  assert.equal(observed.reads(),24);
});
test('a single newest record can supply both independent cue selectors',()=>{
  const events=[{type:'step',t:99},{type:'strike',t:100,outcome:'hit',contact:{kind:'splash',outcome:'hit'}}];
  const observed=counted(events);
  assert.equal(cue(observed.proxy).kind,'slam');
  assert.equal(observed.reads(),1);
});
test('a lone future record is excluded without reading its known boundary twice',()=>{
  const observed=counted([{type:'strike',t:106,outcome:'hit',move:'uppercut'}]);
  assert.equal(cue(observed.proxy).kind,'neutral');
  assert.equal(observed.reads(),1);
});
test('independent selectors retain same-tick contact priority and newer outcome precedence',()=>{
  const contact={type:'landing',t:100,contact:{kind:'splash',outcome:'hit'}};
  const upper={type:'strike',t:100,outcome:'hit',move:'uppercut'};
  assert.equal(cue([contact,upper]).kind,'slam');
  assert.equal(cue([{...contact,t:99},upper]).kind,'uppercut');
  assert.equal(cue([upper,{...contact,t:106}]).kind,'uppercut');
  assert.equal(cue([{...contact,t:75},upper]).kind,'uppercut');
  assert.equal(cue([contact,upper,{type:'throw',t:101}]).kind,'slam');
  assert.equal(cue([upper,{type:'strike',t:101,outcome:'miss'}]).kind,'miss');
});
test('the event window is inclusive at zero and exclusive at thirty ticks',()=>{
  const event={type:'strike',t:100,outcome:'hit',move:'uppercut'};
  assert.equal(cue([event],99).kind,'neutral');
  assert.equal(cue([event],100).kind,'uppercut');
  assert.equal(cue([event],129).kind,'uppercut');
  assert.equal(cue([event],130).kind,'neutral');
});
