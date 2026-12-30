// Offline, disposable diagnostics on the real local desk. Never use these
// runs as an FPS qualification. No setter, clock replacement, injected game
// state, public server, raw trace, shader source or URL leaves the harness.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {SourceMap} from "node:module";
import {basename,dirname,extname,join,resolve,sep} from "node:path";
import {setTimeout as wait} from "node:timers/promises";
import {fileURLToPath,pathToFileURL} from "node:url";
import {isDeepStrictEqual,parseArgs} from "node:util";
import {openDeskSection} from "../../tests/browser/desk-navigation.mjs";
import {installWebGLObservation} from "../render-attribution.mjs";
import {adapterType,offlineBuild} from "./offline-build.mjs";

const origin="http://127.0.0.1:4187";
const viewport={width:960,height:540},sampleUs=1000,keys="jklnijkhqkjd";
const digest=data=>createHash("sha256").update(data).digest("hex");
const inside=(path,root)=>path===root||path.startsWith(root+sep);
const round=x=>Math.round(x*1000)/1000;
class ObservationError extends Error {}
function check(ok,message){if(!ok)throw new ObservationError(message);}
function issue(error){
  // Driver errors can include local absolute paths, executable names and
  // query strings. Only relay our own fixed diagnostics.
  if(error instanceof ObservationError)return error.message;
  if(error?.name==="TimeoutError")return "Browser operation timed out.";
  return "Unexpected tool or browser error.";
}
const query={
  ordinary:"",
  evidence:"?gameplayEvidence=1",
  tracked:"?gameplayEvidence=1&combatTrace=1&visualAudit=1",
  stats:"?stats=1"
};

export function profileOptions(args){
  const {values:v}=parseArgs({args,options:{
    root:{type:"string",default:"."},out:{type:"string"},revision:{type:"string"},
    frames:{type:"string",default:"150"},warmup:{type:"string",default:"30"},
    series:{type:"string",default:"all"},maps:{type:"boolean"}
  }});
  check(v.out&&(!v.revision||/^[a-f0-9]{40}$/.test(v.revision)),
    "Use --out NEW_DIRECTORY [--root CLEAN_BUILD] [--revision FULL_SHA] [--maps].");
  check(["all","timing","cpu","graphics"].includes(v.series),"Use --series all|timing|cpu|graphics.");
  check(!v.maps||["all","cpu"].includes(v.series),"--maps requires --series cpu or all.");
  const frames=Number(v.frames),warmup=Number(v.warmup);
  check(Number.isInteger(frames)&&frames>=60&&frames<=300&&Number.isInteger(warmup)&&warmup>=15&&warmup<=180,
    "Use --frames 60..300 and --warmup 15..180.");
  return {root:resolve(v.root),out:resolve(v.out),frames,warmup,series:v.series,maps:!!v.maps,revision:v.revision};
}
export function profilePlan(series="all"){
  const plan=[];
  const add=(instrument,mode,order=null)=>{
    const poll=mode==="polled";
    plan.push({instrument,mode,order,poll,flags:poll?"tracked":mode});
  };
  if(series==="all"||series==="timing"){
    const modes=["ordinary","evidence","tracked","polled"];
    for(const mode of modes)add("timing",mode,"forward");
    for(const mode of modes.reverse())add("timing",mode,"reverse");
  }
  if(series==="all"||series==="cpu"){
    add("cpu","ordinary");add("cpu","polled");
  }
  if(series==="all"||series==="graphics"){
    add("phase","stats");add("submissions","ordinary");
  }
  return plan;
}

export function distribution(values){
  check(values.length>0&&values.every(v=>Number.isFinite(v)&&v>=0),"Invalid measurement sample.");
  const sorted=[...values].sort((a,b)=>a-b);
  const percentile=p=>round(sorted[Math.ceil(values.length*p)-1]);
  return {count:values.length,mean:round(values.reduce((a,b)=>a+b,0)/values.length),
    p50:percentile(.5),p95:percentile(.95),max:round(sorted.at(-1))};
}

export function timingDifferences(runs){
  const pairs=[["ordinary","evidence"],["evidence","tracked"],["tracked","polled"],["ordinary","polled"]];
  const rows=[];
  for(const order of ["forward","reverse"])for(const [before,after] of pairs){
    const get=mode=>runs.find(r=>r.instrument==="timing"&&r.order===order&&r.mode===mode&&r.complete);
    const a=get(before),b=get(after);
    if(!a||!b)continue;
    rows.push({order,before,after,deltaMeanMs:round(b.callbackMs.mean-a.callbackMs.mean),
      deltaP95Ms:round(b.callbackMs.p95-a.callbackMs.p95),deltaCallbackHz:round(b.callbackHz-a.callbackHz)});
  }
  return rows;
}

// Parse only the known numerical fields, never copy arbitrary overlay text.
// Three samples every sixth presentation, pending and disjoint are not zero.
export function phaseReadout(text){
  const parsed=/CPU\/submission wall ms\/frame \(mean\/p95\) · local sim ([\d./]+|none) · arena ([\d./]+|none) · HUD ([\d./]+|none)/.exec(text);
  const draws=/ · Draws (\d+) · (\d+)k triangles \((\d+) renders\)/.exec(text);
  const timer=/ · GPU commands ([\d.]+) ms \/ p95 ([\d.]+) ms \((\d+) samples\)/.exec(text);
  const missing=/ · GPU commands (pending|disjoint|timed out|invalid result|context lost|unavailable|disabled)(?: · |$)/.exec(text);
  check(parsed&&draws&&(timer||missing),"Missing or incompatible frame statistics.");
  const pair=value=>{
    if(value==="none")return null;
    check(/^\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/.test(value),"Invalid phase timing.");
    const [meanMs,p95Ms]=value.split("/").map(Number);
    return {meanMs,p95Ms};
  };
  const incomplete=Number(/incomplete \((\d+) unavailable/.exec(text)?.[1]??0);
  return {simulation:pair(parsed[1]),arena:pair(parsed[2]),hud:pair(parsed[3]),incomplete,
    presentation:{calls:Number(draws[1]),roundedThousandsOfTriangles:Number(draws[2]),renders:Number(draws[3])},
    gpu:timer?{status:"measured",meanMs:Number(timer[1]),p95Ms:Number(timer[2]),samples:Number(timer[3])}:
      {status:missing[1],meanMs:null,p95Ms:null,samples:0}};
}

// Count only the arena context. Shader flags describe submitted geometry,
// they cannot prove fragment coverage or isolate GPU execution costs.
export function drawGroups(report,frames){
  check(report?.supported&&report.drawCount>0&&!report.dropped&&report.errors.length===0,
    "Incomplete WebGL submission observation.");
  const contexts=new Set(report.contexts.filter(c=>c.canvasId==="arena").map(c=>c.id));
  check(contexts.size===1,"Unexpected arena context count.");
  const sources=new Map(report.programs.map(p=>[p.id,p.shaders.join("\n")]));
  const totals=new Map();
  for(const r of report.submissions){
    if(!contexts.has(r.context))continue;
    check(!r.thrownCalls&&Number.isSafeInteger(r.calls)&&Number.isFinite(r.elements)&&Number.isFinite(r.submissionMs),
      "Invalid draw submission.");
    const code=sources.get(r.program)??"";
    const type=/#define SHADER_TYPE (MeshStandardMaterial|MeshPhysicalMaterial|MeshBasicMaterial|MeshDepthMaterial|PointsMaterial|SpriteMaterial|ShaderMaterial)\b/.exec(code)?.[1]??"other";
    const geometry=/\bfanKit\b/.test(code)?"terrace":/#define USE_SKINNING\b/.test(code)?"skinned":
      r.method.endsWith("Instanced")?"instanced":"ordinary";
    const target=r.framebuffer?"offscreen":"canvas";
    const key=[target,type,geometry].join(" ");
    const row=totals.get(key)??{target,type,geometry,calls:0,elements:0,wallMs:0,longCalls:0,maxMs:0};
    row.calls+=r.calls;row.elements+=r.elements;row.wallMs+=r.submissionMs;
    row.longCalls+=r.submissionsOver16Ms;row.maxMs=Math.max(row.maxMs,r.maxSubmissionMs);
    totals.set(key,row);
  }
  check(totals.size,"No arena submissions.");
  return [...totals.values()].sort((a,b)=>b.wallMs-a.wallMs||b.elements-a.elements).map(r=>({
    ...r,wallMs:round(r.wallMs),maxMs:round(r.maxMs),callsPerCallback:round(r.calls/frames),
    elementsPerCallback:round(r.elements/frames),wallMsPerCallback:round(r.wallMs/frames)
  }));
}

function mappedSource(source){
  if(typeof source!=="string")return null;
  const path=source.replaceAll("\\","/");
  const match=/(?:^|\/)(node_modules\/three|src)\/([A-Za-z0-9_./-]+\.(?:m?js|ts))$/.exec(path);
  if(!match||match[2].includes(".."))return null;
  return (match[1]==="src"?"src/":"three/")+match[2];
}
function frameLabel(frame,served){
  const runtime=["(root)","(program)","(idle)","(garbage collector)"];
  if(!frame.url&&runtime.includes(frame.functionName))return {source:frame.functionName};
  const local=typeof frame.url==="string"&&frame.url.startsWith(origin+"/assets/")?frame.url.slice(origin.length):"";
  if(!/^\/assets\/[\w.-]+\.js$/.test(local)||!served.has(local))return {source:"(runtime or unlisted)"};
  const line=frame.lineNumber,column=frame.columnNumber;
  const valid=Number.isSafeInteger(line)&&line>=0&&Number.isSafeInteger(column)&&column>=0;
  const entry=valid&&served.get(local)?.findEntry(line,column);
  const source=entry&&mappedSource(entry.originalSource);
  const name=source&&entry.name||frame.functionName;
  const label=/^[\w$.]{1,100}$/.test(name??"")?name:"(anonymous)";
  if(source&&entry.originalLine>=0&&entry.originalColumn>=0)return {
    source,line:entry.originalLine+1,column:entry.originalColumn+1,name:label,mapped:true
  };
  return {source:basename(local),line:valid?line+1:null,column:valid?column+1:null,name:label,mapped:false};
}

// Sample *counts*, not synthetic durations. CDP timeDeltas denote gaps
// between interrupted stack samples. They are not per-function CPU time.
export function cpuSummary(profile,served=new Map()){
  const {startTime,endTime,nodes,samples,timeDeltas}=profile;
  check(Array.isArray(samples)&&samples.length>0&&samples.length===timeDeltas?.length&&
    Number.isFinite(endTime-startTime)&&endTime>startTime,"Missing or malformed CPU samples.");
  const parents=new Map(),labels=new Map(),files=new Map(),functions=new Map();
  for(const node of nodes){
    check(!labels.has(node.id),"Duplicate CPU node.");
    const label=frameLabel(node.callFrame,served);
    const key=JSON.stringify(label);
    if(!functions.has(key))functions.set(key,{...label,self:0,inclusive:0});
    labels.set(node.id,key);
    for(const child of node.children??[]){
      check(!parents.has(child),"Duplicate CPU parent.");
      parents.set(child,node.id);
    }
  }
  const stacks=new Map();
  let mappedSelfSamples=0,localSelfSamples=0;
  for(const id of samples){
    if(!stacks.has(id)){
      const stack=new Set(),ids=new Set();
      for(let current=id;current!==undefined;current=parents.get(current)){
        check(!ids.has(current)&&labels.has(current),"Unknown or cyclic CPU stack.");
        ids.add(current);stack.add(labels.get(current));
      }
      stacks.set(id,stack);
    }
    const leaf=functions.get(labels.get(id));
    leaf.self++;
    if(leaf.mapped!==undefined)localSelfSamples++;
    if(leaf.mapped)mappedSelfSamples++;
    files.set(leaf.source,(files.get(leaf.source)??0)+1);
    for(const key of stacks.get(id))functions.get(key).inclusive++;
  }
  const ranking=field=>[...functions.values()].filter(row=>row[field]>0&&row.source!=="(root)")
    .sort((a,b)=>b[field]-a[field]||b.self-a.self).slice(0,30);
  const sources=[...files].map(([source,self])=>({source,self,percent:round(100*self/samples.length)}))
    .sort((a,b)=>b.self-a.self);
  const gaps=timeDeltas.filter(t=>Number.isFinite(t)&&t>=0);
  return {requestedIntervalUs:sampleUs,windowMs:round((endTime-startTime)/1000),samples:samples.length,
    sampleGapUs:gaps.length?distribution(gaps):null,invalidGaps:timeDeltas.length-gaps.length,
    idleSamples:files.get("(idle)")??0,gcSamples:files.get("(garbage collector)")??0,
    mappedSelfSamples,localSelfSamples,sources:sources.slice(0,40),topSelf:ranking("self"),topInclusive:ranking("inclusive")};
}

export function metricDelta(before,after){
  const map=result=>new Map(result.metrics.map(r=>[r.name,r.value]));
  const a=map(before),b=map(after);
  const result={};
  for(const name of ["TaskDuration","ScriptDuration","RecalcStyleDuration","LayoutDuration",
    "V8CompileDuration","TaskOtherDuration","ThreadTime","ProcessTime","LayoutCount","RecalcStyleCount","JSHeapUsedSize"]){
    const value=b.get(name)-a.get(name);
    const time=/Duration$|Time$/.test(name);
    result[name+(time?"Ms":"")]=Number.isFinite(value)?round(value*(time?1000:1)):null;
  }
  return result;
}

// Build optional hidden maps into memory. Never replace or re-serve a
// candidate script. Only bind a map to byte-identical JavaScript.
export function indexMaps(outputs){
  const maps=new Map();
  for(const bundle of outputs)for(const chunk of bundle.output){
    if(chunk.type!=="chunk"||!chunk.map)continue;
    const key=digest(chunk.code);
    const {version,sources,names,mappings}=chunk.map;
    if(!maps.has(key))maps.set(key,()=>new SourceMap({version,sources,names,mappings}));
    else maps.set(key,null); // ambiguous output, fall back to bundled locations
  }
  return {count:maps.size,match:bytes=>maps.get(digest(bytes))?.()??null};
}
async function buildMaps(root){
  const cwd=process.cwd();
  try{
    process.chdir(root);
    const {build}=await import("vite");
    const {default:config}=await import(pathToFileURL(join(root,"vite.config.js")).href);
    const output=await build({...config,root,configFile:false,logLevel:"silent",
      build:{...config.build,write:false,copyPublicDir:false,sourcemap:"hidden",reportCompressedSize:false}});
    return indexMaps(Array.isArray(output)?output:[output]);
  }finally{process.chdir(cwd);}
}

function identity(root,expected){
  const git=(...args)=>execFileSync("git",["--no-optional-locks",...args],{
    cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]
  }).trim();
  check(git("rev-parse","--show-toplevel")===root,"Use the checkout root.");
  const revision=git("rev-parse","HEAD");
  check(/^[a-f0-9]{40}$/.test(revision)&&(!expected||revision===expected),"Requested revision differs from HEAD.");
  check(!git("status","--porcelain","--untracked-files=all"),"Use a clean checkout.");
  return revision;
}
async function harnessHash(){
  const hash=createHash("sha256");
  for(const file of ["./profile.mjs","./offline-build.mjs","../render-attribution.mjs","../../tests/browser/desk-navigation.mjs"]){
    hash.update(file).update("\0").update(digest(await readFile(new URL(file,import.meta.url))));
  }
  return hash.digest("hex");
}
const types={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",
  ".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",
  ".glb":"model/gltf-binary",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",
  ".woff2":"font/woff2",".wasm":"application/wasm",".mp3":"audio/mpeg",".ogg":"audio/ogg",".wav":"audio/wav"};

async function routeBuild(context,build,maps,served,run){
  await context.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    try{
      check(url.origin===origin&&!url.username&&!url.password,"Blocked external request.");
      if(url.pathname.startsWith("/api/")){
        run.unavailableServiceRequests++;
        await route.fulfill({status:503,contentType:"application/json",body:"{}"});return;
      }
      check(req.method()==="GET","Unexpected asset method.");
      if(url.pathname==="/favicon.ico"){await route.fulfill({status:204});return;}
      const path=url.pathname==="/"?"/index.html":url.pathname;
      const body=await build.load(path);
      if(path.endsWith(".js")&&!served.has(path))served.set(path,maps?.match(body)??null);
      await route.fulfill({status:200,body,contentType:types[extname(path)]??"application/octet-stream"});
    }catch{
      run.errors.push("Blocked or unverifiable asset request.");
      await route.abort("blockedbyclient").catch(()=>{});
    }
  });
  await context.routeWebSocket("**/*",socket=>{
    run.errors.push("Unexpected socket request.");
    return socket.close();
  });
}

function snapshot(){
  const by=id=>document.getElementById(id);
  const canvas=by("arena"),gl=canvas.getContext("webgl2");
  const ext=gl?.getExtension("WEBGL_debug_renderer_info");
  const label=gl?.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  const evidence=window.frwfGameplayEvidence?.(true),arena=window.frwfArenaEvidence?.();
  const trace=window.frwfCombatTrace?.(),audit=window.frwfVisualAudit?.();
  const phase=by("frame-readout");
  const clock=/^(\d+):(\d\d)$/.exec(by("clock").textContent.trim());
  return {
    controls:{graphics:by("graphics").value,stats:by("frame-stats").checked,
      venue:by("venue").value,player:by("player").value,opponent:by("opponent").value,format:by("format").value,
      hidden:document.hidden||by("game").hidden||!by("overlay").hidden,pace:by("pace").textContent,
      reduced:by("motion-reduced").checked||matchMedia("(prefers-reduced-motion: reduce)").matches,
      autoReplay:by("auto-replay").checked,entrances:by("entrances").checked,
      width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
    clockSeconds:clock?Number(clock[1])*60+Number(clock[2]):null,
    graphics:{renderer:typeof label==="string"&&/^[\w .,:+()-]{1,180}$/.test(label)?label:null,
      width:canvas.width,height:canvas.height,antialias:gl?.getContextAttributes()?.antialias,lost:!gl||gl.isContextLost()},
    gameplay:evidence?{frames:evidence.totalFrames,tick:evidence.latest?.tick,phase:evidence.latest?.phase,
      seed:evidence.metadata?.seed,rules:evidence.metadata?.rules,venue:evidence.metadata?.venue,
      ids:evidence.latest?.players.map(p=>p.id),attempted:evidence.startedCount,invalid:evidence.invalid,
      faults:evidence.faults.length,losses:evidence.graphics.losses,frameP95Ms:evidence.frameP95Ms,drawP95Ms:evidence.drawP95Ms,
      render:arena?.render,quality:arena?.quality,effectiveQuality:arena?.effectiveQuality}:null,
    trace:trace?{invalid:trace.invalid,card:trace.card,rows:trace.rows.length}:null,
    auditInvalid:audit?.invalid??null,
    readout:phase.hidden?null:phase.textContent
  };
}
export function checkWindow(run){
  const {before,after,flags,elapsedMs,frames}=run;
  const evidence=flags==="evidence"||flags==="tracked",tracked=flags==="tracked";
  const expectTrace=tracked&&run.traceShipped!==false;
  for(const point of [before,after]){
    check(isDeepStrictEqual(point.controls,{graphics:"auto",stats:flags==="stats",venue:"dome",
      player:"chad",opponent:"dale",format:"standard",hidden:false,pace:"1×",reduced:false,
      autoReplay:false,entrances:false,width:960,height:540,dpr:1}),"Unexpected desk, accessibility or graphics settings.");
    check(!point.graphics.lost&&point.graphics.width===960&&point.graphics.height===540&&point.graphics.antialias===true,
      "Unexpected WebGL drawing buffer, lost context or disabled antialiasing.");
    const game=point.gameplay;
    check(evidence===!!game&&expectTrace===!!point.trace&&tracked===(point.auditInvalid!==null),
      "Unexpected diagnostic flags.");
    if(game)check(game.rules===39&&game.venue==="dome"&&game.phase==="live"&&game.tick>0&&
      isDeepStrictEqual(game.ids,["chad","dale"])&&game.quality==="auto"&&game.effectiveQuality==="auto"&&
      game.render?.shadows&&game.render.pixelRatio===1&&game.losses===0&&
      !game.faults&&!game.invalid&&!point.trace?.invalid&&!point.auditInvalid,"Unexpected match or diagnostic fault.");
  }
  check(isDeepStrictEqual(before.graphics,after.graphics),"Graphics device changed.");
  if(evidence){
    const a=before.gameplay,b=after.gameplay;
    check(Number.isInteger(a.seed)&&a.seed===b.seed&&b.tick>a.tick&&b.frames>a.frames&&b.attempted>0&&
      before.trace?.card===after.trace?.card,"Lost match identity or progression.");
    const count=b.frames-a.frames;
    run.evidenceFrameDelta=count;run.authorityTickDelta=b.tick-a.tick;
    run.bracketDifferenceFrames=count-frames;
  }else if(elapsedMs>2500&&before.clockSeconds!==null&&after.clockSeconds!==null){
    check(after.clockSeconds<before.clockSeconds,"The live HUD clock did not advance.");
  }
}

// Independent rAF observer, with no replacement of the game's frame pump.
// Mark only completed callback intervals and keep all intervals incl. stalls.
function frameWindow({frames,draws}){
  return new Promise((resolve,reject)=>{
    const observer=draws?window.frwfRenderAttribution:null;
    const gaps=[],animationGaps=[],offsets=[];
    let began,last,lastStamp;
    const timer=setTimeout(()=>reject(Error("Frame timeout")),45_000);
    function observe(stamp){
      try{
        const now=performance.now();
        if(last===undefined){
          observer?.start();began=now;
        }else{
          gaps.push(now-last);animationGaps.push(stamp-lastStamp);offsets.push(now-stamp);
        }
        if(document.hidden||!document.getElementById("overlay").hidden||document.getElementById("game").hidden)
          throw Error("Live view interrupted");
        if(gaps.length===frames){
          clearTimeout(timer);
          resolve({elapsedMs:now-began,gaps,animationGaps,offsets,draws:observer?.stop()});return;
        }
        last=now;lastStamp=stamp;requestAnimationFrame(observe);
      }catch(error){clearTimeout(timer);reject(error);}
    }
    requestAnimationFrame(observe);
  });
}

async function exercise(page,run,signal){
  for(let i=0;!signal.aborted;i++){
    if(run.poll){
      const ms=await page.evaluate(traceShipped=>{
        const start=performance.now();
        // Older builds predate the combat trace. Require every report
        // present in the pinned source and never guess from a failed call.
        window.frwfGameplayEvidence(true);
        if(traceShipped)window.frwfCombatTrace();
        window.frwfVisualAudit();
        return performance.now()-start;
      },run.traceShipped);
      run.pollMs.push(ms);
    }
    if(signal.aborted)break;
    const key=keys[i%keys.length];
    run.inputCount++;
    if(key==="i"||key==="d"){
      await page.keyboard.down(key);
      try{await wait(225,null,{signal});}finally{await page.keyboard.up(key);}
    }else await page.keyboard.press(key);
    await wait(425,null,{signal});
  }
}

async function measure(page,run){
  const abort=new AbortController();
  const input=exercise(page,run,abort.signal).catch(e=>{if(e.name!=="AbortError")throw e;});
  try{
    const result=await Promise.race([page.evaluate(frameWindow,
      {frames:run.frames,draws:run.instrument==="submissions"}),input]);
    check(result?.gaps.length===run.frames&&result.elapsedMs>0,"Incomplete callback window.");
    run.elapsedMs=round(result.elapsedMs);run.callbackHz=round(1000*run.frames/result.elapsedMs);
    run.callbackMs=distribution(result.gaps);run.browserFrameMs=distribution(result.animationGaps);
    run.callbackGapsMs=result.gaps.map(round);
    run.stampOffsetMs=distribution(result.offsets.map(t=>Math.max(0,t)));
    run.over33ms=result.gaps.filter(ms=>ms>1000/30).length;
    run.over50ms=result.gaps.filter(ms=>ms>50).length;
    if(run.instrument==="submissions")run.submissions=drawGroups(result.draws,run.frames);
  }finally{
    abort.abort();await input;
    run.pollMs=run.pollMs.length?distribution(run.pollMs):null;
  }
}

async function readPoint(page,run,final=false){
  const {readout,...point}=await page.evaluate(snapshot);
  if(final&&run.instrument==="phase")run.phase=phaseReadout(readout);
  return point;
}

async function runCard(browser,build,maps,served,run,warmup){
  const context=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:"block"});
  let session,page,profiling=false;
  try{
    run.stage="offline route";
    await routeBuild(context,build,maps,served,run);
    if(run.instrument==="submissions")await context.addInitScript(installWebGLObservation);
    page=await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on("crash",()=>run.errors.push("Renderer crashed."));
    page.on("pageerror",()=>run.errors.push("Browser page error."));
    page.on("console",m=>{
      if(/runtime fault|shader error|error compiling|validate_status/i.test(m.text()))
        run.errors.push("Runtime or graphics diagnostic error.");
    });
    run.stage="desk";
    await page.goto(origin+"/"+query[run.flags],{waitUntil:"domcontentloaded"});
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("auto");
    for(const id of ["entrances","auto-replay"])await page.locator("#"+id).uncheck();
    if(run.instrument==="phase")await page.locator("#frame-stats").check();
    await page.locator("#close-help").click();
    await openDeskSection(page);
    for(const [id,value] of Object.entries({venue:"dome",player:"chad",opponent:"dale",format:"standard"}))
      await page.locator("#"+id).selectOption(value);
    run.stage="kick and warmup";
    await page.locator("#start").click();
    await page.locator("#game").waitFor({state:"visible",timeout:60_000});
    await page.locator("#overlay").waitFor({state:"hidden",timeout:60_000});
    await page.keyboard.press("k");
    await page.evaluate(frameWindow,{frames:warmup});
    run.before=await readPoint(page,run);
    run.hardware=adapterType("WebGL",{api:"WebGL",renderer:run.before.graphics.renderer});
    let baseline;
    if(run.instrument==="cpu"){
      run.stage="CDP sampling setup";
      session=await context.newCDPSession(page);
      await session.send("Performance.enable");
      await session.send("Profiler.enable");
      await session.send("Profiler.setSamplingInterval",{interval:sampleUs});
      baseline=await session.send("Performance.getMetrics");
      await session.send("Profiler.start");profiling=true;
    }
    run.stage="fixed callback window";
    await measure(page,run);
    let raw,afterMetrics;
    if(session){
      run.stage="CDP sampling stop";
      afterMetrics=await session.send("Performance.getMetrics");
      raw=(await session.send("Profiler.stop")).profile;profiling=false;
    }
    run.stage="validate";
    run.after=await readPoint(page,run,true);
    if(raw){
      run.cpu=cpuSummary(raw,served);
      run.metrics=metricDelta(baseline,afterMetrics);
    }
    checkWindow(run);
    check(run.errors.length===0,"Diagnostic interrupted.");
    run.stage="finished";run.complete=true;
  }finally{
    if(profiling)await session.send("Profiler.stop").catch(()=>{});
    await session?.detach().catch(()=>{});
    if(page&&run.instrument==="submissions")
      await page.evaluate(()=>window.frwfRenderAttribution?.restore()).catch(()=>{});
    await context.close();
  }
}

const notes=[
  "Real unseeded singles, Chad/Dale, Dome standard, Auto at 960×540 DPR 1. Entrances and automatic replays disabled. Initial keyboard Kick, then the endurance key sequence. No network services.",
  "Fixed callback counts, independent seeds, action outcomes, elapsed times and key counts. Order reverses for timing runs. Differences are descriptive, not causal overhead or a frame-rate qualification.",
  "Callback intervals use the observer's performance.now readings. Browser timestamps are separate. Neither measures display scanout. Gameplay and renderer counters are outside the bracket and absent when diagnostics are off.",
  "Tracked includes gameplayEvidence, combatTrace, visualAudit and their liveness work. Polled also constructs their reports at the key cadence, excluding the endurance harness's own serialization and assertions.",
  "CPU and Performance domain counters bracket sampling and can include idle, compilation, waits and setup. Functions are sampled stack frames, not instruction locations. Self counts partition leaf samples. Inclusive counts overlap. Source labels require a byte match. Line and column are one-based.",
  "Phase is a separate run with the built-in stats overlay. Rolling windows include warmup. GPU queries cover presentation commands, excluding the compositor and display. Missing or disjoint timing is never inferred from CPU time.",
  "Submissions use only a disposable page with the WebGL observer, capped at 60 intervals. Shader flags identify draw groups. Submission wall time includes queue waits and observer overhead. It does not measure GPU execution."
];
export async function profileDesk(options){
  const root=await realpath(options.root),revision=identity(root,options.revision);
  const parent=await realpath(dirname(options.out));
  const out=join(parent,basename(options.out));
  const home=await realpath(fileURLToPath(new URL("../../",import.meta.url)));
  check(!inside(out,root)&&!inside(out,home),"Keep results outside both checkouts.");
  const build=await offlineBuild(root),harnessSha256=await harnessHash(),served=new Map();
  const plan=profilePlan(options.series);
  const traceShipped=execFileSync("git",["ls-tree","--name-only",revision,"--","src/combat-trace.js"],
    {cwd:root,encoding:"utf8"}).trim()==="src/combat-trace.js";
  const result={schema:1,kind:"renaissance-desk-profile",revision,...build.identity,harnessSha256,
    node:process.version,platform:process.platform,architecture:process.arch,browser:null,
    viewport,quality:"auto",traceShipped,warmup:options.warmup,frames:options.frames,series:options.series,
    sourceMaps:{requested:options.maps,indexed:0},startedAt:new Date().toISOString(),complete:false,
    notes,runs:[],errors:[]};
  await mkdir(out,{mode:0o700});
  let browser,maps;
  try{
    if(options.maps){
      try{
        maps=await buildMaps(root);
        result.sourceMaps.indexed=maps.count;
      }catch{
        result.errors.push("Optional in-memory map build failed. Falling back to generated locations.");
      }
    }
    const {chromium}=await import("@playwright/test");
    const metal=process.platform==="darwin"&&process.arch==="arm64"&&!process.env.FRWF_SWIFTSHADER;
    const args=metal?["--enable-gpu","--use-angle=metal"]:["--use-angle=swiftshader","--enable-unsafe-swiftshader"];
    result.requestedBackend=metal?"Metal":"SwiftShader";
    browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,args,timeout:30_000});
    result.browser="Chromium "+browser.version();
    for(const task of plan){
      const run={...task,traceShipped,frames:task.instrument==="submissions"?60:options.frames,
        unavailableServiceRequests:0,inputCount:0,pollMs:[],errors:[],complete:false};
      result.runs.push(run);
      try{await runCard(browser,build,maps,served,run,options.warmup);}
      catch(error){run.complete=false;run.errors.push(issue(error));}
      console.log(JSON.stringify({instrument:run.instrument,mode:run.mode,order:run.order,
        stage:run.stage,complete:run.complete,callbackHz:run.callbackHz,p95Ms:run.callbackMs?.p95,errors:run.errors}));
      if(!browser.isConnected()||!run.before&&!run.complete)break;
    }
  }catch(error){result.errors.push(issue(error));}
  finally{
    try{await browser?.close();}catch{result.errors.push("Could not close diagnostic browser.");}
    try{
      identity(root,revision);
      const after=await offlineBuild(root);
      check(isDeepStrictEqual(build.identity,after.identity)&&harnessSha256===await harnessHash(),"Build or observer changed.");
      for(const path of build.used)await after.load(path);
      result.verifiedAssetCount=build.used.size;
    }catch{result.errors.push("Source or build verification failed after observation.");}
  }
  result.sourceMaps.servedScripts=served.size;
  result.sourceMaps.matchedScripts=[...served.values()].filter(Boolean).length;
  if(options.maps&&result.runs.some(r=>r.cpu&&r.cpu.mappedSelfSamples===0))
    result.errors.push("No sampled leaf could be mapped to matching source bytes.");
  result.timingDifferences=timingDifferences(result.runs);
  result.complete=!result.errors.length&&result.runs.length===plan.length&&result.runs.every(r=>r.complete);
  result.finishedAt=new Date().toISOString();
  await writeFile(join(out,"profile.json"),JSON.stringify(result,null,2)+"\n",{mode:0o600,flag:"wx"});
  return result;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const result=await profileDesk(profileOptions(process.argv.slice(2)));
    console.log(JSON.stringify({revision:result.revision,complete:result.complete,runs:result.runs.length,
      sourceMaps:result.sourceMaps,errors:result.errors}));
    if(!result.complete)process.exitCode=1;
  }catch(error){
    console.error(issue(error));process.exitCode=1;
  }
}
