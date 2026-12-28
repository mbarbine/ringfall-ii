// tools/refinement-runner.mjs — Execute a bounded native evaluation job from a pinned checkout.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { openSync, closeSync, constants, mkdirSync, rmdirSync, fstatSync, readSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { RefinementLedger } from './refinement-ledger.mjs';

const commands = Object.freeze({
  'baseline-balance': slot => ['tools/balance-harness.mjs', '--gate', '--seed-base', String(seedBaseForSlot(slot))],
  // Preserve the established reciprocal regression matrix; it is not a fresh holdout.
  'baseline-reciprocal': () => ['tools/fight-lab-reciprocal.mjs', '--policy', 'variety', '--gate'],
});
export function seedBaseForSlot(slot) {
  const interval=6*60*60*1000;
  if(!Number.isSafeInteger(slot)||slot<0||slot%interval!==0)throw Error('Invalid seed slot');
  // Reserve 20,000 seeds per UTC slot; retries and paired revisions reuse the same slice.
  return 1000000+(slot/interval%100000)*20000;
}
// Inspect Git under the same bounded environment as the native child so ambient
// repository, ref-namespace and config overrides cannot change provenance checks.
const git = (cwd,...args)=>execFileSync('git',['--no-replace-objects','-C',cwd,...args],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024,env:nativeEvaluationEnv()}).trim();
// Pin log bytes to the original private descriptor, and require the published
// pathname to still identify that file. Unverifiable logs cannot support a pass.
function digestLog(fd,file){
  const before=fstatSync(fd),privateFile=s=>s.isFile()&&s.nlink===1&&(s.mode&0o077)===0;
  const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
  if(!privateFile(before)||!Number.isSafeInteger(before.size)||!same(before,lstatSync(file)))throw Error('Invalid private baseline log');
  const h=createHash('sha256'),buffer=Buffer.allocUnsafe(64*1024);let bytes=0;
  while(bytes<before.size){const n=readSync(fd,buffer,0,Math.min(buffer.length,before.size-bytes),bytes);if(n===0)throw Error('Baseline log truncated');h.update(buffer.subarray(0,n));bytes+=n;}
  const after=fstatSync(fd),path=lstatSync(file);
  if(!privateFile(after)||!privateFile(path)||!same(before,after)||!same(after,path))throw Error('Baseline log changed during inspection');
  return {sha256:h.digest('hex'),bytes};
}
const outside=(root,file)=>{const r=relative(root,file);return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);};
// Resolve the nearest existing ancestor as well as existing leaves; a lexical
// sibling may otherwise redirect private logs into ignored deployment paths.
function entry(file){try{return lstatSync(file);}catch(e){if(e.code!=='ENOENT')throw e;return null;}}
function externalLocation(root,file){
  if(!outside(root,file))throw Error('Private ledger and evidence must be outside checkout');
  let current=file;const tail=[];
  while(!entry(current)){tail.unshift(basename(current));current=dirname(current);}
  const canonical=join(realpathSync(current),...tail);
  if(!outside(root,canonical))throw Error('Private ledger and evidence must be outside checkout');
  return canonical;
}
function privateLedger(root,file){
  const canonical=externalLocation(root,file),info=entry(file);
  if(!info?.isFile()||info.nlink!==1||(info.mode&0o077)!==0)throw Error('Private regular ledger file required');
  return canonical;
}
function privateDirectory(root,file){
  const canonical=externalLocation(root,file),info=entry(file);
  if(info&&(!info.isDirectory()||(info.mode&0o077)!==0))throw Error('Private nonsymlink evidence directory required');
  mkdirSync(canonical,{recursive:true,mode:0o700});
  const created=entry(canonical);
  if(!created?.isDirectory()||(created.mode&0o077)!==0||!outside(root,realpathSync(canonical)))throw Error('Private external evidence directory required');
  return canonical;
}
// Compare actual executable-source bytes with the original Git tree, not a
// clean-filtered view or cached stat data. Keep large presentation assets out
// of this repeated native pre/post check; their full inventory is separate.
function nativeSourceBytesMatch(root,revision){
  if(!/^[a-f0-9]{40}$/.test(revision))return false;
  const records=git(root,'ls-tree','-rlz',revision,'--','src','tools','edge','scripts','package.json','package-lock.json').split('\0').filter(Boolean);
  if(!records.length)return false;
  for(const record of records){
    const tab=record.indexOf('\t'),match=/^(100644|100755) blob ([a-f0-9]{40}) +([0-9]+)$/.exec(record.slice(0,tab));
    if(tab<0||!match)return false;
    const file=join(root,record.slice(tab+1)),size=Number(match[3]);
    const info=entry(file);
    if(!Number.isSafeInteger(size)||!info?.isFile()||info.size!==size)return false;
    const bytes=readFileSync(file);
    if(bytes.length!==size||createHash('sha1').update(`blob ${size}\0`).update(bytes).digest('hex')!==match[2])return false;
  }
  return true;
}
// Git status alone can hide modified tracked authority behind index flags or a stale filesystem monitor.
export function isExactSyntheticCheckout(root,revision){
  if(git(root,'rev-parse','--show-toplevel')!==root||git(root,'rev-parse','HEAD')!==revision)return false;
  // Replacement refs can resolve the pinned commit ID to different source bytes.
  // Reject them rather than allowing the evaluator and provenance checks to see different histories.
  if(git(root,'replace','-l')!=='')return false;
  const entries=git(root,'ls-files','-v','-z').split('\0');
  if(entries.some(entry=>/^[a-zS] /.test(entry)))return false;
  return git(root,'-c','core.fsmonitor=false','-c','core.untrackedCache=false','-c','core.ignoreStat=false','status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none')===''&&nativeSourceBytesMatch(root,revision);
}
// Match the signed provider runner's minimal native child environment. Do not
// inherit preload/loader options, module lookup overrides or ambient secrets.
export function nativeEvaluationEnv(){
  const env={PATH:process.env.PATH??'',LANG:'C',TZ:'UTC'};
  if(process.platform==='win32'&&process.env.SystemRoot)env.SystemRoot=process.env.SystemRoot;
  return env;
}
export async function runNext({root,db,cycle,outputDir,timeoutMs=25*60*1000}){
  root=realpathSync(resolve(root));db=resolve(db);outputDir=resolve(outputDir);
  const [major,minor]=process.versions.node.split('.').map(Number);
  if(major<22||(major===22&&minor<19))throw Error('Supported Node >=22.19.0 required');
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>25*60*1000)throw Error('Invalid native timeout');
  if(git(root,'rev-parse','--show-toplevel')!==root)throw Error('Exact checkout root required');
  // Keep private evidence out of the source tree, including ignored deployment files.
  if(!outside(root,db)||!outside(root,outputDir))throw Error('Ledger and evidence must be outside the checkout');
  const lock=join(root,'.frwf-checkout.lock');mkdirSync(lock);
  let ledger,out,err;
  try{
    ledger=new RefinementLedger(privateLedger(root,db));const state=ledger.get(cycle);
    if(!state||!isExactSyntheticCheckout(root,state.revision))throw Error('Unknown cycle or dirty/mismatched checkout');
    const output=privateDirectory(root,outputDir);
    const cycleDir=privateDirectory(root,join(output,createHash('sha256').update(cycle).digest('hex')));
    const claims=ledger.claim(cycle);
    if(!claims.length)return {status:'idle',cycle,promotionAuthorized:false};
    if(claims.length!==1||!Object.hasOwn(commands,claims[0].id))throw Error('Unexpected claim; preserve lease for investigation');
    const job=claims[0],args=commands[job.id](state.slot),dir=join(cycleDir,job.id+'-'+job.attempt+'-'+job.token);
    mkdirSync(dir,{mode:0o700});
    const stdout=join(dir,'stdout.log'),stderr=join(dir,'stderr.log'),receiptPath=join(dir,'receipt.json');
    const startedAt=Date.now(),limit=Math.min(timeoutMs,job.leaseUntil-startedAt-10000);
    if(limit<=0)throw Error('Insufficient remaining lease');
    let result,stdoutDigest=null,stderrDigest=null;
    out=openSync(stdout,'wx+',0o600);err=openSync(stderr,'wx+',0o600);
    result=spawnSync(process.execPath,args,{cwd:root,stdio:['ignore',out,err],timeout:limit,killSignal:'SIGKILL',env:{...nativeEvaluationEnv(),FRWF_DEPLOY_LOCK:'held'}});
    try{stdoutDigest=digestLog(out,stdout);}catch{/* Fail closed; retain the original subprocess outcome. */}
    try{stderrDigest=digestLog(err,stderr);}catch{/* Same requirement for stderr. */}
    const finishedAt=Date.now();
    // Preserve the subprocess receipt even when postflight Git/source inspection throws.
    let identityPreserved=false,identityInspectionFailed=false;
    try{identityPreserved=isExactSyntheticCheckout(root,state.revision);}catch{identityInspectionFailed=true;}
    const logIntegrityPreserved=stdoutDigest!==null&&stderrDigest!==null;
    const pass=result.status===0&&!result.error&&identityPreserved&&logIntegrityPreserved&&finishedAt<job.leaseUntil;
    const receipt={schema:1,kind:'native-refinement-baseline',cycle,revision:state.revision,job:job.id,attempt:job.attempt,args,node:process.version,startedAt,finishedAt,exitCode:result.status,signal:result.signal,errorCode:result.error?.code??null,identityPreserved,identityInspectionFailed,outcome:pass?'pass':'fail',stdout:stdoutDigest,stderr:stderrDigest,logIntegrityPreserved,promotionAuthorized:false};
    const receiptBytes=Buffer.from(JSON.stringify(receipt,null,2)+'\n');
    const receiptSha256=createHash('sha256').update(receiptBytes).digest('hex');
    await writeFile(receiptPath,receiptBytes,{flag:'wx',mode:0o600});
    // Never settle an outcome using a different or non-private published receipt.
    // Leave the lease recoverable if evidence publication cannot be verified.
    const receiptFd=openSync(receiptPath,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try{
      const published=digestLog(receiptFd,receiptPath);
      if(published.sha256!==receiptSha256||published.bytes!==receiptBytes.length)throw Error('Published baseline receipt differs from computed receipt');
    }finally{closeSync(receiptFd);}
    // Bind every admitted log digest to the original descriptor through publication.
    // A late mutation leaves the lease unsettled rather than recording stale evidence.
    for(const [fd,file,expected] of [[out,stdout,stdoutDigest],[err,stderr,stderrDigest]]){
      if(expected===null)continue;
      const actual=digestLog(fd,file);
      if(actual.sha256!==expected.sha256||actual.bytes!==expected.bytes)throw Error('Baseline log changed before settlement');
    }
    const recorded=ledger.settle(cycle,{id:job.id,token:job.token,now:Date.now(),outcome:receipt.outcome,receiptSha256});
    return {status:recorded?receipt.outcome:'stale-receipt',cycle,job:job.id,receipt:receiptPath,promotionAuthorized:false};
  }finally{try{if(err!==undefined)closeSync(err);}finally{try{if(out!==undefined)closeSync(out);}finally{ledger?.close();rmdirSync(lock);}}}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values:v}=parseArgs({strict:true,options:{root:{type:'string'},db:{type:'string'},cycle:{type:'string'},output:{type:'string'}}});
  if(!v.root||!v.db||!v.cycle||!v.output)throw Error('Usage: --root CHECKOUT --db FILE --cycle ID --output PRIVATE_DIR');
  const result=await runNext({root:v.root,db:v.db,cycle:v.cycle,outputDir:v.output});console.log(JSON.stringify(result,null,2));
  if(!['pass','idle'].includes(result.status))process.exitCode=1;
}
