// tests/refinement-provider-private-links.test.js — Real runner filesystem/subprocess checks; controlled authority and ledger fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const hash=v=>createHash('sha256').update(v).digest('hex');

async function setup(t,{linkedArtifact=false,journalMutation=""}={}){
  const dir=mkdtempSync(join(tmpdir(),'frwf-private-links-')),root=join(dir,'repo'),tools=join(root,'tools'),output=join(dir,'output');
  mkdirSync(tools,{recursive:true});mkdirSync(output,{mode:0o700});t.after(()=>rmSync(dir,{recursive:true,force:true}));
  copyFileSync(new URL('../tools/refinement-provider-runner.mjs',import.meta.url),join(tools,'refinement-provider-runner.mjs'));
  // Only the filesystem/subprocess boundary is under test. No claim of signature, checkout or native match validation.
  writeFileSync(join(tools,'refinement-provider-dispatch.mjs'),`export const authenticateSyntheticCommand=c=>c;export const verifySyntheticCommand=c=>c;export const authenticateSyntheticReceipt=(c,receipt)=>({receipt,receiptSha256:'fixture'});`);
  writeFileSync(join(tools,'refinement-proxy-dispatch.mjs'),`export const verifiedShard=(p,j,b)=>JSON.parse(b);`);
  writeFileSync(join(tools,'refinement-proxy-export.mjs'),`import {writeFileSync,linkSync,appendFileSync,chmodSync,renameSync,cpSync,mkdirSync,symlinkSync} from 'node:fs';import {dirname,join} from 'node:path';import {pathToFileURL} from 'node:url';export const createProxyPlan=p=>p;export const isExactSyntheticCheckout=()=>true;if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const file=process.argv[process.argv.indexOf('--output')+1];writeFileSync(file,JSON.stringify({status:'passed'}),{mode:0o600,flag:'wx'});${linkedArtifact?"linkSync(file,join(dirname(dirname(file)),'alias.json'));":''}${journalMutation}}`);
  const {runSyntheticProviderShard,recoverSyntheticProviderShard,verifyCompletedSyntheticProviderShard}=await import(pathToFileURL(join(tools,'refinement-provider-runner.mjs')).href);
  const plan={revision:'a'.repeat(40),planSha256:'b'.repeat(64),pairs:Array.from({length:1380},(_,i)=>i)};
  const command={payload:{key:'fixture',revision:plan.revision,maxCostMicros:0,job:{plan:plan.planSha256,start:0,count:8,leaseUntil:2000}}};
  const permit='fixture-permit';let current=null,finishes=0;
  const receipt=(outcome,artifactSha256=null)=>({payload:{key:command.payload.key,commandSha256:hash(JSON.stringify(command)),outcome,actualMicros:outcome==='submitted'?null:0,artifactSha256}});
  const ledger={lookup:()=>current,admit(){const r=receipt('submitted');current={reason:'submitted',receipt:r};return {execute:true,permit,receipt:r};},finish(c,p,r){assert.equal(p,permit);finishes++;current={reason:r.outcome,receipt:receipt(r.outcome,r.artifactSha256)};return current;}};
  const options={ledger,command,provider:'fixture',plan,outputDir:output,now:()=>1000};
  const attempt=join(output,command.payload.key);
  return {run:()=>runSyntheticProviderShard(options),recover:()=>recoverSyntheticProviderShard(options),verify:()=>verifyCompletedSyntheticProviderShard({...options,permitSha256:hash(permit)}),finishes:()=>finishes,hasLog:()=>existsSync(join(attempt,'stdout.log')),alias(name){const path=join(attempt,name);linkSync(path,join(output,'alias-'+name));assert.equal(statSync(path).nlink,2);}};
}
test('single-link private journal executes, recovers and assembles fixture evidence',async t=>{const f=await setup(t);const result=f.run();assert.equal(result.status,'passed');assert.equal(f.recover().status,'passed');assert.equal(f.verify().artifactSha256,result.receipt.payload.artifactSha256);});
test('hard-linked shard is not accepted as a successful private artifact',async t=>{const f=await setup(t,{linkedArtifact:true});const result=f.run();assert.equal(result.status,'failed');assert.equal(result.artifact,null);});
for(const name of ['plan.json','admission.json','result.json','stdout.log','stderr.log','shard.json','receipt.json']){
  test('recovery rejects hard-linked '+name+' before settlement',async t=>{const f=await setup(t);assert.equal(f.run().status,'passed');f.alias(name);const before=f.finishes();assert.throws(()=>f.recover(),/Invalid (private recovery journal|shard artifact)/);assert.equal(f.finishes(),before);});
  test('assembly rejects hard-linked '+name,async t=>{const f=await setup(t);assert.equal(f.run().status,'passed');f.alias(name);assert.throws(()=>f.verify(),/Invalid (private recovery journal|shard artifact)/);});
}

// A child can produce a valid shard while its original durable admission is lost.
for(const [name,journalMutation] of [
  ['plan bytes',"appendFileSync(join(dirname(file),'plan.json'),'!');"],
  ['admission bytes',"appendFileSync(join(dirname(file),'admission.json'),'!');"],
  ['attempt directory privacy',"chmodSync(dirname(file),0o755);"],
  ['output directory privacy',"chmodSync(dirname(dirname(file)),0o755);"],
]){
  test('execution leaves permit unresolved when child changes '+name,async t=>{
    const f=await setup(t,{journalMutation});
    assert.throws(()=>f.run(),/Execution journal changed before settlement|Private nonsymlink journal directory required/);
    assert.equal(f.finishes(),0);
  });
}

// Byte-identical replacements must not inherit the original execution's journal identity.
for(const [name,journalMutation] of [
  ['attempt directory replacement',"const d=dirname(file);renameSync(d,d+'-retired');cpSync(d+'-retired',d,{recursive:true});chmodSync(d,0o700);"],
  ['output directory replacement',"const d=dirname(dirname(file));renameSync(d,d+'-retired');cpSync(d+'-retired',d,{recursive:true});chmodSync(d,0o700);chmodSync(join(d,'fixture'),0o700);"],
  ['original attempt reparented under replacement output',"const d=dirname(dirname(file));renameSync(d,d+'-retired');mkdirSync(d,{mode:0o700});renameSync(join(d+'-retired','fixture'),join(d,'fixture'));"]
]){
  test('execution rejects '+name+' before writing logs or settling',async t=>{
    const f=await setup(t,{journalMutation});
    assert.throws(()=>f.run(),/Execution journal directory identity changed/);
    assert.equal(f.finishes(),0);
    assert.equal(f.hasLog(),false);
  });
}

// Terminal-only markers cannot be prepublished by the exporter, even on a valid shard.
for(const [name,journalMutation] of [
  ['unresolved marker',"writeFileSync(join(dirname(file),'unresolved.json'),'{}',{mode:0o600,flag:'wx'});"],
  ['receipt marker',"writeFileSync(join(dirname(file),'receipt.json'),'{}',{mode:0o600,flag:'wx'});"],
  ['dangling receipt link',"symlinkSync(join(dirname(file),'missing-receipt'),join(dirname(file),'receipt.json'));"],
]){
  test('execution refuses child-prepublished '+name+' before settlement',async t=>{
    const f=await setup(t,{journalMutation});
    let failure;try{f.run();}catch(error){failure=error;}
    assert.equal(f.finishes(),0,'terminal permit must remain unresolved');
    assert.equal(f.hasLog(),false);
    assert.match(failure?.message??'',/Unexpected execution journal entry/);
  });
}
