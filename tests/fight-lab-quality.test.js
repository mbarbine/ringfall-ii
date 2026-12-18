// tests/fight-lab-quality.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {evaluateQuality,qualityCases} from "../tools/fight-lab-quality.mjs";

function receipt({ids,venue,seed,rules,difficulty,format,strategy}) {
  return {ids,venue,seed,rules,difficulty,format,strategy,firstSeconds:2,quiet:5,
    distinct:8,changes:7,repeats:1,hits:[8,8],ledger:{repeatFamily:3,longest:2},
    issues:[],opening:["jab","body_kick"],finish:"pin",winner:ids[0]};
}

test("fixed evaluation spans all venues and pairs each strategy on the same exact scenario",()=>{
  const cases=qualityCases(),calls=[];
  assert.equal(cases.length,20);
  assert.equal(new Set(cases.map(c=>c.venue)).size,5);
  assert.equal(new Set(cases.map(c=>c.seed)).size,20);
  const run=o=>{calls.push(structuredClone(o));return receipt(o);};
  const report=evaluateQuality(run,39);
  assert.equal(calls.length,80);
  for(const c of cases) {
    assert.deepEqual(calls.filter(o=>o.seed===c.seed).map(({strategy,...scenario})=>[strategy,scenario]),
      ["classic","pressure","variety","counter"].map(strategy=>[strategy,{...c,rules:39}]));
  }
  assert.equal(report.passed,true);
  assert.deepEqual(report,evaluateQuality(receipt,39));
});

test("new one-sided results and the worst lull cannot hide behind card averages",()=>{
  const cases=qualityCases(),target=cases[3];
  const run=o=>o.strategy==="pressure"&&o.seed===target.seed?
    {...receipt(o),firstSeconds:8,quiet:21,hits:[8,1],issues:["lull","one-sided"]}:receipt(o);
  const report=evaluateQuality(run,39,["pressure"],cases);
  assert.equal(report.passed,false);
  const candidate=report.reports.pressure;
  assert.equal(candidate.delta.newOneSided,1);
  assert.equal(candidate.delta.newFlags,1);
  assert.equal(candidate.delta.worstLull,16);
  assert.equal(candidate.regressions.length,1);
  assert.equal(candidate.regressions[0].seed,target.seed);
  assert.deepEqual(candidate.regressions[0].addedIssues,["lull","one-sided"]);
});

test("uses eligible landed contacts as a weighted denominator, excluding first strikes and zero-hit seats",()=>{
  const cases=qualityCases().slice(0,2);
  const run=o=>o.seed===cases[0].seed?
    {...receipt(o),hits:[0,2],repeats:1,ledger:{repeatFamily:1,longest:2}}:
    {...receipt(o),hits:[21,11],repeats:0,ledger:{repeatFamily:5,longest:4}};
  const report=evaluateQuality(run,39,["variety"],cases).reports.variety;
  assert.equal(report.baseline.exactRepeat,.0323); // 1 / 31 opportunities
  assert.equal(report.baseline.familyRepeat,.1935); // 6 / 31 opportunities
  assert.equal(report.baseline.longestFamilyRun,4);
});

test("rejects duplicate seeds, mismatched pairing receipts and impossible repeat counters",()=>{
  const [c]=qualityCases();
  assert.throws(()=>evaluateQuality(receipt,39,["counter"],[c,c]),/Invalid Fight Lab matrix/);
  assert.throws(()=>evaluateQuality(o=>({...receipt(o),ids:o.ids.toReversed()}),39,["counter"],[c]),
    /Invalid or mismatched Fight Lab receipt/);
  assert.throws(()=>evaluateQuality(o=>({...receipt(o),repeats:15}),39,["counter"],[c]),
    /Impossible Fight Lab repeat count/);
});
