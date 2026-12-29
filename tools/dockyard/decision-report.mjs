// Synthetic interventions only. This CLI has no browser, player-tape or
// human reference importer. Reuse the existing source pins and replay proof.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile,realpath,lstat} from 'node:fs/promises';
import {join,resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadRuntime} from '../refinement-video/runtime-adapter.mjs';
import {loadFittedRuntime} from '../refinement-video/native-fit.mjs';

const serialize=x=>JSON.stringify(x,(_key,v)=>{
  if(typeof v==='number'&&!Number.isFinite(v))throw Error('Nonfinite sample');
  return v;
});
const digest=x=>createHash('sha256').update(serialize(x)).digest('hex');
const read=async file=>JSON.parse(await readFile(file,'utf8'));
const version=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const tools=()=>execFileSync('git',['status','--porcelain','--','tools/dockyard','src',
  'tools/refinement-video','tools/grip-continuity.mjs','tools/grip-sequence.mjs',
  'tools/segment-triangle-distance.mjs','package.json','public/characters'],{encoding:'utf8'}).trim();
const local=name=>fileURLToPath(new URL(name,import.meta.url));
const schema='frwf2.dockyard.decision-study.v1';

// Preserve controls across interventions. Never promote the comparison of
// two responses to a human performance or a labeled impact force.
export function verifyStudy(study){
  const {sha256,...payload}=study,unique=new Set();
  const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
  const finite=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
  if(study.schema!==schema||study.split!=='development'||study.training_eligible!==false||
     study.source!=='scripted-engine'||study.canPublish!==false||study.cards.length!==4||
     study.hz!==60||study.basis.media!==false||study.basis.people!==false||
     study.basis.measuredForce!==false||study.basis.gameplayAdmission!==false||
     !hash(study.group)||!hash(study.rigs)||digest(payload)!==sha256)throw Error('Invalid study or digest');
  for(const [round,card] of study.cards.entries()){
    const {sweep,trials}=card;
    if(round!==card.round||card.options.rules!==39||sweep.seat!==card.card.seat||
       sweep.approach!==card.card.approach||sweep.trials.length!==29||trials.length!==29||
       !sweep.trials.every((x,i)=>x.age===i&&x.press===sweep.start+i&&x.advised===(x.outcome==='reversal')))
      throw Error('Incomplete sweep or mismatch with grip advice');
    const expected=sweep.trials.filter(x=>x.outcome==='reversal').map(x=>x.age);
    if(!expected.length||digest(expected)!==digest(sweep.openings))throw Error('Inconsistent openings');
    for(const [k,row] of trials.entries()){
      const {proof,result}=row;
      if(row.group!==study.group||result.age!==(k||null)||proof.revision!==study.revision||
        proof.samples!==proof.stateSamplesMatched||proof.ticks!==proof.samples-1||
        proof.deterministic!==true||unique.has(proof.commandTapeSha256)||
        result.outcome!==(k?sweep.trials[k].outcome:'throw')||row.ready.length!==2||
        result.actor!==1-sweep.seat||result.creditedTo!==(result.outcome==='reversal'?result.actor:sweep.seat)||
        !hash(proof.commandTapeSha256)||row.ready[result.actor]!==result.returnToControl||
        !row.ready.every(t=>Number.isInteger(t)&&t>=result.beat)||
        Math.max(...row.ready)+18!==proof.ticks||!Number.isFinite(row.prefixMaxM)||row.prefixMaxM<0||row.prefixMaxM>1e-7||
        (k?result.receipt?.tick!==result.press:result.receipt!==null||result.press!==null)||
        (k&&(result.press!==sweep.start+k||result.beat!==sweep.trials[k].tick)))
        throw Error('Missing or conflicting decision lineage');
      const cue=result.press??sweep.start;
      const ticks=[...new Set([cue,result.beat,...row.ready])].sort((a,b)=>a-b);
      if(row.samples.length!==ticks.length||row.first.length!==2||
         row.first.some(r=>r!==null&&(!k||!Number.isInteger(r.tick)||r.tick<cue||r.tick>cue+45||
           r.delayTicks!==r.tick-cue||!study.basis.markers.includes(r.joint)||
           !Number.isFinite(r.distanceM)||r.distanceM<study.basis.thresholdM)))
        throw Error('Invalid response sample');
      for(const [i,sample] of row.samples.entries()){
        if(sample.tick!==ticks[i]||!hash(sample.state_sha256)||sample.players.length!==2||
          sample.players.some((p,j)=>p.slot!==j||p.forceN!==null||!finite(p.soleGapM,2)||
            p.hands.length!==2||![p.pelvis,p.velocity,p.acceleration,p.angular,...p.hands].every(v=>finite(v,3))))
          throw Error('Invalid physical evidence');
      }
      unique.add(proof.commandTapeSha256);
    }
  }
  return unique.size;
}

async function measure(runtime,fitted){
  const {scenario,defenseSweep,describeTrial,runTrial}=await import('./decision.js');
  const {authorityProof}=await import('./review.mjs');
  const {markers,threshold,observeResponse}=await import('./response.mjs');
  const {features}=await import('./dataset.mjs');
  const {bakeFrame,joints}=await import('./fit.js');
  const {fittedActor,preload}=await import('../grip-continuity.mjs');
  const {revision,tree}=runtime.source;
  const group=digest(['dockyard_powerslam','chad','dale','rules39']);
  const cards=[];
  await preload(['chad','dale']);
  for(let round=0;round<4;round++){
    const card=scenario(round),base=runTrial(card);
    const sweep=defenseSweep(base),trials=[],control=[];
    const hashes=base.frames.map(f=>digest(f.match));
    // Age zero remains an unmodified sweep observation. Simultaneous entry
    // can preempt the planned grip, so no outcome or ready pose is invented.
    for(let age=0;age<=28;age++){
      const ep=age?runTrial(card,age):base;
      const result=describeTrial(ep,base,sweep);
      const states=ep.frames.map(f=>digest(f.match));
      const proof=authorityProof(runtime,ep,states);
      const actors=ep.options.ids.map(fittedActor);
      const first=[null,null],samples=[];
      const cue=result.press??sweep.start;
      let prefixMaxM=0,previous=[null,null];
      try{
        for(const a of actors)a.qualification={};
        for(const row of ep.frames){
          const tick=row.match.tick;
          if(tick<cue&&states[tick]!==hashes[tick])throw Error('Authority diverged before intervention');
          const players=bakeFrame(row,actors);
          if(!age)control.push(players);
          if(tick<cue)for(const [i,p] of players.entries())for(const name of joints){
            const baseline=control[tick][i].bones[name];
            prefixMaxM=Math.max(prefixMaxM,Math.hypot(...p.bones[name].map((v,k)=>v-baseline[k])));
          }
          if(age&&tick<=cue+45)observeResponse(first,players,control[tick],tick,cue);
          // Derivatives use the immediately preceding native ticks even when
          // we retain only decision and event samples in the compact table.
          const retain=[cue,ep.beat,...ep.ready].some(n=>n>=tick&&n-tick<=2);
          if(!retain){previous=[null,null];continue;}
          const kinematics=players.map((p,i)=>features(p,previous[i]));
          previous=kinematics;
          if(![cue,ep.beat,...ep.ready].includes(tick))continue;
          samples.push({tick,state_sha256:states[tick],players:kinematics.map((p,i)=>({
            slot:i,mode:row.match.players[i].mode,
            pelvis:p.bones.pelvis,velocity:p.velocities.pelvis,acceleration:p.accelerations.pelvis,
            angular:p.angular.pelvis,hands:[p.bones.leftHand,p.bones.rightHand],
            soleGapM:p.soleGapM,support:p.support,supportBasis:p.supportBasis,grip:p.grip,forceN:null
          }))});
        }
      }finally{actors.forEach(a=>a.release());}
      if(ep.frames.some((row,t)=>digest(row.match)!==states[t]))throw Error('Pose mutated game');
      trials.push({group,result,proof,first,ready:ep.ready,prefixMaxM,samples});
    }
    cards.push({round,card,options:base.options,sweep,trials});
    console.error('Checked round',round+1,'with',trials.length,'full replays');
  }
  const payload={schema,revision,tree,hz:60,group,source:'scripted-engine',training_eligible:false,
    split:'development',canPublish:false,rigs:digest(fitted.identity),cards,
    basis:{kind:'Fitted chronological game poses. Consecutive backward derivatives. Missing history is null.',
      first:'First landmark divergence vs no response through input +45 ticks. Null if none or control.',
      thresholdM:threshold,markers,samples:'Cue or press, outcome and each ready tick. Hands and soles in left, right order.',
      coordinates:'right-handed +Y up, m, m/s, m/s², rad/s',
      support:'bind proxy over assumed plane',contact:'solver residual only',measuredForce:false,
      people:false,media:false,gameplayAdmission:false}};
  const study={...payload,sha256:digest(payload)};
  verifyStudy(study);
  return study;
}

async function main(){
  const [source,file,mode,...extra]=process.argv.slice(2);
  if(!source||!file||extra.length||(mode&&mode!=='--verify'))
    throw Error('Supply a scripted control package, output JSON and optional --verify');
  const folder=await realpath(source),root=await realpath('.');
  const destination=join(await realpath(dirname(file)),resolve(file).split(sep).at(-1));
  if([root,folder].some(p=>destination===p||destination.startsWith(p+sep))||
     (await lstat(dirname(destination))).mode&0o077)throw Error('Use a separate private directory');
  const meta=await read(join(folder,'package.json'));
  if(meta.upstream||meta.tools.dirty_tools||meta.revision!==version()||tools())
    throw Error('Use a clean checkout and matching scripted controls without external inputs');
  const verify=()=>execFileSync(process.env.PYTHON??'python3',['-B',local('./pipeline.py'),'--verify',folder]);
  verify();
  const runtime=await loadRuntime(root,join(folder,'runtime.json'));
  const fitted=await loadFittedRuntime(root,join(folder,'native-source.json'),local('./three-r188.json'));
  if(runtime.source.revision!==meta.revision||runtime.source.tree!==meta.tree||
     fitted.identity.revision!==meta.revision||fitted.identity.tree!==meta.tree)throw Error('Crossed source pins');
  if(mode){
    const info=await lstat(destination);
    if(!info.isFile()||info.nlink!==1||info.mode&0o077||info.size>16*1024*1024)
      throw Error('Use a private, regular study file');
  }
  const before=mode?await read(destination):null;
  if(mode)verifyStudy(before);
  const study=await measure(runtime,fitted);
  verify();
  if(meta.revision!==version()||tools())throw Error('Source changed during experiment');
  if(mode){
    if(serialize(study)!==serialize(before)||serialize(before)!==serialize(await read(destination)))
      throw Error('Study does not reconstruct');
  }else await writeFile(destination,serialize(study)+'\n',{flag:'wx',mode:0o600});
  console.log(serialize({revision:study.revision,sha256:study.sha256,
    matchedTapes:verifyStudy(study),recomputed:!!mode}));
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
