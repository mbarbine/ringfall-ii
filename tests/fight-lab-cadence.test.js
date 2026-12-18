import {test} from "node:test";
import assert from "node:assert/strict";
import {cadenceSplits,fairnessResult,qualifyCadence,seatLedger} from "../tools/fight-lab-cadence.mjs";
import {qualityCases} from "../tools/fight-lab-quality.mjs";

const base=(i,overrides={})=>({ids:["chad","dale"],seed:i,venue:"dome",format:"standard",
  difficulty:"hard",rules:39,hits:[12,12],winner:null,...overrides});
test("mirrored holdout swaps only seats and retains the untouched holdout seeds",()=>{
  const dev=qualityCases();
  const {holdout,mirrored}=cadenceSplits(dev);
  assert.equal(new Set([...dev,...holdout].map(row=>row.seed)).size,40);
  assert.equal(mirrored.length,20);
  assert.deepEqual(mirrored,holdout.map(r=>({...r,ids:[r.ids[1],r.ids[0]]})));
  assert.notEqual(holdout[0].ids,dev[0].ids);
});

test("fairness rejects biased allocation despite comparable bout totals",()=>{
  const classic=[base(1,{winner:"chad"}),base(2,{winner:"dale"})];
  const trial=classic.map(row=>({...row,hits:[19,5],winner:"chad"}));
  const report=fairnessResult(classic,trial);
  assert.equal(report.passed,false);
  assert.equal(report.gates.hitShare,false);
  assert.equal(report.gates.winnerShare,false);
  assert.deepEqual(report.candidate.totalHits,[38,10]);
  assert.throws(()=>fairnessResult(classic,[{...trial[0],seed:999},trial[1]]),/identical fixtures/);
  assert.throws(()=>seatLedger([base(3,{winner:"other"})]),/Invalid cadence fairness receipt/);
  assert.equal(seatLedger([base(4,{hits:[0,0]})]).seat0WinShare,null);
});

test("qualification is deterministic and requires improvement on mirrored seat holdout",()=>{
  const cases=qualityCases().slice(0,2);
  const measured=({strategy,...row})=>({...row,strategy,firstSeconds:2,quiet:5,distinct:6,changes:5,
    repeats:1,hits:[12,12],ledger:{repeatFamily:strategy==="cadence"?1:4,longest:2},
    issues:[],opening:["jab"],finish:"Pinfall",winner:row.seed%2?row.ids[0]:row.ids[1]});
  const report=qualifyCadence(measured,39,cases);
  assert.equal(report.passed,true);
  assert.equal(report.canPublish,false);
  assert.equal(report.simulatedBouts,12);
  assert.deepEqual(report,qualifyCadence(measured,39,cases));
  const reversed=cases.map(row=>row.ids[1]);
  const fails=o=>{
    const r=measured(o);
    if(o.strategy==="cadence"&&reversed.includes(o.ids[0]))r.ledger.repeatFamily=5;
    return r;
  };
  assert.equal(qualifyCadence(fails,39,cases).gates.improvement,false);
});
