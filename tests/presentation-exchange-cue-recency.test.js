// tests/presentation-exchange-cue-recency.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';

const a={x:-.6,z:0,mode:'ready',hp:100,outside:false};
const b={...a,x:.6};
const live=[a,b];
const splash=(outcome='hit',t=100)=>({type:outcome==='hit'?'splash':'pad-crash',t,contact:{kind:'splash',surface:'pad',x:.6,z:0,outcome}});
const strike=(outcome='hit',t=108,move='uppercut')=>({type:'strike',outcome,t,move});
const select=(events,tick=113,phone=false,venue=null,players=live)=>exchangeCinema({version:39,tick,events},players,phone,venue);

for(const outcome of ['hit','slip']){
  test(`older ${outcome} splash cannot override a newer uppercut across display sizes`,()=>{
    for(const phone of [false,true])for(const venue of [null,{ring:false}]){
      const later=strike();
      const expected=select([later],113,phone,venue);
      assert.equal(expected.kind,'uppercut');
      assert.deepEqual(select([splash(outcome),later],113,phone,venue),expected);
    }
  });
}

test('older splash does not override newer sweep, reversal or missed strike',()=>{
  for(const [event,kind] of [[strike('hit',108,'leg_sweep'),'sweep'],[{type:'reversal',t:108},'reversal'],[strike('miss'),'miss']]){
    const expected=select([event]);
    assert.equal(expected.kind,kind);
    assert.deepEqual(select([splash(),event]),expected);
  }
});

test('same-tick splash and newer splash keep the authored contact framing',()=>{
  for(const outcome of ['hit','slip']){
    const recent=splash(outcome,108);
    const expected=select([recent]);
    assert.equal(expected.kind,outcome==='hit'?'slam':'miss');
    assert.deepEqual(select([strike('hit',100),recent]),expected);
    assert.deepEqual(select([strike('hit',108),recent]),expected);
    assert.deepEqual(select([recent,strike('hit',108)]),expected);
  }
});

test('active lift, future events, repeated seeks and source immutability stay intact',()=>{
  const old=splash(),newer=strike(),future=splash('slip',114);
  const events=[old,newer,future];
  const m={version:39,tick:113,events};
  const before=structuredClone({m,live});
  const expected=select([newer]);
  assert.deepEqual(exchangeCinema(m,live),expected);
  assert.deepEqual(select(events,105),select([old],105));
  assert.deepEqual(exchangeCinema(m,live),expected);
  assert.equal(select(events,113,false,null,[{...a,mode:'throw'},{...b,mode:'thrown'}]).kind,'slam');
  assert.deepEqual({m,live},before);
});
