// tests/impact-evidence.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createImpactEvidence} from '../src/impact-evidence.js';
const hit=(n,loss)=>({n,type:'kick',outcome:'hit',attacker:0,defender:1,loss});
test('repeated event pages and genuine same-tick contacts are not duplicate damage',()=>{
 const a=createImpactEvidence();const first=hit(1,4.25),second={...hit(2,2.75),attacker:1,defender:0};
 a.observe([first,second]);a.observe([first,second]);a.observe([second,hit(3,.1)]);
 const r=a.report();assert.equal(r.observed,3);assert.equal(r.hitLoss,7.1);assert.equal(r.duplicates,0);assert.equal(r.missing,0);
});
test('duplicate serial within a page is counted once across repeated frames',()=>{
 const a=createImpactEvidence(),e=hit(1,5);a.observe([e]);a.observe([e,{...e}]);a.observe([e,{...e}]);
 assert.equal(a.report().duplicates,1);assert.equal(a.report().hitLoss,5);
});
test('miss losses and invalid amounts are flagged while legal block chip stays separate',()=>{
 const a=createImpactEvidence();a.observe([
  {...hit(1,2),outcome:'miss'},{...hit(2,1),outcome:'evade'},{...hit(3,0),outcome:'short'},
  {...hit(4,.25),outcome:'block'},hit(5,NaN),hit(6,-1),hit(7,undefined),{n:8,type:'dive-hit',contact:{outcome:'hit'}},
 ]);
 const r=a.report();assert.equal(r.lossOnMiss,2);assert.equal(r.invalidLoss,2);assert.equal(r.blockLoss,.25);assert.equal(r.otherLoss,3);assert.equal(r.unquantified,1);assert.equal(r.hitLoss,0);
});
test('event gaps remain visible after rolling-page eviction and reset is independent',()=>{
 const a=createImpactEvidence();a.observe([hit(2,1),hit(3,2)]);a.observe([hit(7,3)]);
 const r=a.report();assert.equal(r.missing,4);assert.equal(r.observed,3);assert.equal(r.hitLoss,6);
 r.hitLoss=200;assert.equal(a.report().hitLoss,6);a.reset();assert.equal(a.report().observed,0);assert.equal(a.report().missing,0);
});
