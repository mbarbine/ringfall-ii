// Optional lab dependency. No graph, weights, observations or per-call
// outputs are served as resources, returned in reports or written to disk.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {cpus,totalmem} from 'node:os';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {learningRegistry,withLearningCheckout} from '../../refinement-registry.mjs';
import {compilePolicy,openShadowPolicy,MODEL_BYTES,DEADLINE_MS} from '../../refinement-policy.js';
import {digest} from '../../refinement-training.mjs';
import {spar} from '../../refinement-sparring.mjs';
import {runtime,providers,referenceRows,graphSpec,samples,warmup,probes,grade,verdict} from './policy.mjs';

const ortBase=new URL('./node_modules/onnxruntime-web/',import.meta.url);
const files={
  'ort.min.mjs':'52a134dde25935f0b3d31aae963f5b858583cd356c5ba05a0c50cc62eb786d72',
  'ort.wasm.min.mjs':'c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234',
  'ort-wasm-simd-threaded.mjs':'30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3',
  'ort-wasm-simd-threaded.wasm':'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
  'ort-wasm-simd-threaded.jsep.mjs':'7838b4b2e77d6f1a739cd0de800e7f18a089328b365e6af4d416a88a94fd7fd3',
  'ort-wasm-simd-threaded.jsep.wasm':'5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f'
};
const codecSha='b6cb83ec708b51f5bcce8295a2dc1452e430d6c8696db2da68c5233d9359cb3f';
const origin='https://study.localhost';
const headers={'Cache-Control':'no-store','Cross-Origin-Opener-Policy':'same-origin',
  'Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Resource-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'none'; base-uri 'none'; worker-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'"};

function assets(model){
  const checked=(name,expected)=>{
    let bytes;
    try{bytes=readFileSync(new URL(name,ortBase));}
    catch{throw Error('Run npm ci --prefix tools/renaissance/onnx --ignore-scripts to install the optional runtime');}
    if(digest(bytes)!==expected)throw Error('Unexpected ONNX package bytes');
    return bytes;
  };
  const resources=new Map();
  for(const [file,sha] of Object.entries(files))
    resources.set(origin+'/ort/'+file,checked('dist/'+file,sha));
  for(const file of ['provider.mjs','policy.mjs','../../refinement-policy.js'])
    resources.set(new URL(file,origin+'/tools/renaissance/onnx/').href,readFileSync(new URL(file,import.meta.url)));
  // Use the schema bundled with this exact ORT package only in this CLI.
  // Ordinary test discovery and game builds have no optional imports.
  const codec='lib/onnxjs/ort-schema/protobuf/onnx.js';
  checked(codec,codecSha);
  const {onnx}=createRequire(import.meta.url)('./node_modules/onnxruntime-web/'+codec);
  if(onnx.ModelProto.verify(model))throw Error('Invalid ONNX graph schema');
  const graph=Uint8Array.from(onnx.ModelProto.encode(model).finish());
  if(!graph.length||graph.length>MODEL_BYTES)throw Error('ONNX graph exceeds policy budget');
  return {graph,resources};
}

export async function prepareComparison({manifest:m,binary}){
  if(m?.kind!=='refinement-learning-pin'||m.dataset?.kind!=='synthetic-teachers'||
     m.dataset.motion!==null||m.persistentWeights!==true||m.promotionAuthorized!==false||
     m.plan?.revision!==m.revision||!(binary instanceof Uint8Array)||binary.byteLength>MODEL_BYTES||
     m.modelBytes!==binary.byteLength)
    throw Error('Only pinned synthetic models can enter the ONNX comparison');
  const pin={revision:m.revision,version:m.version,scope:m.scope,sha256:m.modelSha256,rules:m.plan.rules};
  const snapshot=new Uint8Array(binary);
  const verified=await openShadowPolicy(snapshot,pin);
  if(!verified.ready)throw Error('Invalid synthetic candidate');
  verified.close();
  const model=JSON.parse(new TextDecoder().decode(snapshot));
  if(model.datasetSha256!==m.datasetSha256||model.configurationSha256!==m.configurationSha256||
    model.seed!==m.seed)throw Error('Changed candidate lineage');
  return {pin,snapshot,weights:model.weights};
}

async function provider(browser,resources,name,request){
  const context=await browser.newContext({serviceWorkers:'block'});
  const served=new Set();
  try{
    await context.route('**/*',route=>{
      const url=route.request().url();
      if(url===origin+'/')return route.fulfill({contentType:'text/html',headers,
        body:'<!doctype html><title>FRWF2 policy comparison</title>'});
      if(!resources.has(url))return route.abort();
      served.add(url);
      return route.fulfill({headers,body:resources.get(url),
        contentType:url.endsWith('.wasm')?'application/wasm':'text/javascript'});
    });
    const page=await context.newPage();
    await page.goto(origin+'/');
    const result=await page.evaluate(data=>new Promise(resolve=>{
      const worker=new Worker('/tools/renaissance/onnx/provider.mjs',{type:'module'});
      const finish=row=>{clearTimeout(timer);worker.terminate();resolve(row);};
      const timer=setTimeout(()=>finish({status:'failed',reason:'provider timeout'}),60000);
      worker.onerror=worker.onmessageerror=()=>finish({status:'failed',reason:'worker failed'});
      worker.onmessage=e=>finish(e.data);
      const bytes=new Uint8Array(data.bytes);
      worker.postMessage({...data,bytes},[bytes.buffer]);
    }),{name,...request});
    const evidence=result.evidence??={};
    const loaded=file=>served.has(origin+'/ort/'+file);
    const wasm=name==='wasm',prefix='ort-wasm-simd-threaded'+(wasm?'':'.jsep');
    if(name!=='javascript'){
      evidence.moduleLoaded=loaded(wasm?'ort.wasm.min.mjs':'ort.min.mjs')&&loaded(prefix+'.mjs');
      evidence.wasmLoaded=loaded(prefix+'.wasm');
      evidence.wasmOnly=wasm&&![...served].some(url=>url.endsWith('/ort.min.mjs')||url.includes('.jsep.'));
    }
    evidence.runtimeBytes=[...served].filter(url=>url.startsWith(origin+'/ort/'))
      .reduce((n,url)=>n+resources.get(url).byteLength,0);
    return result;
  }finally{await context.close();}
}

async function benchmark(candidate,pin){
  const {manifest}=candidate,{pin:identity,snapshot,weights}=await prepareComparison(candidate);
  const {graph,resources}=assets(graphSpec(weights));
  const native=compilePolicy(weights),decisions=[];
  let source;
  try{source=spar(manifest.plan.teachers[0],{decisions,policies:[native,null]});}
  finally{native.close();}
  const observations=decisions.slice(0,samples);
  if(!observations.length||decisions.length!==source.trace.length)throw Error('No development decisions');
  const reference=referenceRows(observations,weights);
  if(reference.some((row,i)=>row.bias.some((v,j)=>source.trace[i][j+2]!==v)))
    throw Error('Development decision mismatch');

  const graphSha256=digest(graph);
  const {chromium}=await import('@playwright/test');
  const metal=process.platform==='darwin'&&process.arch==='arm64'&&process.env.FRWF_SWIFTSHADER!=='1';
  const args=metal?['--enable-gpu','--use-angle=metal']:[];
  const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,args});
  try{
    const rows={};
    for(const name of providers){
      const js=name==='javascript';
      const run=await provider(browser,resources,name,{pin:identity,observations,
        bytes:[...(js?snapshot:graph)],expected:js?identity.sha256:graphSha256});
      rows[name]=grade(name,run,reference);
    }
    return {schema:1,kind:'renaissance-onnx',revision:manifest.revision,rules:39,pin,
      modelSha256:identity.sha256,modelBytes:snapshot.length,graphSha256,graphBytes:graph.length,
      source:'synthetic-development',observations:observations.length,
      observationsSha256:digest(JSON.stringify(observations)),sourceTraceSha256:source.receipt.traceSha256,
      runtime:'onnxruntime-web@'+runtime,packageAssets:files,codecSha256:codecSha,
      browser:'Chromium '+browser.version(),host:process.platform+' '+process.arch,
      requestedAngle:metal?'metal':'default',cpu:cpus()[0]?.model??'unknown',memoryGiB:Math.round(totalmem()/2**30),
      samples,warmup,profiledWarmupRequests:probes,deadlineMs:DEADLINE_MS,providers:rows,...verdict(rows),
      physicalGpuVerified:false,authority:'brain-v1',
      boundary:'Isolated Worker calls. Readback included. No live delivery, gameplay, hardware or cross-device qualification.'};
  }finally{await browser.close();graph.fill(0);snapshot.fill(0);weights.fill(0);}
}

export async function compareOnnx({registry:path,pin}){
  return withLearningCheckout(async(revision,verify)=>{
    const registry=learningRegistry(path);
    const report=await benchmark(registry.load(pin,revision),pin);
    verify();
    const reportSha256=registry.report(pin,'inference',report);
    return {reportSha256,...report};
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values}=parseArgs({strict:true,options:{registry:{type:'string'},pin:{type:'string'},gate:{type:'boolean'}}});
  if(!values.registry||!values.pin)throw Error('Use --registry PRIVATE_DIR --pin SHA256 [--gate]');
  const report=await compareOnnx(values);
  console.log(JSON.stringify(report,null,2));
  if(values.gate&&!report.passed)process.exitCode=1;
}
