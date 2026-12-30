// Separate processes for fitting/pinning and independent holdout evaluation.
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {readPrivateArtifact} from './refinement-proxy-export.mjs';
import {trainCandidate,evaluateCandidate,replayStudy} from './refinement-training.mjs';
import {learningRoot,learningRegistry,withLearningCheckout} from './refinement-registry.mjs';
import {admitMotion,checkMotion,motionBytes,releaseMotion} from './refinement-motion.mjs';

export function learningArguments(args){
  const string={type:'string'};
  const {values:v}=parseArgs({args,strict:true,options:{
    action:string,registry:string,slot:string,profile:string,pin:string,motion:string,report:string,
    permit:string,gate:{type:'boolean'}
  }});
  if(!v.registry||!['train','evaluate','replay'].includes(v.action)||
     v.action!=='replay'&&v.report!==undefined||
     (v.motion!==undefined||v.permit!==undefined)&&(!v.motion||!v.permit))
    throw Error('Use --action train|evaluate|replay --registry PRIVATE_DIR [--motion FILE --permit FILE]');
  if(v.action==='train'){
    const slot=Date.parse(v.slot);
    if(v.pin!==undefined||v.gate||!Number.isSafeInteger(slot)||slot<0||slot%21600000||
       new Date(slot).toISOString()!==v.slot?.replace(/Z$/,'.000Z')||
       !['pilot','study','development'].includes(v.profile??'pilot'))
      throw Error('Training requires --slot YYYY-MM-DDThh:00:00Z on a six-hour boundary [--profile pilot|study|development]');
    if(v.profile==='development'&&v.motion)throw Error('Development cross-fitting accepts synthetic teachers only');
    return {...v,slot};
  }
  if(v.slot!==undefined||v.profile!==undefined||!/^[a-f0-9]{64}$/.test(v.pin??''))
    throw Error('Evaluation requires the prior --pin SHA256');
  if(v.action==='replay'&&(v.motion||v.gate||!/^[a-f0-9]{64}$/.test(v.report??'')))
    throw Error('Diagnostic replay requires synthetic --pin and --report SHA256');
  return v;
}

async function readMotion(v){
  const permit=readPrivateArtifact(learningRoot,v.permit,4096);
  return admitMotion(readPrivateArtifact(learningRoot,v.motion,motionBytes),
    JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(permit)));
}

export async function runLearning(v){
  return withLearningCheckout(async(revision,verify)=>{
    const registry=learningRegistry(v.registry);
    const motion=v.motion?await readMotion(v):null;
    try{return runAction(v,registry,revision,verify,motion);}
    finally{if(motion!==null)releaseMotion(motion);}
  });
}

function runAction(v,registry,revision,verify,motion){
    const recheck=()=>{
      verify();
      if(motion!==null)checkMotion(motion);
    };
    if(v.action==='train'){
      const candidate=trainCandidate({revision,slot:v.slot,profile:v.profile,motion});
      const {manifest:m}=candidate;
      recheck();
      const pin=registry.pin(candidate);
      const bouts=m.rounds.flatMap(r=>r.candidates).reduce((s,c)=>s+c.bouts,0);
      const [round]=m.rounds;
      const workload=m.plan.profile==='development'?{
        motionExamples:m.dataset.motionExamples,validationBouts:bouts,developmentSelection:round.selection,
        crossFit:round.crossFit.candidates[round.crossFit.chosen],
        validationImitation:round.candidates[round.pinned].imitation,
        validationUtilityDelta:round.candidates[round.pinned].delta
      }:{calibrated:m.dataset.motionExamples,changedCloneWeights:m.dataset.sourceInfluence,selfPlayBouts:bouts};
      return {action:v.action,revision,pin,modelSha256:m.modelSha256,persistentWeights:m.persistentWeights,
        teachers:m.dataset.native.bouts,demonstrations:m.training.clone.samples,
        ...workload,
        developmentRoundRobin:m.audit.edges.reduce((s,c)=>s+c.bouts,0),
        holdoutRun:false,promotionAuthorized:false};
    }
    const {manifest}=registry.load(v.pin,revision);
    if(v.action==='replay'){
      const replays=replayStudy(manifest,registry.evaluation(v.pin,v.report));
      return {action:v.action,revision,pin:v.pin,reportSha256:v.report,replays,promotionAuthorized:false};
    }
    if(JSON.stringify(motion)!==JSON.stringify(manifest.dataset.motion))
      throw Error('Re-supply the original motion bytes and live permit');
    const {slot,profile}=manifest.plan;
    const report=evaluateCandidate({revision,slot,profile,motion},manifest,()=>{
      recheck();
      return registry.claim(v.pin,manifest.plan);
    });
    recheck();
    const reportSha256=registry.report(v.pin,'evaluation',report);
    const development=profile==='development'?{developmentSelection:report.developmentSelection,
      heldOutPairedImitation:report.heldOutPairedImitation}:{};
    return {action:v.action,revision,pin:v.pin,reportSha256,
      holdoutBouts:report.candidate.bouts+report.baseline.bouts,
      changedTrajectories:report.changedTrajectories,studyReplaysVerified:report.studyReplaysVerified,
      utilityDelta:report.utilityDelta,checks:report.checks,...development,
      allStudyChecksPassed:report.allStudyChecksPassed,promotionAuthorized:false};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const options=learningArguments(process.argv.slice(2));
  const result=await runLearning(options);
  console.log(JSON.stringify(result,null,2));
  if(options.gate&&!result.allStudyChecksPassed)process.exitCode=1;
}
