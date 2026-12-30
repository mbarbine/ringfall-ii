import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {syntheticModelBytes,POLICY_VERSION,FEATURES,MODEL_SIZE} from '../tools/refinement-policy.js';
import {digest} from '../tools/refinement-training.mjs';
import {prepareComparison} from '../tools/renaissance/onnx/measure.mjs';
import {runtime,samples,warmup,providers,graphSpec,referenceRows,decodeScores,
  isTacticalProfile,grade,verdict} from '../tools/renaissance/onnx/policy.mjs';

const weights=Array.from({length:MODEL_SIZE},(_,i)=>(i*53)%255-127);
const observations=Array.from({length:12},(_,j)=>FEATURES.map((_,i)=>i?(i*29+j*17)%255-127:127));
const reference=referenceRows(observations,weights);

test('isolated ONNX lock is pinned and routine test discovery needs no optional install',()=>{
  const json=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url)));
  const optional=json('tools/renaissance/onnx/package.json');
  const lock=json('tools/renaissance/onnx/package-lock.json');
  assert.equal(optional.private,true);
  assert.deepEqual(optional.dependencies,{'onnxruntime-web':runtime});
  assert.equal(lock.packages['node_modules/onnxruntime-web'].version,runtime);
  for(const [key,row] of Object.entries(lock.packages))if(key){
    assert.match(row.resolved,/^https:\/\/registry\.npmjs\.org\//);
    assert.match(row.integrity,/^sha512-/);
  }
  const app=json('package.json');
  assert.equal(app.dependencies?.['onnxruntime-web'],undefined);
  assert.equal(app.devDependencies?.['onnxruntime-web'],undefined);
});

test('one MatMul transposes the action-major quantized policy exactly',()=>{
  const spec=graphSpec(weights);
  assert.equal(spec.graph.node.length,1);
  assert.equal(spec.graph.node[0].opType,'MatMul');
  assert.deepEqual(spec.graph.initializer[0].dims,[16,3]);
  const matrix=spec.graph.initializer[0].floatData;
  for(const [i,x] of observations.entries()){
    const logits=[0,1,2].map(a=>x.reduce((z,v,k)=>z+v*matrix[3*k+a],0));
    assert.deepEqual(logits,reference[i].scores);
    assert.deepEqual(decodeScores(logits),reference[i].bias);
  }
  for(const w of [Array(MODEL_SIZE),[0],weights.map(()=>128),weights.map(()=>-128),weights.map(()=>.5)])
    assert.throws(()=>graphSpec(w));
  for(const x of [null,[],[NaN,0,0],[0,0,.1],[0,258065,0]])assert.equal(decodeScores(x),null);
  assert.deepEqual(decodeScores([0,508,254]),[3,0]);
  assert.deepEqual(decodeScores([508,0,254]),[-2,0]);
});

test('a restricted, damaged or mismatched pin fails before optional provider initialization',async()=>{
  const revision='a'.repeat(40),seed=12;
  const id={revision,seed,datasetSha256:'b'.repeat(64),configurationSha256:'c'.repeat(64)};
  const binary=syntheticModelBytes({...id,weights});
  const manifest={kind:'refinement-learning-pin',...id,plan:{revision,rules:39},
    dataset:{kind:'synthetic-teachers',motion:null},promotionAuthorized:false,
    version:POLICY_VERSION,scope:'offline-shadow',persistentWeights:true,
    modelBytes:binary.length,modelSha256:digest(binary)};
  const accepted=await prepareComparison({manifest,binary});
  assert.deepEqual(accepted.weights,weights);
  for(const patch of [{dataset:{...manifest.dataset,motion:{}}},{dataset:{kind:'player',motion:null}},
    {promotionAuthorized:true},{persistentWeights:false},{version:'2.0.0'},{seed:13},
    {scope:'gameplay'},{modelSha256:'d'.repeat(64)},{modelBytes:0}])
    await assert.rejects(prepareComparison({manifest:{...manifest,...patch},binary}));
  binary[0]^=1;
  assert.notEqual(accepted.snapshot[0],binary[0]);
  await assert.rejects(prepareComparison({manifest,binary}));
});

function run(){
  return {status:'completed',loadMs:2,batchMs:100,
    evidence:{runtime,moduleLoaded:true,wasmLoaded:true,wasmOnly:true,modelVerified:true,
      adapter:{available:true},sameAdapter:true,profiledMatMuls:8,
      gpuReadbacks:samples+warmup,deviceErrors:0,deviceLost:false,cpuResults:samples+warmup},
    rows:Array.from({length:samples},(_,i)=>({...reference[i%reference.length],elapsed:.12}))};
}

test('WebGPU attribution requires the bound adapter, a MatMul profile and actual readback',()=>{
  const event={version:1,kernelType:'MatMul',kernelName:'TacticalScores',outputsMetadata:[{dims:[1,3]}],
    startTime:4,endTime:12};
  assert.ok(isTacticalProfile(event));
  for(const patch of [{kernelType:'Add'},{kernelName:'other'},{startTime:30},{outputsMetadata:[]}])
    assert.equal(isTacticalProfile({...event,...patch}),false);
  for(const patch of [{adapter:null},{sameAdapter:false},{profiledMatMuls:0},{gpuReadbacks:samples},
    {deviceLost:true},{deviceErrors:1},{runtime:'other'},{wasmLoaded:false}]){
    const input=run();
    Object.assign(input.evidence,patch);
    const result=grade('webgpu',input,reference);
    assert.equal(result.status,'unconfirmed');
    assert.equal(result.confirmed,false);
    assert.equal(result.mismatches,null);
    assert.equal(result.fallbacks,samples);
  }
});

test('absent providers and missed deadlines have neutral fallback with no hidden parity claims',()=>{
  const rows=Object.fromEntries(providers.map(name=>[name,grade(name,run(),reference)]));
  assert.deepEqual(verdict(rows),{allProvidersConfirmed:true,allOutputsMatched:true,
    allWithinDeadline:true,passed:true,promotionAuthorized:false});
  const slow=run();
  slow.rows[0].elapsed=2;
  slow.rows[0].bias=[100,100];
  slow.rows[1].scores=[500000,0,0];
  const trial=grade('wasm',slow,reference);
  assert.equal(trial.deadlineMisses,1);
  assert.equal(trial.scoreMismatches,1);
  assert.equal(trial.mismatches,1);
  assert.equal(trial.fallbacks,2);
  assert.equal(trial.fallback,'brain-v1');
  assert.equal(verdict({...rows,wasm:trial}).passed,false);
  const missing=grade('webgpu',{status:'unavailable',reason:'adapter'},reference);
  assert.equal(missing.timings,null);
  assert.equal(missing.mismatches,null);
  assert.equal(verdict({...rows,webgpu:missing}).allOutputsMatched,false);
  assert.equal(verdict({...rows,webgpu:missing}).allProvidersConfirmed,false);
  const fallback=run();
  fallback.evidence.wasmOnly=false;
  assert.equal(grade('wasm',fallback,reference).confirmed,false);
  assert.throws(()=>grade('unknown',run(),reference));
});
