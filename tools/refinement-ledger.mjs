// tools/refinement-ledger.mjs — Transactional local scheduler for authorized runners.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { openSync, closeSync, constants, fstatSync, lstatSync, readSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCycle, claimJobs, expireLeases, settleJob, attestManual } from './refinement-schedule.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const outside=path=>{const r=relative(root,path);return r==='..'||r.startsWith('..'+sep)||isAbsolute(r);};
function entry(file){try{return lstatSync(file);}catch(error){if(error.code!=='ENOENT')throw error;return null;}}
function privateRegular(info){return info?.isFile()&&info.nlink===1&&(info.mode&0o077)===0;}
// Require trusted private local state before SQLite can open a database or its sidecars.
// This is a path/mode preflight, not isolation from concurrent same-user filesystem mutation.
export function privateLedgerPath(file){
  if(file===':memory:')return file;
  const requested=resolve(file),parent=realpathSync(dirname(requested)),target=join(parent,basename(requested));
  const dir=lstatSync(parent);
  if(!outside(requested)||!outside(target)||!dir.isDirectory()||(dir.mode&0o077)!==0)throw Error('Private external ledger directory required');
  for(const suffix of ['', '-journal', '-wal', '-shm']){
    const info=entry(target+suffix);
    if(info&&!privateRegular(info))throw Error('Private regular SQLite ledger and sidecars required');
  }
  const fd=openSync(target,constants.O_RDWR|constants.O_CREAT|constants.O_NOFOLLOW|constants.O_NONBLOCK,0o600);
  try{if(!privateRegular(fstatSync(fd)))throw Error('Private regular SQLite ledger required');}
  finally{closeSync(fd);}
  return target;
}

// Receipt admission uses one bounded, stable descriptor snapshot. Metadata and
// path checks detect changes during capture; they are not a same-user race lock.
const maxReceiptBytes=16*1024*1024;
const privateReceipt=info=>info?.isFile()&&info.nlink===1n&&(info.mode&0o077n)===0n;
const sameReceipt=(a,b)=>privateReceipt(a)&&privateReceipt(b)&&
  ['dev','ino','mode','nlink','size','mtimeNs','ctimeNs'].every(key=>a[key]===b[key]);
function readPrivateReceipt(file){
  const requested=resolve(file),parent=realpathSync(dirname(requested)),target=join(parent,basename(requested));
  const dir=lstatSync(parent),before=lstatSync(target,{bigint:true,throwIfNoEntry:false});
  if(!outside(requested)||!outside(target)||!dir.isDirectory()||(dir.mode&0o077)!==0||!privateReceipt(before))throw Error('Private external regular receipt required');
  const fd=openSync(target,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const info=fstatSync(fd,{bigint:true});
    if(!sameReceipt(before,info))throw Error('Receipt identity changed before reading');
    if(info.size>BigInt(maxReceiptBytes))throw Error('Receipt exceeds byte budget');
    const size=Number(info.size),bytes=Buffer.allocUnsafe(size+1);let n=0;
    while(n<bytes.length){const count=readSync(fd,bytes,n,bytes.length-n,null);if(!count)break;n+=count;}
    if(n!==size)throw Error('Receipt size changed while reading');
    const after=fstatSync(fd,{bigint:true}),pathAfter=lstatSync(target,{bigint:true,throwIfNoEntry:false});
    if(!sameReceipt(info,after)||!sameReceipt(after,pathAfter))throw Error('Receipt identity or metadata changed while reading');
    return bytes.subarray(0,n);
  }finally{closeSync(fd);}
}

// Bind recovered payloads to their storage key and canonical revision/dataset/slot.
function decodeCycle(row){
  if(!row)return null;
  const state=JSON.parse(row.state);
  if(state?.id!==row.id)throw Error('Invalid cycle identity');
  const canonical=createCycle({revision:state.revision,datasetSha256:state.datasetSha256,scheduledAt:state.slot});
  if(canonical.id!==row.id||canonical.slot!==state.slot)throw Error('Invalid cycle identity');
  return state;
}

export class RefinementLedger {
  constructor(file) {
    this.db=new DatabaseSync(privateLedgerPath(file));
    try{
      this.db.exec('PRAGMA busy_timeout=5000;');
      this.transaction(()=>{
        this.db.exec('CREATE TABLE IF NOT EXISTS cycles(id TEXT PRIMARY KEY,state TEXT NOT NULL); CREATE TABLE IF NOT EXISTS baseline_clock(id INTEGER PRIMARY KEY CHECK(id=1),seen_at INTEGER NOT NULL CHECK(seen_at>=0)) STRICT;');
        // Migrate existing ledgers without resetting recorded lease times.
        if(!this.db.prepare('SELECT seen_at FROM baseline_clock WHERE id=1').get()){
          let seen=0;
          for(const row of this.db.prepare('SELECT id,state FROM cycles').iterate()){
            for(const job of Object.values(decodeCycle(row).jobs))for(const attempt of job.history){
              for(const at of [attempt.claimedAt,attempt.endedAt]){
                if(at===undefined)continue;
                if(!Number.isSafeInteger(at)||at<0)throw Error('Invalid historical baseline clock');
                seen=Math.max(seen,at);
              }
            }
          }
          this.db.prepare('INSERT INTO baseline_clock VALUES(1,?)').run(seen);
        }
      });
    }
    catch(error){this.db.close();throw error;}
  }
  close(){this.db.close();}
  transaction(fn){this.db.exec('BEGIN IMMEDIATE');try{const result=fn();this.db.exec('COMMIT');return result;}catch(e){this.db.exec('ROLLBACK');throw e;}}
  #observeClock(now){
    const seen=this.db.prepare('SELECT seen_at FROM baseline_clock WHERE id=1').get()?.seen_at;
    if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(seen)||now<seen)throw Error('Baseline clock invalid or regressed');
    this.db.prepare('UPDATE baseline_clock SET seen_at=? WHERE id=1').run(now);
  }
  get(id){return decodeCycle(this.db.prepare('SELECT id,state FROM cycles WHERE id=?').get(id));}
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
      if(old&&old.jobs.analysis.receipt!==state.jobs.analysis.receipt)throw Error('Conflicting analysis receipt');
      // Accepted duplicates observe time without resetting existing jobs or leases.
      // Historical analysis may be registered out of order; never lower the watermark.
      this.db.prepare('UPDATE baseline_clock SET seen_at=max(seen_at,?) WHERE id=1').run(finishedAt);
      if(old)return old;
      this.db.prepare('INSERT INTO cycles VALUES(?,?)').run(state.id,JSON.stringify(state));
      return state;
    });
  }
  claim(id,now=Date.now()){
    return this.transaction(()=>{
      const states=this.db.prepare('SELECT id,state FROM cycles').all().map(decodeCycle);
      const current=states.find(s=>s.id===id);if(!current)throw Error('Unknown cycle');
      this.#observeClock(now);
      const occupied={parallel:0,native:0};
      for(const s of states){if(s.id===id)continue;expireLeases(s,now);for(const j of Object.values(s.jobs))if(j.status==='running'){occupied.parallel++;occupied.native+=Number(j.resource==='native');}this.save(s);}
      const jobs=claimJobs(current,now,[randomUUID(),randomUUID()],occupied);this.save(current);return jobs;
    });
  }
  settle(id,input){return this.transaction(()=>{
    const state=this.get(id);if(!state)throw Error('Unknown cycle');
    // Even a rejected late receipt observes time; commit that watermark so a
    // restart or clock rollback cannot make its lease valid again.
    this.#observeClock(input.now);
    const ok=settleJob(state,input);if(ok)this.save(state);return ok;
  });}
  attest(id,input){return this.transaction(()=>{const state=this.get(id);if(!state)throw Error('Unknown cycle');const ok=attestManual(state,input);if(ok)this.save(state);return ok;});}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values:v}=parseArgs({strict:true,options:{db:{type:'string'},action:{type:'string'},cycle:{type:'string'},receipt:{type:'string'},job:{type:'string'},token:{type:'string'},outcome:{type:'string'}}});
  if(!v.db||!['register','claim','settle','attest','status'].includes(v.action))throw Error('Usage: --db FILE --action register|claim|settle|attest|status');
  const ledger=new RefinementLedger(resolve(v.db));
  try{
    let result;
    if(v.action==='register'){if(!v.receipt)throw Error('Analysis receipt required');result=ledger.register(JSON.parse(readPrivateReceipt(v.receipt).toString('utf8')));}
    else{
      if(!v.cycle)throw Error('Cycle required');
      if(v.action==='claim')result=ledger.claim(v.cycle);
      else if(v.action==='status')result=ledger.get(v.cycle);
      else{if(!v.job||!v.receipt)throw Error('Job and evidence receipt required');const receiptSha256=hash(readPrivateReceipt(v.receipt));
        result=v.action==='settle'?ledger.settle(v.cycle,{id:v.job,token:v.token,now:Date.now(),outcome:v.outcome,receiptSha256}):ledger.attest(v.cycle,{id:v.job,receiptSha256});}
    }
    console.log(JSON.stringify(result,null,2));if(result===false||result===null)process.exitCode=1;
  }finally{ledger.close();}
}
