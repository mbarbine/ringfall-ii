// tests/refinement-provider-scheduler.test.js — Signed scheduler and controlled synthetic matrix.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomUUID,sign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,writeFileSync,chmodSync,symlinkSync,mkdirSync,copyFileSync,readFileSync,renameSync,unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createProxyPlan,runProxyShard} from '../tools/refinement-proxy-export.mjs';
import {ProxyDispatch} from '../tools/refinement-proxy-dispatch.mjs';
import {createProviderBudget} from '../tools/refinement-provider-budget.mjs';
import {createSyntheticExecutionLedger} from '../tools/refinement-provider-execution.mjs';
import {providerReceiptMessage} from '../tools/refinement-provider-dispatch.mjs';
import {createScheduledProviderDispatch} from '../tools/refinement-provider-scheduler.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const config={revision:'a'.repeat(40),rules:39,tableVersion:'cpu-diff-v1',slot:0,rosterIds:Array.from({length:23},(_,i)=>'fighter_'+i),venueIds:['dome','gym','yard','hall','beach']};
const coordinator=generateKeyPairSync('ed25519'),provider=generateKeyPairSync('ed25519');
const keys={provider:'local-provider',commandPrivateKey:coordinator.privateKey,receiptPublicKey:provider.publicKey};
const authority={provider:keys.provider,commandPublicKey:coordinator.publicKey,receiptPublicKey:provider.publicKey};
const record=(p,f,seat)=>({schema:'frwf2.match-telemetry',v:1,rules:p.rules,seed:f.seed,venue:f.venue,difficulty:f.tier,mode:'singles',format:'standard',cpuPolicy:'brain-v1',difficultyTable:p.tableVersion,lengthTicks:120,result:{winner:1-seat},fighters:[0,1].map(slot=>({slot,id:slot===seat?f.proxy:f.cpu,control:slot===seat?'proxy':'cpu',stats:{attempts:{jab:3}}}))});
function fixture(t,{capacity=1}={}){
  const dir=mkdtempSync(join(tmpdir(),'frwf-scheduled-provider-')),file=join(dir,'dispatch.sqlite');let ledger=new ProxyDispatch(file,capacity,{mode:'provider'}),at=1000;
  const billingDb=new DatabaseSync(':memory:'),executionDb=new DatabaseSync(':memory:');t.after(()=>{ledger.close();billingDb.close();executionDb.close();rmSync(dir,{recursive:true,force:true});});
  const budget=createProviderBudget(billingDb,{ceilingMicros:0,maxInFlight:capacity,providers:[keys.provider]});
  const execution=createSyntheticExecutionLedger(executionDb,{provider:keys.provider,commandPublicKey:coordinator.publicKey,receiptPrivateKey:provider.privateKey,maxInFlight:capacity,now:()=>at});
  const plan=createProxyPlan(config),id=ledger.register(plan);let scheduler=createScheduledProviderDispatch({ledger,budget,...keys,now:()=>at});
  function claim(){const job=scheduler.claim(id);assert(job);const prepared=scheduler.prepare(job);assert(prepared.dispatch);return {job,command:prepared.command};}
  function artifact(job){const path=join(dir,job.token+'.json'),bytes=JSON.stringify(runProxyShard(plan,{start:job.start,count:job.count,execute:record}));writeFileSync(path,bytes,{mode:0o600});return {path,digest:hash(bytes)};}
  return {dir,file,plan,id,budget,execution,claim,artifact,get ledger(){return ledger;},get scheduler(){return scheduler;},time:v=>{at=v;},reopen(){ledger.close();ledger=new ProxyDispatch(file,capacity,{mode:'provider'});scheduler=createScheduledProviderDispatch({ledger,budget,...keys,now:()=>at});}};
}
test('provider mode and authority persist; legacy unsigned paths are blocked',t=>{
  const f=fixture(t);assert.equal(f.ledger.status(f.id).counts.pending,173);assert.equal(f.ledger.status(f.id).plannedBouts,2760);
  assert.throws(()=>new ProxyDispatch(f.file),/mode differs/);assert.throws(()=>f.ledger.claim(f.id,1000),/claimProvider/);
  assert.throws(()=>f.ledger.bindProviderAuthority({...authority,receiptPublicKey:generateKeyPairSync('ed25519').publicKey}),/authority differs/);
  assert.throws(()=>f.ledger.register(createProxyPlan({...config,rosterIds:['a','b']})),/complete/);
  const {job}=f.claim();assert.throws(()=>f.ledger.settle(job,{now:1000,receipt:hash('unsigned')}),/authenticated settlement/);
  f.reopen();assert.equal(f.ledger.mode,'provider');assert.equal(f.ledger.status(f.id).counts.running,1);
});
test('exact claim, deadline and persisted clock prevent stale authorization',t=>{
  const f=fixture(t),{job,command}=f.claim();assert(f.ledger.isCurrentProviderClaim(job,config.revision,1000));
  for(const change of [{token:randomUUID()},{count:7},{attempt:2},{leaseUntil:job.leaseUntil+1},{start:8}])assert(!f.ledger.isCurrentProviderClaim({...job,...change},config.revision,1000));
  assert(!f.ledger.isCurrentProviderClaim(job,'b'.repeat(40),1000));assert.equal(f.scheduler.prepare(job).dispatch,false);
  f.time(job.leaseUntil);assert.throws(()=>f.scheduler.prepare(job),/authorized/);assert(!f.ledger.isCurrentProviderClaim(job,config.revision,job.leaseUntil));assert.equal(f.scheduler.claim(f.id),null);assert.equal(f.ledger.status(f.id).counts.running,1);
  f.reopen();f.time(1000);assert.throws(()=>f.scheduler.prepare(job),/clock.*regressed/);assert.equal(f.execution.lookup(command),null);
});
test('expired execution holds global capacity after restart until authenticated failure',t=>{
  const f=fixture(t),{job,command}=f.claim(),a=f.execution.admit(command);assert(a.execute);assert.equal(f.scheduler.reconcile(command,a.receipt).status,'submitted');
  const other=f.ledger.register(createProxyPlan({...config,revision:'b'.repeat(40)}));f.time(job.leaseUntil+1);f.reopen();assert.equal(f.scheduler.claim(other),null);
  const terminal=f.execution.finish(command,a.permit,{outcome:'failed',actualMicros:0});assert(f.scheduler.reconcile(command,terminal.receipt).schedulerRecorded);assert(!f.scheduler.reconcile(command,terminal.receipt).schedulerRecorded);
  f.time(job.leaseUntil+60001);const retry=f.claim();assert.equal(retry.job.start,0);assert.equal(retry.job.attempt,2);
});
test('late success requires private exact artifact and idempotent billing reconciliation',t=>{
  const f=fixture(t),{job,command}=f.claim(),a=f.execution.admit(command),artifact=f.artifact(job);
  const terminal=f.execution.finish(command,a.permit,{outcome:'passed',actualMicros:0,artifactSha256:artifact.digest});f.time(job.leaseUntil+1);
  assert.equal(f.scheduler.reconcile(command,terminal.receipt).status,'artifact-unverified');assert.equal(f.ledger.status(f.id).counts.running,1);assert.equal(f.budget.status().inFlight,0);
  chmodSync(artifact.path,0o644);assert.equal(f.scheduler.reconcile(command,terminal.receipt,{artifact:artifact.path}).status,'artifact-unverified');chmodSync(artifact.path,0o600);
  const link=join(f.dir,'link');symlinkSync(artifact.path,link);assert.equal(f.scheduler.reconcile(command,terminal.receipt,{artifact:link}).status,'artifact-unverified');
  const receipt=f.scheduler.reconcile(command,terminal.receipt,{artifact:artifact.path});assert.deepEqual(receipt,{status:'passed',billingRecorded:false,schedulerRecorded:true,promotionAuthorized:false});assert(!f.scheduler.reconcile(command,terminal.receipt,{artifact:artifact.path}).schedulerRecorded);
  assert.equal(f.ledger.status(f.id).counts.passed,1);assert.equal(f.claim().job.start,8);
});
test('wrong signing authority and substituted receipts cannot release a held attempt',t=>{
  const f=fixture(t,{capacity:2}),first=f.claim(),second=f.claim(),excluded=f.execution.exclude(first.command);
  assert.throws(()=>f.scheduler.reconcile(second.command,excluded.receipt),/bind/);
  const payload=excluded.receipt.payload,forged={payload,signature:sign(null,providerReceiptMessage(payload),coordinator.privateKey).toString('base64url')};
  assert.throws(()=>f.scheduler.reconcile(first.command,forged),/signature/);assert.equal(f.ledger.status(f.id).counts.running,2);assert(f.scheduler.reconcile(first.command,excluded.receipt).schedulerRecorded);
  assert.equal(f.ledger.db.prepare('SELECT outcome FROM attempts WHERE token=?').get(first.job.token).outcome,'not-submitted');
});
test('actual overrun is recorded but quarantines the scheduler claim',t=>{
  const f=fixture(t),{command}=f.claim(),a=f.execution.admit(command),r=f.execution.finish(command,a.permit,{outcome:'failed',actualMicros:1});
  const result=f.scheduler.reconcile(command,r.receipt);assert.equal(result.status,'cost-overrun');assert.equal(f.budget.status().spentMicros,1);assert(f.budget.status().halted);assert.equal(f.ledger.status(f.id).counts.running,1);assert.equal(f.scheduler.claim(f.id),null);
});
test('legacy local ledger retains expiration and cannot switch to provider mode',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-legacy-mode-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const file=join(dir,'legacy.sqlite'),db=new DatabaseSync(file);
  db.exec('CREATE TABLE config(id INTEGER PRIMARY KEY CHECK(id=1),capacity INTEGER NOT NULL); INSERT INTO config VALUES(1,1)');db.close();
  chmodSync(file,0o600);
  const l=new ProxyDispatch(file);t.after(()=>l.close());assert.equal(l.mode,'local');assert.throws(()=>new ProxyDispatch(file,1,{mode:'provider'}),/mode differs/);
  const p=createProxyPlan({...config,rosterIds:['a','b'],venueIds:['dome']}),id=l.register(p),a=l.claim(id,1),b=l.claim(id,a.leaseUntil);assert.equal(b.start,8);assert(!l.settle(a,{now:a.leaseUntil,receipt:hash('stale')}));assert(l.settle(b,{now:a.leaseUntil+1,receipt:hash('failed')}));
});
test('all 173 controlled fixture shards reconcile into 2760 disjoint split records',t=>{
  const f=fixture(t);for(let n=0;n<173;n++){const {job,command}=f.claim();assert.equal(job.start,n*8);const a=f.execution.admit(command);assert(a.execute);const artifact=f.artifact(job);const r=f.execution.finish(command,a.permit,{outcome:'passed',actualMicros:0,artifactSha256:artifact.digest});assert(f.scheduler.reconcile(command,r.receipt,{artifact:artifact.path}).schedulerRecorded);}
  assert(f.ledger.status(f.id).complete);assert.equal(f.scheduler.claim(f.id),null);const dataset=f.ledger.assemble(f.id);assert.equal(dataset.rows.length,2760);assert.equal(new Set(dataset.rows.map(x=>x.sampleId)).size,2760);
  assert.equal(dataset.rows.filter(x=>x.split==='development').length,1380);assert.equal(dataset.rows.filter(x=>x.split==='holdout').length,1380);assert.equal(dataset.provenance.promotionAuthorized,false);assert.equal(f.budget.status().spentMicros,0);
  // A completed ledger is not permission to read a subsequently exposed or redirected artifact.
  const first=f.ledger.db.prepare('SELECT artifact FROM jobs WHERE plan=? AND start=0').get(f.id).artifact;
  chmodSync(first,0o644);assert.throws(()=>f.ledger.assemble(f.id),/private provider artifact/);chmodSync(first,0o600);
  const moved=first+'.original';renameSync(first,moved);symlinkSync(moved,first);assert.throws(()=>f.ledger.assemble(f.id),/ELOOP|symlink/);unlinkSync(first);renameSync(moved,first);
  assert.equal(f.ledger.assemble(f.id).rows.length,2760);
});

test('requires matching explicit zero-cost budget capacity before scheduler binding',t=>{
  const f=fixture(t),db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const budget=createProviderBudget(db,{ceilingMicros:0,maxInFlight:2,providers:[keys.provider]});
  assert.throws(()=>createScheduledProviderDispatch({ledger:f.ledger,budget,...keys}),/Matching zero-cost/);
});

test('signed scheduler drives the real exporter subprocess and reconciles verified reciprocal fixture rows',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-provider-pipeline-')),root=join(dir,'checkout'),output=join(dir,'private');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));mkdirSync(join(root,'tools'),{recursive:true});mkdirSync(join(root,'src'));mkdirSync(output,{mode:0o700});
  for(const name of ['refinement-provider-runner.mjs','refinement-provider-dispatch.mjs','refinement-proxy-export.mjs','refinement-proxy-dispatch.mjs','refinement-runner.mjs','refinement-ledger.mjs','refinement-schedule.mjs'])copyFileSync(new URL('../tools/'+name,import.meta.url),join(root,'tools',name));
  copyFileSync(new URL('../src/cpu-difficulty-table.js',import.meta.url),join(root,'src/cpu-difficulty-table.js'));
  writeFileSync(join(root,'package.json'),'{"type":"module"}');writeFileSync(join(root,'.gitignore'),'.frwf-checkout.lock/\n');
  writeFileSync(join(root,'src/league.js'),'export const currentRules=39,fighters='+JSON.stringify(Object.fromEntries(config.rosterIds.map(id=>[id,{}])))+',venues='+JSON.stringify(Object.fromEntries(config.venueIds.map(id=>[id,{}])))+';');
  // Only the authority and telemetry are substituted. The exporter, plan, shard verifier, runner and all ledgers are real.
  writeFileSync(join(root,'src/simulation.js'),`export function createMatch(options){return {version:options.rules,options,tick:0,limit:2,result:null,events:[],players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};}export function bot(){return {act:'kick'};}export function step(m){m.tick++;if(m.tick===2)m.result={winner:0,tick:2,method:'fixture'};}`);
  writeFileSync(join(root,'src/match-telemetry.js'),`export function createMatchTelemetry(){return {};}export function observeMatch(){}export function finishMatchRecord(o,m,controls){const p=m.options;return {schema:'frwf2.match-telemetry',v:1,rules:m.version,seed:p.seed,venue:p.venue,difficulty:p.difficulty,mode:p.mode,format:p.format,cpuPolicy:p.cpuPolicy,difficultyTable:p.difficultyTable,lengthTicks:m.tick,result:{winner:m.result.winner},fighters:m.players.map(f=>({slot:f.slot,id:f.id,control:controls[f.slot],stats:{attempts:{jab:1}}}))};}`);
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();git('init','-q');git('add','.');git('-c','user.name=FRWF Fixture','-c','user.email=fixture@example.invalid','commit','-qm','Controlled authority checkout');
  const revision=git('rev-parse','HEAD'),plan=createProxyPlan({...config,revision}),ledger=new ProxyDispatch(join(dir,'scheduler.sqlite'),1,{mode:'provider'}),billingDb=new DatabaseSync(':memory:'),executionDb=new DatabaseSync(':memory:');
  t.after(()=>{ledger.close();billingDb.close();executionDb.close();});
  const budget=createProviderBudget(billingDb,{ceilingMicros:0,maxInFlight:1,providers:[keys.provider]});
  const execution=createSyntheticExecutionLedger(executionDb,{provider:keys.provider,commandPublicKey:coordinator.publicKey,receiptPrivateKey:provider.privateKey,now:()=>1000});
  const scheduler=createScheduledProviderDispatch({ledger,budget,...keys,now:()=>1000}),id=ledger.register(plan),job=scheduler.claim(id),prepared=scheduler.prepare(job);assert(prepared.dispatch);
  const {runSyntheticProviderShard}=await import(pathToFileURL(join(root,'tools/refinement-provider-runner.mjs')).href);
  const options={ledger:execution,command:prepared.command,commandPublicKey:coordinator.publicKey,provider:keys.provider,plan,outputDir:output,now:()=>1000,timeoutMs:10000};
  const result=runSyntheticProviderShard(options);assert.equal(result.status,'passed');const shard=JSON.parse(readFileSync(result.artifact));
  assert.equal(shard.rows.length,16);assert.equal(shard.planSha256,id);assert.equal(result.receipt.payload.artifactSha256,hash(readFileSync(result.artifact)));
  assert.equal(new Set(shard.rows.map(row=>row.sampleId)).size,16);assert(shard.rows.every(row=>row.record.lengthTicks===2));
  assert(scheduler.reconcile(prepared.command,result.receipt,{artifact:result.artifact}).schedulerRecorded);assert.equal(ledger.status(id).counts.passed,1);
  assert.equal(budget.status().inFlight,0);assert.equal(execution.status().inFlight,0);assert.equal(budget.status().spentMicros,0);
  assert(!scheduler.reconcile(prepared.command,result.receipt,{artifact:result.artifact}).schedulerRecorded);assert.equal(runSyntheticProviderShard(options).status,'passed');assert.equal(git('status','--porcelain=v1'),'');
});
