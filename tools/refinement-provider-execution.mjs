// tools/refinement-provider-execution.mjs — Durable zero-cost synthetic execution admission and receipts.
import { createHash, createPrivateKey, createPublicKey, randomUUID, sign } from 'node:crypto';
import { authenticateSyntheticCommand, authenticateSyntheticReceipt, providerReceiptMessage } from './refinement-provider-dispatch.mjs';

const digest = v => createHash('sha256').update(v).digest('hex');
const hash = v => digest(JSON.stringify(v));
const hex = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const int = (v,min,max) => Number.isSafeInteger(v) && v >= min && v <= max;
const pub = k => k?.type === 'public' ? k : createPublicKey(k);
const priv = k => k?.type === 'private' ? k : createPrivateKey(k);
const fingerprint = k => digest(k.export({type:'spki',format:'der'}));

// One private durable database per provider and policy. A returned permit is NOT an actual execution receipt.
// Never reissue a permit after an uncertain launch. Actual execution and hard zero-cost enforcement belong to the trusted runner.
export function createSyntheticExecutionLedger(db,{provider,commandPublicKey,receiptPrivateKey,maxInFlight=1,now=Date.now}={}) {
  if (typeof provider !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(provider) || !int(maxInFlight,1,8) || typeof now !== 'function') throw Error('Invalid execution policy');
  const commandKey=pub(commandPublicKey), receiptKey=priv(receiptPrivateKey), receiptPublicKey=createPublicKey(receiptKey);
  if (commandKey.asymmetricKeyType !== 'ed25519' || receiptKey.asymmetricKeyType !== 'ed25519' || fingerprint(commandKey)===fingerprint(receiptPublicKey)) throw Error('Separate Ed25519 keys required');
  const policy=JSON.stringify({provider,commandKey:fingerprint(commandKey),receiptKey:fingerprint(receiptPublicKey),maxInFlight,ceilingMicros:0});
  const tx=action=>{db.exec('BEGIN IMMEDIATE');try{const result=action();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}};
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS synthetic_execution_policy(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL,seen_at INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS synthetic_execution_job(key TEXT PRIMARY KEY,command_digest TEXT NOT NULL,plan TEXT NOT NULL,start INTEGER NOT NULL,attempt INTEGER NOT NULL,lease TEXT NOT NULL UNIQUE,permit_digest TEXT,outcome TEXT NOT NULL,receipt TEXT NOT NULL,actual INTEGER,
      UNIQUE(plan,start,attempt)) STRICT;`);
  tx(()=>{db.prepare('INSERT OR IGNORE INTO synthetic_execution_policy VALUES(1,?,0)').run(policy);
    if(db.prepare('SELECT body FROM synthetic_execution_policy WHERE id=1').get().body!==policy)throw Error('Persisted execution policy differs');});
  const read=db.prepare('SELECT * FROM synthetic_execution_job WHERE key=?');
  const byLease=db.prepare('SELECT key FROM synthetic_execution_job WHERE lease=?');
  const previous=db.prepare('SELECT * FROM synthetic_execution_job WHERE plan=? AND start=? ORDER BY attempt DESC LIMIT 1');
  const insert=db.prepare('INSERT INTO synthetic_execution_job VALUES(?,?,?,?,?,?,?,?,?,?)');
  const counts=db.prepare("SELECT count(CASE WHEN outcome='submitted' THEN 1 END) AS inFlight,count(CASE WHEN actual>0 THEN 1 END) AS overruns FROM synthetic_execution_job");
  const status=()=>{const {inFlight,overruns}=counts.get();return {inFlight,halted:overruns>0,promotionAuthorized:false};};
  const verify=command=>authenticateSyntheticCommand(command,{publicKey:commandKey,provider});
  const currentTime=()=>{const at=now(),seen=db.prepare('SELECT seen_at FROM synthetic_execution_policy WHERE id=1').get().seen_at;
    if(!int(at,0,Number.MAX_SAFE_INTEGER)||at<seen)throw Error('Execution clock invalid or regressed');
    db.prepare('UPDATE synthetic_execution_policy SET seen_at=? WHERE id=1').run(at);return at;};
  const receiptResult=(command,row)=>{
    try{
      const {receipt}=authenticateSyntheticReceipt(command,JSON.parse(row.receipt),{provider,commandPublicKey:commandKey,receiptPublicKey});
      if(receipt.payload.outcome!==row.outcome||receipt.payload.actualMicros!==row.actual)throw Error('Stored receipt state mismatch');
      return {execute:false,reason:row.outcome,receipt,promotionAuthorized:false};
    }catch{throw Error('Stored execution receipt invalid');}
  };
  const signed=(key,commandSha256,outcome,actualMicros,artifactSha256)=>{
    const payload={schema:1,kind:'frwf2.synthetic-provider-receipt',key,commandSha256,outcome,actualMicros,artifactSha256};
    return {payload,signature:sign(null,providerReceiptMessage(payload),receiptKey).toString('base64url')};
  };
  const existing=(command,sha)=>{const row=read.get(command.payload.key);if(row&&row.command_digest!==sha)throw Error('Conflicting signed command');return row;};
  function add(command,sha,permit,outcome,receipt,actual){const p=command.payload,j=p.job;
    insert.run(p.key,sha,j.plan,j.start,j.attempt,j.token,permit===null?null:digest(permit),outcome,JSON.stringify(receipt),actual);}
  return {
    status,
    admit(command){const c=verify(command),p=c.payload,sha=hash(c);const result=tx(()=>{
      const at=currentTime(),row=read.get(p.key);
      // An authenticated conflict must not roll back the observed admission cutoff.
      // Database failures still roll back; no conflicting command receives a permit.
      if(row&&row.command_digest!==sha)return {conflict:true};
      // A corrupt persisted receipt must not undo the observed admission cutoff.
      if(row){try{return receiptResult(c,row);}catch{return {invalidReceipt:true};}}
      if(at>=p.job.leaseUntil)return {execute:false,reason:'expired',promotionAuthorized:false};
      if(p.maxCostMicros!==0)return {execute:false,reason:'paid-disabled',promotionAuthorized:false};
      // A signed reuse of another shard's lease is a protocol conflict, not a database failure.
      // Commit the observed clock before rejecting it; do not create a receipt or a permit.
      if(byLease.get(p.job.token))return {leaseConflict:true};
      const prior=previous.get(p.job.plan,p.job.start);
      if(prior&&(prior.attempt>=p.job.attempt||!['failed','not-submitted'].includes(prior.outcome)))return {execute:false,reason:'prior-attempt-not-cleared',promotionAuthorized:false};
      const state=status();if(state.halted||state.inFlight>=maxInFlight)return {execute:false,reason:state.halted?'cost-overrun':'capacity',promotionAuthorized:false};
      const permit=randomUUID(),receipt=signed(p.key,sha,'submitted',null,null);
      add(c,sha,permit,'submitted',receipt,null);
      return {execute:true,permit,receipt,promotionAuthorized:false};
    });if(result.conflict)throw Error('Conflicting signed command');if(result.leaseConflict)throw Error('Conflicting signed lease');if(result.invalidReceipt)throw Error('Stored execution receipt invalid');return result;},
    // Authenticated lookup is safe after expiry; it never yields a second execution permit.
    lookup(command){const c=verify(command),row=existing(c,hash(c));return row?receiptResult(c,row):null;},
    // Exclude only before a permit exists, even if an authenticated command has expired. The tombstone is irrevocable.
    exclude(command){const c=verify(command),p=c.payload,sha=hash(c);return tx(()=>{
      const row=existing(c,sha);if(row)return receiptResult(c,row);
      const prior=previous.get(p.job.plan,p.job.start);
      if(prior&&(prior.attempt>=p.job.attempt||!['failed','not-submitted'].includes(prior.outcome)))throw Error('Conflicting shard attempt');
      const receipt=signed(p.key,sha,'not-submitted',0,null);add(c,sha,null,'not-submitted',receipt,0);
      return {execute:false,reason:'not-submitted',receipt,promotionAuthorized:false};
    });},
    // Trusted internal executor only. Actual charges remain reportable after the original deadline; a nonzero charge halts new work.
    finish(command,permit,{outcome,actualMicros,artifactSha256=null}={}){
      const c=verify(command),p=c.payload,sha=hash(c);
      if(!uuid(permit)||!['passed','failed'].includes(outcome)||!int(actualMicros,0,1_000_000_000_000)||
          (outcome==='passed'?!hex(artifactSha256):artifactSha256!==null))throw Error('Invalid execution result');
      return tx(()=>{const row=existing(c,sha);if(!row||row.permit_digest!==digest(permit))throw Error('Execution permit not recognized');
        const receipt=signed(p.key,sha,outcome,actualMicros,artifactSha256);
        if(row.outcome!=='submitted'){if(row.receipt!==JSON.stringify(receipt))throw Error('Conflicting execution result');return receiptResult(c,row);}
        db.prepare('UPDATE synthetic_execution_job SET outcome=?,receipt=?,actual=? WHERE key=?').run(outcome,JSON.stringify(receipt),actualMicros,p.key);
        return {execute:false,reason:outcome,receipt,promotionAuthorized:false};});
    },
  };
}
