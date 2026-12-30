// Translate the local runner's completed stages into detached machine observations.
// Keep missing stages absent. No stage grants an attestation or release authority.
import {execFileSync} from 'node:child_process';
import {lstat,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {fresh,hash,json,limited,save} from '../dockyard/workspace.mjs';
import {assertCandidate,qualificationPlan} from '../qualification-plan.mjs';
import {browserArtifactPaths,browserReportIdentity} from '../qualification-browser-artifacts.mjs';
import {sha,digest,gates} from './gates.mjs';

const mapped=new Map([
  ['modern-boundary',['R00','modern']],['art',['R00','art']],['archive',['R00','archive']],
  ['legacy',['R00','legacy']],['controls',['R01','controls']],['suite',['R01','unit']],
  ['contact',['R01','contact']],['rooms',['R09','rooms']],['browser',['R11','browser']],
  ['show',['R11','show']]
]);
// Timing exercises CPU match rules. It cannot stand in for a frame-time trace.
// Fight Lab is a simulator check and does not establish a blinded holdout.
const utc=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const count=n=>Number.isSafeInteger(n)&&n>=0;
function requireThat(ok,part){if(!ok)throw Error('Inconsistent qualification '+part);}
const equal=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]);

export function stageReview(q,{revision,committedAt,now=Date.now(),source,report=null,pinned=null}){
  requireThat(sha(revision)&&digest(source)&&q?.kind==='local-release-qualification'&&
    q.schema===2&&q.revision===revision&&q.releaseAuthorized===false&&
    ['charter','program'].includes(q.gateScope)&&typeof q.node==='string'&&
    /^v\d+\.\d+\.\d+$/.test(q.node),'identity');
  requireThat(Number.isFinite(committedAt)&&Number.isFinite(now)&&utc(q.startedAt)&&utc(q.finishedAt)&&
    Date.parse(q.startedAt)>=committedAt&&q.startedAt<=q.finishedAt&&Date.parse(q.finishedAt)<=now,'window');
  requireThat(pinned===null?q.receiptSha256===null:
    typeof pinned.file==='string'&&digest(pinned.sha256)&&pinned.sha256===q.receiptSha256,'input receipt');
  const plan=qualificationPlan(revision,pinned?.file,q.gateScope);
  requireThat(Array.isArray(q.stages)&&q.stages.length===plan.length,'stage list');
  const files=[],groups=new Map(),stages=[];
  let failed=null,elapsed=0;
  for(const [i,{id,command}] of plan.entries()){
    const r=q.stages[i];
    requireThat(r?.id===id&&equal(r.command,command),'command or order');
    const pass=r.status==='pass',fail=r.status==='fail',skipped=r.status==='not-run';
    requireThat(failed?skipped:pass||fail,'stop boundary');
    if(skipped)requireThat(r.durationMs===null&&r.exitCode===null&&!('signal' in r)&&!('error' in r),'unrun stage');
    else {
      requireThat(count(r.durationMs)&&(Number.isInteger(r.exitCode)||
        fail&&r.exitCode===null&&typeof r.error==='string'),'stage result');
      if(pass)requireThat(r.exitCode===0&&!('signal' in r)&&!('error' in r),'passing stage');
      if(fail){
        requireThat(r.exitCode!==0||typeof r.signal==='string'||typeof r.error==='string','failure detail');
        failed=id;
      }
      if(id==='gates'&&pass)requireThat(pinned!==null,'passing gates without input');
      elapsed+=r.durationMs;
    }
    stages.push({id,status:r.status,exitCode:r.exitCode,durationMs:r.durationMs});
    if(id==='browser'){
      const b=q.browserArtifacts;
      if(skipped)requireThat(b?.status==='not-run'&&b.report===null&&report===null,'unrun browser');
      else if(report)requireThat(b?.status==='executed'&&digest(report.sha256)&&report.bytes>0&&
        count(report.bytes)&&b.report?.sha256===report.sha256&&b.report?.bytes===report.bytes&&
        !('reportError' in b),'browser report');
      else requireThat(fail&&b?.report===null&&(b.status==='not-run'||b.status==='executed'),'missing browser report');
    }
    const target=id==='gates'?['R13',q.gateScope]:mapped.get(id);
    if(!target||skipped)continue;
    const [gate,check]=target;
    requireThat(gates.some(g=>g.id===gate&&g.checks.includes(check)),'gate mapping');
    // The checks can exit successfully before asset verification fails.
    // In that case do not record a green release check.
    const outcome=id==='gates'&&q.failedStage==='evidence'?'blocked':r.status;
    const file=gate+'-'+check+'.json';
    const body=json({schema:1,kind:'renaissance-local-stage',revision,sourceSha256:source,
      gate,check,node:q.node,startedAt:q.startedAt,finishedAt:q.finishedAt,stage:id,
      command:id==='gates'&&pinned?[...command.slice(0,-1),'input-receipt.json']:command,
      inputSha256:q.receiptSha256,status:r.status,outcome,exitCode:r.exitCode,durationMs:r.durationMs,
      ...(id==='browser'&&report?{report:{bytes:report.bytes,sha256:report.sha256}}:{}),
      releaseAuthorized:false});
    const group=groups.get(gate)??{id:gate,status:'IN PROGRESS',evidence:[]};
    if(outcome!=='pass')group.status='BLOCKED';
    group.evidence.push({check,outcome,at:q.finishedAt,file,sha256:hash(body)});
    groups.set(gate,group);
    files.push({file,body});
  }
  requireThat(elapsed<=Date.parse(q.finishedAt)-Date.parse(q.startedAt),'stage duration');
  const result=failed??(typeof q.evidenceError==='string'?'evidence':null);
  requireThat(q.failedStage===result&&q.outcome===(result?'failed':'local-checks-passed')&&
    (result||pinned&&q.evidence&&Array.isArray(q.evidence.assets)),'final disposition');
  return {files,review:{schema:1,kind:'renaissance-review',revision,gates:[...groups.values()]},
    summary:{schema:1,kind:'renaissance-local-stages',revision,sourceSha256:source,
      scope:q.gateScope,stages,outcome:q.outcome,failedStage:result,records:files.length,releaseAuthorized:false}};
}

const here=fileURLToPath(new URL('../../',import.meta.url));
async function regular(path){
  const st=await lstat(path);
  requireThat(st.isFile()&&st.nlink===1&&await realpath(path)===path,'artifact path');
  return st;
}

export async function readStageFiles({revision,run,root=here}){
  requireThat(sha(revision)&&typeof run==='string'&&/^qualification-[a-zA-Z0-9]+$/.test(run),'selection');
  const cwd=await realpath(root),dir=join(cwd,'test-results',run);
  requireThat(await realpath(dir)===dir,'run path');
  const git=(...args)=>execFileSync('git',['--no-replace-objects',...args],{cwd,encoding:'utf8'}).trim();
  const verify=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain','--untracked-files=all','--ignore-submodules=none'));
  verify();
  // Do not reinterpret a different runner's plan. Never import executable code from a receipt.
  for(const name of ['qualification-plan.mjs','qualify-release.mjs','qualification-browser-artifacts.mjs']){
    const path=join(cwd,'tools',name);
    await regular(path);
    requireThat((await limited(path,1024*1024)).equals(await limited(join(here,'tools',name),1024*1024)),'runner version');
  }
  const load=async (file,cap)=>{
    await regular(file);
    return limited(file,cap);
  };
  const receipt=join(dir,'receipt.json'),bytes=await load(receipt,8*1024*1024);
  const record=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  const {reportFile,outputDir}=browserArtifactPaths(cwd,dir);
  requireThat(record?.browserArtifacts?.reportFile===reportFile&&record.browserArtifacts.outputDir===outputDir,'browser location');
  const report=record.browserArtifacts.report===null?null:
    (await regular(reportFile),browserReportIdentity(reportFile));
  const file=join(dir,'input-receipt.json');
  const pinned=record.receiptSha256===null?null:{file,sha256:hash(await load(file,16*1024*1024))};
  const data=stageReview(record,{revision,source:hash(bytes),report,pinned,
    committedAt:Date.parse(git('show','-s','--format=%cI','HEAD'))});
  verify();
  requireThat(bytes.equals(await load(receipt,8*1024*1024)),'changed receipt');
  return {record,source:hash(bytes),cwd,data,verify};
}

export async function importStages({revision,run,out,root=here}){
  const {data,verify}=await readStageFiles({revision,run,root});
  const target=await fresh(out);
  for(const entry of data.files)await save(join(target,entry.file),entry.body);
  await save(join(target,'stages.json'),json(data.summary));
  verify();
  await save(join(target,'review.json'),json(data.review));
  return data.summary;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const {values}=parseArgs({options:{revision:{type:'string'},root:{type:'string'},run:{type:'string'},out:{type:'string'}}});
    const result=await importStages(values);
    console.log(json(result).trimEnd());
    if(result.failedStage)process.exitCode=1;
  }catch(error){console.error(error.message);process.exitCode=2;}
}
