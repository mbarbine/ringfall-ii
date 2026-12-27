// tests/refinement-proxy-ledger-isolation.test.js — Verify both dispatch modes and durable private state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ProxyDispatch } from '../tools/refinement-proxy-dispatch.mjs';
import { createProxyPlan } from '../tools/refinement-proxy-export.mjs';
import { providerCommandMessage, providerReceiptMessage } from '../tools/refinement-provider-dispatch.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const modulePath=fileURLToPath(new URL('../tools/refinement-proxy-dispatch.mjs',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const plan=full=>createProxyPlan({revision:'a'.repeat(40),rules:39,tableVersion:'cpu-diff-v1',slot:0,
  rosterIds:full?Array.from({length:23},(_,i)=>`fighter${i}`):['chad','dale'],
  venueIds:full?Array.from({length:5},(_,i)=>`venue${i}`):['dome']});
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'frwf-proxy-ledger-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return {dir,file:join(dir,'jobs.sqlite')};}
const open=(file,mode)=>new ProxyDispatch(file,undefined,{mode});
const close=(file,mode)=>open(file,mode).close();
const refuse=(file,mode)=>assert.throws(()=>close(file,mode),/Private.*ledger|Private.*SQLite/i);
function authority(){const command=generateKeyPairSync('ed25519'),receipt=generateKeyPairSync('ed25519');return {command,receipt,keys:{provider:'local-fixture',commandPublicKey:command.publicKey,receiptPublicKey:receipt.publicKey}};}

for(const mode of ['local','provider']){
  test(`${mode}: public parent is rejected before creating state`,t=>{
    const {dir}=fixture(t),parent=join(dir,'public');mkdirSync(parent,{mode:0o700});chmodSync(parent,0o755);
    const target=join(parent,'ledger.sqlite');refuse(target,mode);assert.equal(existsSync(target),false);
  });
  test(`${mode}: nonprivate state is rejected without chmod or mutation`,t=>{
    const {file}=fixture(t);close(file,mode);chmodSync(file,0o644);const before=readFileSync(file);
    refuse(file,mode);assert.equal(statSync(file).mode&0o777,0o644);assert.deepEqual(readFileSync(file),before);
  });
  test(`${mode}: symlinked database is rejected without modifying target`,t=>{
    const {dir,file}=fixture(t);close(file,mode);const before=readFileSync(file),alias=join(dir,'alias.sqlite');symlinkSync(file,alias);
    refuse(alias,mode);assert.deepEqual(readFileSync(file),before);
  });
  test(`${mode}: hardlinked state is rejected without modifying target`,t=>{
    const {dir,file}=fixture(t);close(file,mode);const before=readFileSync(file),alias=join(dir,'alias.sqlite');linkSync(file,alias);
    refuse(alias,mode);assert.equal(statSync(file).nlink,2);assert.deepEqual(readFileSync(file),before);
  });
  test(`${mode}: database aliases cannot resolve into the checkout`,t=>{
    const {dir}=fixture(t),inTree=mkdtempSync(join(root,'.proxy-fixture-'));t.after(()=>rmSync(inTree,{recursive:true,force:true}));
    const alias=join(dir,'alias');symlinkSync(inTree,alias,'dir');refuse(join(alias,'ledger.sqlite'),mode);assert.equal(existsSync(join(inTree,'ledger.sqlite')),false);
  });
  test(`${mode}: unsafe SQLite sidecars are rejected before opening state`,t=>{
    const {dir,file}=fixture(t);close(file,mode);const target=join(dir,'sentinel');writeFileSync(target,'untouched fixture',{mode:0o600});
    for(const suffix of ['-journal','-wal','-shm']){
      const sidecar=file+suffix;symlinkSync(target,sidecar);try{refuse(file,mode);assert.equal(readFileSync(target,'utf8'),'untouched fixture');}finally{rmSync(sidecar,{force:true});}
    }
  });
  test(`${mode}: FIFO state fails promptly without a cooperating process`,t=>{
    const {file}=fixture(t);execFileSync('mkfifo',[file]);
    const child=spawnSync(process.execPath,['--input-type=module','-e',`import {ProxyDispatch} from ${JSON.stringify(modulePath)};new ProxyDispatch(process.argv[1],undefined,{mode:process.argv[2]})`,file,mode],{encoding:'utf8',timeout:1500,killSignal:'SIGKILL'});
    assert.equal(child.error,undefined,child.error?.message);assert.notEqual(child.status,0);assert.match(child.stderr,/Private.*ledger|Private.*SQLite/i);
  });
  test(`${mode}: private external directory aliases reopen the same ledger`,t=>{
    const {dir}=fixture(t),parent=join(dir,'private');mkdirSync(parent,{mode:0o700});const alias=join(dir,'alias');symlinkSync(parent,alias,'dir');
    const a=open(join(alias,'ledger.sqlite'),mode),p=plan(mode==='provider'),id=a.register(p);a.close();
    const b=open(join(parent,'ledger.sqlite'),mode);try{assert.equal(b.status(id).plannedBouts,p.pairs.length*2);assert.equal(statSync(join(parent,'ledger.sqlite')).mode&0o777,0o600);}finally{b.close();}
  });
  test(`${mode}: in-memory controlled ledger remains available`,()=>{
    const ledger=open(':memory:',mode);try{const p=plan(mode==='provider');assert.equal(ledger.status(ledger.register(p)).promotionAuthorized,false);}finally{ledger.close();}
  });
}
test('CLI preserves the supplied path for checkout-alias rejection',t=>{
  const {dir}=fixture(t),inTree=mkdtempSync(join(root,'.proxy-cli-fixture-'));t.after(()=>rmSync(inTree,{recursive:true,force:true}));
  const alias=join(inTree,'external');symlinkSync(dir,alias,'dir');
  const child=spawnSync(process.execPath,[modulePath,'--db',join(alias,'jobs.sqlite'),'--action','status','--id','f'.repeat(64)],{encoding:'utf8',timeout:5000});
  assert.equal(child.error,undefined);assert.notEqual(child.status,0);assert.match(child.stderr,/Private.*ledger|Private.*SQLite/i);assert.equal(existsSync(join(dir,'jobs.sqlite')),false);
});
test('local WAL reopen preserves held lease, capacity and settlement',t=>{
  const {file}=fixture(t),a=open(file,'local');let b;
  try{assert.equal(a.db.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');const id=a.register(plan(false)),job=a.claim(id,1);
    b=open(file,'local');assert.equal(b.claim(id,2),null);assert(b.settle(job,{now:3,receipt:hash('fixture failure')}));assert.equal(a.status(id).counts.running,0);
    for(const suffix of ['-wal','-shm'])assert.equal(statSync(file+suffix).mode&0o077,0);
  }finally{b?.close();a.close();}
});
test('provider WAL reopen retains authority and held claim for authenticated zero-cost settlement',t=>{
  const {file}=fixture(t),a=open(file,'provider'),auth=authority();let b;
  try{
    assert.equal(a.db.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');a.bindProviderAuthority(auth.keys);
    const p=plan(true),id=a.register(p),job=a.claimProvider(id,1);
    const key=hash(JSON.stringify(['frwf2.proxy-provider.v1',job.plan,job.start,job.count,job.attempt,job.token,auth.keys.provider]));
    const payload={schema:1,kind:'frwf2.synthetic-provider-command',provider:auth.keys.provider,revision:p.revision,job,key,maxCostMicros:0};
    const command={payload,signature:sign(null,providerCommandMessage(payload),auth.command.privateKey).toString('base64url')};
    const receiptPayload={schema:1,kind:'frwf2.synthetic-provider-receipt',key,commandSha256:hash(JSON.stringify(command)),outcome:'not-submitted',actualMicros:0,artifactSha256:null};
    const receipt={payload:receiptPayload,signature:sign(null,providerReceiptMessage(receiptPayload),auth.receipt.privateKey).toString('base64url')};
    b=open(file,'provider');assert.deepEqual(b.heldProviderClaims(id),[job]);assert.equal(b.claimProvider(id,job.leaseUntil+1),null);
    assert(b.settleProvider(command,receipt,{...auth.keys,now:job.leaseUntil+2}));assert.equal(a.status(id).counts.running,0);assert.equal(a.status(id).counts.pending,173);
    assert.equal(a.status(id).promotionAuthorized,false);
  }finally{b?.close();a.close();}
});
test('legacy private local schema upgrades without losing its configured capacity',t=>{
  const {file}=fixture(t);writeFileSync(file,'',{mode:0o600});const db=new DatabaseSync(file);db.exec('CREATE TABLE config(id INTEGER PRIMARY KEY CHECK(id=1),capacity INTEGER NOT NULL); INSERT INTO config VALUES(1,2)');db.close();
  const l=open(file,'local');try{assert.equal(l.capacity,2);assert.equal(l.mode,'local');}finally{l.close();}
});
