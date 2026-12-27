// tests/refinement-holdout-compare.test.js — Full controlled reciprocal matrices and comparison integrity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProxyPlan, runProxyShard, assembleProxyDataset, maxShardPairs } from '../tools/refinement-proxy-export.mjs';
import { pinHoldoutComparison, compareHoldouts } from '../tools/refinement-holdout-compare.mjs';
const config={revision:'a'.repeat(40),rules:39,tableVersion:'cpu-diff-v1',slot:0,rosterIds:Array.from({length:23},(_,i)=>'fighter_'+i),venueIds:['dome','turkey_dome','yard','backstage','underground']};
const baselinePlan=createProxyPlan(config),candidatePlan=createProxyPlan({...config,revision:'b'.repeat(40)}),spec=pinHoldoutComparison(baselinePlan,candidatePlan);
function dataset(plan,win){
  const shards=[];
  for(let start=0;start<plan.pairs.length;start+=maxShardPairs)shards.push(runProxyShard(plan,{start,count:Math.min(maxShardPairs,plan.pairs.length-start),execute:(p,f,seat)=>({schema:'frwf2.match-telemetry',v:1,rules:p.rules,seed:f.seed,venue:f.venue,difficulty:f.tier,mode:'singles',format:'standard',cpuPolicy:'brain-v1',difficultyTable:p.tableVersion,lengthTicks:120,result:{winner:win(f,seat)},fighters:[0,1].map(slot=>({slot,id:slot===seat?f.proxy:f.cpu,control:slot===seat?'proxy':'cpu',stats:{attempts:{jab:3}}}))})}));
  const data=assembleProxyDataset(plan,shards);
  // Fixture-only local manifest placeholder, not a signed execution attestation.
  data.provenance.localExecution={schema:1,signedShards:shards.length,manifestSha256:plan.planSha256,boundary:'controlled fixture; no native provenance'};
  return data;
}
const base=dataset(baselinePlan,(p,seat)=>1-seat),candidate=dataset(candidatePlan,(p,seat)=>p.split==='development'?1-seat:seat);
const compare=(overrides={})=>compareHoldouts({spec,baselinePlan,candidatePlan,baselineDataset:base,candidateDataset:candidate,...overrides});
test('pin commits the exact 690 holdout pairs without using outcome records',()=>{
  assert.equal(spec.holdoutPairs,690);assert.equal(spec.baseline.revision,baselinePlan.revision);assert.equal(spec.candidate.revision,candidatePlan.revision);assert.equal(spec.promotionAuthorized,false);assert.match(spec.sha256,/^[a-f0-9]{64}$/);assert.deepEqual(pinHoldoutComparison(baselinePlan,candidatePlan),spec);
});
test('rejects identical candidate, altered plan, schedule drift and nonmatching catalogs',()=>{
  assert.throws(()=>pinHoldoutComparison(baselinePlan,baselinePlan),/Distinct/);
  assert.throws(()=>pinHoldoutComparison(baselinePlan,{...candidatePlan,slot:21600000}),/Exact complete/);
  assert.throws(()=>pinHoldoutComparison(baselinePlan,createProxyPlan({...config,revision:'b'.repeat(40),slot:21600000})),/matched reciprocal/);
  assert.throws(()=>pinHoldoutComparison(baselinePlan,createProxyPlan({...config,revision:'b'.repeat(40),venueIds:['dome','gym','yard','backstage','underground']})),/matched reciprocal/);
  assert.throws(()=>pinHoldoutComparison(baselinePlan,createProxyPlan({...config,revision:'b'.repeat(40),rosterIds:['a','b']})),/complete/);
});
test('compares 1380 holdout bouts, reciprocal seat outcomes and paired score changes',()=>{
  const r=compare(),g=r.groups.all;
  assert.equal(r.holdoutBouts,1380);assert.equal(r.holdoutPairs,690);
  assert.deepEqual(g.baseline.map(x=>x.losses),[690,690]);assert.deepEqual(g.candidate.map(x=>x.wins),[690,690]);
  assert.deepEqual(g.paired,{pairs:690,proxyScoreIncreased:690,proxyScoreUnchanged:0,proxyScoreDecreased:0,meanProxyScoreDelta:1});
  assert.deepEqual(g.seatScoreGap,{baseline:0,candidate:0});assert.equal(r.groups['tier/rookie'].paired.pairs,230);assert.equal(r.groups['venue/dome'].paired.pairs,138);assert.equal(r.groups['style/veteran'].paired.pairs,345);
  assert.equal(r.developmentUsedForMetrics,false);assert.equal(r.holdoutUsedForTuning,false);assert.equal(r.reviewRequired,true);assert.equal(r.promotionAuthorized,false);assert.match(r.baseline.datasetSha256,/^[a-f0-9]{64}$/);
});
test('changing development outcomes alone cannot change holdout metrics',()=>{
  const alternative=dataset(candidatePlan,(_p,seat)=>seat);const a=compare(),b=compare({candidateDataset:alternative});
  assert.deepEqual(a.groups,b.groups);assert.notEqual(a.candidate.datasetSha256,b.candidate.datasetSha256);
});
test('draws remain separate from losses, seat bias remains visible',()=>{
  const draws=dataset(candidatePlan,(_p,seat)=>seat===0?null:seat),r=compare({candidateDataset:draws}).groups.all;
  assert.equal(r.candidate[0].draws,690);assert.equal(r.candidate[0].decisiveWinRate,null);assert.equal(r.candidate[0].proxyScore,.5);assert.equal(r.candidate[1].proxyScore,1);assert.equal(r.seatScoreGap.candidate,.5);assert.equal(r.paired.meanProxyScoreDelta,.75);
});
test('rejects altered pin, missing manifest, incomplete data and substituted revisions',()=>{
  assert.throws(()=>compare({spec:{...spec,holdoutPairs:1}}),/pin mismatch/);
  assert.throws(()=>compare({candidateDataset:{...candidate,revision:base.revision}}),/complete synthetic/);
  assert.throws(()=>compare({candidateDataset:{...candidate,rows:candidate.rows.slice(1)}}),/complete synthetic/);
  const p=structuredClone(candidate);delete p.provenance.localExecution;assert.throws(()=>compare({candidateDataset:p}),/manifest/);
  p.provenance.localExecution={...candidate.provenance.localExecution,signedShards:172};assert.throws(()=>compare({candidateDataset:p}),/manifest/);
  p.provenance.localExecution={...candidate.provenance.localExecution,manifestSha256:base.provenance.localExecution.manifestSha256};assert.throws(()=>compare({candidateDataset:p}),/Distinct execution manifests/);
});
test('rejects row relabeling, development corruption, duplicate sample, swapped seats and shard substitution',()=>{
  for(const mutate of [x=>{x.rows[1380].split='development';},x=>{x.rows[0].record.result.winner=null;},x=>{x.rows[1].sampleId=x.rows[0].sampleId;},x=>{[x.rows[1380],x.rows[1381]]=[x.rows[1381],x.rows[1380]];},x=>{x.provenance.shards[0].sha256='0'.repeat(64);},x=>{x.provenance.shards[0].start=8;}]){
    const bad=structuredClone(candidate);mutate(bad);assert.throws(()=>compare({candidateDataset:bad}),/digest mismatch|shard identity/);
  }
});
test('CLI uses private external inputs and exclusive private output',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-holdout-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const bp=join(dir,'baseline.json'),cp=join(dir,'candidate.json'),out=join(dir,'pin.json'),bd=join(dir,'baseline-data.json'),cd=join(dir,'candidate-data.json'),report=join(dir,'report.json');
  for(const [path,data] of [[bp,baselinePlan],[cp,candidatePlan],[bd,base],[cd,candidate]])writeFileSync(path,JSON.stringify(data),{mode:0o600});
  const script=fileURLToPath(new URL('../tools/refinement-holdout-compare.mjs',import.meta.url));const run=(...args)=>spawnSync(process.execPath,[script,'--baseline-plan',bp,'--candidate-plan',cp,...args],{encoding:'utf8',timeout:20000});
  const p=run('--action','pin','--output',out);assert.equal(p.status,0,p.stderr);assert.deepEqual(JSON.parse(readFileSync(out)),spec);assert.equal(statSync(out).mode&0o777,0o600);assert.notEqual(run('--action','pin','--output',out).status,0);
  const r=run('--action','compare','--spec',out,'--baseline-dataset',bd,'--candidate-dataset',cd,'--output',report);assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(readFileSync(report)).holdoutBouts,1380);assert.equal(statSync(report).mode&0o777,0o600);
  chmodSync(bp,0o644);assert.notEqual(run('--action','pin','--output',join(dir,'denied.json')).status,0);chmodSync(bp,0o600);
  const link=join(dir,'link.json');symlinkSync(bp,link);const s=spawnSync(process.execPath,[script,'--action','pin','--baseline-plan',link,'--candidate-plan',cp,'--output',join(dir,'link-pin.json')],{encoding:'utf8',timeout:5000});assert.notEqual(s.status,0);assert.match(s.stderr,/ELOOP|symlink/);
});
