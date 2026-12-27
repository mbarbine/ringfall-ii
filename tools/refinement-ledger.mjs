// tools/refinement-ledger.mjs — Transactional local scheduler for authorized runners.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { openSync, closeSync, chmodSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { createCycle, claimJobs, expireLeases, settleJob, attestManual } from './refinement-schedule.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');

export class RefinementLedger {
  constructor(file) {
    if(file!==':memory:'){const fd=openSync(file,'a',0o600);closeSync(fd);chmodSync(file,0o600);}
    this.db=new DatabaseSync(file);
    this.db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS cycles(id TEXT PRIMARY KEY,state TEXT NOT NULL);');
  }
  close(){this.db.close();}
  transaction(fn){this.db.exec('BEGIN IMMEDIATE');try{const result=fn();this.db.exec('COMMIT');return result;}catch(e){this.db.exec('ROLLBACK');throw e;}}
  get(id){const row=this.db.prepare('SELECT state FROM cycles WHERE id=?').get(id);return row?JSON.parse(row.state):null;}
  save(state){this.db.prepare('UPDATE cycles SET state=? WHERE id=?').run(JSON.stringify(state),state.id);}
  register(receipt){
    if(receipt?.schema!==1||receipt.promotionAuthorized!==false||receipt.report?.promotionAuthorized!==false||receipt.report?.schema!==1||receipt.report?.holdoutUsedForTuning!==false)throw Error('Invalid analysis receipt');
    const {revision}=receipt.report, datasetSha256=receipt.datasetSha256, slot=receipt.schedule?.slot;
    const state=createCycle({revision,datasetSha256,scheduledAt:slot});
    if(state.id!==receipt.schedule?.id||state.slot!==slot||receipt.schedule?.jobs?.analysis?.receipt!==hash(JSON.stringify(receipt.report)))throw Error('Analysis receipt identity mismatch');
    const startedAt=receipt.startedAt,finishedAt=receipt.finishedAt;
    if(!Number.isSafeInteger(startedAt)||!Number.isSafeInteger(finishedAt)||startedAt<slot||finishedAt<startedAt||finishedAt>Date.now())throw Error('Invalid analysis observation time');
    const [job]=claimJobs(state,startedAt,[randomUUID()]);
    if(!settleJob(state,{id:job.id,token:job.token,now:finishedAt,outcome:'pass',receiptSha256:hash(JSON.stringify(receipt.report))}))throw Error('Cannot register analysis');
    return this.transaction(()=>{
      const old=this.get(state.id);
      if(old){if(old.jobs.analysis.receipt!==state.jobs.analysis.receipt)throw Error('Conflicting analysis receipt');return old;}
      this.db.prepare('INSERT INTO cycles VALUES(?,?)').run(state.id,JSON.stringify(state));return state;
    });
  }
  claim(id,now=Date.now()){
    return this.transaction(()=>{
      const states=this.db.prepare('SELECT state FROM cycles').all().map(r=>JSON.parse(r.state));
      const current=states.find(s=>s.id===id);if(!current)throw Error('Unknown cycle');
      const occupied={parallel:0,native:0};
      for(const s of states){if(s.id===id)continue;expireLeases(s,now);for(const j of Object.values(s.jobs))if(j.status==='running'){occupied.parallel++;occupied.native+=Number(j.resource==='native');}this.save(s);}
      const jobs=claimJobs(current,now,[randomUUID(),randomUUID()],occupied);this.save(current);return jobs;
    });
  }
  settle(id,input){return this.transaction(()=>{const state=this.get(id);if(!state)throw Error('Unknown cycle');const ok=settleJob(state,input);if(ok)this.save(state);return ok;});}
  attest(id,input){return this.transaction(()=>{const state=this.get(id);if(!state)throw Error('Unknown cycle');const ok=attestManual(state,input);if(ok)this.save(state);return ok;});}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values:v}=parseArgs({strict:true,options:{db:{type:'string'},action:{type:'string'},cycle:{type:'string'},receipt:{type:'string'},job:{type:'string'},token:{type:'string'},outcome:{type:'string'}}});
  if(!v.db||!['register','claim','settle','attest','status'].includes(v.action))throw Error('Usage: --db FILE --action register|claim|settle|attest|status');
  const ledger=new RefinementLedger(resolve(v.db));
  try{
    let result;
    if(v.action==='register'){if(!v.receipt)throw Error('Analysis receipt required');result=ledger.register(JSON.parse(readFileSync(v.receipt,'utf8')));}
    else{
      if(!v.cycle)throw Error('Cycle required');
      if(v.action==='claim')result=ledger.claim(v.cycle);
      else if(v.action==='status')result=ledger.get(v.cycle);
      else{if(!v.job||!v.receipt)throw Error('Job and evidence receipt required');const receiptSha256=hash(readFileSync(v.receipt));
        result=v.action==='settle'?ledger.settle(v.cycle,{id:v.job,token:v.token,now:Date.now(),outcome:v.outcome,receiptSha256}):ledger.attest(v.cycle,{id:v.job,receiptSha256});}
    }
    console.log(JSON.stringify(result,null,2));if(result===false||result===null)process.exitCode=1;
  }finally{ledger.close();}
}
