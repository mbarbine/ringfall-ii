// tools/refinement-video/runtime-adapter.mjs — turn legal scripted inputs into distinct native authority evidence.
import {readFile,writeFile,mkdir,lstat,realpath,open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,relative,isAbsolute,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const sha256=value=>createHash('sha256').update(value).digest('hex');
const clone=value=>JSON.parse(JSON.stringify(value));
const fullSha=/^[a-f0-9]{40}$/;
const fail=message=>{throw new Error(message);};
const finitePoint=values=>values.every(Number.isFinite);
const outcomeEvent=e=>typeof e.move==='string'&&['hit','block','miss'].includes(e.outcome);

// Require ordinary checkout files; this is a snapshot check, not isolation from concurrent writers.
const maxSourceBytes=16*1024*1024;
const regularSource=info=>info.isFile()&&info.nlink===1n;
const sameSource=(a,b)=>regularSource(a)&&regularSource(b)&&
  ['dev','ino','mode','nlink','size','mtimeNs','ctimeNs'].every(k=>a[k]===b[k]);
async function readSource(root,p){
  let path=root;
  const parts=p.split('/');
  for(const part of parts.slice(0,-1)){
    path=resolve(path,part);
    if(!(await lstat(path)).isDirectory())fail('Source directory must not be a symbolic link');
  }
  path=resolve(path,parts.at(-1));
  const before=await lstat(path,{bigint:true});
  if(!regularSource(before)||before.size>BigInt(maxSourceBytes))fail('Invalid or oversized regular unaliased source module');
  const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const info=await fd.stat({bigint:true});
    if(!sameSource(before,info))fail('Source identity changed before reading');
    const size=Number(info.size),bytes=Buffer.allocUnsafe(size+1);
    let n=0;
    while(n<bytes.length){const {bytesRead}=await fd.read(bytes,n,bytes.length-n,n);if(!bytesRead)break;n+=bytesRead;}
    if(n!==size)fail('Source size changed while reading');
    if(!sameSource(info,await fd.stat({bigint:true}))||!sameSource(info,await lstat(path,{bigint:true}))||await realpath(path)!==path)fail('Source identity changed while reading');
    return bytes.subarray(0,n);
  }finally{await fd.close();}
}

export async function verifySourceClosure(repoRoot,manifestPath){
  const root=await realpath(repoRoot),manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  if(manifest.schema!=='frwf2.exact-source-runtime-fixture.v1'||!fullSha.test(manifest.revision??'')||
    !fullSha.test(manifest.tree??'')||!Array.isArray(manifest.modules)||manifest.modules.length<2||
    manifest.modules.length>10000||!Array.isArray(manifest.roots)||
    !manifest.roots.includes('src/simulation.js')||!manifest.roots.includes('src/match-telemetry.js'))
    fail('Invalid exact-source runtime manifest');
  const seen=new Set(),verified=[];
  for(const entry of manifest.modules){
    const p=entry?.path;
    if(typeof p!=='string'||isAbsolute(p)||p.includes('\\')||p.split('/').some(s=>!s||s==='.'||s==='..')||
      /[\x00-\x1f\x7f]/.test(p)||seen.has(p)||!fullSha.test(entry.gitBlob??''))fail('Invalid source manifest path or digest');
    seen.add(p);
    const path=resolve(root,p),inside=relative(root,path);
    if(inside.startsWith('..')||isAbsolute(inside))fail('Source path leaves repository');
    const bytes=await readSource(root,p);
    const gitBlob=createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    if(gitBlob!==entry.gitBlob)fail('Source blob mismatch: '+p);
    verified.push({path:p,gitBlob,bytes:bytes.length});
  }
  if(manifest.roots.some(p=>!seen.has(p)))fail('Source manifest omits a required root module');
  return {schema:'frwf2.native-source-verification.v1',revision:manifest.revision,tree:manifest.tree,
    modules:verified,verifiedModules:verified.length,sourceBoundary:'Bytes match the supplied pinned source manifest. This is a dependency closure, not a full game checkout or build.'};
}

export async function loadRuntime(repoRoot,manifestPath){
  const root=await realpath(repoRoot),source=await verifySourceClosure(root,manifestPath);
  const engine=await import(pathToFileURL(resolve(root,'src/simulation.js')).href);
  const telemetry=await import(pathToFileURL(resolve(root,'src/match-telemetry.js')).href);
  if(engine.HZ!==60||typeof engine.createMatch!=='function'||typeof engine.step!=='function'||
    typeof engine.cleanInput!=='function'||typeof telemetry.createMatchTelemetry!=='function'||
    typeof telemetry.observeMatch!=='function'||typeof telemetry.finishMatchRecord!=='function')fail('Unsupported native runtime API');
  return {engine,telemetry,source};
}

function snapshot(m,stage,newEvents,source){
  const actors=m.players.map(p=>{
    if(!finitePoint([p.x,p.z,p.angle,p.hp,p.stamina]))fail('Nonfinite native state');
    return {slot:p.slot,id:p.id,rootXZ:[p.x,p.z],heading_rad:p.angle,velocityXZ:[p.vx??0,p.vz??0],
      speed_m_s:p.speed??0,mode:p.mode,action:p.action??null,actionInstance:p.actionInstance??null,
      age_ticks:p.age,duration_ticks:p.duration,target:p.target??null,hp:p.hp,stamina:p.stamina,
      landed:p.landed===true,outside:p.outside===true,guard:p.guard===true,
      input_feedback:p.inputFeedback?clone(p.inputFeedback):null};
  });
  return {schema:'frwf2.native-authority-frame.v1',revision:source.revision,rules:m.version,
    tick:m.tick,time_s:m.tick/60,driver_phase:stage,match_phase:m.phase,actors,events:clone(newEvents),
    state_sha256:sha256(JSON.stringify(m)),source_frame:null,source_time_s:null,
    origin:'actual-native-authority-scripted-input',training_eligible:false,
    limitations:'Root X/Z and events are native authority. No rendered pose, anatomical reconstruction, source-video move equivalence, or physical camera height is asserted.'};
}

function collectEvents(m,last){
  const events=m.events.filter(e=>Number.isSafeInteger(e.n)&&e.n>last);
  return {events,last:events.reduce((n,e)=>Math.max(n,e.n),last)};
}

export function runIllustrativeScenario(runtime,{ids=['chad','dale'],seed=271828,maxTicks=900,settleTicks=60}={}){
  if(!Array.isArray(ids)||ids.length!==2||ids.some(id=>typeof id!=='string'||!/^[a-z][a-z0-9_]*$/.test(id))||
    !Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!Number.isSafeInteger(maxTicks)||maxTicks<120||maxTicks>3600||
    !Number.isSafeInteger(settleTicks)||settleTicks<30||settleTicks>180)fail('Invalid bounded scenario options');
  const {engine,telemetry,source}=runtime;
  const m=engine.createMatch({ids,mode:'singles',venue:'dome',seed});
  const t=telemetry.createMatchTelemetry();
  let stage='approach',settledAt=0,pressId=0,recoveredAt=null,lastEvent=0,throwObserved=false;
  const frames=[snapshot(m,stage,[],source)],inputs=[],events=[],stages=[{tick:0,phase:stage}];
  const change=next=>{if(stage!==next){stage=next;stages.push({tick:m.tick,phase:stage});}};
  while(m.tick<maxTicks){
    const [a,b]=m.players;
    if(m.phase!=='live'||m.result)fail('Illustrative movement ended the match before recovery');
    const dx=b.x-a.x,dz=b.z-a.z,distance=Math.hypot(dx,dz);
    let raw={0:{},1:{}};
    if(stage==='approach'){
      if(distance>1.05){raw={0:{x:dx/distance,z:dz/distance},1:{x:-dx/distance,z:-dz/distance}};}
      else {change('settle');settledAt=m.tick;}
    }else if(stage==='settle'&&m.tick>=settledAt+12){raw[0]={act:'grapple',pressId:++pressId};change('grip');}
    else if(stage==='grip'&&a.mode==='grip'&&m.tick>=(a.gripReadyAt??m.tick)+2){raw[0]={act:'throw',pressId:++pressId};change('throw');}
    else if(stage==='throw'&&throwObserved&&a.mode==='ready'&&b.mode==='ready'){change('recovered');recoveredAt=m.tick;}
    const commands=Object.fromEntries([0,1].map(slot=>[slot,engine.cleanInput(raw[slot],m.version)]));
    inputs.push({tick:m.tick+1,commands:clone(commands)});
    engine.step(m,commands);
    telemetry.observeMatch(t,m);
    const collected=collectEvents(m,lastEvent);lastEvent=collected.last;events.push(...clone(collected.events));
    throwObserved ||= a.mode==='throw'||collected.events.some(e=>e.type==='throw');
    frames.push(snapshot(m,stage,collected.events,source));
    if(recoveredAt!==null&&m.tick>=recoveredAt+settleTicks)break;
  }
  if(recoveredAt===null||!throwObserved||!m.players.every(p=>p.mode==='ready'))fail('Native sequence did not complete approach, throw and both recoveries');
  const record=telemetry.finishMatchRecord(t,m,['proxy','proxy']);
  return {source,frames,events,stages,record,completeMovement:true,matchComplete:!!m.result,
    tape:{schema:'frwf2.native-input-fixture.v1',revision:source.revision,rules:m.version,timebase:60,
      purpose:'illustrative-authority-consumer',source_video_action_equivalence:false,
      options:clone(m.options),inputs,training_eligible:false},
    summary:{ticks:m.tick,samples:frames.length,duration_s:m.tick/60,recoveredAt,
      nativeEvents:events.length,outcomes:events.filter(outcomeEvent).map(e=>({tick:e.t,move:e.move,outcome:e.outcome,attacker:e.attacker,defender:e.defender})),
      finalActors:frames.at(-1).actors,renderedRigValidation:'not-run',nativeHardwareValidation:'not-run'}};
}

export function replayNativeTape(runtime,run){
  const {engine,telemetry,source}=runtime,tape=run.tape;
  if(tape?.schema!=='frwf2.native-input-fixture.v1'||tape.revision!==source.revision||tape.timebase!==60||
    !Array.isArray(tape.inputs)||tape.inputs.length>3600)fail('Invalid native command tape');
  const m=engine.createMatch(tape.options),t=telemetry.createMatchTelemetry();
  let last=0;const stateHashes=[sha256(JSON.stringify(m))],events=[];
  for(const row of tape.inputs){
    if(row.tick!==m.tick+1)fail('Noncontiguous native tape');
    engine.step(m,clone(row.commands));telemetry.observeMatch(t,m);
    const found=collectEvents(m,last);last=found.last;events.push(...clone(found.events));
    stateHashes.push(sha256(JSON.stringify(m)));
  }
  const record=telemetry.finishMatchRecord(t,m,['proxy','proxy']);
  const originals=run.frames.map(f=>f.state_sha256),firstMismatch=stateHashes.findIndex((v,i)=>v!==originals[i]);
  const equal=stateHashes.length===originals.length&&firstMismatch<0&&JSON.stringify(events)===JSON.stringify(run.events)&&JSON.stringify(record)===JSON.stringify(run.record);
  if(!equal)fail('Native replay differs from the original authority run at sample '+firstMismatch);
  return {schema:'frwf2.native-replay-proof.v1',revision:source.revision,node:process.version,
    ticks:tape.inputs.length,samples:stateHashes.length,stateSamplesMatched:stateHashes.length,
    fullStateTimelineSha256:sha256(JSON.stringify(stateHashes)),nativeEventsSha256:sha256(JSON.stringify(events)),
    telemetrySha256:sha256(JSON.stringify(record)),commandTapeSha256:sha256(JSON.stringify(tape)),
    deterministic:true,comparison:'Every full serialized authority state, every new event, and complete incremental telemetry record matched across two fresh runs.',
    scope:'Exact-source headless native authority under scripted legal inputs. Not native rendered motion, GPU/device performance, a human game, or footage reconstruction.'};
}

export async function writeNativeArtifacts(output,run,proof){
  const directory=resolve(output);
  await mkdir(dirname(directory),{recursive:true});await mkdir(directory,{recursive:false,mode:0o700});
  const records={
    'native-command-tape.json':JSON.stringify(run.tape,null,2)+'\n',
    'authority-frames.jsonl':run.frames.map(f=>JSON.stringify(f)).join('\n')+'\n',
    'native-events.json':JSON.stringify(run.events,null,2)+'\n',
    'match-telemetry.json':JSON.stringify({schema:'frwf2.native-telemetry-window.v1',completeMovement:true,matchComplete:run.matchComplete,origin:'scripted-native-authority',training_eligible:false,record:run.record},null,2)+'\n',
    'replay-proof.json':JSON.stringify(proof,null,2)+'\n',
    'source-verification.json':JSON.stringify(run.source,null,2)+'\n',
    'native-summary.json':JSON.stringify({...run.summary,stages:run.stages,completeMovement:true,matchComplete:run.matchComplete},null,2)+'\n',
    'native-review.md':`# Native authority consumer\n\nExecuted ${run.summary.ticks} ticks (${run.summary.duration_s.toFixed(3)} seconds) at 60 Hz from source ${run.source.revision}. Recorded every tick plus initial state: ${run.summary.samples} samples. Both participants completed recovery by tick ${run.summary.recoveredAt}.\n\nThe native engine chose ${run.summary.outcomes.map(e=>e.move+' ('+e.outcome+' at tick '+e.tick+')').join(', ')||'no outcome event'}. This is an illustrative existing action selected by legal inputs, with no claimed equivalence to the uploaded footage. The match itself is ${run.matchComplete?'complete':'unfinished; this output is a complete movement window'}. Seats are scripted proxies, not human evidence.\n\nA second fresh run matched every complete authority-state hash, new event and aggregate record. ${run.source.verifiedModules} source modules matched the pinned Git blob manifest. Rendered retargeting, native GPU/hardware qualification, and production serving were not run.\n\nKeep these actual game events separate from estimated video measurements. Join through an explicitly authored comparison binding, then validate timing and contact on the real rig.\n`,
  };
  for(const [name,text] of Object.entries(records))await writeFile(resolve(directory,name),text,{flag:'wx',mode:0o600});
  const checks=Object.entries(records).map(([name,content])=>`${sha256(content)}  ${name}`).join('\n')+'\n';
  await writeFile(resolve(directory,'SHA256SUMS'),checks,{flag:'wx',mode:0o600});
  return {directory,files:Object.keys(records).length+1};
}

async function cli(){
  const {values}=parseArgs({options:{repo:{type:'string'},'source-manifest':{type:'string'},out:{type:'string'},ids:{type:'string'},seed:{type:'string'},'max-ticks':{type:'string'}},strict:true});
  if(!values.repo||!values['source-manifest']||!values.out)fail('Required: --repo REPOSITORY --source-manifest VERIFIED_MANIFEST --out NEW_DIRECTORY');
  const runtime=await loadRuntime(values.repo,values['source-manifest']);
  const run=runIllustrativeScenario(runtime,{ids:values.ids?.split(',')??['chad','dale'],seed:Number(values.seed??271828),maxTicks:Number(values['max-ticks']??900)});
  const proof=replayNativeTape(runtime,run),written=await writeNativeArtifacts(values.out,run,proof);
  console.log(JSON.stringify({...written,...run.summary,deterministic:proof.deterministic,revision:runtime.source.revision},null,2));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))cli().catch(error=>{console.error(error.message);process.exitCode=1;});
