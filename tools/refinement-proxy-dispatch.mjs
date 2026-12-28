// tools/refinement-proxy-dispatch.mjs — Transactional, resumable proxy-shard dispatch.
import { DatabaseSync } from 'node:sqlite';
import { createHash, createPublicKey, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { openSync, closeSync, readFileSync, writeFileSync, statSync, lstatSync, mkdirSync, realpathSync, fstatSync, readSync, constants } from 'node:fs';
import { resolve, join, dirname, basename, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createProxyPlan, runProxyShard, assembleProxyDataset, maxShardPairs, isExactSyntheticCheckout } from './refinement-proxy-export.mjs';
import { authenticateSyntheticReceipt } from './refinement-provider-dispatch.mjs';
import { privateLedgerPath } from './refinement-ledger.mjs';
import { nativeEvaluationEnv } from './refinement-runner.mjs';

const MAX_PLAN=16*1024*1024, MAX_SHARD=1024*1024, LEASE=30*60*1000, ATTEMPTS=3;
const sha=x=>createHash('sha256').update(x).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
// Hash the original private log descriptor after the child exits, without loading
// potentially large subprocess output into memory or reopening a mutable pathname.
function digestRunnerLog(fd){
  const before=fstatSync(fd);
  if(!before.isFile()||before.nlink!==1||(before.mode&0o077)!==0||!Number.isSafeInteger(before.size))throw Error('Invalid private runner log');
  const digest=createHash('sha256'),buffer=Buffer.allocUnsafe(64*1024);let bytes=0;
  while(bytes<before.size){const n=readSync(fd,buffer,0,Math.min(buffer.length,before.size-bytes),bytes);if(n===0)throw Error('Runner log truncated');digest.update(buffer.subarray(0,n));bytes+=n;}
  const after=fstatSync(fd);
  if(after.size!==bytes||after.nlink!==1||(after.mode&0o077)!==0||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)throw Error('Runner log changed during inspection');
  return {sha256:digest.digest('hex'),bytes};
}
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const time=x=>int(x,0,Number.MAX_SAFE_INTEGER-LEASE);
const outside=(root,file)=>{const r=relative(root,file);return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);};
const canonical=file=>join(realpathSync(dirname(resolve(file))),basename(file));
function readBounded(file,limit){const s=statSync(file);if(!s.isFile()||s.size>limit)throw Error('Oversized or invalid file');const b=readFileSync(file);if(b.length>limit)throw Error('File exceeds budget');return b;}
function planOf(value){const plan=createProxyPlan(value);if(JSON.stringify(plan)!==JSON.stringify(value))throw Error('Plan identity mismatch');return plan;}
const retryAt=(start,attempt,now)=>now+60000*2**(attempt-1)+start%15000;
function authorityOf({provider,commandPublicKey,receiptPublicKey}){
  if(typeof provider!=='string'||!/^[a-z][a-z0-9-]{0,31}$/.test(provider))throw Error('Invalid provider authority');
  const pub=k=>k?.type==='public'?k:createPublicKey(k);
  const command=pub(commandPublicKey),receipt=pub(receiptPublicKey);
  if(command.asymmetricKeyType!=='ed25519'||receipt.asymmetricKeyType!=='ed25519')throw Error('Ed25519 authority required');
  const fingerprint=k=>sha(k.export({type:'spki',format:'der'})),c=fingerprint(command),r=fingerprint(receipt);
  if(c===r)throw Error('Separate command and receipt keys required');
  return JSON.stringify({provider,command:c,receipt:r});
}
const sameClaim=(row,job)=>row&&row.plan===job.plan&&row.start===job.start&&row.count===job.count&&row.attempt===job.attempt&&row.token===job.token&&row.leaseUntil===job.leaseUntil;
function readPrivateShardArtifact(path,{expected=null,local=false}={}){
  if(typeof path!=='string'||!isAbsolute(path)||(expected!==null&&!hex(expected)))throw Error('Absolute shard artifact and valid digest required');
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{const info=fstatSync(fd);if(!info.isFile()||(info.mode&0o077)!==0||info.size>MAX_SHARD||(local&&info.nlink!==1))throw Error(local?'Invalid private local shard artifact':'Invalid private provider artifact');
    // Bound the actual read as well as the initial file size; never follow a replaced final symlink.
    const buffer=Buffer.allocUnsafe(MAX_SHARD+1);let size=0;
    while(size<buffer.length){const n=readSync(fd,buffer,size,buffer.length-size,null);if(n===0)break;size+=n;}
    const bytes=buffer.subarray(0,size);if(bytes.length>MAX_SHARD||(expected!==null&&sha(bytes)!==expected))throw Error(local?'Stored artifact changed or exceeds budget':'Provider artifact digest mismatch');return bytes;
  }finally{closeSync(fd);}
}
function readPrivateProviderArtifact(path,expected){
  if(!hex(expected))throw Error('Absolute provider artifact and digest required');
  return readPrivateShardArtifact(path,{expected});
}
// Local settlement and assembly require the same bounded descriptor-based read,
// with an additional single-link invariant for locally owned evidence.
const readPrivateLocalArtifact=(path,expected=null)=>readPrivateShardArtifact(path,{expected,local:true});
export function verifyPrivateProviderArtifact(plan,job,path,expected){
  verifiedShard(plan,job,readPrivateProviderArtifact(path,expected));return true;
}
export function verifiedShard(plan,job,bytes){
  if(bytes.length>MAX_SHARD)throw Error('Shard exceeds budget');
  const shard=JSON.parse(bytes.toString('utf8'));
  if(shard?.status!=='passed'||shard.start!==job.start||shard.count!==job.count||!Array.isArray(shard.rows)||shard.rows.length!==job.count*2)throw Error('Shard is not complete');
  let i=0;const expected=runProxyShard(plan,{start:job.start,count:job.count,execute:()=>shard.rows[i++]?.record});
  if(expected.status!=='passed'||JSON.stringify(expected)!==JSON.stringify(shard))throw Error('Shard identity or checksum mismatch');
  return shard;
}
export class ProxyDispatch {
  constructor(file,capacity,{mode='local'}={}){
    if(!['local','provider'].includes(mode))throw Error('Invalid dispatch mode');
    if(capacity!==undefined&&!int(capacity,1,8))throw Error('Capacity must be 1–8');
    this.db=new DatabaseSync(privateLedgerPath(file));
    try{
      this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY CHECK(id=1),capacity INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY,body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS jobs(plan TEXT NOT NULL,start INTEGER NOT NULL,count INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',attempt INTEGER NOT NULL DEFAULT 0,nextAt INTEGER NOT NULL,token TEXT,leaseUntil INTEGER,artifact TEXT,digest TEXT,PRIMARY KEY(plan,start),FOREIGN KEY(plan) REFERENCES plans(id));
        CREATE TABLE IF NOT EXISTS attempts(plan TEXT NOT NULL,start INTEGER NOT NULL,attempt INTEGER NOT NULL,token TEXT NOT NULL UNIQUE,claimedAt INTEGER NOT NULL,leaseUntil INTEGER NOT NULL,outcome TEXT,endedAt INTEGER,receipt TEXT,PRIMARY KEY(plan,start,attempt));`);
      const storedCapacity=this.tx(()=>{
        // Old clients using positional INSERTs cannot open the migrated configuration.
        if(!this.db.prepare('PRAGMA table_info(config)').all().some(c=>c.name==='mode'))this.db.exec("ALTER TABLE config ADD COLUMN mode TEXT NOT NULL DEFAULT 'local' CHECK(mode IN ('local','provider'))");
        this.db.exec('CREATE TABLE IF NOT EXISTS provider_clock(id INTEGER PRIMARY KEY CHECK(id=1),seen_at INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS provider_authority(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL)');
        // A persisted provider clock includes idle observations that cannot be recovered from attempts.
        const existing=this.db.prepare('SELECT mode FROM config WHERE id=1').get();
        if(existing?.mode==='provider')this.#providerClock();
        else this.db.exec('INSERT OR IGNORE INTO provider_clock VALUES(1,0)');
        this.db.prepare('INSERT OR IGNORE INTO config(id,capacity,mode) VALUES(1,?,?)').run(capacity??1,mode);
        const saved=this.db.prepare('SELECT capacity,mode FROM config WHERE id=1').get();
        if(saved.mode!==mode)throw Error('Persisted dispatch mode differs');
        if(!int(saved.capacity,1,8))throw Error('Invalid persisted dispatch capacity');
        // Recover only observed times, not future lease deadlines or retry times.
        if(mode==='local'){
          const migrated=this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='local_clock'").get();
          if(!migrated){
            this.db.exec('CREATE TABLE local_clock(id INTEGER PRIMARY KEY CHECK(id=1),seen_at INTEGER NOT NULL CHECK(seen_at>=0)) STRICT');
            const {seen}=this.db.prepare('SELECT max(coalesce(max(claimedAt),0),coalesce(max(endedAt),0)) AS seen FROM attempts').get();
            if(!time(seen))throw Error('Invalid historical local scheduler clock');
            this.db.prepare('INSERT INTO local_clock VALUES(1,?)').run(seen);
          }
          // Existing watermarks include idle observations absent from attempt history.
          this.#localClock();
        }
        return saved.capacity;
      });
      if(capacity!==undefined&&capacity!==storedCapacity)throw Error('Shared dispatch capacity differs');
      Object.defineProperties(this,{mode:{value:mode,enumerable:true},capacity:{value:storedCapacity,enumerable:true}});
    }catch(error){this.db.close();throw error;}
  }
  close(){this.db.close();}
  tx(fn){
    if(this.db.isTransaction===true){this.db.exec('SAVEPOINT proxy_dispatch');try{const r=fn();this.db.exec('RELEASE proxy_dispatch');return r;}catch(e){this.db.exec('ROLLBACK TO proxy_dispatch; RELEASE proxy_dispatch');throw e;}}
    this.db.exec('BEGIN IMMEDIATE');try{const r=fn();this.db.exec('COMMIT');return r;}catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  heldProviderClaims(id){
    if(this.mode!=='provider')throw Error('Provider dispatch mode required');this.getPlan(id);this.#requireAuthority();
    return this.db.prepare("SELECT plan,start,count,attempt,token,leaseUntil FROM jobs WHERE plan=? AND status='running' ORDER BY start").all(id).map(row=>({...row}));
  }
  getPlan(id){if(!hex(id))throw Error('Invalid plan ID');const row=this.db.prepare('SELECT body FROM plans WHERE id=?').get(id);if(!row)throw Error('Unknown plan');const plan=planOf(JSON.parse(row.body));if(plan.planSha256!==id)throw Error('Persisted plan ID mismatch');
    const jobs=this.db.prepare('SELECT start,count FROM jobs WHERE plan=? ORDER BY start').all(id);
    if(jobs.length!==Math.ceil(plan.pairs.length/maxShardPairs)||jobs.some((job,i)=>job.start!==i*maxShardPairs||job.count!==Math.min(maxShardPairs,plan.pairs.length-job.start)))throw Error('Persisted shard layout mismatch');
    return plan;
  }
  register(input){const p=planOf(input);if(this.mode==='provider'&&(p.pairs.length!==1380||p.rosterIds.length!==23||p.venueIds.length!==5))throw Error('Provider mode requires the complete 1380-pair plan');return this.tx(()=>{
    const inserted=this.db.prepare('INSERT OR IGNORE INTO plans VALUES(?,?)').run(p.planSha256,JSON.stringify(p));
    if(inserted.changes===1){
      const insert=this.db.prepare('INSERT INTO jobs(plan,start,count,nextAt) VALUES(?,?,?,?)');
      for(let start=0;start<p.pairs.length;start+=maxShardPairs)insert.run(p.planSha256,start,Math.min(maxShardPairs,p.pairs.length-start),p.slot);
    }
    const saved=this.getPlan(p.planSha256);if(JSON.stringify(saved)!==JSON.stringify(p))throw Error('Conflicting plan');
    return p.planSha256;
  });}
  #pendingAttempt(row,now){
    const a=this.db.prepare('SELECT * FROM attempts WHERE token=?').get(row.token);
    if(!a||a.plan!==row.plan||a.start!==row.start||a.attempt!==row.attempt||a.leaseUntil!==row.leaseUntil||
       !time(a.claimedAt)||a.claimedAt>now||a.leaseUntil!==a.claimedAt+LEASE||
       a.outcome!==null||a.endedAt!==null||a.receipt!==null)throw Error('Pending attempt journal mismatch');
    return a;
  }
  #retryableAttempt(row,slot,now){
    // A pending row cannot authorize duplicate or over-budget native work.
    // Check its bounded history before allocating the next attempt and lease.
    const fail=()=>{throw Error('Retryable shard journal mismatch');};
    if(!int(row.attempt,0,ATTEMPTS-1)||row.token!==null||row.leaseUntil!==null||row.artifact!==null||row.digest!==null)fail();
    const history=this.db.prepare('SELECT * FROM attempts WHERE plan=? AND start=? ORDER BY attempt LIMIT ?').all(row.plan,row.start,ATTEMPTS+1);
    if(history.length!==row.attempt)fail();
    let nextAt=slot;
    for(const [i,a] of history.entries()){
      if(a.attempt!==i+1||!time(a.claimedAt)||a.claimedAt<nextAt||a.leaseUntil!==a.claimedAt+LEASE||!time(a.endedAt)||a.endedAt<a.claimedAt||a.endedAt>now)fail();
      if(this.mode==='local'){
        if(a.outcome==='expired'){if(a.endedAt<a.leaseUntil||a.receipt!==null)fail();}
        else if(a.outcome!=='failed'||a.endedAt>=a.leaseUntil||!hex(a.receipt))fail();
      }else if(!['failed','not-submitted'].includes(a.outcome)||!hex(a.receipt))fail();
      nextAt=retryAt(row.start,a.attempt,a.endedAt);
    }
    if(row.nextAt!==nextAt)fail();
  }
  #fail(row,now,outcome,receipt=null){
    this.#pendingAttempt(row,now);
    this.db.prepare('UPDATE attempts SET outcome=?,endedAt=?,receipt=? WHERE token=?').run(outcome,now,receipt,row.token);
    this.db.prepare('UPDATE jobs SET status=?,nextAt=?,token=NULL,leaseUntil=NULL WHERE plan=? AND start=?').run(row.attempt>=ATTEMPTS?'dead-letter':'pending',retryAt(row.start,row.attempt,now),row.plan,row.start);
  }
  bindProviderAuthority(keys){
    if(this.mode!=='provider')throw Error('Provider dispatch mode required');const policy=authorityOf(keys);
    return this.tx(()=>{
      this.db.prepare('INSERT OR IGNORE INTO provider_authority VALUES(1,?)').run(policy);
      this.#requireAuthority(keys);return true;
    });
  }
  #requireAuthority(keys){
    const row=this.db.prepare('SELECT body FROM provider_authority WHERE id=1').get();
    if(!row||(keys!==undefined&&row.body!==authorityOf(keys)))throw Error('Persisted provider authority differs or is absent');
  }
  #providerClock(){
    const seen=this.db.prepare('SELECT seen_at FROM provider_clock WHERE id=1').get()?.seen_at;
    if(!time(seen))throw Error('Provider scheduler clock invalid or regressed');
    return seen;
  }
  #advanceProviderClock(now){
    if(!time(now)||now<this.#providerClock())throw Error('Provider scheduler clock invalid or regressed');
    this.db.prepare('UPDATE provider_clock SET seen_at=? WHERE id=1').run(now);
  }
  #localClock(){
    const seen=this.db.prepare('SELECT seen_at FROM local_clock WHERE id=1').get()?.seen_at;
    if(!time(seen))throw Error('Local scheduler clock invalid or regressed');
    return seen;
  }
  #advanceLocalClock(now){
    if(!time(now)||now<this.#localClock())throw Error('Local scheduler clock invalid or regressed');
    this.db.prepare('UPDATE local_clock SET seen_at=? WHERE id=1').run(now);
  }
  claim(id,now=Date.now()){
    if(this.mode!=='local')throw Error('Provider mode requires claimProvider');
    return this.#claim(id,now);
  }
  claimProvider(id,now=Date.now()){
    if(this.mode!=='provider')throw Error('Provider dispatch mode required');
    return this.#claim(id,now);
  }
  #claim(id,now){
    if(!time(now))throw Error('Invalid time');const plan=this.getPlan(id);
    return this.tx(()=>{
      const saved=this.db.prepare('SELECT capacity,mode FROM config WHERE id=1').get();
      if(!saved||saved.capacity!==this.capacity||saved.mode!==this.mode)throw Error('Shared dispatch configuration differs');
      if(this.mode==='provider'){this.#requireAuthority();this.#advanceProviderClock(now);}
      else{
        this.#advanceLocalClock(now);
        for(const row of this.db.prepare("SELECT * FROM jobs WHERE status='running' AND leaseUntil<=?").all(now))this.#fail(row,now,'expired');
      }
      if(this.db.prepare("SELECT count(*) AS n FROM jobs WHERE status='running'").get().n>=this.capacity)return null;
      const row=this.db.prepare("SELECT * FROM jobs WHERE plan=? AND status='pending' AND nextAt<=? ORDER BY start LIMIT 1").get(id,now);if(!row)return null;
      this.#retryableAttempt(row,plan.slot,now);
      const token=randomUUID(),attempt=row.attempt+1,leaseUntil=now+LEASE;
      this.db.prepare("UPDATE jobs SET status='running',attempt=?,token=?,leaseUntil=? WHERE plan=? AND start=?").run(attempt,token,leaseUntil,id,row.start);
      this.db.prepare('INSERT INTO attempts(plan,start,attempt,token,claimedAt,leaseUntil) VALUES(?,?,?,?,?,?)').run(id,row.start,attempt,token,now,leaseUntil);
      return {plan:id,start:row.start,count:row.count,attempt,token,leaseUntil};
    });
  }
  isCurrentProviderClaim(job,revision,now=Date.now()){
    if(this.mode!=='provider'||!job||!time(now))return false;
    return this.tx(()=>{
      this.#requireAuthority();this.#advanceProviderClock(now);
      const row=this.db.prepare('SELECT * FROM jobs WHERE plan=? AND start=?').get(job.plan,job.start);
      if(!sameClaim(row,job)||row.status!=='running'||now>=row.leaseUntil||this.getPlan(job.plan).revision!==revision)return false;
      this.#pendingAttempt(row,now);
      return true;
    });
  }
  // Only authenticated terminal provider receipts may release held provider claims.
  // Call after independently reconciling the separate budget ledger. No lease extension or retry on uncertainty.
  settleProvider(command,receipt,{provider,commandPublicKey,receiptPublicKey,now=Date.now(),artifact=null}={}){
    if(this.mode!=='provider'||!time(now))throw Error('Provider dispatch mode and time required');
    const keys={provider,commandPublicKey,receiptPublicKey};this.#requireAuthority(keys);
    const checked=authenticateSyntheticReceipt(command,receipt,keys);
    const p=checked.command.payload,j=p.job,r=checked.receipt.payload,plan=this.getPlan(j.plan);
    if(p.revision!==plan.revision||p.maxCostMicros!==0||r.actualMicros!==0||r.outcome==='submitted')throw Error('Zero-cost terminal provider receipt required');
    if(r.outcome==='passed')verifyPrivateProviderArtifact(plan,j,artifact,r.artifactSha256);
    else if(artifact!==null)throw Error('Unexpected artifact for failed provider attempt');
    return this.tx(()=>{
      this.#requireAuthority(keys);this.#advanceProviderClock(now);
      const a=this.db.prepare('SELECT * FROM attempts WHERE token=?').get(j.token);
      if(!a||a.plan!==j.plan||a.start!==j.start||a.attempt!==j.attempt||a.leaseUntil!==j.leaseUntil||a.claimedAt>now)throw Error('Provider attempt identity mismatch');
      const row=this.db.prepare('SELECT * FROM jobs WHERE plan=? AND start=?').get(j.plan,j.start);
      if(a.outcome!==null){
        if(a.outcome!==r.outcome||a.receipt!==checked.receiptSha256)throw Error('Conflicting provider settlement');
        if(!time(a.claimedAt)||a.leaseUntil!==a.claimedAt+LEASE||!time(a.endedAt)||a.endedAt<a.claimedAt||a.endedAt>now)throw Error('Terminal provider attempt mismatch');
        if(!row||row.count!==j.count||!int(row.attempt,j.attempt,ATTEMPTS))throw Error('Terminal provider job mismatch');
        // Historical failures may have advanced to another legitimate retry. A
        // successful attempt, or the latest failure, must still agree with its job.
        if(r.outcome==='passed'){
          if(row.attempt!==j.attempt||row.status!=='passed'||row.token!==null||row.leaseUntil!==null||row.digest!==r.artifactSha256)throw Error('Terminal provider job mismatch');
          if(row.artifact!==artifact)verifyPrivateProviderArtifact(plan,j,row.artifact,row.digest);
        }else if(row.attempt===j.attempt){
          if(row.status!==(j.attempt>=ATTEMPTS?'dead-letter':'pending')||row.token!==null||row.leaseUntil!==null||row.artifact!==null||row.digest!==null||row.nextAt!==retryAt(j.start,j.attempt,a.endedAt))throw Error('Terminal provider job mismatch');
        }
        return false;
      }
      if(!sameClaim(row,j)||row.status!=='running')throw Error('Provider claim no longer held');
      this.#pendingAttempt(row,now);
      if(r.outcome!=='passed'){this.#fail(row,now,r.outcome,checked.receiptSha256);return true;}
      this.db.prepare("UPDATE attempts SET outcome='passed',endedAt=?,receipt=? WHERE token=?").run(now,checked.receiptSha256,j.token);
      this.db.prepare("UPDATE jobs SET status='passed',token=NULL,leaseUntil=NULL,artifact=?,digest=? WHERE plan=? AND start=?").run(artifact,r.artifactSha256,j.plan,j.start);return true;
    });
  }
  settle(job,{now=Date.now(),artifact=null,receipt,expectedArtifactSha256=null}){
    if(this.mode!=='local')throw Error('Provider mode requires authenticated settlement');
    if(!time(now)||!hex(receipt)||(expectedArtifactSha256!==null&&(artifact===null||!hex(expectedArtifactSha256))))throw Error('Invalid settlement receipt');const p=this.getPlan(job.plan);
    let digest=null;if(artifact!==null){if(!isAbsolute(artifact))throw Error('Absolute artifact path required');const bytes=readPrivateLocalArtifact(artifact,expectedArtifactSha256);verifiedShard(p,job,bytes);digest=sha(bytes);}
    return this.tx(()=>{
      // Preserve the time observation even when the supplied lease is stale.
      this.#advanceLocalClock(now);
      const row=this.db.prepare('SELECT * FROM jobs WHERE plan=? AND start=?').get(job.plan,job.start);
      if(!sameClaim(row,job)||row.status!=='running'||row.leaseUntil<=now)return false;
      this.#pendingAttempt(row,now);
      if(artifact===null){this.#fail(row,now,'failed',receipt);return true;}
      this.db.prepare("UPDATE attempts SET outcome='passed',endedAt=?,receipt=? WHERE token=?").run(now,receipt,job.token);
      this.db.prepare("UPDATE jobs SET status='passed',token=NULL,leaseUntil=NULL,artifact=?,digest=? WHERE plan=? AND start=?").run(artifact,digest,job.plan,job.start);return true;
    });
  }
  #completedAttempt(row){
    // A passed job is terminal: its latest journal row must still describe a
    // successful settlement. This is structural integrity, not signature revalidation.
    if(!int(row.attempt,1,ATTEMPTS)||row.token!==null||row.leaseUntil!==null||!hex(row.digest)||typeof row.artifact!=='string'||!isAbsolute(row.artifact)||
       row.journalAttempt!==row.attempt||row.journalOutcome!=='passed'||!hex(row.journalReceipt)||!time(row.journalClaimedAt)||!time(row.journalEndedAt)||!time(row.seen)||
       row.journalLeaseUntil!==row.journalClaimedAt+LEASE||row.journalEndedAt<row.journalClaimedAt||row.journalEndedAt>row.seen||(this.mode==='local'&&row.journalEndedAt>=row.journalLeaseUntil))throw Error('Completed shard journal mismatch');
  }
  status(id){const p=this.getPlan(id);const counts={pending:0,running:0,passed:0,'dead-letter':0};
    // Read the job, latest journal and clock in one SQLite snapshot so a concurrent
    // legitimate settlement cannot be compared with an earlier clock observation.
    const clockTable=this.mode==='provider'?'provider_clock':'local_clock';
    const rows=this.db.prepare(`SELECT j.*,a.attempt AS journalAttempt,a.outcome AS journalOutcome,a.receipt AS journalReceipt,
      a.claimedAt AS journalClaimedAt,a.endedAt AS journalEndedAt,a.leaseUntil AS journalLeaseUntil,
      (SELECT seen_at FROM ${clockTable} WHERE id=1) AS seen FROM jobs j LEFT JOIN attempts a
      ON a.plan=j.plan AND a.start=j.start AND a.attempt=(SELECT max(b.attempt) FROM attempts b WHERE b.plan=j.plan AND b.start=j.start)
      WHERE j.plan=?`).all(id);
    for(const row of rows){
      if(row.status==='passed')this.#completedAttempt(row);
      counts[row.status]++;
    }
    return {plan:id,revision:p.revision,capacity:this.capacity,counts,plannedBouts:p.pairs.length*2,complete:counts.passed===Math.ceil(p.pairs.length/maxShardPairs),promotionAuthorized:false};
  }
  assemble(id){const p=this.getPlan(id);if(!this.status(id).complete)throw Error('Incomplete shard dispatch');let total=0;
    const shards=this.db.prepare("SELECT * FROM jobs WHERE plan=? AND status='passed' ORDER BY start").all(id).map(row=>{const bytes=this.mode==='provider'?readPrivateProviderArtifact(row.artifact,row.digest):readPrivateLocalArtifact(row.artifact,row.digest);total+=bytes.length;if(total>2*MAX_PLAN||sha(bytes)!==row.digest)throw Error('Stored artifact changed or exceeds budget');return verifiedShard(p,row,bytes);});
    return assembleProxyDataset(p,shards);
  }
}
// Validate existing evidence paths before consuming a lease. Never traverse a
// redirected or group/other-accessible plan/shard directory. A trusted private
// directory is still required; this preflight is not a same-user race lock.
function privateEvidenceDirectory(root,file,{create=false,optional=false,canonicalize=false}={}){
  const fail=()=>{throw Error('Private nonsymlink evidence directory required');};
  if(!outside(root,file))fail();
  let info;
  try{info=lstatSync(file);}catch(e){
    if(e.code!=='ENOENT')throw e;
    if(create){
      try{mkdirSync(file,{mode:0o700});}catch(error){if(error.code!=='EEXIST')throw error;}
      info=lstatSync(file);
    }else if(optional)return;else fail();
  }
  if(!info.isDirectory()||(info.mode&0o077)!==0)fail();
  const actual=realpathSync(file);
  if(!outside(root,actual)||(!canonicalize&&actual!==file))fail();
  return actual;
}
export function dispatchNext({ledger,id,root,outputDir,timeoutMs=25*60*1000}){
  const p=ledger.getPlan(id);root=realpathSync(root);outputDir=resolve(outputDir);
  if(!int(timeoutMs,1,25*60*1000)||!outside(root,outputDir)||!isExactSyntheticCheckout(root,p.revision))throw Error('Exact clean checkout and external evidence directory required');
  outputDir=privateEvidenceDirectory(root,outputDir,{canonicalize:true});
  const planDir=join(outputDir,id);
  privateEvidenceDirectory(root,planDir,{create:true});
  // Check every eligible existing shard parent, not only the first pending job:
  // the transactional claim may pick a different shard under concurrent use.
  for(let start=0;start<p.pairs.length;start+=maxShardPairs)privateEvidenceDirectory(root,join(planDir,String(start)),{optional:true});
  const job=ledger.claim(id);if(!job)return {status:'idle',...ledger.status(id)};
  const shardDir=join(planDir,String(job.start));
  privateEvidenceDirectory(root,shardDir,{create:true});
  const dir=join(shardDir,String(job.attempt)+'-'+job.token);mkdirSync(dir,{mode:0o700});
  privateEvidenceDirectory(root,dir);
  const planFile=join(dir,'plan.json'),shardFile=join(dir,'shard.json'),logFile=join(dir,'runner.log'),receiptFile=join(dir,'receipt.json');
  writeFileSync(planFile,JSON.stringify(p)+'\n',{flag:'wx',mode:0o600});const fd=openSync(logFile,'wx+',0o600);
  const startedAt=Date.now(),limit=Math.min(timeoutMs,job.leaseUntil-startedAt-10000);let r,runnerLog=null;
  try{if(limit<=0)throw Error('Insufficient lease');r=spawnSync(process.execPath,['tools/refinement-proxy-export.mjs','--action','run','--plan',planFile,'--start',String(job.start),'--count',String(job.count),'--output',shardFile],{cwd:root,env:nativeEvaluationEnv(),stdio:['ignore',fd,fd],timeout:limit,killSignal:'SIGKILL'});
    try{runnerLog=digestRunnerLog(fd);}catch{/* Unverifiable logs cannot support a successful settlement. */}
  }finally{closeSync(fd);}
  let artifact=null,artifactSha256=null,problem=null;
  try{if(!runnerLog)throw Error('Runner log integrity unavailable');if(r.status!==0||r.error)throw Error('Exporter did not complete');if(!isExactSyntheticCheckout(root,p.revision))throw Error('Source identity changed');const bytes=readPrivateLocalArtifact(shardFile);verifiedShard(p,job,bytes);artifactSha256=sha(bytes);artifact=shardFile;}catch(e){problem=String(e.message).slice(0,300);}
  const receipt={schema:1,kind:'proxy-shard-dispatch',job,revision:p.revision,startedAt,finishedAt:Date.now(),exitCode:r.status,signal:r.signal,errorCode:r.error?.code??null,runnerLog,artifact:artifact!==null,artifactSha256,problem,promotionAuthorized:false};
  const bytes=JSON.stringify(receipt,null,2)+'\n';writeFileSync(receiptFile,bytes,{flag:'wx',mode:0o600});
  // Bind the ledger's admitted shard bytes to the published dispatch receipt.
  const recorded=ledger.settle(job,{artifact,receipt:sha(bytes),expectedArtifactSha256:artifactSha256});return {status:recorded?(artifact?'passed':'failed'):'stale-receipt',receipt:receiptFile,promotionAuthorized:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values:v}=parseArgs({strict:true,options:{action:{type:'string'},db:{type:'string'},capacity:{type:'string'},plan:{type:'string'},id:{type:'string'},root:{type:'string'},output:{type:'string'},'max-jobs':{type:'string'}}});
  if(!v.db||!['register','run','status','assemble'].includes(v.action))throw Error('Usage: --action register|run|status|assemble --db FILE');
  const db=canonical(v.db);if(v.action==='run'&&(!v.root||!outside(realpathSync(v.root),db)))throw Error('External ledger required');
  const ledger=new ProxyDispatch(resolve(v.db),v.capacity===undefined?undefined:Number(v.capacity));
  try{let result;
    if(v.action==='register'){if(!v.plan)throw Error('Plan required');const id=ledger.register(JSON.parse(readBounded(v.plan,MAX_PLAN)));result=ledger.status(id);}
    else if(v.action==='status')result=ledger.status(v.id);
    else if(v.action==='assemble'){if(!v.output)throw Error('Output required');const dataset=ledger.assemble(v.id);writeFileSync(canonical(v.output),JSON.stringify(dataset,null,2)+'\n',{flag:'wx',mode:0o600});result={...ledger.status(v.id),output:v.output};}
    else{if(!v.root||!v.output)throw Error('Checkout and external output directory required');const max=Number(v['max-jobs']??1);if(!int(max,1,32))throw Error('Max jobs must be 1–32');const results=[];for(let i=0;i<max;i++){const r=dispatchNext({ledger,id:v.id,root:v.root,outputDir:v.output});results.push(r);if(r.status!=='passed')break;}result={results,...ledger.status(v.id)};if(results.some(r=>!['passed','idle'].includes(r.status)))process.exitCode=1;}
    console.log(JSON.stringify(result,null,2));
  }finally{ledger.close();}
}
