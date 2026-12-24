// tools/benchmark-ringwear-equivalence.mjs
// Compare unchanged source snapshots without changing quality or solver work.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {garmentSequences,garmentFingerprint} from './ringwear-equivalence-cases.mjs';
import {sampleFrame} from '../src/broadcast.js';

const baselineArg=process.argv.find(value=>value.startsWith('--baseline='))?.slice(11);
const baselineRevision=process.argv.find(value=>value.startsWith('--baseline-revision='))?.slice(20);
const output=process.argv.find(value=>value.startsWith('--output='))?.slice(9);
if(!baselineArg)throw Error('Pass --baseline=/absolute/path/to/unchanged/source.');
if(!/^[0-9a-f]{40}$/.test(baselineRevision??''))throw Error('Pass the full --baseline-revision= commit of the verified source snapshot.');
const rounds=Number(process.argv.find(value=>value.startsWith('--rounds='))?.slice(9)??5);
assert.ok(Number.isInteger(rounds)&&rounds>=3&&rounds<=12);
const warmupRounds=2,sequences=garmentSequences();
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sourceFiles=git('ls-files','-z','--cached','--others','--exclude-standard','--','src','package.json','package-lock.json')
  .split('\0').filter(Boolean).sort();
const runtime=createHash('sha256');
for(const file of sourceFiles)runtime.update(file+'\0').update(createHash('sha256').update(await readFile(file)).digest());
const identity={baselineRevision,candidateRevision:git('rev-parse','HEAD'),
  candidateDirty:!!git('status','--porcelain'),candidateRuntimeFiles:sourceFiles.length,
  candidateRuntimeSnapshotSha256:runtime.digest('hex'),runtimeSnapshotStage:'before module imports'};
const workload={};
for(const file of ['tools/ringwear-equivalence-cases.mjs','tools/benchmark-ringwear-equivalence.mjs'])
  workload[file]=createHash('sha256').update(await readFile(file)).digest('hex');
workload.framesSha256=createHash('sha256').update(JSON.stringify(sequences)).digest('hex');
const folders=[['baseline',pathToFileURL(resolve(baselineArg)+'/')],['candidate',new URL('../',import.meta.url)]];
const sources=[];
for(const [name,base] of folders){
  const rig=await import(new URL('tools/grip-continuity.mjs',base));
  const {poseCard}=await import(new URL('src/ensemble.js',base));
  await rig.preload([...new Set(sequences.flatMap(sequence=>sequence.ids))]);
  const hashes={};
  for(const file of ['src/ringwear.js','src/cloth-contact.js','src/cloth-shell.js','src/cloth-sweep.js','src/cloth-folds.js','src/actors.js','src/ensemble.js'])
    hashes[file]=createHash('sha256').update(await readFile(new URL(file,base))).digest('hex');
  sources.push({name,rig,poseCard,hashes});
}
const report={node:process.version,identity,workload,scope:'Headless original-rig CPU work; no renderer, hair filaments, GPU, browser, frame-rate or user acceptance claim.',
  controls:{lightRig:false,reducedMotion:false,traversal:'climb-v4',warmupRounds,measuredRounds:rounds},
  phaseTiming:'Identical wrappers on both sources. Shell is nested inside selfSweep when a static refit is required; do not add phase durations. Paired sweep remains included only in full pose.',
  sources:Object.fromEntries(sources.map(source=>[source.name,source.hashes])),equivalence:[],timings:[]};
const contexts=sequence=>sources.map(source=>({...source,actors:sequence.ids.map(source.rig.fittedActor)}));
const release=contexts=>contexts.forEach(context=>context.actors.forEach(actor=>actor.release()));

for(const sequence of sequences){
  const pair=contexts(sequence),modes=new Set();let checks=0;
  const compare=(frame,{reduced=false,label='sequence'}={})=>{
    const before=JSON.stringify(frame),states=[];
    for(const context of pair){
      context.poseCard(context.actors,frame,true,reduced);
      assert.equal(JSON.stringify(frame),before,sequence.name+' changed authority');
      states.push(context.actors.map(garmentFingerprint));
    }
    assert.deepEqual(states[1],states[0],sequence.name+' '+label+' tick '+frame.tick);
    for(const player of frame.players)modes.add(player.mode);
    checks++;
  };
  try{
    let previous;
    for(const frame of sequence.frames){
      if(previous)compare(sampleFrame(previous,frame,(previous.tick+frame.tick)/2),{label:'interpolated'});
      compare(frame);previous=frame;
    }
    const middle=sequence.frames[Math.floor(sequence.frames.length/2)];
    compare(middle,{label:'rewind'});
    const shifted=structuredClone(middle);shifted.players[0].x+=.017;
    compare(shifted,{label:'same-tick-changed-pose'});
    compare({...middle,options:{...middle.options,traversal:undefined}},{label:'unfitted-policy'});
    compare({...middle,version:38},{label:'archive-policy'});
    compare(middle,{label:'restored-policy'});
    compare(middle,{reduced:true,label:'reduced-motion'});
    compare(middle,{label:'restored-motion'});
    report.equivalence.push({sequence:sequence.name,ids:sequence.ids,comparedPoses:checks,modes:[...modes].sort(),mismatches:0});
    console.log('Exact pose/contact equivalence:',sequence.name,checks,'poses');
  }finally{release(pair);}
}

const summary=values=>{
  const sorted=values.toSorted((a,b)=>a-b);
  return {samples:sorted.length,meanMs:values.reduce((sum,value)=>sum+value,0)/values.length,
    medianMs:sorted[Math.floor(sorted.length/2)],p95Ms:sorted[Math.ceil(sorted.length*.95)-1]};
};
const phases=['drape','prepare','normals','shell','selfSweep','folds'];
for(const sequence of sequences){
  const pair=contexts(sequence);
  for(const context of pair){
    context.samples={pose:[],...Object.fromEntries(phases.map(phase=>[phase,[]]))};
    context.records=[];
    const wrap=(original,phase)=>typeof original!=='function'?original:new Proxy(original,{apply(target,receiver,args){
      const start=performance.now();
      try{return Reflect.apply(target,receiver,args);}finally{
        context.frame[phase]+=performance.now()-start;context.calls[phase]++;
      }
    }});
    for(const actor of context.actors){
      actor.lightRig=false;
      for(const [owner,key,phase] of [[actor.ringwear,'update','drape'],[actor.ringwear.contact,'prepare','prepare'],[actor.ringwear,'finish','normals']]){
        owner[key]=wrap(owner[key],phase);
      }
      for(const [key,phase] of [['shell','shell'],['sweep','selfSweep'],['folds','folds']]){
        const owner=actor.ringwear.contact;
        // Wrap lazy creation before a paired solver stores a WeakMap key.
        let current=wrap(owner[key],phase);
        Object.defineProperty(owner,key,{configurable:true,enumerable:true,
          get:()=>current,set:value=>{current=wrap(value,phase);}});
      }
    }
  }
  try{
    for(let round=-warmupRounds;round<rounds;round++)for(const [index,frame] of sequence.frames.entries()){
      const order=(round+index)%2?[pair[1],pair[0]]:pair;
      for(const [position,context] of order.entries()){
        context.frame=Object.fromEntries(phases.map(phase=>[phase,0]));
        context.calls=Object.fromEntries(phases.map(phase=>[phase,0]));
        const start=performance.now();context.poseCard(context.actors,frame,true,false);
        const elapsed=performance.now()-start;
        if(round<0)continue;
        context.samples.pose.push(elapsed);
        for(const phase of phases)context.samples[phase].push(context.frame[phase]);
        context.records.push({round,frame:index,tick:frame.tick,order:position,pose:elapsed,
          ...context.frame,calls:{...context.calls}});
      }
    }
    const result={sequence:sequence.name,ids:sequence.ids};
    for(const context of pair){
      for(const phase of ['drape','prepare','normals','shell','selfSweep'])
        assert.ok(context.records.some(record=>record.calls[phase]>0),'missing '+phase+' phase for '+context.name);
      result[context.name]=Object.fromEntries(Object.entries(context.samples).map(([name,values])=>[name,summary(values)]));
      result[context.name].rounds=Array.from({length:rounds},(_,round)=>Object.fromEntries(['pose',...phases]
        .map(phase=>[phase,summary(context.records.filter(record=>record.round===round).map(record=>record[phase]))])));
      result[context.name].raw=context.records;
    }
    report.timings.push(result);
    console.log('Warm CPU median:',sequence.name,'baseline',result.baseline.pose.medianMs.toFixed(3),'candidate',result.candidate.pose.medianMs.toFixed(3),'ms');
  }finally{release(pair);}
}
for(const source of sources)for(const [file,expected] of Object.entries(source.hashes)){
  const base=folders.find(([name])=>name===source.name)[1];
  assert.equal(createHash('sha256').update(await readFile(new URL(file,base))).digest('hex'),expected,
    source.name+' pose source changed during qualification: '+file);
}
report.identity.poseSourcesUnchangedAtCompletion=true;
report.completed=true;
if(output){
  await writeFile(output,JSON.stringify(report,null,2)+'\n');
  console.log('Saved CPU comparison:',output);
}else console.log(JSON.stringify(report,null,2));
