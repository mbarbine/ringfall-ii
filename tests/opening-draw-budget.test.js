// tests/opening-draw-budget.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpeningPreparationEvidence} from '../src/opening-frame.js';
import {checkOpeningPreparation} from '../tools/opening-evidence.mjs';
function report(drawMs,elapsedMs=32){
 const evidence=createOpeningPreparationEvidence();
 evidence.record(1,drawMs,{status:'signaled',elapsedMs,polls:2});
 return {openingPreparation:evidence.report(1)};
}
test('a completed first draw just below the existing five-second smoke limit remains distinct from GPU wait',()=>{
 assert.deepEqual(checkOpeningPreparation(report(4999,9000)),[]);
});
for(const drawMs of [5000,5001,10000])test(`completed synchronous first draw ${drawMs} ms cannot pass the five-second smoke boundary`,()=>{
 const issues=checkOpeningPreparation(report(drawMs));
 assert.deepEqual(issues,[{path:'openingPreparation.drawMs',reason:'opening synchronous draw exceeded smoke limit'}]);
});
test('a long asynchronously observed GPU wait is not mislabeled a synchronous draw stall',()=>{
 assert.deepEqual(checkOpeningPreparation(report(10,9000)),[]);
});
test('preparation smoke boundary can be tightened without changing admission or GPU deadline',()=>{
 assert.deepEqual(checkOpeningPreparation(report(99),{smokeLimitMs:100}),[]);
 assert.deepEqual(checkOpeningPreparation(report(100),{smokeLimitMs:100}),[{path:'openingPreparation.drawMs',reason:'opening synchronous draw exceeded smoke limit'}]);
});
test('invalid smoke configuration cannot silently disable the boundary',()=>{
 for(const smokeLimitMs of [0,-1,NaN,Infinity])assert.throws(()=>checkOpeningPreparation(report(10),{smokeLimitMs}),TypeError);
});
