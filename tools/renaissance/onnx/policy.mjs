// A single, fixed ONNX graph. The lab never accepts an uploaded graph,
// operator name, URL, output path or arbitrary tensor shape.
import {FEATURES,ACTIONS,FEATURE_SCALE,WEIGHT_SCALE,MODEL_SIZE,DEADLINE_MS,
  POLICY_VERSION,compilePolicy} from '../../refinement-policy.js';

export const runtime='1.31.1';
export const samples=512;
export const warmup=32;
export const probes=8;
export const providers=Object.freeze(['javascript','wasm','webgpu']);
const width=FEATURES.length;
const heads=ACTIONS.length;
const validWeights=w=>Array.isArray(w)&&w.length===MODEL_SIZE&&
  Array.from(w).every(n=>Number.isInteger(n)&&Math.abs(n)<=127);

// Stored weights are action-major. ONNX MatMul expects a [16,3] matrix.
// Float32 holds the source integers and each partial sum exactly in range.
// Browser agreement must still be measured on every provider.
export function graphSpec(weights){
  if(width!==16||heads!==3||!validWeights(weights))throw Error('Invalid tactical matrix');
  const tensor=(name,n)=>({name,type:{tensorType:{elemType:1,
    shape:{dim:[{dimValue:1},{dimValue:n}]}}}});
  const matrix=Array.from({length:MODEL_SIZE},(_,i)=>weights[(i%heads)*width+Math.floor(i/heads)]);
  return {irVersion:8,producerName:'frwf2-offline',producerVersion:POLICY_VERSION,
    opsetImport:[{domain:'',version:13}],
    graph:{name:'FRWF2SyntheticPolicy',input:[tensor('observation',width)],output:[tensor('scores',heads)],
      initializer:[{name:'weights',dataType:1,dims:[width,heads],floatData:matrix}],
      node:[{name:'TacticalScores',opType:'MatMul',input:['observation','weights'],output:['scores']}]}};
}

// Preserve JS rounding including negative half steps. Do not substitute an
// ONNX Round node, which would use different tie behavior.
export function decodeScores(values){
  if(!values||values.length!==heads||
    !Array.from(values).every(n=>Number.isInteger(n)&&Math.abs(n)<=width*127*127))return null;
  const [hand,leg,tie]=values,units=WEIGHT_SCALE*FEATURE_SCALE;
  const clip=(v,cap)=>Math.max(-cap,Math.min(cap,Math.round(v)))||0;
  return [clip(20*(leg-hand)/units,32),clip(9*(2*tie-hand-leg)/units,24)];
}

export function referenceRows(observations,weights){
  const model=compilePolicy(weights);
  try{
    return observations.map(x=>{
      const bias=model.infer(x);
      if(!bias)throw Error('Invalid synthetic observation');
      const scores=ACTIONS.map((_,i)=>x.reduce((s,v,k)=>s+v*weights[i*width+k],0));
      return {scores,bias};
    });
  }finally{model.close();}
}

export function isTacticalProfile(event){
  return event?.version===1&&event.kernelType==='MatMul'&&event.kernelName==='TacticalScores'&&
    Number.isSafeInteger(event.startTime)&&Number.isSafeInteger(event.endTime)&&
    event.startTime>=0&&event.endTime>=event.startTime&&
    event.outputsMetadata?.length===1&&event.outputsMetadata[0]?.dims?.join(',')==='1,3';
}

export function timings(values){
  if(!values.length||!values.every(v=>Number.isFinite(v)&&v>=0))throw Error('Invalid inference timers');
  const sorted=values.toSorted((a,b)=>a-b);
  const p=n=>sorted[Math.ceil(n*sorted.length)-1];
  return {count:values.length,mean:values.reduce((a,b)=>a+b,0)/values.length,
    p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)};
}

const equal=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every((v,i)=>v===a[i]);
export function grade(name,run,reference){
  if(!providers.includes(name)||!reference?.length)throw Error('Unknown comparison workload');
  const {evidence={},loadMs=null,batchMs=null}=run;
  const base={requested:name,evidence,loadMs,batchMs,confirmed:false,timings:null,
    mismatches:null,scoreMismatches:null,deadlineMisses:null,fallbacks:samples,fallback:'brain-v1'};
  if(['failed','unavailable'].includes(run.status))
    return {...base,status:run.status,reason:run.reason};
  if(run.status!=='completed'||!Array.isArray(run.rows)||run.rows.length!==samples||
      ![loadMs,batchMs].every(v=>Number.isFinite(v)&&v>=0))
    return {...base,status:'failed',reason:'incomplete measurement'};
  const times=timings(run.rows.map(row=>row.elapsed));
  const deadlineMisses=run.rows.filter(row=>row.elapsed>DEADLINE_MS).length;
  const count=samples+warmup;
  const loaded=evidence.runtime===runtime&&evidence.moduleLoaded===true&&evidence.wasmLoaded===true;
  const confirmed=name==='javascript'?evidence.modelVerified===true:
    name==='wasm'?loaded&&evidence.cpuResults===count&&evidence.wasmOnly===true:
    loaded&&evidence.adapter?.available===true&&evidence.sameAdapter===true&&
      Number.isSafeInteger(evidence.profiledMatMuls)&&evidence.profiledMatMuls>0&&
      evidence.gpuReadbacks===count&&evidence.deviceErrors===0&&
      evidence.deviceLost===false;
  if(!confirmed)return {...base,status:'unconfirmed',reason:'provider evidence incomplete',timings:times,deadlineMisses};
  let mismatches=0,scoreMismatches=0,fallbacks=0;
  for(const [i,row] of run.rows.entries()){
    const expected=reference[i%reference.length];
    const scoreMismatch=name!=='javascript'&&!equal(row.scores,expected.scores);
    const mismatch=!equal(row.bias,expected.bias);
    if(mismatch)mismatches++;
    if(scoreMismatch)scoreMismatches++;
    if(mismatch||scoreMismatch||row.elapsed>DEADLINE_MS)fallbacks++;
  }
  return {...base,status:'measured',confirmed:true,timings:times,mismatches,
    scoreMismatches:name==='javascript'?null:scoreMismatches,deadlineMisses,fallbacks};
}

export function verdict(rows){
  const measured=providers.map(name=>rows[name]);
  const allProvidersConfirmed=measured.every(row=>row?.confirmed===true&&row.status==='measured');
  const allOutputsMatched=allProvidersConfirmed&&measured.every(row=>
    row.mismatches===0&&(row.requested==='javascript'||row.scoreMismatches===0));
  const allWithinDeadline=allProvidersConfirmed&&measured.every(row=>row.deadlineMisses===0);
  return {allProvidersConfirmed,allOutputsMatched,allWithinDeadline,
    passed:allOutputsMatched&&allWithinDeadline,promotionAuthorized:false};
}
