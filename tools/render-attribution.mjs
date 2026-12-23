// tools/render-attribution.mjs
// Attribute a bounded, unchanged-quality run without changing game clocks or graphics.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {mkdir,open,readFile,writeFile} from 'node:fs/promises';
import {dirname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const START='FRWF:render-attribution:start',END='FRWF:render-attribution:end';
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const errorRecord=error=>({name:error.name,message:error.message,stack:error.stack});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function bounded(promise,ms,label){
  let timer;
  try{return await Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error(`${label} exceeded ${ms} ms`)),ms);
  })]);}finally{clearTimeout(timer);}
}

export function parseOptions(arguments_){
  const options={baseURL:'http://127.0.0.1:4187',durationMs:12000,
    output:resolve(root,'test-results','render-attribution',new Date().toISOString().replace(/[:.]/g,'-')),
    chromiumPath:process.env.FRWF_CHROMIUM};
  const names={'--revision':'revision','--base-url':'baseURL','--output':'output',
    '--duration-ms':'durationMs','--chromium-path':'chromiumPath'};
  for(let i=0;i<arguments_.length;i++){
    if(arguments_[i]==='--serve'){options.serve=true;continue;}
    const key=names[arguments_[i]];
    assert.ok(key&&arguments_[i+1]&&!arguments_[i+1].startsWith('--'),`Unknown or incomplete argument: ${arguments_[i]}`);
    options[key]=arguments_[++i];
  }
  assert.match(options.revision??'',/^[0-9a-f]{40}$/,'--revision requires an exact commit SHA');
  const url=new URL(options.baseURL);
  assert.ok(['http:','https:'].includes(url.protocol)&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)
    &&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash,'Only a loopback origin is supported');
  options.baseURL=url.origin;
  if(options.serve)assert.equal(url.protocol,'http:','Owned preview requires an HTTP loopback origin');
  options.durationMs=Number(options.durationMs);
  assert.ok(Number.isInteger(options.durationMs)&&options.durationMs>=1000&&options.durationMs<=20000,
    'Capture duration must be an integer from 1000 to 20000 ms');
  options.output=resolve(options.output);
  return options;
}

export function unionDuration(intervals){
  const sorted=intervals.filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&b>=a)
    .toSorted((a,b)=>a[0]-b[0]||a[1]-b[1]);
  let total=0,start=null,end=null;
  for(const [a,b] of sorted){
    if(start===null){start=a;end=b;}
    else if(a<=end)end=Math.max(end,b);
    else{total+=end-start;start=a;end=b;}
  }
  return start===null?0:total+end-start;
}

export function networkFailureKind(value,baseURL){
  const url=new URL(value);
  return url.origin===baseURL&&(url.pathname==='/api'||url.pathname.startsWith('/api/'))
    ?'serviceFailures':'assetFailures';
}

// Trace durations overlap and can contain waits. Keep inclusive totals separate
// from per-thread interval unions; neither quantity is hardware GPU utilization.
export function summarizeTrace(payload){
  const events=Array.isArray(payload)?payload:payload.traceEvents;
  assert.ok(Array.isArray(events),'Trace must contain a traceEvents array');
  const markers=name=>events.filter(e=>e.name===name&&Number.isFinite(e.ts));
  const starts=markers(START),ends=markers(END);
  assert.equal(starts.length,1,'Trace must contain exactly one capture-start marker');
  assert.equal(ends.length,1,'Trace must contain exactly one capture-end marker');
  const lower=starts[0].ts,upper=ends[0].ts;
  assert.ok(upper>lower,'Capture markers must be ordered');
  const processes=new Map(),threadNames=new Map(),threads=new Map(),stacks=new Map(),spans=[];
  const accounting={totalEvents:events.length,completeSpans:0,pairedSpans:0,
    unmatchedBegin:0,unmatchedEnd:0,invalidDuration:0,unattributedAsyncEvents:0};
  for(const event of events){
    const key=`${event.pid}:${event.tid}`;
    if(event.ph==='M'){
      if(event.name==='process_name')processes.set(event.pid,event.args?.name??'unnamed');
      if(event.name==='thread_name')threadNames.set(key,event.args?.name??'unnamed');
    }else if(event.ph==='X'){
      if(Number.isFinite(event.ts)&&Number.isFinite(event.dur)&&event.dur>=0){
        spans.push({...event,end:event.ts+event.dur});accounting.completeSpans++;
      }else accounting.invalidDuration++;
    }else if(event.ph==='B'){
      const stack=stacks.get(key)??[];stack.push(event);stacks.set(key,stack);
    }else if(event.ph==='E'){
      const begin=stacks.get(key)?.pop();
      if(!begin){accounting.unmatchedEnd++;continue;}
      if(!Number.isFinite(begin.ts)||!Number.isFinite(event.ts)||event.ts<begin.ts){
        accounting.invalidDuration++;continue;
      }
      const tdur=Number.isFinite(begin.tts)&&Number.isFinite(event.tts)&&event.tts>=begin.tts?event.tts-begin.tts:undefined;
      spans.push({...begin,end:event.ts,tdur});accounting.pairedSpans++;
    }else if(['b','e','n','S','T','F'].includes(event.ph))accounting.unattributedAsyncEvents++;
  }
  for(const stack of stacks.values())accounting.unmatchedBegin+=stack.length;
  for(const event of spans){
    const a=Math.max(lower,event.ts),b=Math.min(upper,event.end);
    if(b<=a)continue;
    const key=`${event.pid}:${event.tid}`;
    const thread=threads.get(key)??{pid:event.pid,tid:event.tid,intervals:[],events:new Map()};
    threads.set(key,thread);thread.intervals.push([a,b]);
    const label=JSON.stringify([event.cat??'',event.name??'unnamed']);
    const row=thread.events.get(label)??{name:event.name??'unnamed',category:event.cat??'',count:0,
      inclusiveMs:0,maxMs:0,clippedSpans:0,recordedThreadDurationMs:null,threadDurationSamples:0,
      unavailableThreadDurationSamples:0,clippedThreadDurationSamples:0};
    row.count++;row.inclusiveMs+=(b-a)/1000;row.maxMs=Math.max(row.maxMs,(b-a)/1000);
    if(a!==event.ts||b!==event.end){
      row.clippedSpans++;row.clippedThreadDurationSamples++;
    }else if(Number.isFinite(event.tdur)&&event.tdur>=0){
      row.recordedThreadDurationMs=(row.recordedThreadDurationMs??0)+event.tdur/1000;row.threadDurationSamples++;
    }else row.unavailableThreadDurationSamples++;
    thread.events.set(label,row);
  }
  return {window:{startTraceUs:lower,endTraceUs:upper,wallMs:(upper-lower)/1000},accounting,
    threads:[...threads.values()].map(thread=>({pid:thread.pid,tid:thread.tid,
      process:processes.get(thread.pid)??'unnamed',thread:threadNames.get(`${thread.pid}:${thread.tid}`)??'unnamed',
      tracedSpanUnionMs:unionDuration(thread.intervals)/1000,
      events:[...thread.events.values()].sort((a,b)=>b.inclusiveMs-a.inclusiveMs)}))
      .sort((a,b)=>b.tracedSpanUnionMs-a.tracedSpanUnionMs),
    interpretation:'Each event total is inclusive wall time, possibly including waits; nested event rows overlap and must not be summed. Per-thread union avoids double counting only on that thread. Threads run concurrently. Recorded thread durations come from tdur (or paired tts differences) only for complete, unclipped spans; missing values are not zero and clipped CPU time is never prorated. These nested thread durations must not be summed across event labels either. Async/flow events remain in the raw trace and are not assigned a fabricated duration. No whole-process CPU busy time, GPU execution time, frame rate or gameplay acceptance is inferred.'};
}

// Installed only by this diagnostic before navigation. Observe native calls and
// shader inputs; do not submit extra GL work, force completion or rewrite rAF.
export function installWebGLObservation(){
  const proto=globalThis.WebGL2RenderingContext?.prototype;
  const contexts=new Map(),programs=new WeakMap(),shaders=new WeakMap(),objects=new WeakMap(),restores=[];
  let active=false,drawCount=0,dropped=0,nextObject=0,nextProgram=0,nextContext=0,sourceCodeUnits=0,startPageMs=null,endPageMs=null;
  const rows=new Map(),programRows=[],errors=new Set();
  const LIMIT=100000,SOURCE_LIMIT=8*1024*1024;
  const id=object=>{if(!object)return 0;if(!objects.has(object))objects.set(object,++nextObject);return objects.get(object);};
  const context=gl=>{
    if(!contexts.has(gl))contexts.set(gl,{id:++nextContext,gl,framebuffer:0,program:null,viewport:null});
    return contexts.get(gl);
  };
  function patch(name,observe){
    const original=proto?.[name];if(typeof original!=='function')return;
    const descriptor=Object.getOwnPropertyDescriptor(proto,name);
    const wrapped=function(...args){return observe.call(this,original,args);};
    Object.defineProperty(proto,name,{configurable:true,writable:true,...descriptor,value:wrapped});
    restores.push(()=>{if(proto[name]!==wrapped)return;
      if(descriptor)Object.defineProperty(proto,name,descriptor);else delete proto[name];});
  }
  patch('shaderSource',function(original,args){
    const result=Reflect.apply(original,this,args);
    const text=String(args[1]);
    if(sourceCodeUnits+text.length<=SOURCE_LIMIT){shaders.set(args[0],text);sourceCodeUnits+=text.length;}
    else errors.add('Shader source capture exceeded its bounded budget');
    return result;
  });
  patch('attachShader',function(original,args){
    const result=Reflect.apply(original,this,args);
    let program=programs.get(args[0]);
    if(!program){
      if(programRows.length>=512){errors.add('Program metadata capture exceeded 512 entries');return result;}
      program={id:++nextProgram,context:context(this).id,shaders:[]};programs.set(args[0],program);programRows.push(program);
    }
    const source=shaders.get(args[1]);if(source&&!program.shaders.includes(source))program.shaders.push(source);
    return result;
  });
  patch('useProgram',function(original,args){
    const result=Reflect.apply(original,this,args);context(this).program=programs.get(args[0])??null;return result;
  });
  patch('bindFramebuffer',function(original,args){
    const result=Reflect.apply(original,this,args);
    if(args[0]===0x8D40||args[0]===0x8CA9)context(this).framebuffer=id(args[1]);
    return result;
  });
  patch('viewport',function(original,args){
    const result=Reflect.apply(original,this,args);context(this).viewport=args.slice(0,4);return result;
  });
  for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
    patch(name,function(original,args){
      if(!active)return Reflect.apply(original,this,args);
      if(++drawCount>LIMIT){dropped++;return Reflect.apply(original,this,args);}
      const state=context(this),program=state.program?.id??0;
      const key=JSON.stringify([state.id,state.framebuffer,program,name,state.viewport,args[0]]);
      const row=rows.get(key)??{context:state.id,framebuffer:state.framebuffer,program,method:name,
        viewport:state.viewport,mode:args[0],calls:0,thrownCalls:0,elements:0,submissionMs:0,maxSubmissionMs:0,
        firstAt:null,lastAt:null,submissionsOver16Ms:0};
      rows.set(key,row);
      const start=performance.now();
      try{return Reflect.apply(original,this,args);}
      catch(error){row.thrownCalls++;throw error;}
      finally{
        const duration=performance.now()-start;
        row.calls++;row.submissionMs+=duration;row.maxSubmissionMs=Math.max(row.maxSubmissionMs,duration);
        row.firstAt??=start;row.lastAt=start;if(duration>16)row.submissionsOver16Ms++;
        const count=name.startsWith('drawArrays')?args[2]:args[1];
        const instances=name.endsWith('Instanced')?args.at(-1):1;
        row.elements+=Number(count)*Number(instances);
      }
    });
  }
  Object.defineProperty(window,'frwfRenderAttribution',{configurable:true,value:{
    start(){assertIdle();active=true;startPageMs=performance.mark('FRWF:render-attribution:start')?.startTime??performance.now();},
    stop(){endPageMs=performance.mark('FRWF:render-attribution:end')?.startTime??performance.now();active=false;return this.report();},
    report(){return {supported:!!proto,startPageMs,endPageMs,drawCount,dropped,sourceCodeUnits,errors:[...errors],
      contexts:[...contexts.values()].map(({id,gl})=>({id,canvasId:gl.canvas?.id??null,
        width:gl.drawingBufferWidth,height:gl.drawingBufferHeight})),
      programs:programRows.map(({id,context,shaders})=>({id,context,shaders:[...shaders]})),
      submissions:[...rows.values()].sort((a,b)=>b.submissionMs-a.submissionMs),
      interpretation:'Draw-call JavaScript elapsed time includes submission and possible queue backpressure; it is not shader execution time. Elements counts include instancing and are not a visibility or pixel-cost estimate. Shader sources are the actual inputs supplied to WebGL. This observer adds overhead. No gl.finish, readPixels, GPU query, rAF replacement, frame injection, or graphics change is performed.'};},
    restore(){active=false;for(const restore of restores.reverse())restore();}
  }});
  function assertIdle(){if(active||drawCount)throw Error('A diagnostic page supports one capture segment');}
}

function sourceIdentity(revision){
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  const paths=['src','public','package.json','package-lock.json','index.html','vite.config.js'];
  const files=git('ls-files','-z','--cached','--others','--exclude-standard','--',...paths).split('\0').filter(Boolean).sort();
  const digest=createHash('sha256');
  for(const file of files)digest.update(file+'\0').update(createHash('sha256').update(readFileSync(resolve(root,file))).digest());
  const value={revision:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),
    runtimeStatus:git('status','--porcelain','--',...paths),workingTreeStatus:git('status','--porcelain'),
    runtimeFiles:files.length,runtimeSha256:digest.digest('hex'),
    harnessSha256:sha256(readFileSync(fileURLToPath(import.meta.url))),node:process.version,
    platform:process.platform,architecture:process.arch};
  assert.equal(value.revision,revision,'Diagnostic requires the exact requested revision');
  assert.equal(value.runtimeStatus,'','Runtime/build inputs must be clean; stage and pin the candidate first');
  return value;
}

async function snapshot(page){
  return page.evaluate(()=>({at:performance.now(),hidden:document.hidden,
    gameplay:window.frwfGameplayEvidence?.('poll'),arena:window.frwfArenaEvidence?.(),
    controls:{graphics:document.querySelector('#graphics')?.value,
      reduced:document.querySelector('#motion-reduced')?.checked,
      pace:document.querySelector('#pace')?.textContent.trim(),
      gameHidden:document.querySelector('#game')?.hidden,overlayHidden:document.querySelector('#overlay')?.hidden,
      dials:[...document.querySelectorAll('#dials input')].map(input=>[input.id,input.value]),
      innerWidth,innerHeight,devicePixelRatio,prefersReducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches}}));
}
function checkQuality(value){
  const {controls,gameplay,arena}=value;
  assert.equal(value.hidden,false);assert.equal(controls.gameHidden,false);assert.equal(controls.overlayHidden,true);
  assert.deepEqual([controls.graphics,controls.reduced,controls.pace,controls.prefersReducedMotion],['cinema',false,'1×',false]);
  assert.deepEqual([controls.innerWidth,controls.innerHeight,controls.devicePixelRatio],[1280,800,1]);
  const dials=Object.fromEntries(controls.dials);
  assert.deepEqual(['dial-speed','dial-hands','dial-slam','dial-hold'].map(id=>dials[id]),['1','1','0','0']);
  assert.deepEqual([gameplay.metadata.rules,gameplay.metadata.mode,gameplay.metadata.drill,gameplay.metadata.venue],[39,'training','ten','dome']);
  assert.deepEqual(gameplay.latest.players.map(p=>p.id),['chad','dale']);
  assert.ok(gameplay.latest.players.every(p=>p.mode==='ready'&&!p.outside&&!p.eliminated));
  assert.equal(gameplay.graphics.blocked,false);assert.equal(gameplay.invalid,0);assert.deepEqual(gameplay.faults,[]);
  assert.deepEqual([arena.quality,arena.effectiveQuality,arena.reduced],['cinema','cinema',false]);
  assert.deepEqual(arena.camera.drawingBuffer,{width:1600,height:1000});
  assert.deepEqual([arena.render.pixelRatio,arena.render.qualityCap,arena.render.shadows],[1.25,2,true]);
}
async function prepare(page,baseURL){
  await page.goto(`${baseURL}/?gameplayEvidence=1`,{waitUntil:'domcontentloaded'});
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('cinema');
  await page.locator('#motion-reduced').uncheck();
  await page.locator('#entrances').uncheck();
  await page.locator('#frame-stats').check();
  await page.locator('#close-help').click();
  await page.locator('[data-mode=training]').click();
  await page.locator('#player').selectOption('chad');
  await page.locator('#opponent').selectOption('dale');
  await page.locator('#venue').selectOption('dome');
  await page.locator('#drill').selectOption('ten');
  await page.locator('#start').click();
  await page.locator('#overlay').waitFor({state:'hidden',timeout:60000});
  await page.waitForFunction(()=>{
    const evidence=window.frwfGameplayEvidence?.(true);
    return evidence?.totalFrames>0&&evidence.latest.players.every(p=>p.mode==='ready'&&!p.outside&&!p.eliminated);
  },null,{timeout:20000,polling:250});
}
async function servedIdentity(page,baseURL){
  const resources=await page.evaluate(()=>performance.getEntriesByType('resource').map(entry=>entry.name));
  const urls=[baseURL+'/',...new Set(resources.filter(value=>{
    const url=new URL(value);return url.origin===baseURL&&/\.(?:js|css)$/.test(url.pathname);
  }))];
  const dist=resolve(root,'dist');
  return Promise.all(urls.map(async url=>{
    const pathname=decodeURIComponent(new URL(url).pathname),local=resolve(dist,pathname==='/'?'index.html':'.'+pathname);
    assert.ok(local.startsWith(dist+sep),'Served resource must resolve inside dist');
    const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
    assert.equal(response.status,200,`Served resource: ${pathname}`);
    const bytes=Buffer.from(await response.arrayBuffer()),hash=sha256(bytes);
    assert.equal(hash,sha256(await readFile(local)),`Served resource differs from local dist: ${pathname}`);
    return {path:pathname,bytes:bytes.length,sha256:hash};
  }));
}

export async function capture(options){
  const output=options.output;
  await mkdir(output,{recursive:true});
  const json=(name,value)=>writeFile(resolve(output,name),JSON.stringify(value,null,2)+'\n');
  const launchArgs=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing',
    '--num-raster-threads=2','--disable-dev-shm-usage','--no-sandbox'];
  const report={schema:1,kind:'bounded-render-attribution',startedAt:new Date().toISOString(),options,
    settings:{launchArgs,viewport:{width:1280,height:800},deviceScaleFactor:1},errors:[],assetFailures:[],serviceFailures:[],
    limitations:['SwiftShader/software-compositor diagnostic, never native-GPU or physical-device qualification.',
      'Tracing and WebGL wrappers add observation overhead; this is not an FPS comparison or an ownership/recovery acceptance test.',
      'No screenshots/video, V8 stack profiler, injected gameplay inputs, state writes, clock writes, quality changes or forced GL completion.',
      'Unavailable same-origin API services are retained separately from asset failures. Static-preview capture does not qualify API behavior.',
      'Served bytes are matched to local dist; source-to-build identity also requires the separate clean build receipt.'],
    acceptance:{gameplay:false,frameRate:false,nativeGPU:false,release:false}};
  let browser,session,page,previewServer,tracing=false,completed;
  const hardTimer=setTimeout(()=>{report.hardBudgetExceeded=true;browser?.close().catch(()=>{});},180000);
  try{
    report.source=sourceIdentity(options.revision);
    if(options.serve){
      const {preview}=await import('vite'),url=new URL(options.baseURL);
      previewServer=await bounded(preview({configFile:false,root,appType:'mpa',logLevel:'error',
        build:{outDir:'dist'},preview:{host:url.hostname.replace(/^\[|\]$/g,''),port:Number(url.port)||80,strictPort:true}}),
      10000,'Start owned static preview');
      report.ownedStaticPreview=true;
    }
    const {chromium}=await import('playwright');
    browser=await chromium.launch({headless:true,executablePath:options.chromiumPath,args:launchArgs,timeout:30000});
    session=await browser.newBrowserCDPSession();
    report.backend={version:browser.version(),system:await bounded(session.send('SystemInfo.getInfo'),5000,'Backend identity')};
    const context=await browser.newContext({viewport:report.settings.viewport,deviceScaleFactor:1,
      hasTouch:false,isMobile:false,reducedMotion:'no-preference'});
    await context.addInitScript(installWebGLObservation);
    page=await context.newPage();page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(30000);
    page.on('pageerror',error=>report.errors.push(errorRecord(error)));
    page.on('crash',()=>report.errors.push({message:'Page crashed'}));
    page.on('requestfailed',request=>report[networkFailureKind(request.url(),options.baseURL)].push({url:request.url(),error:request.failure()?.errorText}));
    page.on('response',response=>{if(response.status()>=400)
      report[networkFailureKind(response.url(),options.baseURL)].push({url:response.url(),status:response.status()});});
    await bounded(prepare(page,options.baseURL),120000,'Public Training entry');
    report.servedBuild=await bounded(servedIdentity(page,options.baseURL),20000,'Served-build verification');
    report.before=await bounded(snapshot(page),5000,'Initial quality snapshot');checkQuality(report.before);
    report.availableCategories=(await bounded(session.send('Tracing.getCategories'),5000,'Trace categories')).categories;
    const requested=['toplevel','devtools.timeline','blink.user_timing','gpu','gpu.service','viz','cc',
      'renderer.scheduler','disabled-by-default-gpu.service','disabled-by-default-gpu.device'];
    // Some browser builds advertise an empty category inventory. Request the
    // known categories and validate actual emitted markers/spans afterwards.
    report.traceCategories=requested;
    await bounded(session.send('Tracing.start',{transferMode:'ReturnAsStream',streamFormat:'json',
      traceConfig:{recordMode:'recordUntilFull',traceBufferSizeInKb:16384,enableSampling:false,
        includedCategories:report.traceCategories,excludedCategories:['*']}}),5000,'Start native trace');
    tracing=true;
    await bounded(page.evaluate(()=>window.frwfRenderAttribution.start()),5000,'Start observed interval');
    report.quietStartNodeMs=performance.now();await pause(options.durationMs);report.quietEndNodeMs=performance.now();
    const webgl=await bounded(page.evaluate(()=>window.frwfRenderAttribution.stop()),5000,'Stop observed interval');
    await json('webgl-submissions.json',webgl);report.webgl={drawCount:webgl.drawCount,dropped:webgl.dropped,
      programs:webgl.programs.length,contexts:webgl.contexts,errors:webgl.errors};
    const finished=new Promise(resolve=>session.once('Tracing.tracingComplete',resolve));
    await bounded(session.send('Tracing.end'),5000,'End native trace');tracing=false;
    completed=await bounded(finished,15000,'Finish native trace');report.traceCompletion=completed;
    assert.ok(completed.stream,'Tracing must produce a readable stream');
    const file=await open(resolve(output,'native-trace.json'),'wx');let bytes=0;
    try{
      const deadline=performance.now()+20000;
      while(true){
        const remaining=Math.max(1,deadline-performance.now());
        const part=await bounded(session.send('IO.read',{handle:completed.stream,size:1024*1024}),remaining,'Read trace stream');
        const buffer=Buffer.from(part.data,part.base64Encoded?'base64':'utf8');bytes+=buffer.length;
        assert.ok(bytes<=64*1024*1024,'Raw trace exceeded 64 MiB output cap');await file.write(buffer);
        if(part.eof)break;
        assert.ok(performance.now()<deadline,'Trace transfer exceeded 20000 ms');
      }
    }finally{await file.close();await bounded(session.send('IO.close',{handle:completed.stream}),3000,'Close trace stream');}
    report.traceBytes=bytes;
    report.after=await bounded(snapshot(page),5000,'Final quality snapshot');checkQuality(report.after);
    report.finishedSource=sourceIdentity(options.revision);
    assert.equal(report.finishedSource.runtimeSha256,report.source.runtimeSha256,'Runtime inputs changed during capture');
    assert.equal(report.before.gameplay.metadata.seed,report.after.gameplay.metadata.seed);
    report.progress={snapshotWallMs:report.after.at-report.before.at,
      quietNodeWallMs:report.quietEndNodeMs-report.quietStartNodeMs,
      authorityTicks:report.after.gameplay.latest.tick-report.before.gameplay.latest.tick,
      submittedFrames:report.after.gameplay.totalFrames-report.before.gameplay.totalFrames,
      rendererFrameDelta:report.after.arena.render.frame-report.before.arena.render.frame,
      caveat:'Snapshots surround trace setup/transfer and the quiet segment. Renderer counters may include multiple passes. These are distinct brackets, not FPS or timely recovery evidence.'};
    assert.equal(webgl.supported,true,'WebGL2 observation must be available');
    assert.ok(webgl.drawCount>0,'Observed segment must include actual draw submissions');
    assert.equal(webgl.dropped,0,'Submission capture limit exceeded');assert.deepEqual(webgl.errors,[]);
    assert.equal(completed.dataLossOccurred,false,'Trace must explicitly report no lost data');
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.assetFailures,[]);
    report.complete=true;
  }catch(error){report.complete=false;report.failure=errorRecord(error);}
  finally{
    if(tracing&&session)try{await bounded(session.send('Tracing.end'),3000,'Emergency trace stop');}catch(error){report.traceStopError=errorRecord(error);}
    if(page)try{await bounded(page.evaluate(()=>window.frwfRenderAttribution?.restore()),3000,'Restore observers');}catch(error){report.observerRestoreError=errorRecord(error);}
    if(browser)try{await bounded(browser.close(),10000,'Close diagnostic browser');report.browserClosed=true;}
      catch(error){report.browserClosed=false;report.closeError=errorRecord(error);report.complete=false;}
    if(previewServer)try{
      await bounded(new Promise((resolve,reject)=>previewServer.httpServer.close(error=>error?reject(error):resolve())),5000,'Close owned preview');
      report.previewClosed=true;
    }catch(error){report.previewClosed=false;report.previewCloseError=errorRecord(error);report.complete=false;}
    clearTimeout(hardTimer);
    if(report.traceBytes)try{
      report.traceSummary=summarizeTrace(JSON.parse(await readFile(resolve(output,'native-trace.json'),'utf8')));
      await json('trace-summary.json',report.traceSummary);
    }catch(error){report.complete=false;report.summaryError=errorRecord(error);}
    report.finishedAt=new Date().toISOString();await json('report.json',report);
  }
  return report;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const report=await capture(parseOptions(process.argv.slice(2)));
    console.log(JSON.stringify({output:report.options.output,complete:report.complete,browserClosed:report.browserClosed,
      progress:report.progress,webgl:report.webgl,serviceFailures:report.serviceFailures,
      failure:report.failure,summaryError:report.summaryError},null,2));
    if(!report.complete)process.exitCode=1;
  }catch(error){console.error(error.stack);process.exitCode=1;}
}
