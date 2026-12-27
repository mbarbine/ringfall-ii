// tests/refinement.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { analyzeRefinement } from '../tools/refinement-cohorts.mjs';
import { createCycle, claimJobs, settleJob, attestManual, scheduleBudget } from '../tools/refinement-schedule.mjs';
import { RefinementLedger } from '../tools/refinement-ledger.mjs';
import { runNext, seedBaseForSlot } from '../tools/refinement-runner.mjs';

const hash=v=>createHash('sha256').update(String(v)).digest('hex');
const revision='a'.repeat(40), tableVersion='cpu-diff-v1';
const dataset=rows=>({schema:1,revision,rules:39,tableVersion,rows});
function row(id,{source='player',split='development',consent=true,tier='normal',seat=0,winner=0,seed=id,unfinished=false,mode='singles',humans=1}={}){
  const proxy=source==='scheduled-proxy',n=mode==='tag'?4:2;
  return {sampleId:hash(id),source,split,consent,context:{input:'touch',device:'phone',private:'omit-me'},
    record:{schema:'frwf2.match-telemetry',v:1,rules:39,difficulty:tier,lengthTicks:200,cpuPolicy:'brain-v1',difficultyTable:tableVersion,seed,mode,venue:'dome',
      fighters:Array.from({length:n},(_,slot)=>({slot,id:proxy?(slot===seat?'chad':'dale'):'chad',control:proxy?(slot===seat?'proxy':'cpu'):(slot<humans?'human':'cpu'),stats:{attempts:{jab:3}}})),result:unfinished?null:{winner},privateText:'omit-me'}};
}
const cohort=(count,opts={})=>Array.from({length:count},(_,i)=>row(100+i,opts));
function proxyRows(tier='normal',split='development',start=1000,win=false){return Array.from({length:40},(_,i)=>row(start+i,{source:'scheduled-proxy',tier,split,seat:i%2,winner:win?i%2:1-i%2,seed:start+Math.floor(i/2)}));}
test('player cohorts count all consent-attested human seats, suppress sparse groups, and never emit raw private fields or tune directly',()=>{
  const rows=[...cohort(20,{humans:2,unfinished:true}),row(801,{mode:'tag',humans:4}),row(802,{consent:false}),row(803,{source:'unverified-client'})];
  const report=analyzeRefinement(dataset(rows));
  assert.equal(report.excluded,2);assert.equal(report.uniqueRecords,21);
  assert.equal(report.player.development.total.seats,44);assert.equal(report.player.development.total.unfinished,20);
  assert.deepEqual(report.player.development.groups['matchup/group'],{suppressed:true});
  assert(report.evaluationFocus.some(c=>c.cohort==='device/phone'));
  assert.equal(report.proposal,null);assert.equal(report.promotionAuthorized,false);
  assert(!JSON.stringify(report).includes('omit-me'));assert(!JSON.stringify(report).includes(rows[0].sampleId));
});
test('development proxy parity must be supported in both seats; holdout and mixed tiers do not tune another tier',()=>{
  const r=analyzeRefinement(dataset([...proxyRows(),...proxyRows('rookie','holdout',2000,true)]));
  assert.deepEqual(r.hypotheses.map(x=>x.tier),['normal']);assert(r.proposal.tiers.normal.errorRate>.18);
  assert.equal(r.proposal.tiers.rookie.errorRate,.3);assert.equal(r.proposal.tiers.hard.errorRate,.1);
  assert.equal(r.holdoutUsedForTuning,false);assert.equal(r.mirrored.development.normal.pairs,20);
  const oneSeat=Array.from({length:40},(_,i)=>row(i,{source:'scheduled-proxy',winner:1,seed:i}));
  assert.equal(analyzeRefinement(dataset(oneSeat)).proposal,null);
  const conflicting=proxyRows();for(const x of conflicting)if(x.record.fighters[1].control==='proxy')x.record.result.winner=1;
  assert.equal(analyzeRefinement(dataset(conflicting)).proposal,null);
  const unpaired=proxyRows();for(const [i,x] of unpaired.entries())x.record.seed=i+10000;
  const separate=analyzeRefinement(dataset(unpaired));assert.equal(separate.mirrored.development.normal.pairs,0);assert.equal(separate.proposal,null);
  const wrongVenue=proxyRows();for(const x of wrongVenue)if(x.record.fighters[1].control==='proxy')x.record.venue='yard';
  assert.equal(analyzeRefinement(dataset(wrongVenue)).proposal,null);
  const wrongFighter=proxyRows();for(const x of wrongFighter)if(x.record.fighters[1].control==='proxy')x.record.fighters[1].id='nova';
  assert.equal(analyzeRefinement(dataset(wrongFighter)).proposal,null);
});
test('sample duplicates, renamed proxy fixtures, conflicts and holdout leakage are accounted for',()=>{
  const a=row(12,{source:'scheduled-proxy',seed:42});
  const b={...structuredClone(a),sampleId:hash('renamed')};
  assert.equal(analyzeRefinement(dataset([a,a,b])).duplicates,2);
  const conflicting=structuredClone(a);conflicting.record.result.winner=1;
  assert.throws(()=>analyzeRefinement(dataset([a,conflicting])),/Conflicting duplicate/);
  const leaked={...structuredClone(a),sampleId:hash('holdout'),split:'holdout'};
  assert.throws(()=>analyzeRefinement(dataset([a,leaked])),/crosses development and holdout/);
});
test('malformed, stale, unsupported or mislabeled proxy records fail closed',()=>{
  for(const mutate of [r=>r.record.rules++,r=>r.record.difficultyTable='unknown',r=>r.record.mode='tag',r=>r.record.fighters[1].slot=0,r=>r.record.fighters[0].stats.attempts={constructor:1},r=>r.record.result.winner=8,r=>r.record.cpuPolicy='classic',r=>delete r.record.fighters[0].id]){
    const x=row(9,{source:'scheduled-proxy'});mutate(x);assert.throws(()=>analyzeRefinement(dataset([x])));
  }
});
const state=(id=1)=>createCycle({revision,datasetSha256:hash(id),scheduledAt:0});
const finish=(s,j,now,outcome='pass')=>settleJob(s,{id:j.id,token:j.token,now,outcome,receiptSha256:hash(j.id)});
test('DAG respects dependencies, serial native capacity, external review and stale leases',()=>{
  const s=state(),[a]=claimJobs(s,0,['a','b']);assert.equal(a.id,'analysis');assert(finish(s,a,1));
  const jobs=claimJobs(s,2,['c','d']);assert.equal(jobs.length,1);assert.equal(jobs[0].id,'baseline-balance');
  assert(!attestManual(s,{id:'candidate-holdout',receiptSha256:hash(5)}));assert.deepEqual(claimJobs(s,3,['e']),[]);
  assert(!finish(s,jobs[0],1));assert(finish(s,jobs[0],3));
  const [b]=claimJobs(s,4,['f']);assert.equal(b.id,'baseline-reciprocal');assert(finish(s,b,5));
  assert(attestManual(s,{id:'candidate-holdout',receiptSha256:hash(6)}));assert.equal(s.jobs['candidate-holdout'].status,'recorded');
  assert(attestManual(s,{id:'review',receiptSha256:hash(7)}));assert.equal(s.promotionAuthorized,false);
});
test('bounded retries retain failures, expire leases, reject old tokens and dead-letter',()=>{
  const s=state(),[a]=claimJobs(s,0,['a']);assert(finish(s,a,1));
  const [j]=claimJobs(s,2,['b']);assert(!finish(s,j,j.leaseUntil));
  const [independent]=claimJobs(s,j.leaseUntil,['c']);assert.equal(s.jobs[j.id].history[0].outcome,'expired');
  assert.equal(independent.id,'baseline-reciprocal');assert(finish(s,independent,j.leaseUntil+1));
  const [other]=claimJobs(s,s.jobs[j.id].nextAt,['d']);assert.equal(other.id,j.id);
  assert(!finish(s,j,s.jobs[j.id].nextAt+1));assert(finish(s,other,s.jobs[j.id].nextAt+1,'fail'));
  const [last]=claimJobs(s,s.jobs[j.id].nextAt,['e']);assert(finish(s,last,s.jobs[j.id].nextAt+1,'fail'));
  assert.equal(s.jobs[j.id].status,'dead-letter');assert.equal(s.jobs[j.id].attempts,scheduleBudget.attempts);
  assert(!attestManual(s,{id:'candidate-holdout',receiptSha256:hash(5)}));
});
function receipt(id=1){const report=analyzeRefinement(dataset([])),schedule=state(id),[a]=claimJobs(schedule,0,['analysis']);settleJob(schedule,{id:a.id,token:a.token,now:0,outcome:'pass',receiptSha256:hash(JSON.stringify(report))});return {schema:1,datasetSha256:schedule.datasetSha256,report,schedule,startedAt:0,finishedAt:0,promotionAuthorized:false};}
test('SQLite ledger survives reopening, refuses conflicting registrations and shares capacity across cycles',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-ledger-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const db=join(dir,'jobs.sqlite');
  let l=new RefinementLedger(db);const a=l.register(receipt()),b=l.register(receipt(2));assert.equal(l.register(receipt()).id,a.id);
  const [j]=l.claim(a.id,1);assert.deepEqual(l.claim(b.id,1),[]);l.close();
  l=new RefinementLedger(db);assert.equal(l.get(a.id).jobs[j.id].token,j.token);assert(l.settle(a.id,{id:j.id,token:j.token,now:2,outcome:'pass',receiptSha256:hash('native')}));
  assert.equal(l.claim(b.id,3).length,1);const wrong=receipt();wrong.report.extra=true;assert.throws(()=>l.register(wrong),/identity mismatch/);l.close();
});
test('cycle CLI preserves receipt identity, excludes raw rows and refuses overwrite',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-cycle-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const input=join(dir,'input.json'),output=join(dir,'output.json');
  writeFileSync(input,JSON.stringify(dataset(cohort(20))),{mode:0o600});
  const run=()=>spawnSync(process.execPath,['tools/refinement-cycle.mjs','--input',input,'--output',output,'--slot','2026-12-26T18:00:00Z'],{encoding:'utf8'});
  const result=run();assert.equal(result.status,0,result.stderr);const bytes=readFileSync(output,'utf8'),r=JSON.parse(bytes);
  assert.deepEqual(r.report.player.development.total,{suppressed:true});assert.equal(r.report.replayAdmission.unsigned,20);assert.equal(r.report.uniqueRecords,0);assert.equal(r.schedule.jobs.analysis.status,'passed');assert(!bytes.includes('omit-me'));
  assert.notEqual(run().status,0);assert.equal(readFileSync(output,'utf8'),bytes);
  const ledger=new RefinementLedger(':memory:');assert.equal(ledger.register(r).id,r.schedule.id);ledger.close();
});

test('native runner checks revision and dirtiness, executes allowlisted commands and retains hashed outputs',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-runner-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const root=join(dir,'repo'),db=join(dir,'ledger.sqlite'),outputDir=join(dir,'evidence');mkdirSync(join(root,'tools'),{recursive:true});
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();git('init','-q');git('config','user.name','test');git('config','user.email','test@example.invalid');
  writeFileSync(join(root,'.gitignore'),'.frwf-checkout.lock/\n');
  writeFileSync(join(root,'tools/balance-harness.mjs'),'if(!process.argv.includes("--gate"))process.exit(2); console.log("fixture balance");\n');
  writeFileSync(join(root,'tools/fight-lab-reciprocal.mjs'),'console.error("fixture failed evaluation");process.exit(3);\n');
  git('add','.');git('commit','-qm','fixture');const pin=git('rev-parse','HEAD');
  const report=analyzeRefinement({...dataset([]),revision:pin}),schedule=createCycle({revision:pin,datasetSha256:hash('fixture'),scheduledAt:0});
  const [analysis]=claimJobs(schedule,0,['analysis']);settleJob(schedule,{id:analysis.id,token:analysis.token,now:0,outcome:'pass',receiptSha256:hash(JSON.stringify(report))});
  const ledger=new RefinementLedger(db);ledger.register({schema:1,datasetSha256:schedule.datasetSha256,report,schedule,startedAt:0,finishedAt:0,promotionAuthorized:false});ledger.close();
  const options={root,db,cycle:schedule.id,outputDir,timeoutMs:10000};
  writeFileSync(join(root,'dirty.txt'),'dirty');await assert.rejects(runNext(options),/dirty\/mismatched/);rmSync(join(root,'dirty.txt'));
  const pass=await runNext(options);assert.equal(pass.status,'pass');const r=JSON.parse(readFileSync(pass.receipt,'utf8'));
  assert.equal(r.revision,pin);assert.equal(r.stdout.sha256,hash('fixture balance\n'));assert.equal(r.identityPreserved,true);assert.deepEqual(r.args.slice(-2),['--seed-base',String(seedBaseForSlot(0))]);
  const fail=await runNext(options);assert.equal(fail.status,'fail');const bad=JSON.parse(readFileSync(fail.receipt,'utf8'));assert.equal(bad.exitCode,3);assert.equal(bad.stderr.sha256,hash('fixture failed evaluation\n'));assert.equal(bad.promotionAuthorized,false);
  assert.equal(git('status','--porcelain=v1'),'');
});

test('six-hour scheduling reserves distinct deterministic development seed blocks',()=>{
  const slot=6*60*60*1000;assert.equal(seedBaseForSlot(slot),seedBaseForSlot(slot));
  assert.equal(seedBaseForSlot(slot*2)-seedBaseForSlot(slot),20000);assert.throws(()=>seedBaseForSlot(slot+1));
});
