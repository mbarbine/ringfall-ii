// tests/gameplay-evidence-receipt-tick.test.js
// Staged authority pages exercise receipt evidence, not rendered combat.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameplayEvidence} from '../src/gameplay-evidence.js';

const receipt=(seq,tick,pressedAt=tick,status='started')=>({seq,pressId:seq,tick,pressedAt,status,act:'kick'});
function setup(count=2){
 const evidence=createGameplayEvidence(16);
 const m={version:39,tick:10,phase:'live',events:[],players:Array.from({length:count},(_,slot)=>({slot,mode:'ready',inputReceipts:[]}))};
 return {m,evidence,observe:()=>evidence.authority(m),report:()=>evidence.report('poll')};
}
for(const count of [2,4])test(`${count} seats: a future receipt cannot manufacture a start or consume its sequence`,()=>{
 const {m,observe,report}=setup(count);
 for(const f of m.players)f.inputReceipts=[receipt(1,9,8,'queued'),receipt(2,11,9)];
 observe();observe();
 let r=report();assert.equal(r.receiptCount,count);assert.equal(r.startedCount,0);
 for(const f of m.players){assert.equal(r.receiptTotals[f.slot].queued,1);assert.equal(r.receiptTotals[f.slot].started,0);}
 assert.ok(r.issues.some(i=>i.code==='invalid-receipt-tick'&&i.seq===2));
 m.tick=11;observe();observe();r=report();
 assert.equal(r.receiptCount,count*2);assert.equal(r.startedCount,1);
 for(const f of m.players){const t=r.receiptTotals[f.slot];assert.equal(t.started,1);assert.equal(t.missing,0);assert.equal(t.latencySamples,1);assert.equal(t.latencyTotalTicks,2);}
});
for(const tick of [-1,1.5,Number.MAX_SAFE_INTEGER+1,null,'9',NaN])test(`invalid explicit receipt tick ${String(tick)} does not poison the watermark`,()=>{
 const {m,observe,report}=setup();
 m.players[0].inputReceipts=[receipt(1,tick,0)];observe();
 assert.equal(report().receiptCount,0);
 m.players[0].inputReceipts=[receipt(1,10,8)];observe();
 assert.equal(report().startedCount,1);assert.equal(report().receiptTotals[0].missing,0);
});
test('invalid authority clock cannot admit a timed receipt',()=>{
 const {m,observe,report}=setup();m.tick=NaN;m.players[1].inputReceipts=[receipt(1,10,9)];observe();
 assert.equal(report().receiptCount,0);m.tick=10;observe();assert.equal(report().receiptTotals[1].started,1);
});
test('only nonnegative integer press times contribute to latency; untimed rows remain observable',()=>{
 const {m,observe,report}=setup();
 m.players[0].inputReceipts=[receipt(1,10,-1),receipt(2,10,1.5),receipt(3,10,11),receipt(4,10,10),{seq:5,status:'started'}];
 observe();const r=report();assert.equal(r.startedCount,5);
 assert.equal(r.receiptTotals[0].latencySamples,1);assert.equal(r.receiptTotals[0].latencyTotalTicks,0);assert.equal(r.receiptTotals[0].latencyMaxTicks,0);
});
test('valid rejected and started rows on the same tick stay separate by seat and sequence',()=>{
 const {m,observe,report}=setup();m.players[0].inputReceipts=[receipt(1,10,8,'rejected')];m.players[1].inputReceipts=[receipt(1,10,8)];
 observe();observe();const r=report();assert.equal(r.receiptCount,2);assert.equal(r.startedCount,0);assert.equal(r.receiptTotals[0].rejected,1);assert.equal(r.receiptTotals[1].started,1);assert.equal(r.receiptTotals[1].latencyMaxTicks,2);assert.equal(r.invalid,0);
});
