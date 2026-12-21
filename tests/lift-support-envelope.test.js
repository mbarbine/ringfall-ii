// tests/lift-support-envelope.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {liftSupportFade} from "../src/lift-support-envelope.js";

test("reach correction remains active throughout the load-bearing interval",()=>{
  for(let i=30;i<=56;i++)assert.equal(liftSupportFade(i/100),1);
  assert.equal(liftSupportFade(.48),1);
  assert.equal(liftSupportFade(.68),0);
  assert.equal(liftSupportFade(1),0);
});
test("release fades smoothly without increasing gain or producing invalid values",()=>{
  let prior=1;
  for(let i=0;i<=1000;i++){
    const next=liftSupportFade(i/1000);
    assert.ok(next>=0&&next<=prior+1e-12);
    assert.ok(prior-next<.013);
    prior=next;
  }
  for(const stage of [NaN,Infinity,-Infinity])assert.equal(liftSupportFade(stage),0);
});
