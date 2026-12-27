// tests/refinement-provider-outbox.test.js — Durable zero-cost command publication and crash recovery.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createProxyPlan,runProxyShard} from '../tools/refinement-proxy-export.mjs';
import {ProxyDispatch} from '../tools/refinement-proxy-dispatch.mjs';
import {createProviderBudget} from '../tools/refinement-provider-budget.mjs';
import {createSyntheticExecutionLedger} from '../tools/refinement-provider-execution.mjs';
import {providerCommandMessage,providerReceiptMessage} from '../tools/refinement-provider-dispatch.mjs';
import {createScheduledProviderDispatch} from '../tools/refinement-provider-scheduler.mjs';
const coordinator=generateKeyPairSync('ed25519'),provider=generateKeyPairSync('ed25519');
const keys={provider:'local-provider',commandPrivateKey:coordinator.privateKey,receiptPublicKey:provider.publicKey};
const policy=capacity=>({ceilingMicros:0,maxInFlight:capacity,providers:[keys.provider]});
const plan=createProxyPlan({revision:'a'.repeat(40),rules:39,tableVersion:'cpu-diff-v1',slot:0,rosterIds:Array.from({length:23},(_,i)=>'fighter_'+i),venueIds:['dome','gym','yard','hall','beach']});
const id=plan.planSha256, hash=x=>createHash('sha256').update(x).digest('hex');
const record=(p,f,seat)=>({schema:'frwf2.match-telemetry',v:1,rules:p.rules,seed:f.seed,venue:f.venue,difficulty:f.tier,mode:'singles',format:'standard',cpuPolicy:'brain-v1',difficultyTable:p.tableVersion,lengthTicks:120,result:{winner:1-seat},fighters:[0,1].map(slot=>({slot,id:slot===seat?f.proxy:f.cpu,control:slot===seat?'proxy':'cpu',stats:{attempts:{jab:3}}}))});
function fixture(t,{capacity=1,shared=true}={}){
  const dir=mkdtempSync(join(tmpdir(),'frwf-provider-outbox-')),file=join(dir,'scheduler.sqlite');
  let clock=()=>1000,ledger,billingDb,budget,scheduler;
  const executionDb=new DatabaseSync(':memory:');
  const execution=createSyntheticExecutionLedger(executionDb,{provider:keys.provider,commandPublicKey:coordinator.publicKey,receiptPrivateKey:provider.privateKey,maxInFlight:capacity,now:()=>clock()});
  const open=()=>{ledger=new ProxyDispatch(file,capacity,{mode:'provider'});billingDb=shared?ledger.db:new DatabaseSync(join(dir,'budget.sqlite'));budget=createProviderBudget(billingDb,policy(capacity));scheduler=createScheduledProviderDispatch({ledger,budget,...keys,now:()=>clock()});ledger.register(plan);};
  const close=()=>{if(!shared)billingDb.close();ledger.close();};open();
  t.after(()=>{close();executionDb.close();rmSync(dir,{recursive:true,force:true});});
  return {dir,file,execution,get ledger(){return ledger;},get budget(){return budget;},get scheduler(){return scheduler;},get billingDb(){return billingDb;},time:v=>{clock=()=>v;},clock:fn=>{clock=fn;},reopen(){close();open();},artifact(job){const path=join(dir,job.token+'.json'),bytes=JSON.stringify(runProxyShard(plan,{start:job.start,count:job.count,execute:record}));writeFileSync(path,bytes,{mode:0o600});return {path,digest:hash(bytes)};}};
}
function empty(f){assert.equal(f.ledger.status(id).counts.pending,173);assert.equal(f.ledger.status(id).counts.running,0);assert.equal(f.ledger.db.prepare('SELECT count(*) n FROM attempts').get().n,0);assert.equal(f.budget.status().inFlight,0);}
test('atomic preparation commits claim, budget and exact signed envelope before returning',t=>{
  const f=fixture(t),a=f.scheduler.claimAndPrepare(id);assert(a.dispatch);assert.equal(a.promotionAuthorized,false);const job=a.command.payload.job;
  assert.deepEqual(f.budget.commandForToken(job.token),a.command);assert.deepEqual(f.scheduler.recoverHeld(id),[{job,command:a.command,promotionAuthorized:false}]);
  assert.equal(f.scheduler.claimAndPrepare(id).reason,'idle');assert.equal(f.ledger.status(id).counts.running,1);assert.equal(f.budget.status().inFlight,1);
  f.reopen();f.time(job.leaseUntil+1);assert.deepEqual(f.scheduler.recoverHeld(id),[{job,command:a.command,promotionAuthorized:false}]);assert.equal(f.scheduler.claimAndPrepare(id).reason,'idle');
  const excluded=f.execution.exclude(a.command);assert(f.scheduler.reconcile(a.command,excluded.receipt).schedulerRecorded);assert.deepEqual(f.scheduler.recoverHeld(id),[]);
  f.time(job.leaseUntil+60002);const retry=f.scheduler.claimAndPrepare(id);assert(retry.dispatch);assert.equal(retry.command.payload.job.start,0);assert.equal(retry.command.payload.job.attempt,2);
});
test('clock expiry before signing rolls back the claim and reservation atomically',t=>{
  const f=fixture(t);let calls=0;f.clock(()=>++calls>=4?1801000:1000);
  assert.throws(()=>f.scheduler.claimAndPrepare(id),/no longer current/);empty(f);assert.deepEqual(f.scheduler.recoverHeld(id),[]);
  f.time(1801001);const a=f.scheduler.claimAndPrepare(id);assert(a.dispatch);assert.equal(a.command.payload.job.attempt,1);
});
test('command journal write failure rolls back claim, reservation and attempt history',t=>{
  const f=fixture(t);f.ledger.db.exec("CREATE TRIGGER fail_outbox BEFORE INSERT ON provider_budget_command BEGIN SELECT RAISE(ABORT,'injected journal failure'); END");
  assert.throws(()=>f.scheduler.claimAndPrepare(id),/injected journal failure/);empty(f);assert.deepEqual(f.scheduler.recoverHeld(id),[]);
  f.ledger.db.exec('DROP TRIGGER fail_outbox');const a=f.scheduler.claimAndPrepare(id);assert(a.dispatch);assert.equal(a.command.payload.job.attempt,1);
});
test('separate connections cannot publish atomically; compatible split-mode preparation journals commands',t=>{
  const f=fixture(t,{shared:false});assert.throws(()=>f.scheduler.claimAndPrepare(id),/shared database connection/);empty(f);
  const j=f.scheduler.claim(id);assert.deepEqual(f.scheduler.recoverHeld(id),[{job:j,command:null,promotionAuthorized:false}]);
  const a=f.scheduler.prepare(j);assert(a.dispatch);assert.equal(f.scheduler.prepare(j).dispatch,false);f.reopen();
  assert.deepEqual(f.scheduler.recoverHeld(id),[{job:j,command:a.command,promotionAuthorized:false}]);
});
test('no public operation returns uncommitted command state from a caller transaction',t=>{
  const f=fixture(t),j=f.scheduler.claim(id);f.ledger.db.exec('BEGIN IMMEDIATE');
  try{for(const action of [()=>f.scheduler.claimAndPrepare(id),()=>f.scheduler.prepare(j),()=>f.scheduler.claim(id),()=>f.scheduler.recoverHeld(id),()=>f.scheduler.reconcile({}, {})])assert.throws(action,/Outermost transaction/);}finally{f.ledger.db.exec('ROLLBACK');}
  assert(f.scheduler.prepare(j).dispatch);
});
test('another valid signature for the same reservation cannot substitute the journaled command',t=>{
  const f=fixture(t),{command}=f.scheduler.claimAndPrepare(id),p={...command.payload,job:{...command.payload.job,leaseUntil:command.payload.job.leaseUntil+1}};
  const alternate={payload:p,signature:sign(null,providerCommandMessage(p),coordinator.privateKey).toString('base64url')};
  const receipt={schema:1,kind:'frwf2.synthetic-provider-receipt',key:p.key,commandSha256:hash(JSON.stringify(alternate)),outcome:'not-submitted',actualMicros:0,artifactSha256:null};
  const signed={payload:receipt,signature:sign(null,providerReceiptMessage(receipt),provider.privateKey).toString('base64url')};
  assert.throws(()=>f.scheduler.reconcile(alternate,signed),/differs from durable command/);assert.equal(f.budget.status().inFlight,1);assert.equal(f.ledger.status(id).counts.running,1);
  f.ledger.db.prepare('UPDATE provider_budget_command SET body=? WHERE key=?').run(JSON.stringify(alternate),p.key);
  assert.throws(()=>f.scheduler.recoverHeld(id),/does not bind held claim/);
  f.ledger.db.prepare('UPDATE provider_budget_command SET body=? WHERE key=?').run(JSON.stringify(command),p.key);
  assert(f.scheduler.reconcile(command,f.execution.exclude(command).receipt).schedulerRecorded);
});
test('abrupt process exit before commit rolls back; exit after commit leaves the exact recoverable command',t=>{
  const f=fixture(t),input=join(f.dir,'fixture-keys.json');
  writeFileSync(input,JSON.stringify({id,privateKey:coordinator.privateKey.export({type:'pkcs8',format:'pem'}),publicKey:provider.publicKey.export({type:'spki',format:'pem'})}),{mode:0o600});
  const source=`import {readFileSync} from 'node:fs';import {ProxyDispatch} from ${JSON.stringify(new URL('../tools/refinement-proxy-dispatch.mjs',import.meta.url).href)};import {createProviderBudget} from ${JSON.stringify(new URL('../tools/refinement-provider-budget.mjs',import.meta.url).href)};import {createScheduledProviderDispatch} from ${JSON.stringify(new URL('../tools/refinement-provider-scheduler.mjs',import.meta.url).href)};const [file,input,mode]=process.argv.slice(1),k=JSON.parse(readFileSync(input)),ledger=new ProxyDispatch(file,1,{mode:'provider'}),budget=createProviderBudget(ledger.db,{ceilingMicros:0,maxInFlight:1,providers:['local-provider']});let calls=0;const scheduler=createScheduledProviderDispatch({ledger,budget,provider:'local-provider',commandPrivateKey:k.privateKey,receiptPublicKey:k.publicKey,now:()=>{if(++calls===4&&mode==='before')process.exit(71);return 1000;}});const result=scheduler.claimAndPrepare(k.id);if(!result.dispatch)process.exit(2);process.exit(72);`;
  const run=mode=>spawnSync(process.execPath,['--input-type=module','-e',source,f.file,input,mode],{encoding:'utf8',timeout:10000});
  const before=run('before');assert.equal(before.status,71,before.stderr);empty(f);assert.deepEqual(f.scheduler.recoverHeld(id),[]);
  const after=run('after');assert.equal(after.status,72,after.stderr);f.reopen();const [recovered]=f.scheduler.recoverHeld(id);assert(recovered.command);assert.equal(recovered.job.attempt,1);assert.deepEqual(recovered.command,f.budget.commandForToken(recovered.job.token));
  const admitted=f.execution.admit(recovered.command);assert(admitted.execute);assert.equal(f.execution.admit(recovered.command).execute,false);assert(f.scheduler.reconcile(recovered.command,f.execution.finish(recovered.command,admitted.permit,{outcome:'failed',actualMicros:0}).receipt).schedulerRecorded);
});
test('all 173 atomically published shards reconcile to 2760 controlled split records',t=>{
  const f=fixture(t);for(let n=0;n<173;n++){const a=f.scheduler.claimAndPrepare(id);assert(a.dispatch);const {command}=a,j=command.payload.job;assert.equal(j.start,n*8);const admission=f.execution.admit(command);assert(admission.execute);const artifact=f.artifact(j);const terminal=f.execution.finish(command,admission.permit,{outcome:'passed',actualMicros:0,artifactSha256:artifact.digest});assert(f.scheduler.reconcile(command,terminal.receipt,{artifact:artifact.path}).schedulerRecorded);}
  assert.equal(f.scheduler.claimAndPrepare(id).reason,'idle');assert.deepEqual(f.scheduler.recoverHeld(id),[]);assert.equal(f.ledger.db.prepare('SELECT count(*) n FROM provider_budget_command').get().n,173);
  const dataset=f.ledger.assemble(id);assert.equal(dataset.rows.length,2760);assert.equal(new Set(dataset.rows.map(r=>r.sampleId)).size,2760);assert.equal(dataset.rows.filter(r=>r.split==='development').length,1380);assert.equal(dataset.rows.filter(r=>r.split==='holdout').length,1380);assert.equal(dataset.provenance.promotionAuthorized,false);assert.equal(f.budget.status().spentMicros,0);
});
