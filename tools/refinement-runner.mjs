// tools/refinement-runner.mjs — Execute a bounded native evaluation job from a pinned checkout.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { openSync, closeSync, mkdirSync, rmdirSync, createReadStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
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
const git = (cwd,...args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024}).trim();
const digest=async file=>{const h=createHash('sha256');let bytes=0;for await(const chunk of createReadStream(file)){h.update(chunk);bytes+=chunk.length;}return {sha256:h.digest('hex'),bytes};};
const outside=(root,file)=>{const r=relative(root,file);return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);};
function clean(root,revision){
  return git(root,'rev-parse','HEAD')===revision&&git(root,'status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none')==='';
}
export async function runNext({root,db,cycle,outputDir,timeoutMs=25*60*1000}){
  root=resolve(root);db=resolve(db);outputDir=resolve(outputDir);
  const [major,minor]=process.versions.node.split('.').map(Number);
  if(major<22||(major===22&&minor<19))throw Error('Supported Node >=22.19.0 required');
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>25*60*1000)throw Error('Invalid native timeout');
  if(git(root,'rev-parse','--show-toplevel')!==root)throw Error('Exact checkout root required');
  // Keep private evidence out of the source tree, including ignored deployment files.
  if(!outside(root,db)||!outside(root,outputDir))throw Error('Ledger and evidence must be outside the checkout');
  const lock=join(root,'.frwf-checkout.lock');mkdirSync(lock);
  let ledger;
  try{
    ledger=new RefinementLedger(db);const state=ledger.get(cycle);
    if(!state||!clean(root,state.revision))throw Error('Unknown cycle or dirty/mismatched checkout');
    const claims=ledger.claim(cycle);
    if(!claims.length)return {status:'idle',cycle,promotionAuthorized:false};
    if(claims.length!==1||!Object.hasOwn(commands,claims[0].id))throw Error('Unexpected claim; preserve lease for investigation');
    const job=claims[0],args=commands[job.id](state.slot),dir=join(outputDir,createHash('sha256').update(cycle).digest('hex'),job.id+'-'+job.attempt+'-'+job.token);
    mkdirSync(dirname(dir),{recursive:true,mode:0o700});mkdirSync(dir,{mode:0o700});
    const stdout=join(dir,'stdout.log'),stderr=join(dir,'stderr.log'),receiptPath=join(dir,'receipt.json');
    const startedAt=Date.now(),limit=Math.min(timeoutMs,job.leaseUntil-startedAt-10000);
    if(limit<=0)throw Error('Insufficient remaining lease');
    const out=openSync(stdout,'wx',0o600),err=openSync(stderr,'wx',0o600);
    let result;try{result=spawnSync(process.execPath,args,{cwd:root,stdio:['ignore',out,err],timeout:limit,killSignal:'SIGKILL',env:{...process.env,FRWF_DEPLOY_LOCK:'held'}});}finally{closeSync(out);closeSync(err);}
    const finishedAt=Date.now(),identityPreserved=clean(root,state.revision),pass=result.status===0&&!result.error&&identityPreserved&&finishedAt<job.leaseUntil;
    const receipt={schema:1,kind:'native-refinement-baseline',cycle,revision:state.revision,job:job.id,attempt:job.attempt,args,node:process.version,startedAt,finishedAt,exitCode:result.status,signal:result.signal,errorCode:result.error?.code??null,identityPreserved,outcome:pass?'pass':'fail',stdout:await digest(stdout),stderr:await digest(stderr),promotionAuthorized:false};
    await writeFile(receiptPath,JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});
    const recorded=ledger.settle(cycle,{id:job.id,token:job.token,now:Date.now(),outcome:receipt.outcome,receiptSha256:(await digest(receiptPath)).sha256});
    return {status:recorded?receipt.outcome:'stale-receipt',cycle,job:job.id,receipt:receiptPath,promotionAuthorized:false};
  }finally{ledger?.close();rmdirSync(lock);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values:v}=parseArgs({strict:true,options:{root:{type:'string'},db:{type:'string'},cycle:{type:'string'},output:{type:'string'}}});
  if(!v.root||!v.db||!v.cycle||!v.output)throw Error('Usage: --root CHECKOUT --db FILE --cycle ID --output PRIVATE_DIR');
  const result=await runNext({root:v.root,db:v.db,cycle:v.cycle,outputDir:v.output});console.log(JSON.stringify(result,null,2));
  if(!['pass','idle'].includes(result.status))process.exitCode=1;
}
