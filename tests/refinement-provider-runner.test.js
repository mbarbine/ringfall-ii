// tests/refinement-provider-runner.test.js — Actual subprocess, Git, signatures and SQLite; controlled exporter fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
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
export {isExactSyntheticCheckout} from './real-refinement-proxy-export.mjs';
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
  // Keep the exact production checkout guard in the committed fixture; only plan and match execution are controlled.
  copyFileSync(new URL('../tools/refinement-proxy-export.mjs',import.meta.url),join(root,'tools','real-refinement-proxy-export.mjs'));
  for(const name of ['refinement-runner.mjs','refinement-ledger.mjs','refinement-schedule.mjs'])copyFileSync(new URL('../tools/'+name,import.meta.url),join(root,'tools',name));
  mkdirSync(join(root,'src'));copyFileSync(new URL('../src/cpu-difficulty-table.js',import.meta.url),join(root,'src','cpu-difficulty-table.js'));
  writeFileSync(join(root,'tools/refinement-proxy-export.mjs'),fixtureExport.replace('/* FIXTURE */',behavior));writeFileSync(join(root,'tools/refinement-proxy-dispatch.mjs'),fixtureVerify);
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();git('init');git('add','.');git('-c','user.name=FRWF Fixture','-c','user.email=fixture@example.invalid','commit','-m','Controlled test checkout');const revision=git('rev-parse','HEAD');
  const {runSyntheticProviderShard,recoverSyntheticProviderShard,verifyCompletedSyntheticProviderShard}=await import(pathToFileURL(join(root,'tools/refinement-provider-runner.mjs')).href),{createProxyPlan}=await import(pathToFileURL(join(root,'tools/refinement-proxy-export.mjs')).href);
  const plan=createProxyPlan({revision,slot:0});let at=now;
  const ledger=createSyntheticExecutionLedger(db,{provider:'test-provider',commandPublicKey:coordinator.publicKey,receiptPrivateKey:provider.privateKey,now:()=>at});
  const budget=createProviderBudget(billingDb,{ceilingMicros:0,maxInFlight:2,providers:['test-provider']});
  const dispatch=createSyntheticProviderDispatch({budget,provider:'test-provider',commandPrivateKey:coordinator.privateKey,receiptPublicKey:provider.publicKey,isCurrentClaim:()=>true,verifyArtifact:()=>true,now:()=>at});
  const command=dispatch.prepare({revision,maxCostMicros:0,job:{plan:plan.planSha256,start:0,count:8,attempt:1,token:randomUUID(),leaseUntil:2000}}).command;
  const options={ledger,command,commandPublicKey:coordinator.publicKey,provider:'test-provider',plan,outputDir:output,now:()=>at};
  const run=changes=>runSyntheticProviderShard({...options,...changes});return {run,recover:changes=>recoverSyntheticProviderShard({...options,...changes}),verify:changes=>verifyCompletedSyntheticProviderShard({...options,receiptPublicKey:provider.publicKey,permitSha256:hash(JSON.parse(readFileSync(join(output,command.payload.key,'admission.json'))).permit),...changes}),options,command,plan,root,output,ledger,dispatch,budget,time:x=>{at=x;},attempt:join(output,command.payload.key)};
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

function interruptBeforeSettlement(f){
  assert.throws(()=>f.run({ledger:{...f.ledger,finish(){throw Error('fixture interrupted before settlement');}}}),/interrupted before settlement/);
  assert.equal(f.ledger.lookup(f.command).reason,'submitted');assert(existsSync(join(f.attempt,'result.json')));assert(!existsSync(join(f.attempt,'receipt.json')));
}
test('recovers a verified completed shard after a pre-settlement crash and expired lease without relaunching',async t=>{
  const f=await setup(t);interruptBeforeSettlement(f);const artifact=join(f.attempt,'shard.json'),bytes=readFileSync(artifact);f.time(3000);
  const recovered=f.recover();assert.equal(recovered.status,'passed');assert.equal(recovered.artifact,artifact);assert.equal(recovered.receipt.payload.artifactSha256,hash(bytes));assert.equal(f.ledger.status().inFlight,0);
  assert(f.dispatch.reconcile(f.command,recovered.receipt).recorded);assert.deepEqual(f.recover(),recovered);assert.equal(f.run().status,'passed');assert.deepEqual(readFileSync(artifact),bytes);assert.equal(readdirSync(f.output).length,1);
});
test('recovers a failed completed subprocess and never promotes it to a pass',async t=>{
  const f=await setup(t,{behavior:'process.exitCode=1;'});interruptBeforeSettlement(f);f.time(3000);
  const result=f.recover();assert.equal(result.status,'failed');assert.equal(result.artifact,null);assert.equal(result.receipt.payload.actualMicros,0);assert.equal(f.ledger.status().inFlight,0);
});
test('recreates an absent receipt after settlement without changing the original terminal receipt',async t=>{
  const f=await setup(t),first=f.run();unlinkSync(join(f.attempt,'receipt.json'));f.time(3000);
  const recovered=f.recover();assert.deepEqual(recovered,first);assert.deepEqual(JSON.parse(readFileSync(join(f.attempt,'receipt.json'))),first.receipt);
});
test('rejects altered log, shard, plan and result journals before settlement',async t=>{
  for(const [name,mutate] of [['stdout.log',s=>s+'tamper'],['shard.json',s=>s+' '],['plan.json',s=>JSON.stringify({...JSON.parse(s),slot:1})],['result.json',s=>JSON.stringify({...JSON.parse(s),verifiedAt:2000})],['admission.json',s=>JSON.stringify({...JSON.parse(s),permit:randomUUID()})]]){
    const f=await setup(t);interruptBeforeSettlement(f);const file=join(f.attempt,name);writeFileSync(file,mutate(readFileSync(file,'utf8')));f.time(3000);
    assert.throws(()=>f.recover());assert.equal(f.ledger.lookup(f.command).reason,'submitted');assert(!existsSync(join(f.attempt,'receipt.json')));
  }
});
test('rejects symlinked or nonprivate journal files and attempt directories',async t=>{
  const f=await setup(t);interruptBeforeSettlement(f);const journal=join(f.attempt,'result.json'),original=join(f.output,'external-result');renameSync(journal,original);symlinkSync(original,journal);
  assert.throws(()=>f.recover());unlinkSync(journal);renameSync(original,journal);chmodSync(journal,0o644);assert.throws(()=>f.recover(),/private recovery journal/);chmodSync(journal,0o600);
  const moved=join(f.output,'moved');renameSync(f.attempt,moved);symlinkSync(moved,f.attempt);assert.throws(()=>f.recover(),/nonsymlink/);assert.equal(f.ledger.status().inFlight,1);
});
test('cannot recover ambiguous timeout or override a conflicting published receipt',async t=>{
  const timed=await setup(t,{behavior:'await new Promise(r=>setTimeout(r,500));'});assert.throws(()=>timed.run({timeoutMs:25}),/outcome unresolved/);assert.throws(()=>timed.recover());assert.equal(timed.ledger.status().inFlight,1);
  const f=await setup(t);interruptBeforeSettlement(f);writeFileSync(join(f.attempt,'receipt.json'),'{}',{mode:0o600});assert.throws(()=>f.recover(),/Conflicting published receipt/);assert.equal(f.ledger.status().inFlight,1);
});
test('verification reaching the original deadline cannot produce a passing shard',async t=>{
  const f=await setup(t),times=[1000,1000,1999,2000],result=f.run({now:()=>times.shift()??2000});assert.equal(result.status,'failed');assert.equal(result.artifact,null);assert.equal(JSON.parse(readFileSync(join(f.attempt,'result.json'))).verifiedAt,2000);
});

test('provider fixture uses the real checkout guard to reject hidden tracked changes before admission',async t=>{
  for(const flag of ['--assume-unchanged','--skip-worktree']){
    const f=await setup(t),path='tools/real-refinement-proxy-export.mjs';
    const git=(...args)=>execFileSync('git',['-C',f.root,...args],{encoding:'utf8'}).trim();
    git('update-index',flag,path);
    const file=join(f.root,path);writeFileSync(file,readFileSync(file,'utf8')+'\n// hidden fixture edit\n');
    assert.equal(git('status','--porcelain=v1'),'');
    assert.throws(()=>f.run(),/Exact clean checkout/);
    assert.equal(f.ledger.lookup(f.command),null);assert.equal(readdirSync(f.output).length,0);
  }
});
test('a child hiding a tracked mutation cannot produce a passing receipt',async t=>{
  const f=await setup(t,{behavior:'const {execFileSync}=await import("node:child_process");execFileSync("git",["update-index","--assume-unchanged","tools/real-refinement-proxy-export.mjs"]);writeFileSync("tools/real-refinement-proxy-export.mjs","// hidden fixture edit");'});
  const result=f.run();assert.equal(result.status,'failed');assert.equal(result.artifact,null);
  assert.equal(result.receipt.payload.outcome,'failed');assert.equal(f.ledger.status().inFlight,0);
});

test('preserves exact subprocess bytes, including non-UTF-8, in success and failure journals',async t=>{
  const out=Buffer.from([0,0xff,0xc3,0x28,0x80,0x0a]),err=Buffer.from([0xfe,0xe2,0x82,0x00,0x0a]);
  for(const exitCode of [0,1]){
    const f=await setup(t,{behavior:`process.stdout.write(Buffer.from(${JSON.stringify([...out])}));process.stderr.write(Buffer.from(${JSON.stringify([...err])}));process.exitCode=${exitCode};`});
    const result=f.run(),stdout=Buffer.concat([out,Buffer.from('controlled exporter\n')]);
    assert.equal(result.status,exitCode===0?'passed':'failed');
    assert.deepEqual(readFileSync(join(f.attempt,'stdout.log')),stdout);
    // Node's SQLite warning may follow the deliberately emitted bytes.
    const stderr=readFileSync(join(f.attempt,'stderr.log'));assert.deepEqual(stderr.subarray(0,err.length),err);
    const journal=JSON.parse(readFileSync(join(f.attempt,'result.json')));
    assert.equal(journal.stdoutSha256,hash(stdout));assert.equal(journal.stderrSha256,hash(stderr));
    f.time(3000);assert.deepEqual(f.recover(),result);
  }
});

test('preserves subprocess bytes in an unresolved timeout journal without settling',async t=>{
  const out=Buffer.from([0xff,0x00,0x80]),err=Buffer.from([0xc3,0x28,0xfe]);
  const f=await setup(t,{behavior:`process.stdout.write(Buffer.from(${JSON.stringify([...out])}));process.stderr.write(Buffer.from(${JSON.stringify([...err])}));await new Promise(r=>setTimeout(r,2000));`});
  assert.throws(()=>f.run({timeoutMs:500}),/outcome unresolved/);
  assert.equal(f.ledger.lookup(f.command).reason,'submitted');
  assert.deepEqual(readFileSync(join(f.attempt,'stdout.log')),out);
  assert.deepEqual(readFileSync(join(f.attempt,'stderr.log')).subarray(0,err.length),err);
  assert(existsSync(join(f.attempt,'unresolved.json')));assert(!existsSync(join(f.attempt,'result.json')));
});


// Exercise real directory replacement between recovery reads, without racing the test clock.
function replaceWithLink(path){const retired=path+'-retired';renameSync(path,retired);symlinkSync(retired,path);return retired;}
function replaceWithCopy(path){const retired=path+'-retired';renameSync(path,retired);cpSync(retired,path,{recursive:true});return retired;}

test('recovery rejects a journal directory relinked during inspection before settlement',async t=>{
  const f=await setup(t);interruptBeforeSettlement(f);f.time(3000);let retired;
  assert.throws(()=>f.recover({now:()=>{retired=replaceWithLink(f.attempt);return 3000;}}),/Private nonsymlink|directory identity changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'submitted');assert(!existsSync(join(retired,'receipt.json')));
});
test('recovery rejects a byte-identical replacement output directory before settlement',async t=>{
  const f=await setup(t);interruptBeforeSettlement(f);f.time(3000);let retired;
  assert.throws(()=>f.recover({now:()=>{retired=replaceWithCopy(f.output);return 3000;}}),/directory identity changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'submitted');assert(!existsSync(join(f.attempt,'receipt.json')));assert(!existsSync(join(retired,f.command.payload.key,'receipt.json')));
});
test('read-only completed evidence verification rejects a replacement journal during inspection',async t=>{
  const f=await setup(t);const result=f.run();assert.equal(f.verify().artifactSha256,result.receipt.payload.artifactSha256);f.time(3000);
  assert.throws(()=>f.verify({now:()=>{replaceWithCopy(f.attempt);return 3000;}}),/directory identity changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'passed');
});
test('recovery never publishes a receipt into a relinked directory after terminal settlement',async t=>{
  const f=await setup(t);interruptBeforeSettlement(f);f.time(3000);let retired;
  const ledger={...f.ledger,finish(...args){const result=f.ledger.finish(...args);retired=replaceWithLink(f.attempt);return result;}};
  assert.throws(()=>f.recover({ledger}),/Private nonsymlink|directory identity changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'passed');assert(!existsSync(join(retired,'receipt.json')));
});
test('initial execution never publishes a receipt into a relinked directory after terminal settlement',async t=>{
  const f=await setup(t);let retired;
  const ledger={...f.ledger,finish(...args){const result=f.ledger.finish(...args);retired=replaceWithLink(f.attempt);return result;}};
  assert.throws(()=>f.run({ledger}),/Private nonsymlink|directory identity changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'passed');assert(!existsSync(join(retired,'receipt.json')));
});

test('initial execution refuses changed shard bytes after artifact verification and before settlement',async t=>{
  const f=await setup(t);let calls=0;
  assert.throws(()=>f.run({now:()=>{if(++calls===4){const file=join(f.attempt,'shard.json');writeFileSync(file,Buffer.concat([readFileSync(file),Buffer.from(' ')]));}return 1000;}}),/journal evidence changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'submitted');assert(!existsSync(join(f.attempt,'receipt.json')));
});
test('recovery refuses result bytes changed after reading the terminal record',async t=>{
  const f=await setup(t);interruptBeforeSettlement(f);f.time(3000);
  assert.throws(()=>f.recover({now:()=>{const file=join(f.attempt,'result.json');writeFileSync(file,Buffer.concat([readFileSync(file),Buffer.from(' ')]));return 3000;}}),/journal evidence changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'submitted');assert(!existsSync(join(f.attempt,'receipt.json')));
});
test('recovery refuses receipt publication if captured log bytes change during settlement',async t=>{
  const f=await setup(t);interruptBeforeSettlement(f);f.time(3000);
  const ledger={...f.ledger,finish(...args){const result=f.ledger.finish(...args);writeFileSync(join(f.attempt,'stdout.log'),'changed');return result;}};
  assert.throws(()=>f.recover({ledger}),/journal evidence changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'passed');assert(!existsSync(join(f.attempt,'receipt.json')));
});
test('initial execution refuses receipt publication if captured log bytes change during settlement',async t=>{
  const f=await setup(t);const ledger={...f.ledger,finish(...args){const result=f.ledger.finish(...args);writeFileSync(join(f.attempt,'stderr.log'),'changed');return result;}};
  assert.throws(()=>f.run({ledger}),/journal evidence changed/);
  assert.equal(f.ledger.lookup(f.command).reason,'passed');assert(!existsSync(join(f.attempt,'receipt.json')));
});

// Pin source identity across operator callbacks, not only across child execution.
test('initial execution checks source identity after the start-clock callback and before launching the exporter',async t=>{
  const f=await setup(t);let calls=0;
  assert.throws(()=>f.run({now:()=>{if(++calls===2)writeFileSync(join(f.root,'untracked.txt'),'changed');return 1000;}}),/Checkout changed before execution/);
  assert.equal(f.ledger.lookup(f.command).reason,'submitted');assert(!existsSync(join(f.attempt,'shard.json')));assert(!existsSync(join(f.attempt,'stdout.log')));
});
test('initial execution holds a verified shard if source changes at the final clock observation',async t=>{
  const f=await setup(t);let calls=0;
  assert.throws(()=>f.run({now:()=>{if(++calls===4)writeFileSync(join(f.root,'untracked.txt'),'changed');return 1000;}}),/Checkout changed before settlement/);
  assert.equal(f.ledger.lookup(f.command).reason,'submitted');assert(!existsSync(join(f.attempt,'receipt.json')));
});
test('initial execution refuses publication when the checkout changes during successful settlement',async t=>{
  const f=await setup(t);const ledger={...f.ledger,finish(...args){const result=f.ledger.finish(...args);writeFileSync(join(f.root,'untracked.txt'),'changed');return result;}};
  assert.throws(()=>f.run({ledger}),/Checkout changed during settlement/);
  assert.equal(f.ledger.lookup(f.command).reason,'passed');assert(!existsSync(join(f.attempt,'receipt.json')));
});
test('recovery refuses publication when the checkout changes during settlement',async t=>{
  const f=await setup(t);interruptBeforeSettlement(f);f.time(3000);
  const ledger={...f.ledger,finish(...args){const result=f.ledger.finish(...args);writeFileSync(join(f.root,'untracked.txt'),'changed');return result;}};
  assert.throws(()=>f.recover({ledger}),/Checkout changed during settlement/);
  assert.equal(f.ledger.lookup(f.command).reason,'passed');assert(!existsSync(join(f.attempt,'receipt.json')));
});
