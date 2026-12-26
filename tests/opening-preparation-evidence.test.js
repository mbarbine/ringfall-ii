// tests/opening-preparation-evidence.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpeningPreparationEvidence} from '../src/opening-frame.js';
const fence=(status='signaled')=>({status,elapsedMs:32,polls:2});
test('pre-admission draw and fence durations remain distinct',()=>{
 const p=createOpeningPreparationEvidence();
 assert.equal(p.report(1),null);
 p.record(1,27,fence());
 assert.deepEqual(p.report(1),{drawMs:27,fence:fence()});
});
test('a fallback stays explicit and cannot certify timely completion',()=>{
 const p=createOpeningPreparationEvidence();
 for(const status of ['unsupported','context-lost','fence-unavailable','deadline','signaled-late','wait-failed','unknown-result','canceled']){
  p.record(1,4,fence(status));assert.equal(p.report(1).fence.status,status);
 }
});
test('a different loading token cannot inherit evidence and reset clears a same-token gym restart',()=>{
 const p=createOpeningPreparationEvidence();p.record(1,10,fence());
 assert.equal(p.report(2),null);p.record(2,6,fence('deadline'));
 assert.equal(p.report(1),null);assert.equal(p.report(2).drawMs,6);
 p.reset();assert.equal(p.report(2),null);
});
test('mutating the input or a detached report cannot rewrite the evidence',()=>{
 const p=createOpeningPreparationEvidence(),f=fence();p.record(1,3,f);f.status='canceled';
 const r=p.report(1);r.drawMs=100;r.fence.status='wait-failed';
 assert.deepEqual(p.report(1),{drawMs:3,fence:fence()});
});
