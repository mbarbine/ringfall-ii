// tests/presentation-exchange-cue-clock.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';

const a={x:-.6,z:0,mode:'ready',hp:100,outside:false};
const b={...a,x:.6};
const live=[a,b];
const hit={type:'strike',outcome:'hit',move:'uppercut',t:100};
const select=(events,tick=105,phone=false,venue=null,players=live)=>
  exchangeCinema({version:39,tick,events},players,phone,venue);

test('vacant trailing receipts cannot interrupt a committed camera cue',()=>{
  for(const vacant of [null,undefined])for(const phone of [false,true]){
    const events=[hit,vacant],before=structuredClone(events);
    assert.deepEqual(select(events,105,phone),select([hit],105,phone));
    assert.deepEqual(events,before);
  }
});

test('a hole at the rewind boundary cannot publish future splash or lose a valid hit',()=>{
  const future={type:'splash',t:120,contact:{kind:'splash',outcome:'hit'}};
  const events=[{type:'step',t:90},hit,,{type:'throw',t:110},future];
  const before=structuredClone(events);
  for(const phone of [false,true])for(const venue of [null,{ring:false}]){
    assert.deepEqual(select(events,105,phone,venue),select([hit],105,phone,venue));
    assert.deepEqual(select(events,115,phone,venue),select([hit,events[3]],115,phone,venue));
  }
  assert.deepEqual(events,before);
});

test('unusable receipt clocks cannot supersede a finite resolved contact or stop its scan',()=>{
  for(const t of ['101',null,NaN,Infinity,-Infinity,undefined]){
    const invalid={type:'strike',outcome:'miss',t};
    assert.deepEqual(select([hit,invalid]),select([hit]));
  }
});

test('an unavailable presentation clock cannot authorize an automatic camera adjustment',()=>{
  const perched=[{...a,mode:'perched'},b];
  for(const tick of [NaN,Infinity,-Infinity,null,'105']){
    assert.equal(select([hit],tick,false,{ring:false},perched),null);
  }
});
