import test from 'node:test';
import assert from 'node:assert/strict';
import {chmodSync,linkSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {learningRegistry,learningRoot} from '../tools/refinement-registry.mjs';
import {digest,learningPlan} from '../tools/refinement-training.mjs';
import {readPrivateArtifact} from '../tools/refinement-proxy-export.mjs';
import {ACTIONS,FEATURES,MODEL_BYTES,MODEL_SIZE,POLICY_VERSION,compilePolicy,
  openShadowPolicy,syntheticModelBytes} from '../tools/refinement-policy.js';
import {openShadowWorker} from '../tools/refinement-shadow.js';

const revision='d'.repeat(40);
const h=value=>digest(JSON.stringify(value));
const x=FEATURES.map((_,i)=>i===0?127:0);

function fixture(){
  const plan=learningPlan({revision,slot:0});
  const weights=Array(MODEL_SIZE).fill(0);
  weights[0]=-32;
  weights[FEATURES.length]=32;
  const dataset={kind:'synthetic-teachers',motion:null};
  const rounds=Array.from({length:plan.configuration.generations},(_,generation)=>({generation}));
  const identity={revision,seed:plan.seed,datasetSha256:h(dataset),configurationSha256:h([plan.sha256,rounds])};
  const binary=syntheticModelBytes({...identity,weights});
  const modelSha256=digest(binary);
  const pin={revision,scope:'offline-shadow',sha256:modelSha256,version:POLICY_VERSION,rules:39};
  const manifest={schema:1,kind:'refinement-learning-pin',...identity,modelId:'frwf2-linear-'+modelSha256,
    modelSha256,modelBytes:binary.length,persistentWeights:true,version:POLICY_VERSION,scope:pin.scope,
    baseline:'brain-v1',rollback:'brain-v1',plan,dataset,rounds,observations:FEATURES,actions:ACTIONS,
    status:'IMPLEMENTED, NOT QUALIFIED',promotionAuthorized:false};
  return {weights,binary,pin,manifest};
}

function directory(t){
  const dir=mkdtempSync(join(tmpdir(),'frwf-learning-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('the quantized policy is isolated from mutable buffers and bounded for extreme observations',()=>{
  const f=fixture(),policy=compilePolicy(f.weights);
  f.weights.fill(127);
  assert.deepEqual(policy.infer(x),[32,0]);
  const extreme=compilePolicy(Array.from({length:MODEL_SIZE},(_,i)=>i<FEATURES.length?127:-127));
  assert.deepEqual(extreme.infer(x.map(()=>127)),[-32,-24]);
  for(const invalid of [[127],Array(FEATURES.length),[...x,1],x.map(()=>0),x.map(()=>128),
    x.map(()=>NaN),x.map(()=>.5),null,{length:16}])
    assert.equal(policy.infer(invalid),null);
  for(const weights of [[1],Array(MODEL_SIZE),Array(MODEL_SIZE).fill(128),
    Array(MODEL_SIZE).fill(-128),Array(MODEL_SIZE).fill(.1)])assert.throws(()=>compilePolicy(weights));
  policy.close();
  assert.equal(policy.infer(x),null);
});

test('verified policy negotiates exact bytes, source revision, rules and schema before warming',async()=>{
  const {pin,binary}=fixture();
  const original=new Uint8Array(binary);
  const future=openShadowPolicy(binary,pin,()=>0);
  binary.fill(0);
  const policy=await future;
  assert.equal(policy.ready,true);
  assert.deepEqual(policy.infer(x),[32,0]);
  policy.close();
  assert.equal(policy.infer(x),null);
  for(const patch of [{version:'2.0.0'},{revision:'c'.repeat(40)},{rules:38},
    {scope:'gameplay'},{sha256:'b'.repeat(64)}]){
    const bad=await openShadowPolicy(original,{...pin,...patch});
    assert.equal(bad.ready,false);
    assert.equal(bad.infer(x),null);
  }
  const changed={...pin,sha256:'0'.repeat(64)};
  const before=openShadowPolicy(original,changed);
  changed.sha256=pin.sha256;
  assert.equal((await before).ready,false);
  assert.equal((await openShadowPolicy(binary,pin)).reason,'integrity');
  assert.equal((await openShadowPolicy(new Uint8Array(MODEL_BYTES+1),pin)).ready,false);
});

test('even rehashed noncanonical or overprivileged model payloads fail closed',async()=>{
  const {binary,pin}=fixture();
  const model=JSON.parse(new TextDecoder().decode(binary));
  for(const patch of [{actions:['punch','kick','signature']},{featureScale:255},
    {weights:[0]},{promotionAuthorized:true},{scope:'gameplay'},{deadlineMs:99},
    {source:'authorized-video'},{rules:38},{script:'untrusted'},{features:[...FEATURES,'input']}]){
    const bad=new TextEncoder().encode(JSON.stringify({...model,...patch}));
    const policy=await openShadowPolicy(bad,{...pin,sha256:digest(bad)});
    assert.equal(policy.ready,false);
  }
  for(const bytes of [Buffer.from('{'),Buffer.from([0xff]),Buffer.from('[1,2]'),
    Buffer.concat([binary,Buffer.from(' ')])]){
    assert.equal((await openShadowPolicy(bytes,{...pin,sha256:digest(bytes)})).ready,false);
  }
});

test('late or failed inference and missing workers fall back to the existing CPU sampler',async()=>{
  const {binary,pin}=fixture();
  const readings=[0,2,7,5,9,NaN,14,14.1];
  const policy=await openShadowPolicy(binary,pin,()=>readings.shift());
  assert.equal(policy.ready,true);
  for(let i=0;i<3;i++)assert.equal(policy.infer(x),null);
  assert.deepEqual(policy.infer(x),[32,0]);
  assert.equal(policy.fallbacks,3);
  const broken=await openShadowPolicy(binary,pin,()=>{throw Error('clock unavailable');});
  assert.equal(broken.infer(x),null);
  const worker=await openShadowWorker(binary,pin);
  assert.equal(worker.ready,false);
  assert.equal(await worker.infer(x),null);
});

test('the shadow host admits one outstanding request, ignores stale replies and releases on close',async t=>{
  const saved=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  let instance;
  class ControlledWorker {
    constructor(){instance=this;}
    postMessage(message){
      this.last=message;
      if(message.type==='load')queueMicrotask(()=>this.answer(message.id,{ready:true,sha256:message.pin.sha256}));
    }
    answer(id,value){this.onmessage({data:{id,value}});}
    terminate(){this.closed=true;}
  }
  Object.defineProperty(globalThis,'Worker',{value:ControlledWorker,configurable:true});
  t.after(()=>{if(saved)Object.defineProperty(globalThis,'Worker',saved);else delete globalThis.Worker;});
  const {binary,pin}=fixture();
  const worker=await openShadowWorker(binary,pin);
  assert.equal(worker.ready,true);
  const one=worker.infer(x),id=instance.last.id;
  const busy=worker.infer(x);
  instance.answer(id-1,[-4,2]);
  instance.answer(id,[4,2]);
  assert.deepEqual(await one,[4,2]);
  assert.equal(await busy,null);
  const excessive=worker.infer(x);
  instance.answer(instance.last.id,[33,1]);
  assert.equal(await excessive,null);
  const pending=worker.infer(x);
  worker.close();
  assert.equal(await pending,null);
  assert.equal(instance.closed,true);
  assert.equal(worker.ready,false);
  assert.equal(await worker.infer(x),null);
});

test('private registry pins are idempotent and consume a holdout seed block only once',t=>{
  const dir=directory(t),store=learningRegistry(dir),f=fixture();
  const pin=store.pin(f);
  assert.equal(pin,store.pin(f));
  assert.equal(pin,digest(readFileSync(join(dir,'pin-'+pin+'.json'))));
  const restored=store.load(pin,revision);
  assert.deepEqual(restored.manifest,f.manifest);
  assert.deepEqual([...restored.binary],[...f.binary]);
  assert.throws(()=>store.load(pin,'f'.repeat(40)));
  assert.throws(()=>store.load('../escape',revision));
  assert.equal(store.claim(pin,f.manifest.plan),true);
  assert.throws(()=>store.claim('1'.repeat(64),learningPlan({revision,slot:0,profile:'study'})),/EEXIST/);
  assert.throws(()=>store.report(pin,'evaluation',{promotionAuthorized:true}));
  assert.throws(()=>store.report(pin,'other',{promotionAuthorized:false}));
  assert.equal(store.report(pin,'inference',{promotionAuthorized:false}).length,64);
  const report={promotionAuthorized:false,modelSha256:f.manifest.modelSha256};
  const hash=store.report(pin,'evaluation',report);
  assert.deepEqual(store.evaluation(pin,hash),report);
  assert.throws(()=>store.evaluation('f'.repeat(64),hash));
  writeFileSync(join(dir,'evaluation-'+hash+'.json'),'{}');
  assert.throws(()=>store.evaluation(pin,hash),/integrity/);
});

test('registry rejects tampering, incompatible permissions, aliases and model lineage drift',t=>{
  const dir=directory(t),store=learningRegistry(dir),f=fixture();
  const pin=store.pin(f);
  const path=join(dir,'model-'+f.manifest.modelSha256+'.json');
  const alias=join(dir,'alias.json');
  symlinkSync(path,alias);
  assert.throws(()=>readPrivateArtifact(learningRoot,alias));
  assert.throws(()=>readPrivateArtifact(learningRoot,path,2));
  assert.throws(()=>readPrivateArtifact(learningRoot,path,1e9));
  chmodSync(path,0o644);
  assert.throws(()=>store.load(pin,revision));
  chmodSync(path,0o600);
  writeFileSync(path,'tampered');
  assert.throws(()=>store.load(pin,revision),/integrity/);
  assert.throws(()=>store.pin(f),/changed/);
  assert.equal(readFileSync(path,'utf8'),'tampered');
  const manifest=join(dir,'pin-'+pin+'.json');
  linkSync(manifest,join(dir,'extra.json'));
  assert.throws(()=>store.load(pin,revision),/Private/);
  for(const patch of [{rollback:'other'},{promotionAuthorized:true},{persistentWeights:false},
    {datasetSha256:'f'.repeat(64)},{configurationSha256:'e'.repeat(64)}])
    assert.throws(()=>store.pin({...f,manifest:{...f.manifest,...patch}}));
  chmodSync(dir,0o755);
  assert.throws(()=>learningRegistry(dir));
  chmodSync(dir,0o700);
  assert.throws(()=>learningRegistry(learningRoot));
});
