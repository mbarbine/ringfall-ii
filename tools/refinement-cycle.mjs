// tools/refinement-cycle.mjs — Analyze a private export and emit a pinned schedule receipt.
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { analyzeAdmittedRefinement } from './refinement-replay-admission.mjs';
import { createCycle, claimJobs, settleJob } from './refinement-schedule.mjs';

const {values}=parseArgs({options:{input:{type:'string'},output:{type:'string'},slot:{type:'string'},'replay-public-key':{type:'string'}},strict:true});
if(!values.input||!values.output||!values.slot)throw Error('Usage: node tools/refinement-cycle.mjs --input private-dataset.json --output receipt.json --slot <UTC ISO time> [--replay-public-key PUBLIC.pem]');
if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(values.slot))throw Error('Explicit UTC slot required');
const scheduledAt=Date.parse(values.slot),input=resolve(values.input),output=resolve(values.output);
const handle=await open(input,'r');
let bytes;
try {const size=(await handle.stat()).size;if(size>16*1024*1024)throw Error('Dataset exceeds 16 MiB');bytes=await handle.readFile();if(bytes.length>16*1024*1024)throw Error('Dataset exceeds 16 MiB');}finally{await handle.close();}
const hash=value=>createHash('sha256').update(value).digest('hex');
const startedAt=Date.now();
if(!Number.isSafeInteger(scheduledAt)||scheduledAt>startedAt)throw Error('Invalid or future slot');
const dataset=JSON.parse(bytes.toString('utf8')),datasetSha256=hash(bytes);
const schedule=createCycle({revision:dataset.revision,datasetSha256,scheduledAt});
const [job]=claimJobs(schedule,startedAt,['local-analysis-'+datasetSha256]);
let publicKey=null;
if(values['replay-public-key']){
  const key=await open(resolve(values['replay-public-key']),'r');
  try{if((await key.stat()).size>16384)throw Error('Public key exceeds budget');publicKey=await key.readFile('utf8');if(Buffer.byteLength(publicKey)>16384||!publicKey.trimStart().startsWith('-----BEGIN PUBLIC KEY-----'))throw Error('Public PEM key required');}
  finally{await key.close();}
}
const {report,deadline}=analyzeAdmittedRefinement(dataset,{publicKey}),finishedAt=Date.now();
if(deadline!==null&&finishedAt>=deadline)throw Error('Replay evidence expired before receipt');
if(job?.id!=='analysis'||!settleJob(schedule,{id:job.id,token:job.token,now:finishedAt,outcome:'pass',receiptSha256:hash(JSON.stringify(report))}))throw Error('Analysis ledger failed');
const receipt={schema:1,datasetSha256,report,schedule,startedAt,finishedAt,promotionAuthorized:false};
if(deadline!==null&&Date.now()>=deadline)throw Error('Replay evidence expired before publication');
const out=await open(output,'wx',0o600);try{await out.writeFile(JSON.stringify(receipt,null,2)+'\n');}finally{await out.close();}
console.log(JSON.stringify({datasetSha256,cycle:schedule.id,uniqueRecords:report.uniqueRecords,proposals:report.hypotheses.length,output,promotionAuthorized:false}));
