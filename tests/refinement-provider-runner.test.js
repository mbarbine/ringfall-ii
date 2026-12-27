// tests/refinement-provider-runner.test.js — Actual subprocess, Git, signatures and SQLite; controlled exporter fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createProviderBudget } from '../tools/refinement-provider-budget.mjs';
import { createSyntheticProviderDispatch } from '../tools/refinement-provider-dispatch.mjs';
import { createSyntheticExecutionLedger } from '../tools/refinement-provider-execution.mjs';
const coordinator=generateKeyPairSync('ed25519'),provider=generateKeyPairSync('ed25519');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const fixtureExport=`import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
export function createProxyPlan({revision,slot}){const plan={revision,slot,pairs:Array.from({length:1380},(_,index)=>({index}))};return {...plan,planSha256:createHash('sha256').update(JSON.stringify(plan)).digest('hex')};}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const {values:v}=parseArgs({options:{action:{type:'string'},plan:{type:'string'},start:{type:'string'},count:{type:'string'},output:{type:'string'}}});if(v.action!=='run')throw Error('Unexpected action');const p=JSON.parse(readFileSync(v.plan)),start=Number(v.start),count=Number(v.count);
const result={status:'passed',planSha256:p.planSha256,revision:p.revision,start,count,rows:Array.from({length:count*2},()=>({fixture:true}))};
if(process.env.FRWF_TEST_SECRET)throw Error('Ambient credentials leaked');
/* FIXTURE */
writeFileSync(v.output,JSON.stringify(result),{flag:'wx',mode:0o600});console.log('controlled exporter');}
`;
const fixtureVerify=`export function verifiedShard(p,j,b){const r=JSON.parse(b);if(r.status!=='passed'||r.planSha256!==p.planSha256||r.revision!==p.revision||r.start!==j.start||r.count!==j.count||r.rows.length!==2*j.count)throw Error('Wrong fixture artifact');return r;}`;
async function setup(t,{behavior='',now=1000}={}){
  const dir=mkdtempSync(join(tmpdir(),'frwf-provider-runner-')),root=join(dir,'repo'),output=join(dir,'output');mkdirSync(root);mkdirSync(output,{mode:0o700});mkdirSync(join(root,'tools'));
  const db=new DatabaseSync(':memory:'),billingDb=new DatabaseSync(':memory:');t.after(()=>{db.close();billingDb.close();rmSync(dir,{recursive:true,force:true});});
  for(const name of ['refinement-provider-runner.mjs','refinement-provider-dispatch.mjs'])copyFileSync(new URL('../tools/'+name,import.meta.url),join(root,'tools',name));
  writeFileSync(join(root,'tools/refinement-proxy-export.mjs'),fixtureExport.replace('/* FIXTURE */',behavior));writeFileSync(join(root,'tools/refinement-proxy-dispatch.mjs'),fixtureVerify);
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();git('init');git('add','.');git('-c','user.name=FRWF Fixture','-c','user.email=fixture@example.invalid','commit','-m','Controlled test checkout');const revision=git('rev-parse','HEAD');
  const {runSyntheticProviderShard}=await import(pathToFileURL(join(root,'tools/refinement-provider-runner.mjs')).href),{createProxyPlan}=await import(pathToFileURL(join(root,'tools/refinement-proxy-export.mjs')).href);
  const plan=createProxyPlan({revision,slot:0});let at=now;
  const ledger=createSyntheticExecutionLedger(db,{provider:'test-provider',commandPublicKey:coordinator.publicKey,receiptPrivateKey:provider.privateKey,now:()=>at});
  const budget=createProviderBudget(billingDb,{ceilingMicros:0,maxInFlight:2,providers:['test-provider']});
  const dispatch=createSyntheticProviderDispatch({budget,provider:'test-provider',commandPrivateKey:coordinator.privateKey,receiptPublicKey:provider.publicKey,isCurrentClaim:()=>true,verifyArtifact:()=>true,now:()=>at});
  const command=dispatch.prepare({revision,maxCostMicros:0,job:{plan:plan.planSha256,start:0,count:8,attempt:1,token:randomUUID(),leaseUntil:2000}}).command;
  const options={ledger,command,commandPublicKey:coordinator.publicKey,provider:'test-provider',plan,outputDir:output,now:()=>at};
  const run=changes=>runSyntheticProviderShard({...options,...changes});return {run,options,command,plan,root,output,ledger,dispatch,budget,time:x=>{at=x;},attempt:join(output,command.payload.key)};
}
test('runs one fixed local exporter, verifies artifact, journals permit and settles a signed receipt',async t=>{
  const f=await setup(t);const old=process.env.FRWF_TEST_SECRET;process.env.FRWF_TEST_SECRET='fixture';t.after(()=>{if(old===undefined)delete process.env.FRWF_TEST_SECRET;else process.env.FRWF_TEST_SECRET=old;});
  const result=f.run();assert.equal(result.status,'passed');assert.equal(result.receipt.payload.artifactSha256,hash(readFileSync(result.artifact)));assert.equal(result.promotionAuthorized,false);assert.equal(result.permit,undefined);
  for(const name of ['admission.json','plan.json','shard.json','stdout.log','stderr.log','result.json','receipt.json'])assert.equal(statSync(join(f.attempt,name)).mode&0o077,0);
  const journal=JSON.parse(readFileSync(join(f.attempt,'admission.json')));assert.equal(journal.command.payload.key,f.command.payload.key);assert(journal.permit);
  assert(f.dispatch.reconcile(f.command,result.receipt).recorded);f.time(3000);const again=f.run();assert.equal(again.status,'passed');assert.deepEqual(again.receipt,result.receipt);assert.equal(f.ledger.status().inFlight,0);assert.equal(readdirSync(f.output).length,1);
});
test('rejects dirty checkout, altered plan, output inside checkout and loose output permissions before admission',async t=>{
  const f=await setup(t);assert.throws(()=>f.run({plan:{...f.plan,slot:1}}),/Exact signed synthetic plan/);assert.throws(()=>f.run({outputDir:f.root}),/private external/);
  chmodSync(f.output,0o755);assert.throws(()=>f.run(),/private external/);chmodSync(f.output,0o700);
  writeFileSync(join(f.root,'untracked.txt'),'dirty');assert.throws(()=>f.run(),/clean checkout/);assert.equal(f.ledger.status().inFlight,0);assert.equal(readdirSync(f.output).length,0);
});
test('refuses an expired undelivered command before admission',async t=>{const f=await setup(t);f.time(2000);assert.throws(()=>f.run(),/not authorized/);assert.equal(f.ledger.lookup(f.command),null);});
test('nonzero exit never passes even if a plausible artifact could have existed',async t=>{const f=await setup(t,{behavior:'process.exitCode=1;'});const r=f.run();assert.equal(r.status,'failed');assert.equal(r.artifact,null);assert.equal(r.receipt.payload.artifactSha256,null);assert.equal(f.ledger.status().inFlight,0);});
test('wrong shard and source mutation cannot qualify',async t=>{for(const behavior of ['result.start=8;','writeFileSync("untracked.txt","changed");']){const f=await setup(t,{behavior});const r=f.run();assert.equal(r.status,'failed');assert.equal(r.artifact,null);}});
test('a symlink artifact is rejected instead of reading bytes outside the attempt directory',async t=>{const f=await setup(t,{behavior:'const {symlinkSync}=await import("node:fs");symlinkSync(v.plan,v.output);process.exit(0);'});assert.equal(f.run().status,'failed');});
test('timeout retains uncertain admission and diagnostic; repeated delivery cannot launch again',async t=>{const f=await setup(t,{behavior:'await new Promise(r=>setTimeout(r,500));'});assert.throws(()=>f.run({timeoutMs:25}),/outcome unresolved/);assert.equal(f.ledger.status().inFlight,1);assert(existsSync(join(f.attempt,'unresolved.json')));const r=f.run();assert.equal(r.status,'submitted');assert.equal(r.receipt.payload.outcome,'submitted');assert(!existsSync(join(f.attempt,'result.json')));});
test('preexisting attempt directory cannot be overwritten and reservation remains unresolved',async t=>{const f=await setup(t);mkdirSync(f.attempt,{mode:0o700});writeFileSync(join(f.attempt,'sentinel'),'preserve');assert.throws(()=>f.run(),/EEXIST/);assert.equal(readFileSync(join(f.attempt,'sentinel'),'utf8'),'preserve');assert.equal(f.ledger.status().inFlight,1);assert.equal(f.run().status,'submitted');});
