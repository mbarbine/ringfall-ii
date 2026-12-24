// tools/qualify-release.mjs
// Run the local qualification sequence against one clean, locked checkout.
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile,mkdtemp,readFile,rmdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readReleaseAssets} from './release-evidence.mjs';
import {browserArtifactPaths,browserReportIdentity} from './qualification-browser-artifacts.mjs';
import {parseQualificationArgs,assertCandidate,qualificationPlan,runQualificationStages} from './qualification-plan.mjs';
export {qualificationPlan,runQualificationStages} from './qualification-plan.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function git(...args){
 const r=spawnSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
 if(r.error||r.status!==0)throw Error('Git verification failed: '+(r.error?.message??r.stderr?.trim()??'unknown'));
 return r.stdout;
}
async function main(){
 const options=parseQualificationArgs(process.argv.slice(2));
 const lock=resolve(root,'.frwf-checkout.lock');
 await mkdir(lock);
 try{
  const revision=options.revision??git('rev-parse','HEAD').trim();
  const receipt=options.receipt?resolve(process.cwd(),options.receipt):null;
  const receiptBytes=receipt?await readFile(receipt):null;
  const receiptDigest=receiptBytes?digest(receiptBytes):null;
  const verify=()=>assertCandidate(revision,git('rev-parse','HEAD').trim(),git('status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none'));
  verify();
  const dir=await mkdtemp(resolve(root,'test-results','qualification-'));
  const file=resolve(dir,'receipt.json');
  // A detached copy under ignored test-results makes the checker consume the exact receipt bytes read at entry.
  const pinnedReceipt=receiptBytes?resolve(dir,'input-receipt.json'):null;
  if(pinnedReceipt)await writeFile(pinnedReceipt,receiptBytes,{flag:'wx'});
  const record={schema:2,kind:'local-release-qualification',scope:(options.scope==='program'?'proposed phases 0-20 program':'original phases 0-10 charter')+' accounting plus local checks; not release authorization',gateScope:options.scope??'charter',revision,node:process.version,receiptSha256:receiptDigest,startedAt:new Date().toISOString(),outcome:'incomplete',releaseAuthorized:false,evidence:null};
  const browser=browserArtifactPaths(root,dir);
  record.browserArtifacts={...browser,status:'not-run',report:null};
  const plan=qualificationPlan(revision,pinnedReceipt,options.scope);
  Object.assign(record,runQualificationStages(plan,{verify,run(command,stageId){
   const [bin,...args]=command;
   if(bin==='node'&&pinnedReceipt&&digest(readFileSync(pinnedReceipt))!==receiptDigest)throw Error('Detached receipt changed before gate accounting');
   const env={...process.env,FRWF_DEPLOY_LOCK:'held'};
   delete env.FRWF_QUALIFICATION_BROWSER_DIR;
   if(stageId==='browser'){
    env.FRWF_QUALIFICATION_BROWSER_DIR=dir;
    for(const key of ['PLAYWRIGHT_JSON_OUTPUT_FILE','PLAYWRIGHT_JSON_OUTPUT_DIR','PLAYWRIGHT_JSON_OUTPUT_NAME','PLAYWRIGHT_JSON_ONLY_FAILURES'])delete env[key];
   }
   // Do not use shell interpolation for receipt paths or other arguments.
   const actual=bin==='node'?process.execPath:bin==='npm'&&process.env.npm_execpath?process.execPath:bin;
   const actualArgs=bin==='npm'&&process.env.npm_execpath?[process.env.npm_execpath,...args]:args;
   console.log('\n== qualify '+command.join(' '));
   const result=spawnSync(actual,actualArgs,{cwd:root,env,stdio:'inherit',shell:false});
   if(stageId==='browser'){
    record.browserArtifacts.status='executed';
    try{record.browserArtifacts.report=browserReportIdentity(browser.reportFile);}
    catch(error){
     record.browserArtifacts.reportError=String(error.message??error);
     if(result.status===0&&!result.error&&!result.signal)return {...result,error:Error('Browser stage returned success without a retained report: '+record.browserArtifacts.reportError)};
    }
   }
   return result;
  }}));
  if(!record.failedStage){
   try{
    verify();
    if(!receiptBytes||digest(await readFile(pinnedReceipt))!==receiptDigest)throw Error('Detached receipt absent or changed');
    const observed=browserReportIdentity(browser.reportFile);
    if(observed.sha256!==record.browserArtifacts.report?.sha256||observed.bytes!==record.browserArtifacts.report?.bytes)throw Error('Browser report changed after execution');
    const {pages,assets}=await readReleaseAssets(resolve(root,'dist'));
    verify();
    record.evidence={pages,assets:[...assets].map(([path,v])=>({path,...v}))};
    record.outcome='local-checks-passed';
   }catch(error){record.failedStage='evidence';record.evidenceError=error.message;}
  }
  if(record.failedStage)record.outcome='failed';
  record.finishedAt=new Date().toISOString();
  await writeFile(file,JSON.stringify(record,null,2)+'\n',{flag:'wx'});
  console.log('qualification '+record.outcome+' · '+revision+' · '+file);
  return record.outcome==='local-checks-passed'?0:1;
 }finally{await rmdir(lock);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 // The checkout lock is acquired inside main; ensure the ignored parent exists first.
 try{await mkdir(resolve(root,'test-results'),{recursive:true});process.exitCode=await main();}
 catch(error){console.error(error.message);process.exitCode=1;}
}
