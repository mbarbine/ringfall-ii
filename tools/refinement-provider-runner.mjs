// tools/refinement-provider-runner.mjs — Run an admitted synthetic shard in a pinned local checkout.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { closeSync, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { constants } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { authenticateSyntheticCommand, authenticateSyntheticReceipt, verifySyntheticCommand } from './refinement-provider-dispatch.mjs';
import { createProxyPlan, isExactSyntheticCheckout } from './refinement-proxy-export.mjs';
import { verifiedShard } from './refinement-proxy-dispatch.mjs';

const MAX_SHARD = 1024 * 1024, MAX_LOG = 256 * 1024, MAX_RUN = 25 * 60 * 1000;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const outside = (root,path) => { const r=relative(root,path); return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r); };
export { isExactSyntheticCheckout };
function writePrivate(path,bytes){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}}
function readBoundedPrivate(path,limit,invalid,oversized){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{const info=fstatSync(fd,{bigint:true});
    // A second hard link can retain private evidence outside its intended journal.
    if(!info.isFile()||info.nlink!==1n||(info.mode&0o077n)!==0n||info.size>BigInt(limit))throw Error(invalid);
    const buffer=Buffer.allocUnsafe(limit+1);let size=0;
    while(size<buffer.length){const n=readSync(fd,buffer,size,buffer.length-size,null);if(n===0)break;size+=n;}
    if(size>limit)throw Error(oversized);
    const after=fstatSync(fd,{bigint:true});
    if(!after.isFile()||after.nlink!==1n||BigInt(size)!==info.size||
      !['dev','ino','mode','nlink','size','mtimeNs','ctimeNs'].every(key=>info[key]===after[key]))throw Error(invalid);
    return buffer.subarray(0,size);
  }finally{closeSync(fd);}
}
function readShard(path){return readBoundedPrivate(path,MAX_SHARD,'Invalid shard artifact','Shard exceeds budget');}
const json = value => JSON.stringify(value)+'\n';
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const exact = (value,keys) => value!==null && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length===keys.length && keys.every(k=>Object.hasOwn(value,k));
const clock = value => Number.isSafeInteger(value) && value>=0;
const hex = value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
function privateDirectory(dir,expected){const info=lstatSync(dir,{bigint:true});if(!info.isDirectory()||(info.mode&0o077n)!==0n)throw Error('Private nonsymlink journal directory required');if(expected&&(info.dev!==expected.dev||info.ino!==expected.ino))throw Error('Execution journal directory identity changed');return info;}
function syncDirectory(dir){if(process.platform==='win32')return;const fd=openSync(dir,constants.O_RDONLY);try{fsyncSync(fd);}finally{closeSync(fd);}}
function readPrivate(path,limit){return readBoundedPrivate(path,limit,'Invalid private recovery journal','Recovery journal exceeds budget');}
// Rebind the bytes already inspected at callback/settlement boundaries, not just directory identity.
function checkEvidence(dir,entries,artifactSha256){
  for(const [name,limit,sha256] of entries)if(digest(readPrivate(join(dir,name),limit))!==sha256)throw Error('Execution journal evidence changed: '+name);
  if(artifactSha256!==null&&digest(readShard(join(dir,'shard.json')))!==artifactSha256)throw Error('Execution journal evidence changed: shard.json');
  try{lstatSync(join(dir,'unresolved.json'));throw Error('Execution outcome unresolved');}catch(error){if(error.code!=='ENOENT')throw error;}
}
function receiptFile(dir,receipt){const file=join(dir,'receipt.json'),bytes=Buffer.from(json(receipt));try{writePrivate(file,bytes);}catch(error){if(error.code!=='EEXIST'||!readPrivate(file,MAX_SHARD).equals(bytes))throw error;}syncDirectory(dir);}
function canonicalPlan(plan,p){const canonical=createProxyPlan(plan);if(!same(plan,canonical)||canonical.planSha256!==p.job.plan||canonical.revision!==p.revision||canonical.pairs.length!==1380)throw Error('Exact signed synthetic plan required');return canonical;}
function checkedArtifact(path,plan,job){const bytes=readShard(path);if(verifiedShard(plan,job,bytes)?.status!=='passed')throw Error('Invalid shard artifact');return digest(bytes);}
function context(command,commandPublicKey,provider,outputDir){const c=authenticateSyntheticCommand(command,{publicKey:commandPublicKey,provider}),p=c.payload;const root=realpathSync(fileURLToPath(new URL('../',import.meta.url))),output=realpathSync(outputDir);if(!outside(root,output)||!statSync(output).isDirectory()||(statSync(output).mode&0o077)!==0||!isExactSyntheticCheckout(root,p.revision))throw Error('Exact clean checkout and private external output required');return {c,p,root,output};}


// The caller owns the private durable execution ledger. Do not expose its internal permit or journal.
// This runner launches only the repository's native synthetic exporter, never a paid or remote provider.
export function runSyntheticProviderShard({ledger,command,commandPublicKey,provider,plan,outputDir,now=Date.now,timeoutMs=MAX_RUN}){
  if(!['admit','lookup','finish'].every(k=>typeof ledger?.[k]==='function')||typeof now!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>MAX_RUN)throw Error('Invalid local runner configuration');
  const c=authenticateSyntheticCommand(command,{publicKey:commandPublicKey,provider}),p=c.payload,j=p.job;
  // A replayed delivery only retrieves its receipt, including after expiry. Never start a second child.
  const previous=ledger.lookup(c);if(previous)return {status:previous.reason,receipt:previous.receipt,promotionAuthorized:false};
  const checkedAt=now();
  verifySyntheticCommand(c,{publicKey:commandPublicKey,provider,now:checkedAt});
  const {root,output}=context(c,commandPublicKey,provider,outputDir);
  const canonical=canonicalPlan(plan,p);
  const planBytes=json(canonical);if(Buffer.byteLength(planBytes)>16*MAX_SHARD)throw Error('Plan exceeds budget');
  const outputIdentity=privateDirectory(output);
  const admission=ledger.admit(c);
  if(!admission.execute)return {status:admission.reason,receipt:admission.receipt??null,promotionAuthorized:false};
  const dir=join(output,p.key),planFile=join(dir,'plan.json'),shardFile=join(dir,'shard.json');
  // A durable private journal preserves the original permit for trusted manual reconciliation after a crash.
  // Exclusive creation prevents overwriting a previous attempt; failures leave the admission unresolved.
  privateDirectory(output,outputIdentity);
  mkdirSync(dir,{mode:0o700});
  const attemptIdentity=privateDirectory(dir);
  syncDirectory(output);
  const admissionBytes=json({schema:1,command:c,permit:admission.permit,receipt:admission.receipt});
  writePrivate(join(dir,'admission.json'),admissionBytes);
  writePrivate(planFile,planBytes);
  syncDirectory(dir);
  privateDirectory(output,outputIdentity);privateDirectory(dir,attemptIdentity);
  const startedAt=now();
  if(startedAt<checkedAt)throw Error('Execution clock regressed');
  verifySyntheticCommand(c,{publicKey:commandPublicKey,provider,now:startedAt});
  const limit=Math.min(timeoutMs,j.leaseUntil-startedAt);
  if(limit<1)throw Error('No execution time remains');
  // The start-clock callback may invalidate the source pin before the child starts.
  if(!isExactSyntheticCheckout(root,p.revision))throw Error('Checkout changed before execution');
  // Do not propagate API keys, NODE_OPTIONS, deployment secrets or other ambient credentials to the child.
  const env={PATH:process.env.PATH??'',LANG:'C',TZ:'UTC'};
  if(process.platform==='win32'&&process.env.SystemRoot)env.SystemRoot=process.env.SystemRoot;
  const result=spawnSync(process.execPath,['tools/refinement-proxy-export.mjs','--action','run','--plan',planFile,'--start',String(j.start),'--count',String(j.count),'--output',shardFile],{cwd:root,env,timeout:limit,maxBuffer:MAX_LOG,killSignal:'SIGKILL',stdio:['ignore','pipe','pipe']});
  // The child must not invalidate the durable admission journal before settlement.
  // A compromised journal leaves the original permit unresolved for operator review.
  privateDirectory(output,outputIdentity);privateDirectory(dir,attemptIdentity);
  if(!readPrivate(planFile,16*MAX_SHARD).equals(Buffer.from(planBytes))||
    !readPrivate(join(dir,'admission.json'),MAX_SHARD).equals(Buffer.from(admissionBytes)))throw Error('Execution journal changed before settlement');
  // Only the runner may publish terminal markers; even a dangling link is a conflict.
  for(const name of ['stdout.log','stderr.log','unresolved.json','result.json','receipt.json']){
    try{lstatSync(join(dir,name));throw Error('Unexpected execution journal entry: '+name);}catch(error){if(error.code!=='ENOENT')throw error;}
  }
  // If launch/termination is ambiguous, do not settle or retry. A trusted operator must reconcile the journal.
  // Keep exact captured bytes, including invalid UTF-8 and partial timeout output.
  const stdout=result.stdout??Buffer.alloc(0),stderr=result.stderr??Buffer.alloc(0);
  writePrivate(join(dir,'stdout.log'),stdout);writePrivate(join(dir,'stderr.log'),stderr);
  if(result.error||result.signal||!Number.isInteger(result.status)){
    writePrivate(join(dir,'unresolved.json'),json({schema:1,commandKey:p.key,exitCode:result.status,signal:result.signal,errorCode:result.error?.code??null,promotionAuthorized:false}));
    throw Error('Local execution outcome unresolved');
  }
  const finishedAt=now();let artifactSha256=null;
  privateDirectory(output,outputIdentity);privateDirectory(dir,attemptIdentity);
  if(result.status===0&&Number.isSafeInteger(finishedAt)&&finishedAt>=startedAt&&finishedAt<j.leaseUntil&&isExactSyntheticCheckout(root,p.revision)){
    try{artifactSha256=checkedArtifact(shardFile,canonical,j);}catch{/* A malformed or absent artifact never qualifies. */}
  }
  const verifiedAt=now();
  if(!clock(finishedAt)||!clock(verifiedAt)||finishedAt<startedAt||verifiedAt<finishedAt)throw Error('Execution clock invalid or regressed');
  if(verifiedAt>=j.leaseUntil)artifactSha256=null;
  const outcome=artifactSha256===null?'failed':'passed';
  // A passing shard must remain bound to the exact source after the final clock callback.
  if(outcome==='passed'&&!isExactSyntheticCheckout(root,p.revision))throw Error('Checkout changed before settlement');
  privateDirectory(output,outputIdentity);privateDirectory(dir,attemptIdentity);
  // Fixed local exporter, no provider transport or external charge. Persist evidence before terminal settlement.
  const resultBytes=json({schema:2,revision:p.revision,commandKey:p.key,commandSha256:digest(JSON.stringify(c)),node:process.version,startedAt,finishedAt,verifiedAt,exitCode:result.status,outcome,artifactSha256,stdoutSha256:digest(stdout),stderrSha256:digest(stderr),promotionAuthorized:false});
  const evidence=[['plan.json',16*MAX_SHARD,digest(planBytes)],['admission.json',MAX_SHARD,digest(admissionBytes)],['stdout.log',3*MAX_LOG,digest(stdout)],['stderr.log',3*MAX_LOG,digest(stderr)]];
  checkEvidence(dir,evidence,artifactSha256);
  writePrivate(join(dir,'result.json'),resultBytes);
  evidence.push(['result.json',MAX_SHARD,digest(resultBytes)]);
  syncDirectory(dir);
  privateDirectory(output,outputIdentity);privateDirectory(dir,attemptIdentity);
  checkEvidence(dir,evidence,artifactSha256);
  const terminal=ledger.finish(c,admission.permit,{outcome,actualMicros:0,artifactSha256});
  // Preserve a settled ledger result, but do not publish passing evidence from a changed checkout or journal.
  if(outcome==='passed'&&!isExactSyntheticCheckout(root,p.revision))throw Error('Checkout changed during settlement');
  privateDirectory(output,outputIdentity);privateDirectory(dir,attemptIdentity);
  checkEvidence(dir,evidence,artifactSha256);
  receiptFile(dir,terminal.receipt);
  privateDirectory(output,outputIdentity);privateDirectory(dir,attemptIdentity);
  return {status:outcome,receipt:terminal.receipt,artifact:artifactSha256===null?null:shardFile,promotionAuthorized:false};
}

// Validate the existing terminal journal without mutating the execution ledger.
function inspectTerminalJournal({ledger,command,commandPublicKey,provider,plan,outputDir,now=Date.now}){
  if(typeof ledger?.lookup!=='function'||typeof now!=='function')throw Error('Invalid recovery configuration');
  const {c,p,root,output}=context(command,commandPublicKey,provider,outputDir),j=p.job;
  if(p.maxCostMicros!==0)throw Error('Only zero-cost local execution is recoverable');
  const outputIdentity=privateDirectory(output);
  const current=ledger.lookup(c);
  if(!current||!['submitted','passed','failed'].includes(current.reason))throw Error('Existing execution permit required');
  const dir=join(output,p.key),attemptIdentity=privateDirectory(dir);
  const checkDirectories=()=>{privateDirectory(output,outputIdentity);privateDirectory(dir,attemptIdentity);};
  checkDirectories();
  const canonical=canonicalPlan(plan,p);
  const planBytes=readPrivate(join(dir,'plan.json'),16*MAX_SHARD);
  if(!same(JSON.parse(planBytes),canonical))throw Error('Journal plan identity mismatch');
  const admissionBytes=readPrivate(join(dir,'admission.json'),MAX_SHARD),resultBytes=readPrivate(join(dir,'result.json'),MAX_SHARD);
  const admission=JSON.parse(admissionBytes),result=JSON.parse(resultBytes);
  const commandSha256=digest(JSON.stringify(c));
  if(!exact(admission,['schema','command','permit','receipt'])||admission.schema!==1||!same(admission.command,c)||typeof admission.permit!=='string'||admission.receipt?.payload?.outcome!=='submitted'||admission.receipt.payload.key!==p.key||admission.receipt.payload.commandSha256!==commandSha256)throw Error('Admission journal identity mismatch');
  if(current.reason==='submitted'&&!same(current.receipt,admission.receipt))throw Error('Admission journal receipt mismatch');
  const observed=now();
  checkDirectories();
  if(!exact(result,['schema','revision','commandKey','commandSha256','node','startedAt','finishedAt','verifiedAt','exitCode','outcome','artifactSha256','stdoutSha256','stderrSha256','promotionAuthorized'])||result.schema!==2||result.revision!==p.revision||result.commandKey!==p.key||result.commandSha256!==commandSha256||typeof result.node!=='string'||!/^v\d+\.\d+\.\d+$/.test(result.node)||!clock(result.startedAt)||result.startedAt>=j.leaseUntil||!clock(result.finishedAt)||result.finishedAt<result.startedAt||!clock(result.verifiedAt)||result.verifiedAt<result.finishedAt||!clock(observed)||observed<result.verifiedAt||!Number.isSafeInteger(result.exitCode)||!['passed','failed'].includes(result.outcome)||result.promotionAuthorized!==false||!hex(result.stdoutSha256)||!hex(result.stderrSha256)||(result.outcome==='passed'?(result.exitCode!==0||result.verifiedAt>=j.leaseUntil||!hex(result.artifactSha256)):result.artifactSha256!==null))throw Error('Invalid terminal recovery journal');
  // No result is recoverable from an ambiguous execution, even if a shard exists.
  try{lstatSync(join(dir,'unresolved.json'));throw Error('Execution outcome unresolved');}catch(error){if(error.code!=='ENOENT')throw error;}
  for(const name of ['stdout','stderr'])if(digest(readPrivate(join(dir,name+'.log'),3*MAX_LOG))!==result[name+'Sha256'])throw Error('Recovery log digest mismatch');
  const artifact=result.outcome==='passed'?join(dir,'shard.json'):null;
  if(artifact&&checkedArtifact(artifact,canonical,j)!==result.artifactSha256)throw Error('Recovery artifact digest mismatch');
  if(!isExactSyntheticCheckout(root,p.revision))throw Error('Checkout changed during recovery');
  // Check any already-published receipt before mutating the ledger; it must be the existing terminal receipt.
  let published=false;
  try{const bytes=readPrivate(join(dir,'receipt.json'),MAX_SHARD);if(current.reason==='submitted'||!bytes.equals(Buffer.from(json(current.receipt))))throw Error('Conflicting published receipt');published=true;}catch(error){if(error.code!=='ENOENT')throw error;}
  const evidence=[['plan.json',16*MAX_SHARD,digest(planBytes)],['admission.json',MAX_SHARD,digest(admissionBytes)],['result.json',MAX_SHARD,digest(resultBytes)],['stdout.log',3*MAX_LOG,result.stdoutSha256],['stderr.log',3*MAX_LOG,result.stderrSha256]];
  const checkJournal=()=>{checkDirectories();checkEvidence(dir,evidence,result.artifactSha256);checkDirectories();};
  checkJournal();
  return {c,current,admission,result,artifact,dir,published,checkJournal,root};
}

// Explicit trusted-operator recovery: never launch a child or issue another permit.
// The journal is trusted local state, not a signed assertion of native provenance.
export function recoverSyntheticProviderShard(options){
  const {ledger}=options;
  if(typeof ledger?.finish!=='function')throw Error('Invalid recovery configuration');
  const {c,admission,result,artifact,dir,checkJournal,root}=inspectTerminalJournal(options);
  checkJournal();
  const terminal=ledger.finish(c,admission.permit,{outcome:result.outcome,actualMicros:0,artifactSha256:result.artifactSha256});
  if(!isExactSyntheticCheckout(root,c.payload.revision))throw Error('Checkout changed during settlement');
  checkJournal();
  receiptFile(dir,terminal.receipt);
  checkJournal();
  return {status:result.outcome,receipt:terminal.receipt,artifact,promotionAuthorized:false};
}

// Read-only assembly check: independently authenticate both receipts and bind the
// terminal journal to the permit recorded by the trusted execution ledger.
export function verifyCompletedSyntheticProviderShard({receiptPublicKey,permitSha256,...options}){
  const {c,current,admission,result,artifact,published,checkJournal}=inspectTerminalJournal(options);
  if(current.reason!=='passed'||result.outcome!=='passed'||!published||!hex(permitSha256)||digest(admission.permit)!==permitSha256)throw Error('Completed private execution journal required');
  const keys={provider:options.provider,commandPublicKey:options.commandPublicKey,receiptPublicKey};
  const initial=authenticateSyntheticReceipt(c,admission.receipt,keys),terminal=authenticateSyntheticReceipt(c,current.receipt,keys);
  const receipt=terminal.receipt.payload;
  if(initial.receipt.payload.outcome!=='submitted'||receipt.outcome!=='passed'||receipt.actualMicros!==0||receipt.artifactSha256!==result.artifactSha256)throw Error('Terminal execution receipt mismatch');
  checkJournal();
  return {artifact,artifactSha256:result.artifactSha256,commandSha256:result.commandSha256,receiptSha256:terminal.receiptSha256,journalSha256:digest(JSON.stringify(result)),startedAt:result.startedAt,verifiedAt:result.verifiedAt};
}
