// tests/refinement-bayesian-parity.test.js — Offline reciprocal evidence only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { analyzeRefinement } from '../tools/refinement-cohorts.mjs';
import { DIFFICULTY_TABLES } from '../src/cpu-difficulty-table.js';

const tableVersion = 'cpu-diff-v1';
const dataset = rows => ({schema:1,revision:'a'.repeat(40),rules:39,tableVersion,rows});
function pairs(wins, total=20, {draws=0, split='development', start=0, tier='normal'}={}) {
  return Array.from({length:2*(total+draws)},(_,i)=>{
    const seat=i%2, index=Math.floor(i/2), seed=start+index;
    return {sampleId:createHash('sha256').update(`${seed}:${seat}:${split}:${tier}`).digest('hex'),source:'scheduled-proxy',split,
      record:{schema:'frwf2.match-telemetry',v:1,rules:39,difficulty:tier,lengthTicks:120,cpuPolicy:'brain-v1',difficultyTable:tableVersion,seed,mode:'singles',venue:'dome',
        fighters:[0,1].map(slot=>({slot,id:slot===seat?'chad':'dale',control:slot===seat?'proxy':'cpu',stats:{attempts:{jab:1}}})),
        result:{winner:index>=total?null:index<wins[seat]?seat:1-seat}}};
  });
}
const report = (wins,total=20,opts={}) => analyzeRefinement(dataset(pairs(wins,total,opts)));
const current = DIFFICULTY_TABLES[tableVersion].tiers;
test('marginal apparent advantage is not credible in either reciprocal seat',()=>assert.equal(report([12,12]).proposal,null));
test('marginal apparent deficit is not credible in either reciprocal seat',()=>assert.equal(report([8,8]).proposal,null));
test('a strong seat cannot compensate for a marginal same-direction seat',()=>{
  assert.equal(report([20,12]).proposal,null);
  assert.equal(report([0,8]).proposal,null);
});
test('strong evidence in both directions preserves bounded proposals and all gates',()=>{
  for(const [wins,sign] of [[[17,17],-1],[[3,3],1]]){
    const r=report(wins);assert.ok(r.proposal);assert.equal(Math.sign(r.proposal.tiers.normal.errorRate-current.normal.errorRate),sign);
    assert.deepEqual(r.proposal.tiers.rookie,current.rookie);assert.deepEqual(r.proposal.tiers.hard,current.hard);
    assert.equal(r.promotionAuthorized,false);assert.equal(r.requiresIndependentCandidateEvaluation,true);assert.equal(r.holdoutUsedForTuning,false);
  }
});
test('draws, holdout, mismatched direction and insufficient decisive evidence cannot manufacture support',()=>{
  assert.equal(report([12,12],20,{draws:80}).proposal,null);
  assert.equal(report([19,19],19,{draws:80}).proposal,null);
  assert.equal(report([0,20]).proposal,null);
  const r=analyzeRefinement(dataset([...pairs([12,12]),...pairs([20,20],20,{split:'holdout',start:100})]));
  assert.equal(r.proposal,null);assert.equal(r.mirrored.holdout.normal.pairs,20);
});
test('independent direct binomial sum agrees with every small-cohort decision boundary',()=>{
  const p=.45, n=21;
  const below=wins=>{let sum=0,c=1;for(let k=0;k<=n;k++){if(k>wins)sum+=c*p**k*(1-p)**(n-k);c*= (n-k)/(k+1);}return sum;};
  for(let w=0;w<=20;w++){
    const expected=(w/20<.45&&below(w)>=.95)||(w/20>.55&&below(20-w)>=.95);
    assert.equal(Boolean(report([w,w]).proposal),expected,`wins=${w}`);
  }
});
test('posterior remains numerically stable at the dataset cap',()=>{
  assert.equal(report([5000,5000],10000).proposal,null);
  assert.ok(report([6000,6000],10000).proposal);
  assert.ok(report([4000,4000],10000).proposal);
});
