// tests/kick-performance.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {kickRecovery,kickCameraCue} from '../src/kick-performance.js';
const lanes=['snap','drive','cut','reap','round','wheel','drop'];
const zero={x:0,y:0,z:0,poleX:0,pitch:0,roll:0};
test('each kick family folds differently, mirrors legs and settles before next action',()=>{
  const unique=new Set();
  for(const lane of lanes){
    const sample=kickRecovery(lane,'head',30,42,.2,1,.9);
    unique.add(JSON.stringify(sample));
    for(const wind of [.12,.2,.34])for(const duration of [22,32,45,60])for(const reach of [.4,.9,1.6]){
      for(let age=0;age<=duration;age+=.25){
        const a=kickRecovery(lane,'head',age,duration,wind,1,reach),b=kickRecovery(lane,'head',age,duration,wind,-1,reach);
        assert.ok(Object.values(a).every(Number.isFinite));
        assert.ok(Math.abs(a.x+b.x)<1e-12&&Math.abs(a.poleX+b.poleX)<1e-12&&Math.abs(a.roll+b.roll)<1e-12);
        for(const k of ['y','z','pitch'])assert.equal(a[k],b[k]);
        assert.ok(Math.abs(a.x)<=.15&&a.y<=.14&&Math.abs(a.z)<=.20);
        if(age<=wind*60+11.4||age>=duration-1)assert.deepEqual(a,zero);
      }
    }
  }
  assert.equal(unique.size,lanes.length);
  assert.deepEqual(kickRecovery('constructor','head',30,42,.2,1,.9),zero);
  assert.deepEqual(kickRecovery('snap','head',NaN,42,.2,1,.9),zero);
});
test('camera beats differentiate leg, head, aerial, blocked and missed contacts',()=>{
  const e={t:100,outcome:'hit',zone:'head',impulse:1};
  const head=kickCameraCue(e,105,'snap'),low=kickCameraCue({...e,zone:'leg'},105,'reap');
  assert.ok(head.focusY>0&&low.focusY<0&&low.eyeY<head.eyeY);
  assert.ok(kickCameraCue({...e,flight:true},105,'wheel').focusY>head.focusY);
  assert.ok(kickCameraCue({...e,outcome:'block'},105,'snap').dolly<head.dolly);
  assert.ok(kickCameraCue(e,105,'snap',true).dolly<head.dolly);
  for(const outcome of ['miss','evade','short',undefined])assert.equal(kickCameraCue({...e,outcome},105,'snap'),null);
  assert.equal(kickCameraCue({...e,pairRecovery:true},105,'snap'),null);
  assert.equal(kickCameraCue(e,99,'snap'),null);
  assert.equal(kickCameraCue(e,120,'snap'),null);
});
test('cinematic offsets have a bounded smooth envelope and no random state',()=>{
  for(const lane of lanes){
    const e=Object.freeze({t:100,outcome:'hit',zone:'body',impulse:3});
    let last=0;
    for(let age=0;age<30;age+=.25){
      const a=kickCameraCue(e,100+age,lane),b=kickCameraCue(e,100+age,lane);
      assert.deepEqual(a,b);
      const dolly=a?.dolly??0;
      assert.ok(dolly>=0&&dolly<=.135);
      assert.ok(Math.abs(dolly-last)<.012);
      last=dolly;
    }
  }
});
