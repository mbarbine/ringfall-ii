// tools/refinement-cycle.mjs — Analyze a private export and emit a pinned schedule receipt.
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { analyzeRefinement } from './refinement-cohorts.mjs';
import { createCycle, claimJobs, settleJob } from './refinement-schedule.mjs';

const {values}=parseArgs({options:{input:{type:'string'},output:{type:'string'},slot:{type:'string'}},strict:true});
if(!values.input||!values.output||!values.slot)throw Error('Usage: node tools/refinement-cycle.mjs --input private-dataset.json --output receipt.json --slot <UTC ISO time>');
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
const report=analyzeRefinement(dataset),finishedAt=Date.now();
if(job?.id!=='analysis'||!settleJob(schedule,{id:job.id,token:job.token,now:finishedAt,outcome:'pass',receiptSha256:hash(JSON.stringify(report))}))throw Error('Analysis ledger failed');
const receipt={schema:1,datasetSha256,report,schedule,startedAt,finishedAt,promotionAuthorized:false};
const out=await open(output,'wx',0o600);try{await out.writeFile(JSON.stringify(receipt,null,2)+'\n');}finally{await out.close();}
console.log(JSON.stringify({datasetSha256,cycle:schedule.id,uniqueRecords:report.uniqueRecords,proposals:report.hypotheses.length,output,promotionAuthorized:false}));
