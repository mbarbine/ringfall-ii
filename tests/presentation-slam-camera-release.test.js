// tests/presentation-slam-camera-release.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';

const a={x:-.6,z:0,mode:'ready',hp:100,outside:false};
const b={...a,x:.6};
const event={type:'throw',t:100};
const match=tick=>({version:39,tick,events:[event]});
const sample=(tick,phone=false,venue=null,players=[a,b])=>exchangeCinema(match(tick),players,phone,venue);
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,`${actual} != ${expected}`);

for(const phone of [false,true]){
  test(`settled throw releases continuously into the live ring lens (phone=${phone})`,()=>{
    const scale=phone?.55:1;
    const early=sample(105,phone),mid=sample(117.5,phone),last=sample(129,phone),next=sample(130,phone);
    assert.equal(early.kind,'slam');close(early.dolly,-.12*scale);close(early.focusY,.12*scale);
    assert.equal(mid.kind,'slam');close(mid.dolly,-.06*scale);close(mid.focusY,.06*scale);
    assert.equal(last.kind,'slam');assert.equal(next.kind,'neutral');
    assert.ok(Math.abs(last.dolly-next.dolly)<.001*scale);
    assert.ok(Math.abs(last.focusY-next.focusY)<.001*scale);
    for(let tick=106;tick<=130;tick++){
      const prev=sample(tick-1,phone),current=sample(tick,phone);
      assert.ok(current.dolly>=prev.dolly && current.focusY<=prev.focusY);
      assert.ok(Math.abs(current.dolly-prev.dolly)<.008*scale);
      assert.ok(Math.abs(current.focusY-prev.focusY)<.008*scale);
    }
  });
  test(`settled exterior throw retains wide stable composition (phone=${phone})`,()=>{
    const scale=phone?.55:1;
    const outside=[{...a,outside:true},{...b,outside:true}];
    for(const [venue,players] of [[{ring:false},[a,b]],[{ring:true},outside]]){
      const last=sample(129,phone,venue,players),next=sample(130,phone,venue,players);
      assert.ok(last.stable&&next.stable);close(last.eyeY,.62*scale);close(next.eyeY,.62*scale);
      close(last.dolly,-.10*scale);close(next.dolly,-.10*scale);
      assert.ok(Math.abs(last.focusY-next.focusY)<.001*scale);
    }
  });
}

test('active lift retains the full authored shot regardless of event age',()=>{
  const live=[{...a,mode:'throw'},{...b,mode:'thrown'}];
  for(const tick of [99,100,105,117,129,130,200]){
    const cue=sample(tick,false,null,live);
    assert.equal(cue.kind,'slam');close(cue.dolly,-.12);close(cue.focusY,.12);
  }
});

test('settled throw remains deterministic across seeks and does not modify recorded state',()=>{
  const m=match(119),live=[a,b],before=structuredClone({m,live});
  const forward=Array.from({length:32},(_,i)=>sample(99+i));
  for(let i=31;i>=0;i--)assert.deepEqual(sample(99+i),forward[i]);
  assert.deepEqual(exchangeCinema(m,live),forward[20]);
  assert.deepEqual({m,live},before);
});

test('newer resolved cues, excluded states and original archived rules remain authoritative',()=>{
  const m={...match(119),events:[event,{type:'strike',outcome:'hit',move:'uppercut',t:114}]};
  assert.equal(exchangeCinema(m,[a,b]).kind,'uppercut');
  for(const excluded of [{version:38},{pin:{}},{lock:{}},{result:{}}]){
    assert.equal(exchangeCinema({...m,...excluded},[a,b]),null);
  }
  assert.equal(exchangeCinema(m,[a,{...b,outside:true}]),null);
  assert.equal(exchangeCinema(m,[a,b,a,b]),null);
});
