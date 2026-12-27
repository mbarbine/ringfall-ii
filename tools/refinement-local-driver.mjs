// tools/refinement-local-driver.mjs — Explicit, zero-cost local evaluation and crash reconciliation.
import { createHash, createPublicKey } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeSync, constants, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ProxyDispatch } from './refinement-proxy-dispatch.mjs';
import { createProviderBudget } from './refinement-provider-budget.mjs';
import { createSyntheticExecutionLedger } from './refinement-provider-execution.mjs';
import { createScheduledProviderDispatch } from './refinement-provider-scheduler.mjs';
import { runSyntheticProviderShard, recoverSyntheticProviderShard, verifyCompletedSyntheticProviderShard } from './refinement-provider-runner.mjs';

const provider='local-provider', MAX_RUN=25*60*1000;
const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024}).trim();
const outside=path=>{const r=relative(root,path);return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);};
const info=path=>{try{return lstatSync(path);}catch(e){if(e.code!=='ENOENT')throw e;return null;}};
const privateDir=path=>{const s=info(path);if(!s?.isDirectory()||(s.mode&0o077)!==0)throw Error('Private nonsymlink state directory required');return realpathSync(path);};
const privateFile=path=>{const s=info(path);if(!s?.isFile()||(s.mode&0o077)!==0||s.nlink!==1)throw Error('Private regular state file required');};
function readPrivate(path,limit){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{const s=fstatSync(fd);if(!s.isFile()||(s.mode&0o077)!==0||s.size>limit)throw Error('Invalid private input');
    const bytes=Buffer.allocUnsafe(limit+1);let n=0;while(n<bytes.length){const count=readSync(fd,bytes,n,bytes.length-n,null);if(count===0)break;n+=count;}
    if(n>limit)throw Error('Private input exceeds budget');return bytes.subarray(0,n);
  }finally{closeSync(fd);}
}
function requireCheckout(revision){
  const [major,minor]=process.versions.node.split('.').map(Number);
  if(major<22||(major===22&&minor<19))throw Error('Supported Node >=22.19.0 required');
  if(git('rev-parse','--show-toplevel')!==root||git('rev-parse','HEAD')!==revision||git('status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none')!=='')throw Error('Exact clean checkout required');
}
const summary=(status,fields={})=>({status,...fields,promotionAuthorized:false});

// Keep the scheduler, budget and execution authority in ONE private database. Never adopt an older split-ledger workload.
// No implicit delivery of recovered commands, no network transport, no paid capacity, no policy promotion.
export function openLocalSyntheticDriver({stateDir,commandPrivateKey,receiptPrivateKey,now=Date.now,timeoutMs=MAX_RUN}={}){
  if(typeof stateDir!=='string'||typeof now!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>MAX_RUN)throw Error('Invalid local driver configuration');
  const state=privateDir(resolve(stateDir));if(!outside(state))throw Error('Private state must be outside checkout');
  const dbPath=join(state,'local.sqlite'),output=join(state,'runs');
  if(!info(dbPath)){try{closeSync(openSync(dbPath,'wx',0o600));}catch(e){if(e.code!=='EEXIST')throw e;}}
  privateFile(dbPath);
  try{mkdirSync(output,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}privateDir(output);
  const commandPublicKey=createPublicKey(commandPrivateKey),receiptPublicKey=createPublicKey(receiptPrivateKey);
  const ledger=new ProxyDispatch(dbPath,1,{mode:'provider'}),db=ledger.db;
  try{
    ledger.tx(()=>{
      db.exec('CREATE TABLE IF NOT EXISTS local_driver_policy(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL) STRICT');
      const policy=JSON.stringify({schema:1,provider,capacity:1,ceilingMicros:0}),saved=db.prepare('SELECT body FROM local_driver_policy WHERE id=1').get();
      if(saved){if(saved.body!==policy)throw Error('Persisted local driver policy differs');return;}
      // A prior independent execution or billing database cannot be inferred from scheduler state.
      for(const table of ['attempts','provider_budget_job','synthetic_execution_job']){
        if(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table)&&db.prepare('SELECT count(*) n FROM '+table).get().n!==0)throw Error('Cannot adopt existing external execution history');
      }
      db.prepare('INSERT INTO local_driver_policy VALUES(1,?)').run(policy);
    });
    const budget=createProviderBudget(db,{ceilingMicros:0,maxInFlight:1,providers:[provider]});
    const execution=createSyntheticExecutionLedger(db,{provider,commandPublicKey,receiptPrivateKey,maxInFlight:1,now});
    const scheduler=createScheduledProviderDispatch({ledger,budget,provider,commandPrivateKey,receiptPublicKey,now});
    const options=(plan,command)=>({ledger:execution,command,commandPublicKey,provider,plan,outputDir:output,now,timeoutMs});
    const held=(id,token)=>{const row=scheduler.recoverHeld(id).find(x=>x.job.token===token);if(!row?.command)throw Error('Exact journaled held command required');return row;};
    const journalExists=command=>info(join(output,command.payload.key))!==null;
    const reconcile=(command,result)=>{
      if(!result.receipt)return summary('held',{reason:result.status});
      const r=scheduler.reconcile(command,result.receipt,{artifact:result.artifact??null});
      return summary(r.status,{schedulerRecorded:r.schedulerRecorded,billingRecorded:r.billingRecorded});
    };
    function recover(plan,command){
      const existing=execution.lookup(command);
      if(!existing){if(journalExists(command))throw Error('Execution journal exists without admission');return summary('undelivered');}
      if(existing.reason==='not-submitted')return reconcile(command,existing);
      if(!journalExists(command))throw Error('Execution journal directory missing; admission remains held');
      // Recovery validates the complete journal even if a terminal receipt already exists.
      return reconcile(command,recoverSyntheticProviderShard(options(plan,command)));
    }
    function deliver(plan,command){
      const result=runSyntheticProviderShard(options(plan,command));
      if(result.receipt&&['passed','failed'].includes(result.status)&&!Object.hasOwn(result,'artifact'))return recover(plan,command);
      return reconcile(command,result);
    }
    return {
      close(){ledger.close();},
      register(plan){requireCheckout(plan?.revision);return ledger.register(plan);},
      status(id){return {...ledger.status(id),budget:budget.status(),execution:execution.status(),held:scheduler.recoverHeld(id).map(x=>({job:x.job,commandAvailable:x.command!==null,execution:x.command?execution.lookup(x.command)?.reason??'undelivered':'unknown'}))};},
      step(id){
        const plan=ledger.getPlan(id);requireCheckout(plan.revision);
        if(scheduler.recoverHeld(id).length||execution.status().inFlight)return summary('held');
        if(execution.status().halted||budget.status().halted)return summary('cost-overrun');
        const next=scheduler.claimAndPrepare(id);if(!next.dispatch)return summary('idle',{reason:next.reason});
        return deliver(plan,next.command);
      },
      resume(id,token){
        const plan=ledger.getPlan(id);requireCheckout(plan.revision);const {command,job}=held(id,token);
        if(execution.lookup(command)||journalExists(command))throw Error('Existing execution must be recovered, not relaunched');
        if(!ledger.isCurrentProviderClaim(job,plan.revision,now()))throw Error('Held command not authorized');
        if(execution.status().halted||budget.status().halted)throw Error('Execution halted');
        return deliver(plan,command);
      },
      recover(id,token){const plan=ledger.getPlan(id);requireCheckout(plan.revision);return recover(plan,held(id,token).command);},
      excludeExpired(id,token){
        const {command}=held(id,token),at=now();
        if(!Number.isSafeInteger(at)||at<command.payload.job.leaseUntil)throw Error('Original deadline has not expired');
        const existing=execution.lookup(command);
        if((existing&&existing.reason!=='not-submitted')||journalExists(command))throw Error('Existing execution cannot be excluded');
        // The ledger transaction also prevents exclusion from racing a new admission.
        const result=execution.exclude(command);if(result.reason!=='not-submitted')return summary('held',{reason:result.reason});
        return reconcile(command,result);
      },
      assemble(id){
        const plan=ledger.getPlan(id);requireCheckout(plan.revision);
        // Keep the ledger joins and dataset assembly in the same database snapshot.
        return ledger.tx(()=>{
          if(!ledger.status(id).complete)throw Error('Incomplete shard dispatch');
          if(budget.status().halted||execution.status().halted)throw Error('Execution halted');
          const rows=db.prepare("SELECT * FROM jobs WHERE plan=? AND status='passed' ORDER BY start").all(id),proofs=[];
          for(const [index,row] of rows.entries()){
            if(row.start!==index*8||row.count!==Math.min(8,plan.pairs.length-row.start))throw Error('Assembly shard range mismatch');
            const a=db.prepare('SELECT * FROM attempts WHERE plan=? AND start=? AND attempt=?').get(id,row.start,row.attempt);
            if(!a||a.outcome!=='passed')throw Error('Missing completed scheduler attempt');
            const command=budget.commandForToken(a.token),p=command?.payload,j=p?.job;
            if(!j||p.revision!==plan.revision||p.maxCostMicros!==0||j.plan!==id||j.start!==row.start||j.count!==row.count||j.attempt!==row.attempt||j.token!==a.token||j.leaseUntil!==a.leaseUntil)throw Error('Assembly command identity mismatch');
            const b=db.prepare('SELECT * FROM provider_budget_job WHERE key=?').get(p.key),e=db.prepare('SELECT * FROM synthetic_execution_job WHERE key=?').get(p.key);
            if(!b||!e||b.plan!==id||e.plan!==id||b.start!==j.start||e.start!==j.start||b.count!==j.count||b.attempt!==j.attempt||e.attempt!==j.attempt||b.token!==j.token||e.lease!==j.token||b.provider!==provider||b.reserved!==0||b.actual!==0||e.actual!==0||b.outcome!=='passed'||e.outcome!=='passed')throw Error('Assembly execution or budget identity mismatch');
            const proof=verifyCompletedSyntheticProviderShard({...options(plan,command),receiptPublicKey,permitSha256:e.permit_digest});
            if(row.artifact!==proof.artifact||row.digest!==proof.artifactSha256||a.receipt!==proof.receiptSha256||b.receipt!==proof.receiptSha256||e.command_digest!==proof.commandSha256||!Number.isSafeInteger(a.claimedAt)||!Number.isSafeInteger(a.endedAt)||a.claimedAt>proof.startedAt||a.endedAt<proof.verifiedAt)throw Error('Assembly evidence chain mismatch');
            proofs.push({start:j.start,count:j.count,attempt:j.attempt,commandSha256:proof.commandSha256,receiptSha256:proof.receiptSha256,artifactSha256:proof.artifactSha256,journalSha256:proof.journalSha256});
          }
          const dataset=ledger.assemble(id);
          const manifest={schema:1,plan:id,revision:plan.revision,shards:proofs};
          dataset.provenance.localExecution={schema:1,signedShards:proofs.length,manifestSha256:createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),boundary:'Local signed receipt and journal consistency only; not independent native provenance.'};
          if(Buffer.byteLength(JSON.stringify(dataset,null,2)+'\n')>16*1024*1024)throw Error('Dataset exceeds refinement limits');
          requireCheckout(plan.revision);return dataset;
        });
      },
    };
  }catch(error){ledger.close();throw error;}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values:v}=parseArgs({strict:true,options:{action:{type:'string'},state:{type:'string'},'command-key':{type:'string'},'receipt-key':{type:'string'},plan:{type:'string'},id:{type:'string'},token:{type:'string'},output:{type:'string'}}});
  if(!['register','status','step','resume','recover','exclude-expired','assemble'].includes(v.action)||!v.state||!v['command-key']||!v['receipt-key'])throw Error('Usage: --action register|status|step|resume|recover|exclude-expired|assemble --state PRIVATE_DIR --command-key FILE --receipt-key FILE');
  if(v.action==='register'?!v.plan:!v.id)throw Error('Plan or plan ID required');
  if(['resume','recover','exclude-expired'].includes(v.action)&&!v.token)throw Error('Held lease token required');
  if(v.action==='assemble'&&!v.output)throw Error('Private external dataset output required');
  const externalInput=(path,limit)=>{if(!outside(realpathSync(path)))throw Error('Private input must be outside checkout');return readPrivate(path,limit);};
  const driver=openLocalSyntheticDriver({stateDir:v.state,commandPrivateKey:externalInput(v['command-key'],16384),receiptPrivateKey:externalInput(v['receipt-key'],16384)});
  try{let result;
    if(v.action==='register')result={id:driver.register(JSON.parse(externalInput(v.plan,16*1024*1024))),promotionAuthorized:false};
    else if(v.action==='assemble'){
      const output=join(privateDir(dirname(resolve(v.output))),basename(v.output));if(!outside(output))throw Error('Private output must be outside checkout');
      const dataset=driver.assemble(v.id),fd=openSync(output,'wx',0o600);
      try{writeFileSync(fd,JSON.stringify(dataset,null,2)+'\n');fsyncSync(fd);}finally{closeSync(fd);}
      result=summary('assembled',{rows:dataset.rows.length});
    }else result=driver[v.action==='exclude-expired'?'excludeExpired':v.action](v.id,v.token);
    console.log(JSON.stringify(result,null,2));
    if(!['passed','idle','assembled','not-submitted'].includes(result.status)&&result.status!==undefined)process.exitCode=1;
  }finally{driver.close();}
}
