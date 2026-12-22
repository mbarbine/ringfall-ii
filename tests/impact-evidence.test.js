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
test('a changed observed outcome or loss is counted once without rewriting damage totals',()=>{
 const a=createImpactEvidence(),e=hit(1,5);a.observe([e]);
 e.outcome='miss';a.observe([e]);a.observe([e]);e.loss=7;a.observe([e]);
 const r=a.report();assert.equal(r.mutations,1);assert.equal(r.hitLoss,5);assert.equal(r.otherLoss,0);assert.equal(r.observed,1);
});
test('changed participant, move or invalid amount cannot hide behind a duplicate serial',()=>{
 const a=createImpactEvidence(),first=hit(1,5),second=hit(2,NaN);
 a.observe([first,{...first,defender:0},second]);
 a.observe([{...first,move:'jab'},{...second,loss:null}]);
 const r=a.report();assert.equal(r.mutations,2);assert.equal(r.duplicates,1);assert.equal(r.invalidLoss,1);
});
test('overlapping pages preserve original values with bounded retention and a clean rematch',()=>{
 const a=createImpactEvidence();
 for(let n=1;n<=100;n++)a.observe(Array.from({length:Math.min(n,24)},(_,i)=>hit(n-Math.min(n,24)+i+1,1)));
 assert.equal(a.report().mutations,0);assert.equal(a.report().hitLoss,100);
 a.observe([hit(1,2),hit(99,2),hit(100,1)]);assert.equal(a.report().mutations,1);
 a.reset();a.observe([hit(1,2)]);assert.equal(a.report().mutations,0);assert.equal(a.report().hitLoss,2);
});
