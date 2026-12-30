// Measure a pre-pinned synthetic model in a separate Chromium module Worker.
// Playwright intercepts every browser request. No server binds a port and
// model bytes never appear in a URL, page resource, trace or deployment.
import {readFileSync} from 'node:fs';
import {cpus,totalmem} from 'node:os';
import {parseArgs} from 'node:util';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {learningRegistry,withLearningCheckout} from './refinement-registry.mjs';
import {compilePolicy,openShadowPolicy,DEADLINE_MS} from './refinement-policy.js';
import {spar} from './refinement-sparring.mjs';

// Optional, in-memory build of the existing Render Lab fixtures. No dev
// server, user configuration, public directory copy or emitted bundle.
async function addContentionResources(resources,origin){
  const {build}=await import('vite');
  const entry=fileURLToPath(new URL('./refinement-contention.js',import.meta.url));
  const bundle=await build({configFile:false,envFile:false,publicDir:false,logLevel:'error',
    build:{target:'esnext',write:false,minify:false,
      lib:{entry,formats:['es']}}});
  const chunks=[bundle].flat().flatMap(r=>r.output).filter(x=>x.type==='chunk');
  if(chunks.length!==1||!chunks[0].isEntry)throw Error('Unexpected contention bundle');
  resources.set(origin+'/refinement-contention.js',chunks[0].code);
  const {fighters}=JSON.parse(readFileSync(new URL('../src/data/visuals.json',import.meta.url)));
  for(const id of ['chad','dale']){
    const {model,skin,hair}=fighters[id];
    for(const path of [model,skin,hair,'/portraits/'+id+'.png']){
      if(!/^\/(characters|portraits)\/[a-zA-Z0-9_.-]+\.(webp|glb|png)$/.test(path))
        throw Error('Unexpected Render Lab input');
      resources.set(origin+path,readFileSync(new URL('../public'+path,import.meta.url)));
    }
  }
}

async function benchmark({binary,manifest},contention){
  if(!binary||manifest.dataset.motion!==null)throw Error('Only independent synthetic models can enter the browser');
  const pin={revision:manifest.revision,version:manifest.version,scope:manifest.scope,
    sha256:manifest.modelSha256,rules:manifest.plan.rules};
  const verified=await openShadowPolicy(binary,pin);
  if(!verified.ready)throw Error('Invalid browser candidate');
  verified.close();
  const rows=[],card=manifest.plan.teachers[0];
  const native=compilePolicy(JSON.parse(binary).weights);
  let source;
  try{source=spar(card,{policies:[native,null],decisions:rows});}
  finally{native.close();}
  if(!rows.length||rows.length!==source.trace.length)throw Error('No synthetic decisions');
  const examples=rows.map((x,i)=>({x,expected:source.trace[i].slice(2)}));

  const {chromium}=await import('@playwright/test');
  const metal=process.platform==='darwin'&&process.arch==='arm64'&&
    process.env.FRWF_SOFTWARE_COMPOSITOR!=='1'&&process.env.FRWF_SWIFTSHADER!=='1';
  const args=contention?(metal?['--enable-gpu','--use-angle=metal']:
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader']):[];
  const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,args});
  try{
    const context=await browser.newContext({serviceWorkers:'block'});
    const origin='http://127.0.0.1';
    const allowed=['refinement-policy.js','refinement-shadow.js','refinement-worker.js'];
    const resources=new Map(allowed.map(name=>[origin+'/'+name,
      readFileSync(new URL('./'+name,import.meta.url))]));
    if(contention)await addContentionResources(resources,origin);
    const headers={'Cache-Control':'no-store','Content-Security-Policy':
      "default-src 'none'; worker-src 'self'; script-src 'self'; "+
      (contention?"connect-src 'self'; img-src 'self' blob: data:":"connect-src 'none'")};
    await context.route('**/*',route=>{
      const url=route.request().url();
      if(url===origin+'/')return route.fulfill({contentType:'text/html',headers,
        body:'<!doctype html><title>FRWF2 local policy study</title>'});
      if(resources.has(url)){
        const contentType=url.endsWith('.glb')?'model/gltf-binary':url.endsWith('.png')?'image/png':
          url.endsWith('.webp')?'image/webp':'text/javascript';
        return route.fulfill({contentType,headers,body:resources.get(url)});
      }
      return route.abort();
    });
    const page=await context.newPage();
    await page.goto(origin+'/');
    const {replies,...metrics}=await page.evaluate(async({bytes,pin,examples,contention})=>{
      const {openShadowWorker,DELIVERY_MS}=await import('/refinement-shadow.js');
      const model=new Uint8Array(bytes);
      const began=performance.now();
      const policy=await openShadowWorker(model,pin);
      const loadMs=performance.now()-began;
      if(!policy.ready)throw Error('Browser candidate unavailable: '+policy.reason);
      const timings=[],replies=[];
      let mismatches=0,fallbacks=0,concurrent=null;
      try{
        for(let i=0;i<Math.max(2048,examples.length);i++){
          const row=examples[i%examples.length];
          const start=performance.now();
          const value=await policy.infer(row.x);
          timings.push(performance.now()-start);
          if(i<examples.length)replies.push(value);
          if(!value){
            fallbacks++;
            // Allow a late reply to drain between independent measurements.
            await new Promise(resolve=>setTimeout(resolve,1));
          }
          else if(value[0]!==row.expected[0]||value[1]!==row.expected[1])mismatches++;
        }
        if(contention){
          const {profileContention}=await import('/refinement-contention.js');
          concurrent=await profileContention(policy,examples);
        }
      }finally{policy.close();}
      const afterClose=await policy.infer(examples[0].x);
      model[0]^=1;
      const damaged=await openShadowWorker(model,pin);
      const rejected=!damaged.ready&&damaged.reason==='integrity';
      damaged.close();
      timings.sort((a,b)=>a-b);
      const q=p=>timings[Math.ceil(timings.length*p)-1];
      return {loadMs,deliveries:timings.length,replies,concurrent,
        deliveryMs:{mean:timings.reduce((a,b)=>a+b)/timings.length,p50:q(.50),p95:q(.95),p99:q(.99),max:q(1)},
        fallbacks,mismatches,deliveryBudgetMs:DELIVERY_MS,closedFallback:afterClose===null,
        tamperRejected:rejected};
    },{bytes:[...binary],pin,examples,contention});
    const complete=replies.length===source.trace.length&&replies.every((v,i)=>
      v&&v[0]===examples[i].expected[0]&&v[1]===examples[i].expected[1]);
    const replay=complete?spar(card,{replay:source.trace.map(([t,seat],i)=>[t,seat,...replies[i]])}):null;
    const replayVerified=complete&&JSON.stringify(source.receipt)===JSON.stringify(replay.receipt);
    const passed=replayVerified&&metrics.tamperRejected&&metrics.closedFallback&&metrics.mismatches===0&&
      metrics.fallbacks===0&&metrics.deliveryMs.p95<=metrics.deliveryBudgetMs&&
      (!contention||metrics.concurrent.passed);
    return {schema:1,kind:'refinement-shadow-inference',revision:manifest.revision,
      modelSha256:manifest.modelSha256,modelBytes:binary.length,kernelBudgetMs:DEADLINE_MS,
      browser:'Chromium '+browser.version(),host:process.platform+' '+process.arch,
      requestedAngle:contention?(metal?'metal':'swiftshader'):null,
      cpu:cpus()[0]?.model??'unknown',memoryGiB:Math.round(totalmem()/2**30),
      source:'synthetic-development',examples:examples.length,...metrics,passed,
      replayVerified,traceSha256:source.receipt.traceSha256,eventsSha256:source.receipt.eventsSha256,
      boundary:contention?'Isolated and Render Lab shadow samples. No live input or room timing.':
        'Worker request round trips in isolation. No live rendering, input or room timing.',
      promotionAuthorized:false};
  }finally{await browser.close();}
}

export async function measureInference({registry:path,pin,contention=false}){
  return withLearningCheckout(async(revision,verify)=>{
    const registry=learningRegistry(path),report=await benchmark(registry.load(pin,revision),contention);
    verify();
    const reportSha256=registry.report(pin,'inference',report);
    return {reportSha256,...report};
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values}=parseArgs({strict:true,options:{registry:{type:'string'},pin:{type:'string'},contention:{type:'boolean'}}});
  if(!values.registry||!values.pin)throw Error('Use --registry PRIVATE_DIR --pin SHA256');
  const report=await measureInference(values);
  console.log(JSON.stringify(report,null,2));
  if(!report.passed)process.exitCode=1;
}
