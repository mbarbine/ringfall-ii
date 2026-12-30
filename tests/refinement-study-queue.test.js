import test from 'node:test';
import assert from 'node:assert/strict';
import {chmodSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {scheduleBudget} from '../tools/refinement-schedule.mjs';
import {learningPlan} from '../tools/refinement-training.mjs';
import {openStudyQueue,studyArguments,studyBudget} from '../tools/refinement-study-queue.mjs';

const source='a'.repeat(40),interval=21600000;
const card=(i=0,profile='pilot',revision=source)=>({slot:i*interval,profile,revision});
const time=100*interval;
function directory(t){
  const dir=mkdtempSync(join(tmpdir(),'frwf-study-queue-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('study dispatcher exposes only manual synthetic enqueue, single step and status',()=>{
  const options=['--registry','/private/study'];
  const parse=(...args)=>studyArguments([...options,...args]);
  assert.equal(parse('--action','enqueue','--slot','2026-12-30T12:00:00Z').slot,
    Date.parse('2026-12-30T12:00:00Z'));
  assert.equal(parse('--action','step').action,'step');
  assert.equal(parse('--action','status','--id','a'.repeat(64)).action,'status');
  for(const action of ['evaluate','holdout','review','approve','promote','watch','daemon','execute'])
    assert.throws(()=>parse('--action',action));
  for(const flag of ['motion','permit','cost','provider','parallel','retries','interval','command','pin','id','slot'])
    assert.throws(()=>parse('--action','step','--'+flag,'1'));
  assert.throws(()=>parse('--action','enqueue','--slot','2026-12-30T12:00:00Z','--profile','larger'));
  assert.throws(()=>parse('--action','status'));
  assert.equal(studyBudget.leaseMs,scheduleBudget.leaseMs);
  assert.ok(studyBudget.timeoutMs<studyBudget.leaseMs);
  assert.equal(studyBudget.native,1);
  assert.equal(studyBudget.externalCostMicros,0);
});

test('canonical registration, global capacity and revision-filtered selection survive two clients',t=>{
  let now=time;
  const dir=directory(t);
  const a=openStudyQueue(dir,{now:()=>now}),b=openStudyQueue(dir,{now:()=>now});
  try{
    const pilot=a.enqueue(card()),other=b.enqueue(card(1,'study','d'.repeat(40)));
    assert.deepEqual(b.enqueue(card()),pilot);
    assert.equal(pilot.id,learningPlan(card()).sha256);
    assert.equal(pilot.boutsPerAttempt,84);
    assert.equal(other.boutsPerAttempt,510);
    assert.equal(pilot.holdoutRun,false);
    for(const key of ['source','motion','permit','holdout','credentials','cost','command'])
      assert.throws(()=>a.enqueue({...card(),[key]:'extra'}),/synthetic/);
    assert.throws(()=>a.enqueue(card(0,'study')),/assigned/);
    const lease=b.claim('d'.repeat(40));
    assert.equal(lease.id,other.id);
    assert.equal(a.claim(source),null);
    assert.equal(a.settle({...lease,token:'wrong'},'failed'),false);
    assert.equal(a.settle({...lease,revision:source},'failed'),false);
    assert.throws(()=>a.settle(lease,'passed'));
    assert.throws(()=>a.settle(lease,'pinned','e'.repeat(64)));
    assert.equal(a.status(other.id).status,'running');
    now+=10;
    const failed=b.settle(lease,'failed');
    assert.equal(failed.status,'pending');
    assert.ok(failed.nextAt>=now+60000&&failed.nextAt<now+75000);
    assert.equal(b.settle(lease,'failed'),false);
    assert.equal(b.claim('d'.repeat(40)),null);
    const next=a.claim(source);
    assert.equal(next.id,pilot.id);
    assert.equal(b.enqueue(card()).status,'running');
    assert.equal(b.status(pilot.id).promotionAuthorized,false);
    assert.ok(!JSON.stringify(a.status(pilot.id)).includes(next.token));
  }finally{a.close();b.close();}
});

test('expiry and failed attempts back off, reject stale settlement and dead-letter once',t=>{
  let now=time;
  const dir=directory(t),open=()=>openStudyQueue(dir,{now:()=>now});
  let q=open();
  try{
    const {id}=q.enqueue(card()),one=q.claim(source);
    now=one.until;
    assert.equal(q.settle(one,'failed'),false);
    const first=q.status(id);
    assert.equal(first.history[0].outcome,'expired');
    assert.equal(q.claim(source),null);
    now=first.nextAt;
    const two=q.claim(source);
    assert.notEqual(two.token,one.token);
    assert.equal(q.settle(one,'failed'),false);
    const retry=q.settle(two,'timeout');
    assert.equal(retry.attempts,2);
    assert.ok(retry.nextAt-now>=120000);
    q.close();q=open();
    now=retry.nextAt-1;
    assert.equal(q.claim(source),null);
    now++;
    const three=q.claim(source),end=q.settle(three,'invalid-result');
    assert.equal(end.status,'dead-letter');
    assert.equal(end.pin,null);
    assert.deepEqual(end.history.map(a=>a.outcome),['expired','timeout','invalid-result']);
    now+=interval;
    assert.equal(q.claim(source),null);
    assert.deepEqual(q.enqueue(card()),end);
    assert.equal(q.settle(three,'failed'),false);
    q.close();q=open();
    now--;
    assert.throws(()=>q.claim(source),/clock/);
  }finally{q.close();}
});

test('queue limits outstanding jobs, defers future slots and refuses untrusted state',t=>{
  let now=0;
  const dir=directory(t),q=openStudyQueue(dir,{now:()=>now});
  const db=new DatabaseSync(join(dir,'study-queue.sqlite'));
  try{
    for(let i=1;i<=studyBudget.maxQueued;i++)q.enqueue(card(i));
    assert.throws(()=>q.enqueue(card(studyBudget.maxQueued+1)),/capacity/);
    assert.equal(q.claim(source),null);
    now=interval;
    const first=q.claim(source);
    assert.equal(first.slot,interval);
    db.prepare("UPDATE study_jobs SET history='[]' WHERE id=?").run(first.id);
    assert.throws(()=>q.status(first.id),/history/);
    db.prepare("UPDATE study_scope SET policy='{}'").run();
    assert.throws(()=>q.claim(source),/budget/);
  }finally{db.close();q.close();}
  assert.throws(()=>openStudyQueue(dir),/budget/);
});

test('private queue refuses a permissive directory, redirected ledger or redirected sidecar',t=>{
  const dir=directory(t);
  chmodSync(dir,0o755);
  assert.throws(()=>openStudyQueue(dir));
  chmodSync(dir,0o700);
  const file=join(dir,'file');
  writeFileSync(file,'private',{mode:0o600});
  symlinkSync(file,join(dir,'study-queue.sqlite-journal'));
  assert.throws(()=>openStudyQueue(dir),/Private/);
  const next=directory(t);
  symlinkSync(file,join(next,'study-queue.sqlite'));
  assert.throws(()=>openStudyQueue(next),/Private/);
});
