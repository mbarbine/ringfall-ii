// tests/refinement-provider-dispatch.test.js — Real signatures and SQLite; controlled claims and artifact verification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createProviderBudget } from '../tools/refinement-provider-budget.mjs';
import { createSyntheticProviderDispatch, verifySyntheticCommand, providerReceiptMessage, providerCommandMessage } from '../tools/refinement-provider-dispatch.mjs';
const coordinator = generateKeyPairSync('ed25519'), provider = generateKeyPairSync('ed25519');
const revision = 'a'.repeat(40), artifact = 'c'.repeat(64);
const job = (start=0,attempt=1) => ({plan:'b'.repeat(64),start,count:Math.min(8,1380-start),attempt,token:randomUUID(),leaseUntil:2000});
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const receipt = (command,outcome='passed',actualMicros=0,changes={},key=provider.privateKey) => {
  const payload={schema:1,kind:'frwf2.synthetic-provider-receipt',key:command.payload.key,commandSha256:hash(command),outcome,actualMicros,artifactSha256:outcome==='passed'?artifact:null,...changes};
  return {payload,signature:sign(null,providerReceiptMessage(payload),key).toString('base64url')};
};
function setup(t, changes={}) {
  const db=new DatabaseSync(':memory:'); t.after(()=>db.close());
  const budget=createProviderBudget(db,{ceilingMicros:100,maxInFlight:2,providers:['test-provider']});
  let time=1000,current=true,valid=true;
  const options={budget,provider:'test-provider',commandPrivateKey:coordinator.privateKey,receiptPublicKey:provider.publicKey,isCurrentClaim:()=>current,verifyArtifact:()=>valid,now:()=>time,...changes};
  const dispatch=createSyntheticProviderDispatch(options);
  const prepare=(j=job(),cost=0)=>dispatch.prepare({job:j,revision,maxCostMicros:cost});
  return {budget,dispatch,options,prepare,time:v=>{time=v;},current:v=>{current=v;},valid:v=>{valid=v;}};
}
test('exact current claim produces a signed bounded command once; duplicate does not dispatch',t=>{
  const f=setup(t), j=job(), a=f.prepare(j);
  assert(a.dispatch);assert.equal(a.promotionAuthorized,false);assert.equal(f.prepare(j).dispatch,false);
  assert.deepEqual(verifySyntheticCommand(a.command,{publicKey:coordinator.publicKey,provider:'test-provider',now:1000}),a.command);
  assert.equal(f.budget.status().inFlight,1);
  assert.throws(()=>f.prepare({...job(8),count:1}),/claim/);
  assert.equal(f.prepare(job(1376)).command.payload.job.count,4);
});
test('rejects stale, unknown, malformed and implicitly paid claims before reservation',t=>{
  const f=setup(t);f.current(false);assert.throws(()=>f.prepare(),/authorized/);f.current(true);
  f.time(2000);assert.throws(()=>f.prepare(),/authorized/);f.time(1000);
  assert.throws(()=>f.prepare(job(),1),/authorized/);assert.throws(()=>f.prepare({...job(),rawPlayer:'secret'}),/fields/);
  assert.equal(f.budget.status().inFlight,0);
});
test('claim changes after reservation fail closed and cannot issue a duplicate command',t=>{
  let checks=0;const f=setup(t,{isCurrentClaim:()=>++checks===1});const j=job();
  assert.throws(()=>f.prepare(j),/no longer current/);assert.equal(f.budget.status().inFlight,1);
  assert.throws(()=>f.prepare(j),/authorized/);
  const retry=createSyntheticProviderDispatch({...f.options,isCurrentClaim:()=>true});
  assert.equal(retry.prepare({job:j,revision,maxCostMicros:0}).dispatch,false);
});
test('provider verification rejects mutated command, wrong provider, wrong key and expired lease',t=>{
  const f=setup(t), {command}=f.prepare();const opts={publicKey:coordinator.publicKey,provider:'test-provider',now:1000};
  assert.throws(()=>verifySyntheticCommand({...command,payload:{...command.payload,revision:'d'.repeat(40)}},opts),/signature/);
  assert.throws(()=>verifySyntheticCommand(command,{...opts,provider:'other'}),/authorized/);
  assert.throws(()=>verifySyntheticCommand(command,{...opts,publicKey:provider.publicKey}),/signature/);
  assert.throws(()=>verifySyntheticCommand(command,{...opts,now:2000}),/authorized/);
});
test('authenticates exact provider receipt and rejects substitution, tampering and self-signed billing',t=>{
  const f=setup(t), a=f.prepare().command,b=f.prepare(job(8)).command;
  assert.throws(()=>f.dispatch.reconcile(a,receipt(b)),/bind/);
  assert.throws(()=>f.dispatch.reconcile(a,receipt(a,'passed',0,{},coordinator.privateKey)),/signature/);
  const r=receipt(a);r.payload.actualMicros=1;assert.throws(()=>f.dispatch.reconcile(a,r),/signature/);
  assert.equal(f.budget.status().inFlight,2);
});
test('late terminal receipt settles billing after expiry without authorizing promotion',t=>{
  const f=setup(t,{allowPaid:true}), {command}=f.prepare(job(),50);
  assert.throws(()=>verifySyntheticCommand(command,{publicKey:coordinator.publicKey,provider:'test-provider',now:1000}),/authorized/);
  assert(verifySyntheticCommand(command,{publicKey:coordinator.publicKey,provider:'test-provider',now:1000,allowPaid:true}));
  const submitted=receipt(command,'submitted',null);assert(f.dispatch.reconcile(command,submitted).recorded);
  assert(!f.dispatch.reconcile(command,submitted).recorded);f.time(3000);
  const passed=receipt(command,'passed',20), result=f.dispatch.reconcile(command,passed);
  assert.deepEqual(result,{recorded:true,outcome:'passed',artifactVerified:true,promotionAuthorized:false});
  assert(!f.dispatch.reconcile(command,passed).recorded);assert.equal(f.budget.status().spentMicros,20);
});
test('failed artifact still records authenticated cost and halts on overrun; cannot retry passed provider job',t=>{
  const f=setup(t,{allowPaid:true,verifyArtifact:()=>{throw Error('invalid artifact');}}), j=job();
  const {command}=f.prepare(j,10), result=f.dispatch.reconcile(command,receipt(command,'passed',11));
  assert.equal(result.artifactVerified,false);assert.equal(f.budget.status().spentMicros,11);assert(f.budget.status().halted);
  assert.equal(f.prepare(job(8)).reason,'budget');assert.equal(f.prepare(job(0,2)).dispatch,false);
});
test('verified no-submission and failure permit sequential retry, never uncertain or conflicting receipts',t=>{
  const f=setup(t),a=f.prepare().command;assert.equal(f.prepare(job(0,2)).dispatch,false);
  assert(f.dispatch.reconcile(a,receipt(a,'not-submitted',0)).recorded);
  const b=f.prepare(job(0,2)).command;assert(f.dispatch.reconcile(b,receipt(b,'failed',0)).recorded);
  assert.throws(()=>f.dispatch.reconcile(b,receipt(b,'passed',0)),/Conflicting/);assert(f.prepare(job(0,3)).dispatch);
});
test('separate keys required, and command signatures cannot authorize billing',t=>{
  const f=setup(t);assert.throws(()=>createSyntheticProviderDispatch({...f.options,receiptPublicKey:coordinator.publicKey}),/Separate/);
  const {command}=f.prepare();const r=receipt(command);r.signature=sign(null,providerCommandMessage(command.payload),coordinator.privateKey).toString('base64url');
  assert.throws(()=>f.dispatch.reconcile(command,r),/signature/);
});

test('authenticated terminal-before-submission delivery remains idempotent after expiry',t=>{
  const f=setup(t,{allowPaid:true}), {command}=f.prepare(job(),50);
  f.time(3000);
  const passed=receipt(command,'passed',20),submitted=receipt(command,'submitted',null);
  assert(f.dispatch.reconcile(command,passed).recorded);
  const before=f.budget.status();
  assert.deepEqual(f.dispatch.reconcile(command,submitted),{recorded:true,outcome:'submitted',artifactVerified:false,promotionAuthorized:false});
  assert(!f.dispatch.reconcile(command,submitted).recorded);
  assert(!f.dispatch.reconcile(command,passed).recorded);
  assert.deepEqual(f.budget.status(),before);
  assert.equal(f.prepare({...job(0,2),leaseUntil:4000}).dispatch,false);
});


test('durable receipt identity is enforced by the direct dispatcher and legacy adapter alike',t=>{
  const f=setup(t,{durableCommands:true}),j=job(),a=f.prepare(j);
  const payload={...a.command.payload,revision:'d'.repeat(40)},alternate={payload,signature:sign(null,providerCommandMessage(payload),coordinator.privateKey).toString('base64url')};
  const legacy=createSyntheticProviderDispatch({...f.options,durableCommands:false});
  assert.throws(()=>f.dispatch.reconcile(alternate,receipt(alternate,'passed',0)),/differs from durable command/);
  assert.throws(()=>legacy.reconcile(alternate,receipt(alternate,'not-submitted',0)),/differs from durable command/);
  assert.equal(f.budget.status().inFlight,1);
  assert(f.dispatch.reconcile(a.command,receipt(a.command,'passed',0)).recorded);
  assert(legacy.reconcile(a.command,receipt(a.command,'submitted',null)).recorded);
  assert.equal(f.budget.status().inFlight,0);
});

test('a corrupt journaled envelope fails closed before direct terminal settlement',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const budget=createProviderBudget(db,{ceilingMicros:0,maxInFlight:1,providers:['test-provider']});
  const d=createSyntheticProviderDispatch({budget,provider:'test-provider',commandPrivateKey:coordinator.privateKey,receiptPublicKey:provider.publicKey,isCurrentClaim:()=>true,verifyArtifact:()=>false,now:()=>1000,durableCommands:true});
  const a=d.prepare({job:job(),revision,maxCostMicros:0}),bad={...a.command,signature:'A'.repeat(86)};
  db.prepare('UPDATE provider_budget_command SET body=? WHERE key=?').run(JSON.stringify(bad),a.command.payload.key);
  assert.throws(()=>d.reconcile(a.command,receipt(a.command,'not-submitted',0)),/signature/);assert.equal(budget.status().inFlight,1);
});

test('durable mode requires a journal reader; legacy receipts without a journal still reconcile',t=>{
  const f=setup(t),a=f.prepare();const {commandForToken,...incomplete}=f.budget;
  assert.throws(()=>createSyntheticProviderDispatch({...f.options,budget:incomplete,durableCommands:true}),/dependencies/);
  const upgraded=createSyntheticProviderDispatch({...f.options,durableCommands:true});assert(upgraded.reconcile(a.command,receipt(a.command,'not-submitted',0)).recorded);
});
