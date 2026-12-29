// tools/refinement-cycle.mjs — Analyze a private export and emit a pinned schedule receipt.
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, mkdtempSync, openSync, readSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { analyzeAdmittedRefinement } from './refinement-replay-admission.mjs';
import { createCycle, claimJobs, settleJob } from './refinement-schedule.mjs';

const root=realpathSync(fileURLToPath(new URL('../',import.meta.url))), MAX_INPUT=16*1024*1024;
const hash=value=>createHash('sha256').update(value).digest('hex');
function privatePath(path){
  const file=resolve(path),parent=realpathSync(dirname(file)),target=join(parent,basename(file)),r=relative(root,target),info=lstatSync(parent);
  if(!(r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r))||!info.isDirectory()||(info.mode&0o077)!==0)throw Error('Private external directory required');
  return target;
}
function boundedRead(path,limit,privateInput){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=fstatSync(fd);
    if(!s.isFile()||s.size>limit||(privateInput&&((s.mode&0o077)!==0||s.nlink!==1)))throw Error('Private bounded input required');
    const bytes=Buffer.allocUnsafe(limit+1);let n=0;
    while(n<bytes.length){const count=readSync(fd,bytes,n,bytes.length-n,null);if(count===0)break;n+=count;}
    if(n>limit)throw Error('Input exceeds byte budget');
    return bytes.subarray(0,n);
  }finally{closeSync(fd);}
}
// Stage only the minimized aggregate, then publish exclusively after rechecking time.
// The directory is trusted private local state; this is not a hosted purge guarantee.
function publishReceipt(output,bytes,guard){
  const stage=mkdtempSync(join(dirname(output),'.refinement-')),file=join(stage,'receipt.json');
  let published=false;
  try{
    const fd=openSync(file,'wx',0o600);
    try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}
    guard();linkSync(file,output);published=true;guard();
  }catch(error){if(published)unlinkSync(output);throw error;}
  finally{rmSync(stage,{recursive:true,force:true});}
}
export function runRefinementCycle({input,output,slot,replayPublicKey,now=Date.now}={}){
  if(typeof input!=='string'||!input||typeof output!=='string'||!output||typeof now!=='function'||typeof slot!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(slot))throw Error('Explicit UTC slot, private input and output required');
  const scheduledAt=Date.parse(slot),source=privatePath(input),destination=privatePath(output),bytes=boundedRead(source,MAX_INPUT,true);
  let last=-1;
  const clock=()=>{const at=now();if(!Number.isSafeInteger(at)||at<0||at<last)throw Error('Analysis clock invalid or regressed');last=at;return at;};
  const startedAt=clock();
  if(!Number.isSafeInteger(scheduledAt)||scheduledAt>startedAt)throw Error('Invalid or future slot');
  // Reject invalid UTF-8 instead of silently replacing bytes; preserve the JSON BOM boundary.
  // Parser diagnostics can contain private replay content, so expose only a constant error.
  let dataset;
  try{dataset=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));}
  catch{throw Error('Invalid private dataset JSON');}
  const datasetSha256=hash(bytes),schedule=createCycle({revision:dataset.revision,datasetSha256,scheduledAt});
  const [job]=claimJobs(schedule,startedAt,['local-analysis-'+datasetSha256]);
  let publicKey=null;
  if(replayPublicKey){
    publicKey=boundedRead(resolve(replayPublicKey),16384,false).toString('utf8');
    if(!publicKey.trimStart().startsWith('-----BEGIN PUBLIC KEY-----'))throw Error('Public PEM key required');
  }
  const {report,deadline}=analyzeAdmittedRefinement(dataset,{publicKey,now:clock}),finishedAt=clock();
  if(deadline!==null&&finishedAt>=deadline)throw Error('Replay evidence expired before receipt');
  if(job?.id!=='analysis'||!settleJob(schedule,{id:job.id,token:job.token,now:finishedAt,outcome:'pass',receiptSha256:hash(JSON.stringify(report))}))throw Error('Analysis ledger failed');
  const receipt={schema:1,datasetSha256,report,schedule,startedAt,finishedAt,promotionAuthorized:false};
  publishReceipt(destination,JSON.stringify(receipt,null,2)+'\n',()=>{if(clock()>=(deadline??Infinity))throw Error('Replay evidence expired during publication');});
  return receipt;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values}=parseArgs({options:{input:{type:'string'},output:{type:'string'},slot:{type:'string'},'replay-public-key':{type:'string'}},strict:true});
  const {datasetSha256,report,schedule}=runRefinementCycle({input:values.input,output:values.output,slot:values.slot,replayPublicKey:values['replay-public-key']});
  console.log(JSON.stringify({datasetSha256,cycle:schedule.id,uniqueRecords:report.uniqueRecords,proposals:report.hypotheses.length,output:resolve(values.output),promotionAuthorized:false}));
}
