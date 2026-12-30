// Only the seven commands absent from the ordinary qualification plan.
// Run serially on the actual candidate. No freeform shell or receipt inputs.
import {execFileSync,spawnSync} from 'node:child_process';
import {closeSync,openSync} from 'node:fs';
import {mkdir,mkdtemp,realpath,rmdir} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {assertCandidate} from '../qualification-plan.mjs';
import {digestFile,json,save,limited} from '../dockyard/workspace.mjs';
import {readStabilizationContract} from '../check-stabilization-batches.mjs';

const here=fileURLToPath(new URL('../../',import.meta.url));
const program=[
  ['build','npm run build',['vite.config.js']],
  ['fight-lab','npm run test:fight-lab -- --policy variety --gate',['tools/fight-lab-quality.mjs']],
  ['fight-lab-reciprocal','npm run test:fight-lab:reciprocal -- --gate',['tools/fight-lab-reciprocal.mjs']],
  ['combat-review','npm run test:combat-review',['tools/combat-fitted-review.mjs','tools/check-combat-motion.mjs']],
  ['replay','node --test --test-concurrency=1 tests/replay-tape.test.js tests/archive-authority-boundary.test.js tests/historical-authority-parity.test.js'],
  ...['combat','rematch'].map(mode=>[mode+'-soak',
    'node tools/renaissance/endurance.mjs --mode '+mode+' --quality cinema --out ',['tools/renaissance/endurance.mjs']])
];
const ensure=(condition,why)=>{if(!condition)throw Error('Stabilization stages: '+why);};

export function extraPlan(directory){
  ensure(/^test-results\/stabilization-[a-zA-Z0-9]+$/.test(directory),'unexpected run name');
  const contract=readStabilizationContract();
  return program.map(([id,base,files])=>{
    const row=contract.stages.find(r=>r.id===id);
    ensure(row&&(!row.command.startsWith('npm ')||row.command===base),'contract command drift');
    const soak=id.endsWith('-soak');
    const command=soak?base+directory+'/'+id:base;
    return {id,command,layer:row.layer,sourceReferences:files??command.split(' ').slice(3),
      log:directory+'/'+id+'.log',measurement:soak?directory+'/'+id+'/endurance.json':null};
  });
}

export function candidateSource(cwd,revision){
  const git=(...args)=>execFileSync('git',['--no-replace-objects',...args],{
    encoding:'utf8',cwd,maxBuffer:16*1024*1024}).trimEnd();
  ensure(git('rev-parse','--show-toplevel')===cwd,'different checkout');
  assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain','--untracked-files=all','--ignore-submodules=none'));
  const tracked=git('ls-files','-v','-z').split('\0');
  ensure(tracked.pop()===''&&tracked.length>0&&tracked.every(path=>path.startsWith('H ')),
    'incomplete checkout or hidden index entries');
  const source=readStabilizationContract().inventory.source;
  return {revision,tree:git('rev-parse','HEAD^{tree}'),inventoryBlob:git('rev-parse','HEAD:'+source),
    committedAt:new Date(git('show','-s','--format=%cI','HEAD')).toISOString(),tracked:tracked.length};
}

export function verifySoak(data,id,revision,indexSha256){
  const mode=id==='combat-soak'?'combat':'rematch',duration=mode==='combat'?600000:1800000;
  ensure(data?.kind==='renaissance-endurance'&&data.schema===1&&data.mode===mode&&id===mode+'-soak'&&
    data.revision===revision&&data.indexSha256===indexSha256&&data.quality==='cinema'&&
    data.authorityHz===60&&data.wallTargetMs===duration&&data.passed===true&&
    Array.isArray(data.errors)&&data.errors.length===0&&Number.isFinite(data.activeMs)&&data.activeMs>=duration&&
    data.desktop?.width===960&&data.desktop.height===540&&data.graphics?.renderer&&data.graphics.browser&&
    Date.parse(data.finishedAt)-Date.parse(data.startedAt)>=duration&&
    data.authorityTicks>=(mode==='combat'?36000:1)&&
    data.rematches===data.cards?.length-1&&(mode==='combat'||data.rematches>=2)&&
    data.cards.every((c,i)=>{
      const samples=c.samples,start=samples?.[0],last=samples?.at(-1);
      return (i===data.cards.length-1||c.ended===true)&&samples?.length>=2&&
        c.ticks===last.tick&&c.frames===last.frames&&c.activeMs===last.elapsedMs&&
        last.attempted>0&&last.tick>start.tick&&last.frames>start.frames&&
        samples.every((s,j)=>Number.isSafeInteger(s.tick)&&Number.isSafeInteger(s.frames)&&
          Number.isFinite(s.elapsedMs)&&s.elapsedMs>=0&&s.maxGapMs>=0&&s.maxGapMs<5000&&
          s.faults===0&&s.invalid===0&&s.traceInvalid===0&&(!j||s.tick>=samples[j-1].tick&&
          s.frames>=samples[j-1].frames&&s.elapsedMs>samples[j-1].elapsedMs));
    })&&
    data.cards.reduce((n,c)=>n+c.ticks,0)===data.authorityTicks&&
    Math.abs(data.cards.reduce((n,c)=>n+c.activeMs,0)-data.activeMs)<.01,
    'inconsistent endurance record');
}

export async function runExtra(revision){
  const cwd=await realpath(here),lock=join(cwd,'.frwf-checkout.lock');
  const file=path=>join(cwd,path);
  const verify=()=>candidateSource(cwd,revision);
  ensure(await realpath('.')===cwd,'start from the project root');
  await mkdir(lock,{mode:0o700});
  try{
    const source=verify(),parent=file('test-results');
    await mkdir(parent,{recursive:true,mode:0o700});
    ensure(await realpath(parent)===parent,'linked results folder');
    const dir=relative(cwd,await mkdtemp(join(parent,'stabilization-')));
    const plan=extraPlan(dir);
    const record={schema:1,kind:'stabilization-extra',source,node:process.version,
      startedAt:new Date().toISOString(),rows:[],releaseAuthorized:false};
    console.log(dir);
    let indexSha256=null;
    for(const spec of plan){
      const {id,command,log,measurement}=spec;
      if(measurement&&!indexSha256){
        record.rows.push({id,status:'not-run',reason:'missing build'});
        continue;
      }
      verify();
      const start=Date.now();
      console.log('Running '+id);
      const [exe,...args]=command.split(' ');
      const fd=openSync(file(log),'wx',0o600);
      let result;
      try{
        result=spawnSync(exe==='node'?process.execPath:exe,args,{cwd,shell:false,
          env:{...process.env,FRWF_DEPLOY_LOCK:'held',WRANGLER_SEND_METRICS:'false'},
          stdio:['ignore',fd,fd],timeout:(measurement?210:90)*60000});
      }finally{closeSync(fd);}
      verify();
      const passed=result.status===0&&!result.signal&&!result.error;
      const row={id,command,startedAt:new Date(start).toISOString(),durationMs:Date.now()-start,
        status:passed?'pass':'fail',exitCode:result.status,signal:result.signal??null,
        error:result.error?.code??null,logSha256:await digestFile(file(log)),observedAt:new Date().toISOString()};
      if(passed&&id==='build'){
        indexSha256=await digestFile(file('dist/index.html'));
        row.indexSha256=indexSha256;
      }
      if(measurement&&passed){
        ensure(await digestFile(file('dist/index.html'))===indexSha256,'build changed during soak');
        const raw=await limited(file(measurement),32*1024*1024,true);
        verifySoak(JSON.parse(raw),id,revision,indexSha256);
        row.measurementSha256=await digestFile(file(measurement));
      }
      await save(file(dir+'/'+id+'.json'),json(row));
      record.rows.push(row);
      console.log(id+' '+row.status+' '+row.durationMs+' ms');
    }
    verify();
    record.finishedAt=new Date().toISOString();
    await save(file(dir+'/stages.json'),json(record));
    return record;
  }finally{await rmdir(lock);}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const {values}=parseArgs({options:{revision:{type:'string'}}});
    const report=await runExtra(values.revision);
    if(report.rows.some(r=>r.status!=='pass'))process.exitCode=1;
  }catch(e){console.error(e.message);process.exitCode=2;}
}
