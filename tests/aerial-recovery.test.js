// tests/aerial-recovery.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {elbowRecovery} from '../src/aerial-recovery.js';
const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
test('normal aerial elbow preserves its original recovery timing',()=>{
  for(const duration of [54,60,88,120])for(let age=-18;age<=duration;age+=.25){
    const p=elbowRecovery(age,duration,29);
    assert.equal(p.recovery,smooth((age-24)/(duration-29-24)));
    assert.equal(p.release,1);
  }
});
test('receiver rising fades contact and brace ownership monotonically to zero',()=>{
  let previous=1;
  for(let i=0;i<=1000;i++){
    const {release}=elbowRecovery(12,88,29,i/1000);
    assert.ok(release>=0&&release<=previous);previous=release;
  }
  assert.equal(elbowRecovery(12,88,29,.22).release,0);
  assert.equal(elbowRecovery(12,88,29,0).release,1);
});
test('shortened recovery and invalid samples never create a nonfinite pose',()=>{
  for(const duration of [29.25,30,40,53]){
    let previous=0;
    for(let age=-10;age<=duration;age+=.25){
      const {recovery}=elbowRecovery(age,duration,29);
      assert.ok(Number.isFinite(recovery)&&recovery>=previous&&recovery<=1);previous=recovery;
    }
    assert.equal(elbowRecovery(duration-29,duration,29).recovery,1);
  }
  for(const args of [[NaN,88,29,0],[0,29,29,0],[0,88,Infinity,0],[0,88,29,NaN]])
    assert.deepEqual(elbowRecovery(...args),{recovery:1,release:0});
});
