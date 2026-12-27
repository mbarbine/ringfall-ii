// tools/refinement-provider-runner.mjs — Run an admitted synthetic shard in a pinned local checkout.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { closeSync, fstatSync, fsyncSync, mkdirSync, openSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { constants } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { authenticateSyntheticCommand, verifySyntheticCommand } from './refinement-provider-dispatch.mjs';
import { createProxyPlan } from './refinement-proxy-export.mjs';
import { verifiedShard } from './refinement-proxy-dispatch.mjs';

const MAX_SHARD = 1024 * 1024, MAX_LOG = 256 * 1024, MAX_RUN = 25 * 60 * 1000;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (root,...args) => execFileSync('git',['-C',root,...args],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024}).trim();
const outside = (root,path) => { const r=relative(root,path); return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r); };
const clean = (root,revision) => git(root,'rev-parse','--show-toplevel')===root && git(root,'rev-parse','HEAD')===revision && git(root,'status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none')==='';
function writePrivate(path,bytes){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}}
function readShard(path){const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const info=fstatSync(fd);if(!info.isFile()||info.size>MAX_SHARD)throw Error('Invalid shard artifact');const bytes=readFileSync(fd);if(bytes.length>MAX_SHARD)throw Error('Shard exceeds budget');return bytes;}finally{closeSync(fd);}}
const json = value => JSON.stringify(value)+'\n';

// The caller owns the private durable execution ledger. Do not expose its internal permit or journal.
// This runner launches only the repository's native synthetic exporter, never a paid or remote provider.
export function runSyntheticProviderShard({ledger,command,commandPublicKey,provider,plan,outputDir,now=Date.now,timeoutMs=MAX_RUN}){
  if(!['admit','lookup','finish'].every(k=>typeof ledger?.[k]==='function')||typeof now!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>MAX_RUN)throw Error('Invalid local runner configuration');
  const c=authenticateSyntheticCommand(command,{publicKey:commandPublicKey,provider}),p=c.payload,j=p.job;
  // A replayed delivery only retrieves its receipt, including after expiry. Never start a second child.
  const previous=ledger.lookup(c);if(previous)return {status:previous.reason,receipt:previous.receipt,promotionAuthorized:false};
  const checkedAt=now();
  verifySyntheticCommand(c,{publicKey:commandPublicKey,provider,now:checkedAt});
  const root=realpathSync(fileURLToPath(new URL('../',import.meta.url))),output=realpathSync(outputDir);
  if(!outside(root,output)||!statSync(output).isDirectory()||(statSync(output).mode&0o077)!==0||!clean(root,p.revision))throw Error('Exact clean checkout and private external output required');
  const canonical=createProxyPlan(plan);
  if(JSON.stringify(plan)!==JSON.stringify(canonical)||canonical.planSha256!==j.plan||canonical.revision!==p.revision||canonical.pairs.length!==1380)throw Error('Exact signed synthetic plan required');
  const planBytes=json(canonical);if(Buffer.byteLength(planBytes)>16*MAX_SHARD)throw Error('Plan exceeds budget');
  const admission=ledger.admit(c);
  if(!admission.execute)return {status:admission.reason,receipt:admission.receipt??null,promotionAuthorized:false};
  const dir=join(output,p.key),planFile=join(dir,'plan.json'),shardFile=join(dir,'shard.json');
  // A durable private journal preserves the original permit for trusted manual reconciliation after a crash.
  // Exclusive creation prevents overwriting a previous attempt; failures leave the admission unresolved.
  mkdirSync(dir,{mode:0o700});
  writePrivate(join(dir,'admission.json'),json({schema:1,command:c,permit:admission.permit,receipt:admission.receipt}));
  writePrivate(planFile,planBytes);
  if(!clean(root,p.revision))throw Error('Checkout changed before execution');
  const startedAt=now();
  if(startedAt<checkedAt)throw Error('Execution clock regressed');
  verifySyntheticCommand(c,{publicKey:commandPublicKey,provider,now:startedAt});
  const limit=Math.min(timeoutMs,j.leaseUntil-startedAt);
  if(limit<1)throw Error('No execution time remains');
  // Do not propagate API keys, NODE_OPTIONS, deployment secrets or other ambient credentials to the child.
  const env={PATH:process.env.PATH??'',LANG:'C',TZ:'UTC'};
  if(process.platform==='win32'&&process.env.SystemRoot)env.SystemRoot=process.env.SystemRoot;
  const result=spawnSync(process.execPath,['tools/refinement-proxy-export.mjs','--action','run','--plan',planFile,'--start',String(j.start),'--count',String(j.count),'--output',shardFile],{cwd:root,env,encoding:'utf8',timeout:limit,maxBuffer:MAX_LOG,killSignal:'SIGKILL',stdio:['ignore','pipe','pipe']});
  // If launch/termination is ambiguous, do not settle or retry. A trusted operator must reconcile the journal.
  writePrivate(join(dir,'stdout.log'),result.stdout??'');writePrivate(join(dir,'stderr.log'),result.stderr??'');
  if(result.error||result.signal||!Number.isInteger(result.status)){
    writePrivate(join(dir,'unresolved.json'),json({schema:1,commandKey:p.key,exitCode:result.status,signal:result.signal,errorCode:result.error?.code??null,promotionAuthorized:false}));
    throw Error('Local execution outcome unresolved');
  }
  const finishedAt=now();let artifactSha256=null;
  if(result.status===0&&Number.isSafeInteger(finishedAt)&&finishedAt>=startedAt&&finishedAt<j.leaseUntil&&clean(root,p.revision)){
    try{const bytes=readShard(shardFile);if(verifiedShard(canonical,j,bytes)?.status==='passed')artifactSha256=digest(bytes);}catch{/* A malformed or absent artifact never qualifies. */}
  }
  const outcome=artifactSha256===null?'failed':'passed';
  // Fixed local exporter, no provider transport or external charge. Persist evidence before terminal settlement.
  writePrivate(join(dir,'result.json'),json({schema:1,revision:p.revision,commandKey:p.key,node:process.version,startedAt,finishedAt,exitCode:result.status,outcome,artifactSha256,promotionAuthorized:false}));
  const terminal=ledger.finish(c,admission.permit,{outcome,actualMicros:0,artifactSha256});
  writePrivate(join(dir,'receipt.json'),json(terminal.receipt));
  return {status:outcome,receipt:terminal.receipt,artifact:artifactSha256===null?null:shardFile,promotionAuthorized:false};
}
