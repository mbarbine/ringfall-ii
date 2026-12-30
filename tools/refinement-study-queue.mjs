// Manually advanced queue for the synthetic learning CLI. No timers launch
// jobs. No player data, motion sources, holdout execution or provider route.
// node tools/refinement-study-queue.mjs --registry "$REG" --action enqueue --slot 2026-12-30T18:00:00Z --profile pilot
// node tools/refinement-study-queue.mjs --registry "$REG" --action step
// node tools/refinement-study-queue.mjs --registry "$REG" --action status --id "$ID"
// A pinned result can enter the separate manual evaluation described in
// docs/renaissance/LEARNING.md. Keep the SQLite file and model registry together.
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {Worker} from 'node:worker_threads';
import {privateLedgerPath} from './refinement-ledger.mjs';
import {scheduleBudget} from './refinement-schedule.mjs';
import {nativeEvaluationEnv} from './refinement-runner.mjs';
import {learningArguments} from './refinement-learning.mjs';
import {learningRegistry,withLearningCheckout} from './refinement-registry.mjs';
import {digest,learningPlan} from './refinement-training.mjs';

export const studyBudget=Object.freeze({schema:1,native:scheduleBudget.native,attempts:scheduleBudget.attempts,
  leaseMs:scheduleBudget.leaseMs,timeoutMs:25*60*1000,maxBouts:510,maxQueued:16,externalCostMicros:0});
const policy=JSON.stringify(studyBudget);
const hash=v=>digest(JSON.stringify(v));
const time=t=>Number.isSafeInteger(t)&&t>=0&&t<=Number.MAX_SAFE_INTEGER-2*studyBudget.leaseMs;
const revision=v=>typeof v==='string'&&/^[0-9a-f]{40}$/.test(v);
const hex=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const failures=['failed','timeout','invalid-result'];
// Same exponential delay and deterministic per-job offset as the native
// scheduler. Its automatic job graph is deliberately fixed to baselines.
const delay=(id,n)=>60000*2**(n-1)+[...id].reduce((s,c)=>s+c.charCodeAt(0),0)%15000;
const bouts=p=>2*p.teachers.length+6*p.league.length+12*p.audit.length;
const nextAt=(job,history)=>{
  const last=history.at(-1);
  return last?last.ended+delay(job.id,history.length):Math.max(job.submitted,job.slot);
};
const status=history=>{
  const last=history.at(-1);
  if(!last)return 'pending';
  if(last.ended===null)return 'running';
  if(last.outcome==='pinned')return 'pinned';
  return history.length>=studyBudget.attempts?'dead-letter':'pending';
};

function decode(job,now){
  if(!job)throw Error('Unknown study');
  const plan=learningPlan(job),history=JSON.parse(job.history);
  if(job.id!==plan.sha256||job.seed!==plan.seed||!time(job.submitted)||job.submitted>now||
     bouts(plan)>studyBudget.maxBouts||!Array.isArray(history)||history.length>studyBudget.attempts)
    throw Error('Invalid study identity or workload');
  const prior=[];
  for(const h of history){
    if(status(prior)!=='pending'||!h||!time(h.started)||h.started>now||h.started<nextAt(job,prior)||
        h.until!==h.started+studyBudget.leaseMs||typeof h.token!=='string'||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(h.token)||
        prior.some(p=>p.token===h.token))throw Error('Invalid study lease history');
    if(h.ended===null){
      if(h.outcome!==null||h.pin!==null)throw Error('Invalid open study lease');
    }else if(!time(h.ended)||h.ended<h.started||h.ended>now||
      (h.ended>=h.until)!==(h.outcome==='expired')||
      ![...failures,'expired','pinned'].includes(h.outcome)||
      (h.outcome==='pinned'?!hex(h.pin):h.pin!==null))throw Error('Invalid study settlement');
    prior.push(h);
  }
  if(status(history)!==job.status||hash([job.id,history])!==job.historySha256)
    throw Error('Changed study history');
  return {...job,history,bouts:bouts(plan)};
}

function summary(job){
  return {id:job.id,revision:job.revision,slot:job.slot,profile:job.profile,status:job.status,
    boutsPerAttempt:job.bouts,attempts:job.history.length,historySha256:job.historySha256,
    history:job.history.map(({started,until,ended,outcome,pin})=>({started,until,ended,outcome,pin})),
    nextAt:job.status==='pending'?nextAt(job,job.history):null,pin:job.history.at(-1)?.pin??null,
    budget:studyBudget,holdoutRun:false,promotionAuthorized:false};
}

function checkFit(job,m){
  if(m?.plan?.sha256!==job.id||m.revision!==job.revision||m.dataset?.kind!=='synthetic-teachers'||
     m.dataset.motion!==null||!m.persistentWeights||m.promotionAuthorized!==false||
     m.dataset.native.bouts!==m.plan.teachers.length*2||
     m.rounds.flatMap(r=>r.candidates).reduce((n,r)=>n+r.bouts,0)!==m.plan.league.length*6||
     m.audit.edges.reduce((n,r)=>n+r.bouts,0)!==m.plan.audit.length*12)
    throw Error('Study result does not match synthetic lease');
}

export function openStudyQueue(directory,{now=Date.now}={}){
  const registry=learningRegistry(directory);
  const db=new DatabaseSync(privateLedgerPath(join(directory,'study-queue.sqlite')));
  function tx(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const value=fn();db.exec('COMMIT');return value;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  try{
    db.exec(`PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS study_jobs(
        id TEXT PRIMARY KEY,revision TEXT NOT NULL,slot INTEGER NOT NULL,profile TEXT NOT NULL,
        seed INTEGER UNIQUE NOT NULL,submitted INTEGER NOT NULL,status TEXT NOT NULL
        CHECK(status IN ('pending','running','dead-letter','pinned')),
        history TEXT NOT NULL CHECK(length(history)<4096),historySha256 TEXT NOT NULL
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS study_single_native ON study_jobs(status) WHERE status='running';
      CREATE TABLE IF NOT EXISTS study_scope(
        id INTEGER PRIMARY KEY CHECK(id=1),policy TEXT NOT NULL,watermark INTEGER NOT NULL
      ) STRICT;`);
    tx(()=>{
      const saved=db.prepare('SELECT policy FROM study_scope WHERE id=1').get();
      if(!saved&&!db.prepare('SELECT 1 FROM study_jobs LIMIT 1').get())
        db.prepare('INSERT INTO study_scope VALUES (1,?,0)').run(policy);
      else if(saved?.policy!==policy)throw Error('Missing or incompatible study budget');
    });
  }catch(error){db.close();throw error;}
  const read=(id,t)=>decode(db.prepare('SELECT * FROM study_jobs WHERE id=?').get(id),t);
  function save(job,t){
    const state=status(job.history),checksum=hash([job.id,job.history]);
    db.prepare('UPDATE study_jobs SET status=?,history=?,historySha256=? WHERE id=?')
      .run(state,JSON.stringify(job.history),checksum,job.id);
    return read(job.id,t);
  }
  function observe(fn){
    return tx(()=>{
      const t=now(),scope=db.prepare('SELECT * FROM study_scope WHERE id=1').get();
      if(scope?.policy!==policy||!time(scope.watermark)||!time(t)||t<scope.watermark)
        throw Error('Study budget or clock invalid');
      db.prepare('UPDATE study_scope SET watermark=? WHERE id=1').run(t);
      const active=db.prepare("SELECT * FROM study_jobs WHERE status='running'").get();
      if(active){
        const job=decode(active,t),attempt=job.history.at(-1);
        if(t>=attempt.until){
          Object.assign(attempt,{ended:t,outcome:'expired'});
          save(job,t);
        }
      }
      return fn(t);
    });
  }
  return Object.freeze({
    close:()=>db.close(),
    enqueue(options){
      if(!options||Object.keys(options).some(k=>!['revision','slot','profile'].includes(k)))
        throw Error('Only a synthetic study plan can be queued');
      const {revision,slot,profile}=options;
      const plan=learningPlan({revision,slot,profile});
      if(bouts(plan)>studyBudget.maxBouts)throw Error('Unbudgeted study');
      return observe(t=>{
        const old=db.prepare('SELECT * FROM study_jobs WHERE seed=?').get(plan.seed);
        if(old){
          if(old.id!==plan.sha256)throw Error('Seed block already assigned');
          return summary(decode(old,t));
        }
        const pending=db.prepare("SELECT count(*) AS n FROM study_jobs WHERE status IN ('running','pending')").get().n;
        if(pending>=studyBudget.maxQueued)throw Error('Study queue capacity reached');
        const id=plan.sha256;
        db.prepare("INSERT INTO study_jobs VALUES(?,?,?,?,?,?,'pending','[]',?)")
          .run(id,plan.revision,plan.slot,plan.profile,plan.seed,t,hash([id,[]]));
        return summary(read(id,t));
      });
    },
    status:id=>observe(t=>summary(read(id,t))),
    claim(source){
      if(!revision(source))throw Error('Expected study revision');
      return observe(t=>{
        if(db.prepare("SELECT 1 FROM study_jobs WHERE status='running'").get())return null;
        const pending=db.prepare("SELECT * FROM study_jobs WHERE status='pending' AND revision=? ORDER BY submitted,slot,id LIMIT ?")
          .all(source,studyBudget.maxQueued).map(row=>decode(row,t));
        const job=pending.find(row=>nextAt(row,row.history)<=t);
        if(!job)return null;
        const token=randomUUID(),until=t+studyBudget.leaseMs;
        job.history.push({token,started:t,until,ended:null,outcome:null,pin:null});
        save(job,t);
        return {id:job.id,revision:job.revision,slot:job.slot,profile:job.profile,token,until};
      });
    },
    settle(lease,outcome,candidate=null){
      return observe(t=>{
        const job=read(lease.id,t),attempt=job.history.at(-1);
        if(job.status!=='running'||attempt.token!==lease.token||attempt.until!==lease.until||
          job.revision!==lease.revision||job.slot!==lease.slot||job.profile!==lease.profile)return false;
        let pin=null;
        if(outcome==='pinned'){
          checkFit(job,candidate?.manifest);
          pin=registry.pin(candidate);
          checkFit(job,registry.load(pin,job.revision).manifest);
        }else if(!failures.includes(outcome)||candidate!==null)throw Error('Unsupported study outcome');
        // Registry I/O consumes wall time. An interrupted publication is
        // idempotent, and a late file cannot close an expired lease as passed.
        const ended=now();
        if(!time(ended)||ended<t)throw Error('Study settlement clock regressed');
        db.prepare('UPDATE study_scope SET watermark=? WHERE id=1').run(ended);
        const expired=ended>=attempt.until;
        Object.assign(attempt,{ended,outcome:expired?'expired':outcome,pin:expired?null:pin});
        const current=save(job,ended);
        return expired?false:summary(current);
      });
    }
  });
}

// The worker sees a synthetic plan only. The host owns the lock, time
// budget, database and private registry throughout. No detached processes.
async function fit(lease){
  const {id,revision,slot,profile}=lease;
  const worker=new Worker(new URL('./refinement-study-worker.mjs',import.meta.url),{
    workerData:{id,revision,slot,profile},env:nativeEvaluationEnv(),execArgv:[],
    resourceLimits:{maxOldGenerationSizeMb:512,maxYoungGenerationSizeMb:64}});
  return new Promise(resolve=>{
    let result=null,failed=false,timeout=false;
    const timer=setTimeout(()=>{timeout=true;void worker.terminate();},studyBudget.timeoutMs);
    worker.on('message',data=>{if(result)failed=true;result=data;});
    worker.on('error',()=>{failed=true;});
    worker.once('exit',code=>{
      clearTimeout(timer);
      if(timeout)return resolve({outcome:'timeout'});
      if(failed||code!==0||!result)return resolve({outcome:'failed'});
      resolve({result});
    });
  });
}

export async function advanceStudy({registry:path,action,id,slot,profile}){
  const queue=openStudyQueue(path);
  try{
    if(action==='status')return queue.status(id);
    return await withLearningCheckout(async(revision,verify)=>{
      if(action==='enqueue')return queue.enqueue({revision,slot,profile});
      if(action!=='step')throw Error('Unknown study operation');
      const lease=queue.claim(revision);
      if(!lease)return {status:'idle',budget:studyBudget,holdoutRun:false,promotionAuthorized:false};
      let outcome='failed',settled;
      try{
        const run=await fit(lease);
        outcome=run.outcome??'invalid-result';
        if(run.result){
          verify();
          settled=queue.settle(lease,'pinned',run.result);
        }
      }catch{
        // Record only bounded failure codes. Do not publish worker errors,
        // arbitrary strings, local paths, keys or runtime environment data.
      }
      if(settled===undefined)settled=queue.settle(lease,outcome);
      if(!settled)throw Error('Study lease is stale');
      return settled;
    });
  }finally{queue.close();}
}

export function studyArguments(args){
  const string={type:'string'};
  const {values:v}=parseArgs({args,strict:true,options:{registry:string,action:string,slot:string,profile:string,id:string}});
  if(!v.registry||!['enqueue','step','status'].includes(v.action))
    throw Error('Use --registry PRIVATE_DIR --action enqueue|step|status');
  if(v.action==='enqueue'){
    if(v.id!==undefined)throw Error('Study identity is derived from its plan');
    return {...v,slot:learningArguments(['--registry',v.registry,'--action','train',
      '--slot',v.slot??'','--profile',v.profile??'pilot']).slot};
  }
  if(v.slot!==undefined||v.profile!==undefined||(v.action==='status'?!hex(v.id):v.id!==undefined))
    throw Error('Only status requires --id SHA256');
  return v;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await advanceStudy(studyArguments(process.argv.slice(2)));
  console.log(JSON.stringify(result,null,2));
  if(result.status==='dead-letter'||result.status==='pending'&&result.attempts>0)process.exitCode=1;
}
