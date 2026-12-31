// Build machine-observed stage evidence, plus optional native standing and paired cases.
// The independent checker is the sole source of the resulting counts.
import {spawnSync} from 'node:child_process';
import {lstat,realpath,mkdtemp} from 'node:fs/promises';
import {join,relative,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {limited,save,json,hash,fresh} from '../dockyard/workspace.mjs';
import {readStabilizationContract} from '../check-stabilization-batches.mjs';
import {readStageFiles} from './stage-review.mjs';
import {extraPlan,candidateSource,verifySoak} from './stabilization-stages.mjs';

const base=fileURLToPath(new URL('../../',import.meta.url));
const regular=[
  ['modern-boundary','modern','tools/check-modern-boundary.mjs'],
  ['art','art','tools/verify-art.mjs'],['archive','archive','tools/verify-archive.mjs'],
  ['controls','controls','package.json'],['suite','unit','tools/test-suite.mjs'],
  ['legacy','legacy','tools/check-legacy.mjs'],['contact','contact','tools/guard-fit.mjs','tools/cover-fit.mjs'],
  ['rooms','rooms','tests/rooms.integration.mjs','tests/rooms-input.integration.mjs'],
  ['browser','browser','playwright.config.js','tools/qualification-browser-artifacts.mjs']
];
const definition='docs/evidence/stabilization-batch-contract.json';
const contract=readStabilizationContract();
const ensure=(ok,why)=>{if(!ok)throw Error('Stabilization review: '+why);};
const iso=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;
const validNode=n=>typeof n==='string'&&/^v\d+\.\d+\.\d+$/.test(n)&&
  (parseInt(n.slice(1),10)>22||n.startsWith('v22.')&&Number(n.split('.')[1])>=19);
const supported=source=>contract.stages.find(s=>s.id===source);
const same=(a,b)=>json(a)===json(b);

// A wrapper success without the contract's actual command is not a pass.
// In particular npm run test:fight-lab omits --policy variety --gate.
export function regularRows(q,run,sha256){
  ensure(/^qualification-[a-zA-Z0-9]+$/.test(run)&&validNode(q.node),'ordinary run');
  const rows=[];
  for(const [id,stage,...files] of regular){
    const source=q.stages.find(s=>s.id===id),spec=supported(stage);
    ensure(source&&source.command.join(' ')===spec.command,'ordinary stage command');
    if(source.status==='not-run')continue;
    ensure(['pass','fail'].includes(source.status)&&source.durationMs>0,'ordinary stage status');
    rows.push({id:stage,layer:spec.layer,command:spec.command,
      durationMs:source.durationMs,status:source.status,observedAt:q.finishedAt,
      reference:'test-results/'+run+'/receipt.json#'+id,artifactSha256:sha256,
      sourceReferences:['tools/qualification-plan.mjs',...files],caseIds:['qualification/'+id]});
  }
  ensure(rows.some(r=>r.id==='art'&&r.status==='pass'),'no passing original asset verification');
  return rows;
}

async function checked(cwd,ref,cap=16*1024*1024,privateOnly=true){
  const path=join(cwd,ref),st=await lstat(path);
  ensure(st.isFile()&&st.nlink===1&&await realpath(path)===path,'linked evidence');
  return limited(path,cap,privateOnly);
}

export async function extraRows(cwd,source,folder,now){
  const dir='test-results/'+folder,plan=extraPlan(dir);
  const q=JSON.parse(await checked(cwd,dir+'/stages.json'));
  ensure(q.schema===1&&q.kind==='stabilization-extra'&&same(q.source,source)&&validNode(q.node)&&
    q.releaseAuthorized===false&&iso(q.startedAt)&&iso(q.finishedAt)&&source.committedAt<=q.startedAt&&
    q.startedAt<=q.finishedAt&&q.finishedAt<=now&&q.rows.length===plan.length,'extra run');
  const rows=[];
  let last=q.startedAt,index=null;
  for(const [i,spec] of plan.entries()){
    const row=q.rows[i],{id,layer,command,measurement}=spec;
    ensure(row.id===id,'extra stage order');
    if(measurement&&!index){
      ensure(same(row,{id,status:'not-run',reason:'missing build'}),'soak without build');
      continue;
    }
    const passed=row.status==='pass';
    ensure(row.command===command&&iso(row.startedAt)&&iso(row.observedAt)&&row.startedAt>=last&&
      row.observedAt>=row.startedAt&&row.observedAt<=q.finishedAt&&Number.isSafeInteger(row.durationMs)&&
      row.durationMs>0&&Date.parse(row.observedAt)-Date.parse(row.startedAt)>=row.durationMs&&
      (passed&&row.exitCode===0&&row.signal===null&&row.error===null||
        row.status==='fail'&&(Number.isInteger(row.exitCode)&&row.exitCode!==0||
          row.exitCode===null&&!!(row.signal||row.error))),'extra result');
    last=row.observedAt;
    const bytes=await checked(cwd,dir+'/'+id+'.json');
    ensure(bytes.toString()===json(row)&&hash(await checked(cwd,spec.log,32*1024*1024))===row.logSha256,
      'extra log changed');
    if(id==='build'&&passed){
      ensure(/^[0-9a-f]{64}$/.test(row.indexSha256),'build digest');
      index=row.indexSha256;
    }
    let artifactSha256=row.logSha256,reference=spec.log;
    if(measurement&&passed){
      const raw=await checked(cwd,measurement,32*1024*1024);
      ensure(hash(raw)===row.measurementSha256,'changed soak');
      const data=JSON.parse(raw);
      ensure(iso(data.startedAt)&&iso(data.finishedAt)&&row.startedAt<=data.startedAt&&
        data.finishedAt<=row.observedAt,'soak window');
      verifySoak(data,id,source.revision,index);
      artifactSha256=row.measurementSha256;
      reference=measurement;
    }
    rows.push({id,layer,command,status:row.status,durationMs:row.durationMs,observedAt:row.observedAt,
      reference,artifactSha256,sourceReferences:spec.sourceReferences,caseIds:['stabilization/'+id]});
  }
  return rows;
}

export function assemble(source,now,identity,rows){
  const {revision,tree,inventoryBlob}=source;
  const evidence=[],stages=[];
  for(const r of rows){
    const id='stage-'+r.id,spec=supported(r.id);
    ensure(spec&&spec.layer===r.layer&&!stages.some(s=>s.id===r.id)&&['fail','pass'].includes(r.status)&&
      (!spec.command.startsWith('npm ')||r.command===spec.command),'unsupported or repeated stage');
    stages.push({id:r.id,revision,command:r.command,durationMs:r.durationMs,executed:true,
      outcome:r.status,evidence:[id]});
    evidence.push({id,revision,layer:r.layer,summary:r.command,observedAt:r.observedAt,
      scope:{stages:[r.id],batches:[],checks:[],moves:[]},outcome:r.status,reference:r.reference,
      artifactSha256:r.artifactSha256,sourceReferences:r.sourceReferences,caseIds:r.caseIds});
  }
  evidence.push({id:'source',revision,observedAt:now,layer:'source',outcome:'pass',
    summary:'Verified complete tracked tree, supported Node, original art and executable stage inventory',
    reference:identity.reference,artifactSha256:identity.sha256,
    sourceReferences:['package.json',definition,'tools/verify-art.mjs','preservation/runtime-assets.json'],
    scope:{stages:[],batches:['F00'],checks:['checkout','source-inventory'],moves:[]},
    caseIds:['git-clean','full-index','node','art','stage-plan']});
  return {schema:1,scope:contract.scope,revision,createdAt:now,
    source:{revision,tree,inventoryBlob,clean:true,completeCheckout:true,originalAssets:true,reference:identity.reference},
    stages,evidence,batches:[{id:'F00',checks:{checkout:['source'],'source-inventory':['source']}}],
    moves:[],blockers:[{id:'human-review',batch:'F10',status:'open',
      summary:'Batch reviews, per-move coverage and a complete blocker review remain separate.'}],
    handoff:{userTesting:'pending',physicalDeviceTesting:'pending',releaseApproval:'pending',
      testGuide:'docs/USER-TESTING-EXPECTATIONS.md'}};
}

export async function review({revision,run,supplement,standing,context,out,root=base}){
  const {record,source:sha256,cwd,verify}=await readStageFiles({revision,run,root});
  const source=candidateSource(cwd,revision);
  const now=new Date().toISOString();
  for(const name of [definition,'tools/check-stabilization-batches.mjs','tools/verify-art.mjs']){
    const pinned=await limited(join(cwd,name),1024*1024);
    ensure(pinned.equals(await limited(join(base,name),1024*1024)),'changed stage contract');
  }
  const rows=regularRows(record,run,sha256);
  if(supplement){
    ensure(await realpath(base)===cwd,'use the pinned runner for supplements');
    rows.push(...await extraRows(cwd,source,supplement,now));
  }
  const target=await fresh(out);
  const ref=join(await mkdtemp(join(cwd,'test-results','source-review-')),'identity.json');
  const assets=[];
  for(const path of ['preservation/runtime-assets.json','public/kit/sources.json','src/data/venue-images.json']){
    const bytes=await limited(join(cwd,path),8*1024*1024);
    assets.push({path,sha256:hash(bytes),entries:Object.keys(JSON.parse(bytes)).length});
  }
  const identity=json({schema:1,kind:'stabilization-source',source,node:record.node,at:now,assets,
    qualificationSha256:sha256,inventory:contract.stages,executed:rows.map(r=>r.id),releaseAuthorized:false});
  verify();
  await save(ref,identity);
  const receipt=assemble(source,now,{reference:relative(cwd,ref),sha256:hash(identity)},rows);
  for(const [group,path] of [['standing',standing],['context',context]]){
    if(!path)continue;
    ensure(await realpath(base)===cwd&&record.node===process.version,'use the pinned runner and Node for move evidence');
    const read=group==='standing'?(await import('./standing-receipts.mjs')).standingReceipts:
      (await import('./context-receipts.mjs')).contextReceipts;
    const fragment=await read(path,source);
    ensure(fragment.revision===revision&&!fragment.moves.some(move=>receipt.moves.some(old=>old.id===move.id)),
      'overlapping move evidence');
    receipt.moves.push(...fragment.moves);
    receipt.evidence.push(...fragment.evidence);
    receipt.blockers.push(...fragment.blockers);
    receipt.createdAt=new Date().toISOString();
    await save(join(target,group+'.json'),json(fragment.summary));
  }
  const path=join(target,'stabilization.json');
  await save(path,json(receipt));
  const answer=spawnSync(process.execPath,['tools/check-stabilization-batches.mjs','--revision',revision,
    '--receipt',path,'--json'],{cwd,encoding:'utf8',maxBuffer:16*1024*1024});
  ensure([0,1].includes(answer.status),'original checker rejected receipt '+answer.stdout.slice(0,180));
  const report=JSON.parse(answer.stdout);
  ensure(report.revision===revision&&report.accepted===false&&report.exitCode===1,'unexpected checker result');
  verify();
  await save(join(target,'check.json'),answer.stdout);
  return {revision,counts:report.counts,status:report.status,releaseAuthorized:false};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const {values}=parseArgs({options:{revision:{type:'string'},root:{type:'string'},run:{type:'string'},
      supplement:{type:'string'},standing:{type:'string'},context:{type:'string'},out:{type:'string'}}});
    const result=await review(values);
    console.log(json(result).trimEnd());
    process.exitCode=1;
  }catch(e){console.error(e.message);process.exitCode=2;}
}
