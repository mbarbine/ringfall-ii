// One dedicated, completed, synthetic motion study. No arbitrary paths
// from manifests, recursive removal, model, media or holdout deletion.
import {lstat,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {privateJob,limited,json,hash} from '../dockyard/workspace.mjs';

const kind='frwf2.synthetic-study-retirement.v1';
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const digest=v=>hash(JSON.stringify(v));
const need=(ok,why)=>{if(!ok)throw Error('Study retirement: '+why);};
const identity=s=>[s.dev,s.ino,s.birthtimeMs];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const node=async dir=>identity(await lstat(await privateJob(dir)));
async function item(dir,name,max){
  const path=join(dir,name),s=await lstat(path);
  need(s.isFile()&&s.nlink===1&&s.size>0&&s.size<=max,'unexpected file');
  const bytes=await limited(path,max,true);
  const sha256=hash(bytes);
  let value;
  try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch{throw Error('Study retirement: malformed private record');}
  need(value&&typeof value==='object'&&!Array.isArray(value)&&
    [JSON.stringify(value),json(value),JSON.stringify(value,null,2)+'\n'].includes(bytes.toString()),
    'non-canonical private record');
  return {value,record:{name,node:identity(s),bytes:s.size,sha256}};
}

async function inspect(path){
  const root=await privateJob(path),registry=await privateJob(join(root,'registry'));
  const folders={root:await node(root),registry:await node(registry)};
  const top=(await readdir(root)).sort(),files=(await readdir(registry)).sort();
  need(top.includes('permit.json')&&top.includes('registry')&&top.every(f=>
    ['registry','permit.json','train.json','evaluation.json'].includes(f)),'use a dedicated study folder');
  need(files.length===3&&/^evaluation-[0-9a-f]{64}\.json$/.test(files[0])&&
    /^holdout-[0-9]{1,16}\.json$/.test(files[1])&&/^pin-[0-9a-f]{64}\.json$/.test(files[2]),
    'use one completed private registry');
  const remove=[];
  const read=async(folder,file,max)=>{
    const entry=await item(folder==='registry'?registry:root,file,max);
    remove.push({folder,...entry.record});
    return entry;
  };
  const {record:reservation,value:h}=await item(registry,files[1],1024);
  const {value:permit}=await read('root','permit.json',4096);
  const {value:m,record:pinFile}=await read('registry',files[2],4*1024*1024);
  const {value:e,record:reportFile}=await read('registry',files[0],4*1024*1024);
  const {sha256,sourceGroup,split,expiresAt,trainingApproved,reviewed,rightsRef}=permit;
  const grant={sha256,sourceGroup,split,expiresAt,trainingApproved,reviewed,rightsRef};
  need(Object.keys(permit).length===7&&hex(sha256)&&hex(sourceGroup)&&split==='development'&&
    trainingApproved===true&&reviewed===true&&typeof rightsRef==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(rightsRef)&&
    typeof expiresAt==='string'&&expiresAt.endsWith('Z')&&Number.isFinite(Date.parse(expiresAt)),'invalid permit');
  const motion=m.dataset?.motion,pin=pinFile.sha256,report=e.report;
  need(files[2]==='pin-'+pin+'.json'&&m.kind==='refinement-learning-pin'&&m.schema===1&&
    m.scope==='offline-shadow'&&m.persistentWeights===false&&m.modelBytes===null&&m.promotionAuthorized===false&&
    hex(m.modelSha256)&&/^[a-f0-9]{40}$/.test(m.revision)&&m.revision===m.plan?.revision&&
    Number.isSafeInteger(m.seed)&&m.seed>=0&&m.seed===m.plan.seed&&hex(m.plan.sha256)&&
    m.datasetSha256===digest(m.dataset)&&motion?.source==='engine-simulation'&&
    motion.sha256===sha256&&motion.sourceGroup===sourceGroup&&motion.expiresAt===expiresAt&&
    motion.permitSha256===digest(grant),'not a matching synthetic motion pin');
  need(files[1]==='holdout-'+m.seed+'.json'&&same(h,{pin,planSha256:m.plan.sha256,promotionAuthorized:false}),
    'independent reservation mismatch');
  need(files[0]==='evaluation-'+reportFile.sha256+'.json'&&e.pin===pin&&report?.schema===1&&
    report.kind==='refinement-learning-evaluation'&&report.promotionAuthorized===false&&
    report.holdoutUsedForTraining===false&&report.modelSha256===m.modelSha256&&
    report.revision===m.revision&&report.planSha256===m.plan.sha256,'evaluation mismatch');
  for(const name of ['train.json','evaluation.json']){
    if(!top.includes(name))continue;
    const {value:s}=await read('root',name,128*1024);
    need(s.pin===pin&&s.revision===m.revision&&s.promotionAuthorized===false&&
      (name==='train.json'?s.action==='train'&&s.modelSha256===m.modelSha256&&
        s.persistentWeights===false&&s.holdoutRun===false:
        s.action==='evaluate'&&s.reportSha256===reportFile.sha256&&
        s.allStudyChecksPassed===report.allStudyChecksPassed),'unexpected summary');
  }
  const seal=hash(json({kind,folders,expiresAt,remove,reservation}));
  return {root,registry,folders,expiresAt,remove,reservation,seal};
}

export async function retireTraining(path,confirmation){
  const view=await inspect(path);
  const {folders,expiresAt,remove,reservation,seal}=view;
  const result={kind,expiresAt,expired:Date.now()>=Date.parse(expiresAt),seal,
    files:remove.map(r=>(r.folder==='registry'?'registry/':'')+r.name),
    retained:'registry/'+reservation.name,removed:false};
  if(confirmation===undefined)return result;
  need(hex(confirmation)&&confirmation===seal,'confirm the exact inventory');
  const verifyFolders=async()=>{
    need(same(await node(view.root),folders.root)&&same(await node(view.registry),folders.registry),
      'directory replaced during cleanup');
    const held=await item(view.registry,reservation.name,reservation.bytes);
    need(same(held.record,reservation),'reservation changed during cleanup');
  };
  // Check the entire set again before the first unlink, then each regular
  // file immediately before removal. The reservation is never a target.
  need((await inspect(path)).seal===seal,'inventory changed');
  for(const {folder,...record} of remove){
    await verifyFolders();
    const dir=view[folder],file=join(dir,record.name);
    need(same((await item(dir,record.name,record.bytes)).record,record)&&
      same(identity(await lstat(file)),record.node),'record changed during cleanup');
    await unlink(file);
  }
  await verifyFolders();
  need(same(await readdir(view.root),['registry'])&&same(await readdir(view.registry),[reservation.name]),
    'unexpected files remain');
  return {...result,removed:true};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const {values}=parseArgs({options:{job:{type:'string'},confirm:{type:'string'}}});
    if(!values.job)throw Error('Choose --job DIR and optionally --confirm INVENTORY_DIGEST.');
    console.log(json(await retireTraining(values.job,values.confirm)).trim());
  }catch(error){console.error(error.message);process.exitCode=1;}
}
