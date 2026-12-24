// tools/profile-ringwear.mjs
// Run with node --cpu-prof; retain the warmed pose window separately from setup.
import {writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {preload,fittedActor} from './grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {garmentSequences} from './ringwear-equivalence-cases.mjs';

const output=process.argv.find(value=>value.startsWith('--output='))?.slice(9);
if(!output)throw Error('Pass --output=/absolute/path/to/profile-window.json.');
const sequences=garmentSequences(),contexts=[],counts={};
await preload([...new Set(sequences.flatMap(sequence=>sequence.ids))]);
for(const sequence of sequences){
  const actors=sequence.ids.map(fittedActor);
  for(const actor of actors){
    actor.lightRig=false;
    const {cloth,contact}=actor.ringwear,index=cloth.geometry.index.array;
    let exteriorFaces=0;
    for(let i=0;i<index.length;i+=3)
      if(!contact.inside[index[i]]&&!contact.inside[index[i+1]]&&!contact.inside[index[i+2]])exteriorFaces++;
    counts[actor.id]={vertices:cloth.geometry.attributes.position.count,triangles:index.length/3,exteriorFaces};
  }
  contexts.push({...sequence,actors});
}
const report={node:process.version,revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  scope:'Original-rig full pose CPU profile, with all normal-motion cloth/contact passes. No renderer or GPU timing.',
  controls:{lightRig:false,reducedMotion:false,traversal:'climb-v4',warmupRounds:1,measuredRounds:2},
  sourceSha256:{},rigs:counts,scenes:[],clock:'process.hrtime microseconds; verify containment in the V8 CPU profile clock before filtering.'};
for(const file of ['src/ringwear.js','src/cloth-contact.js','src/cloth-shell.js','src/cloth-sweep.js','src/ensemble.js'])
  report.sourceSha256[file]=createHash('sha256').update(await readFile(new URL('../'+file,import.meta.url))).digest('hex');
console.log('Profile rig counts:',JSON.stringify(counts));
try{
  for(const context of contexts)for(const frame of context.frames)poseCard(context.actors,frame,true,false);
  report.startUs=Number(process.hrtime.bigint()/1000n);
  const start=performance.now();
  for(let round=0;round<report.controls.measuredRounds;round++)for(const context of contexts){
    const begin=performance.now();
    for(const frame of context.frames)poseCard(context.actors,frame,true,false);
    report.scenes.push({round,sequence:context.name,poses:context.frames.length,elapsedMs:performance.now()-begin});
  }
  report.elapsedMs=performance.now()-start;
  report.endUs=Number(process.hrtime.bigint()/1000n);
}finally{for(const context of contexts)for(const actor of context.actors)actor.release();}
await writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log('Saved warmed CPU profile window:',output,'measured',report.elapsedMs.toFixed(1),'ms');
