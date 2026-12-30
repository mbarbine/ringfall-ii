// Offline Render Lab observation. This process serves only integrity-checked
// bytes from the selected build, entirely through Playwright's request route.
// No Worker, public HTTP listener, service worker or page clock replacement.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {extname,join,resolve,sep} from "node:path";
import {pathToFileURL} from "node:url";
import {parseArgs,isDeepStrictEqual} from "node:util";
import {compareRenderResults,renderLabProfiles} from "../../src/render-lab-benchmark.js";

const origin="http://127.0.0.1:4187";
const backends=["WebGL","WebGPU"];
const digest=(bytes,format="hex")=>createHash("sha256").update(bytes).digest(format);
const integrity=bytes=>"sha256-"+digest(bytes,"base64");
const check=(ok,message)=>{if(!ok)throw Error(message);};
const message=error=>String(error?.message??error).split("\n")[0].slice(0,350);
const now=()=>new Date().toISOString();
const json=value=>JSON.stringify(value,null,2)+"\n";
const save=(out,name,data)=>writeFile(join(out,name),data,{flag:"wx",mode:0o600});
const commit=/^[a-f0-9]{40}$/;
const media={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",
 ".css":"text/css",".json":"application/json",".glb":"model/gltf-binary",".webp":"image/webp",
 ".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".svg":"image/svg+xml",
 ".webmanifest":"application/manifest+json",".woff2":"font/woff2",".wasm":"application/wasm"};

export function renderOptions(args){
 const {values:v}=parseArgs({args,options:{
  root:{type:"string",default:"."},out:{type:"string"},revision:{type:"string"},"require-hardware":{type:"boolean"}
 }});
 check(v.out&&(!v.revision||commit.test(v.revision)),
  "Use --out NEW_DIRECTORY [--root CLEAN_BUILT_CHECKOUT] [--revision FULL_SHA] [--require-hardware].");
 return {root:resolve(v.root),out:resolve(v.out),revision:v.revision,requireHardware:!!v["require-hardware"]};
}
export function renderPlan(){
 const task=(profile,reverse,stills=false)=>{
  const [width,height]=renderLabProfiles[profile],order=reverse?[...backends].reverse():[...backends];
  return {width,height,profile,reverse,order,stills,name:[width,stills?"stills":"timing",order[0].toLowerCase()+"-first"].join("-")};
 };
 return [task("standard",false),task("standard",true),task("hd",true),task("hd",false),
  task("standard",false,true),task("hd",true,true)];
}

function cleanRevision(root,expected){
 const git=(...args)=>execFileSync("git",["--no-optional-locks",...args],{cwd:root,encoding:"utf8"}).trim();
 check(git("rev-parse","--show-toplevel")===root,"--root must be the checkout root.");
 const revision=git("rev-parse","HEAD");
 check(commit.test(revision)&&(!expected||revision===expected),"Checkout revision differs from the requested revision.");
 check(!git("status","--porcelain","--untracked-files=all"),"Use a clean candidate checkout.");
 return revision;
}

export async function offlineBuild(root){
 const dist=join(root,"dist");
 check(await realpath(dist)===dist,"Use the checkout's own built dist directory.");
 const manifest=await readFile(join(dist,"pwa-assets.json"));
 const {schema,build,assets,shell,documents}=JSON.parse(manifest);
 const worker=integrity(await readFile(join(root,"src","pwa-worker.js")));
 check(schema===1&&Array.isArray(assets)&&assets.length>0&&
  digest(JSON.stringify({schema,assets,shell,documents,worker})).slice(0,24)===build,"Build inventory differs from source.");
 const files=new Map(assets.map(row=>[row.url,row]));
 check(files.size===assets.length,"Duplicate assets in build inventory.");
 const used=new Set();
 async function load(path){
  const record=files.get(path);
  check(record&&path.startsWith("/")&&!/[%]2f|[%]5c|\\/i.test(path),"Unlisted Render Lab asset.");
  const local=resolve(dist,"."+decodeURIComponent(path));
  check(local.startsWith(dist+sep)&&await realpath(local)===local,"Unexpected asset path.");
  const bytes=await readFile(local);
  check(bytes.length===record.bytes&&integrity(bytes)===record.integrity,"Build integrity failed for "+path);
  used.add(path);return bytes;
 }
 const index=await load("/index.html"),entry=await load("/render-lab.html");
 const html=entry.toString("utf8");
 const supported=["arena","arena-stills","hd"].every(v=>html.includes('value="'+v+'"'));
 const identity={build,indexSha256:digest(index),renderLabSha256:digest(entry),inventorySha256:digest(manifest)};
 return {load,used,supported,identity};
}

const positive=n=>Number.isSafeInteger(n)&&n>0;
const finite=n=>Number.isFinite(n)&&n>=0;
function validSummary(t){return t?.count===120&&[t.p50,t.p95,t.max].every(finite)&&t.p50<=t.p95&&t.p95<=t.max;}
function authority(raw,tick){
 check(typeof raw==="string"&&raw.length<2_000_000,"Missing or excessive authority state.");
 const m=JSON.parse(raw);
 check(m.tick===tick&&m.phase==="live"&&m.options.seed===418001&&m.options.venue==="dome"&&
  m.options.difficulty==="normal"&&isDeepStrictEqual(m.options.ids,["chad","dale"])&&m.version===m.options.rules,
  "Unexpected Render Lab authority.");
 return digest(raw);
}
function adapterLabel(info){
 return [info.renderer,info.vendor,info.architecture].filter(x=>typeof x==="string"&&x.trim())
  .join(" ").replace(/[^a-zA-Z0-9 .,()_:+/-]/g,"").slice(0,176)||null;
}
export function adapterType(backend,info){
 if(info?.api!==backend)return "unknown";
 const label=adapterLabel(info)??"";
 if(info.fallback===true||/swiftshader|llvmpipe|lavapipe|software|warp\b|basic render|virtual gpu/i.test(label))return "software";
 if(backend==="WebGPU"&&info.fallback===false)return "verified";
 return /\b(?:apple|nvidia|geforce|radeon|amd|intel|qualcomm|adreno|mali)\b/i.test(label)?"verified":"unknown";
}
function validateReport(raw,revision,plan){
 const {width,height,order,profile,stills}=plan;
 check(raw?.schema===1&&raw.revision===revision&&raw.productionShaderParity===false&&!raw.partial&&
  raw.fixture===(stills?"dome-arena-stills-v1":"dome-arena-v1")&&raw.targetHz===60&&raw.pixelRatio===1&&
  raw.profile===profile&&isDeepStrictEqual(raw.order,order)&&isDeepStrictEqual(raw.viewport,[width,height]),
  "Render Lab revision, fixture or settings differ.");
 for(const backend of backends){
  const result=raw[backend];
  if(backend==="WebGPU"&&["unavailable","failed"].includes(result?.status))continue;
  check(result?.status===(stills?"captured":"measured")&&result.adapter?.api===backend,
   backend+" missing or failed. "+message(result?.reason??"No device evidence."));
 }
}
export function timingRun(raw,revision,plan){
 check(!plan.stills,"Expected timing plan.");
 validateReport(raw,revision,plan);
 const summary={width:plan.width,height:plan.height,order:plan.order};
 for(const backend of backends){
  const row=raw[backend];
  if(row.status!=="measured"){
   summary[backend]={status:row.status,reason:message(row.reason??"Adapter unavailable"),adapter:null,
    hardware:row.status==="unavailable"?"unavailable":"unknown"};
   continue;
  }
  const frames=row.workload?.submissions,budget=row.frameBudget;
  check(validSummary(row.frameIntervalMs)&&validSummary(row.renderCpuMs)&&budget?.targetHz===60&&
   budget.total===120&&Number.isInteger(budget.late)&&budget.late>=0&&budget.late<=120&&
   row.scene?.profile==="balanced"&&isDeepStrictEqual(row.scene.viewport,raw.viewport)&&
   Array.isArray(frames)&&frames.length===120&&
   Array.from(frames).every((f,i)=>Array.isArray(f)&&f.length===3&&f[0]===30+i&&positive(f[1])&&positive(f[2]))&&
   row.drawCalls===frames.at(-1)[1]&&row.triangles===frames.at(-1)[2],"Invalid timing window or geometry.");
  const gpu=row.scene.gpuTimeMs;
  const p95=gpu?.p95Ms??gpu?.p95;
  summary[backend]={status:row.status,frameP50Ms:row.frameIntervalMs.p50,frameP95Ms:row.frameIntervalMs.p95,
   cpuP95Ms:row.renderCpuMs.p95,gpuP95Ms:gpu?.status==="measured"&&finite(p95)?p95:null,
   drawCalls:row.drawCalls,triangles:row.triangles,late:budget.late,frames:frames.length,
   adapter:adapterLabel(row.adapter),hardware:adapterType(backend,row.adapter),samples:row.adapter.samples??null,
   authoritySha256:authority(row.workload.terminal,149)};
 }
 const comparison=compareRenderResults(raw.WebGL,raw.WebGPU);
 check(isDeepStrictEqual(raw.comparison,comparison),"Comparison differs from the submitted frames.");
 summary.comparison=comparison.status;
 return summary;
}
export function stillFrames(raw,revision,plan){
 check(plan.stills,"Expected still plan.");
 validateReport(raw,revision,plan);
 const rows=[];
 for(const backend of backends){
  const result=raw[backend];
  if(result.status!=="captured")continue;
  const frames=result.frames;
  check(Array.isArray(frames)&&frames.length===3&&frames[0]?.tick===0&&frames[0].phase==="opening"&&
   ["resolution","exchange"].includes(frames[1]?.phase)&&positive(frames[1].tick)&&frames[1].tick<=30&&
   frames[2]?.phase==="after"&&frames[2].tick===frames[1].tick+24,"Missing opening, exchange or follow-through.");
  for(const frame of frames){
   const {tick,phase,width,height,file}=frame;
   check(frame.backend===backend&&width===plan.width&&height===plan.height&&positive(frame.drawCalls)&&positive(frame.triangles)&&
    file==="frwf2-"+backend+"-"+width+"-"+phase+"-tick-"+tick+".png","Unexpected screenshot identity.");
   const authoritySha256=authority(frame.authority,tick);
   if(backend==="WebGPU"){
    check(rows.some(row=>row.tick===tick&&row.phase===phase&&row.authoritySha256===authoritySha256),
     "Screenshots differ in authority or tick.");
   }
   rows.push({width,height,tick,phase,backend,path:file,authoritySha256,paired:raw.WebGPU.status==="captured",
    adapter:adapterLabel(result.adapter),hardware:adapterType(backend,result.adapter)});
  }
 }
 return rows;
}
export function hardwareClass(runs){
 const states=runs.flatMap(run=>backends.map(key=>run[key].hardware));
 if(!states.length||states.includes("unavailable"))return "unavailable";
 if(states.includes("software"))return "software";
 return states.every(v=>v==="verified")?"verified":"unknown";
}

async function downloaded(page,locator){
 const [file]=await Promise.all([page.waitForEvent("download"),locator.click()]);
 return readFile(await file.path());
}
async function capturePng(page,row){
 const link=page.locator('#stills a[download="'+row.path+'"]');
 const visible=await link.evaluate(async element=>{
  const image=await createImageBitmap(await (await fetch(element.href)).blob());
  try{
   const canvas=document.createElement("canvas");
   canvas.width=96;canvas.height=54;
   const context=canvas.getContext("2d");
   context.drawImage(image,0,0,96,54);
   const data=context.getImageData(0,0,96,54).data;
   let min=255,max=0,opaque=0;
   for(let i=0;i<data.length;i+=4){
    const value=(data[i]+data[i+1]+data[i+2])/3;
    min=Math.min(value,min);max=Math.max(value,max);if(data[i+3]>250)opaque++;
   }
   return opaque>96*54*.95&&max-min>15;
  }finally{image.close();}
 });
 check(visible,"Blank or transparent screenshot.");
 const bytes=await downloaded(page,link);
 check(bytes.length>=24&&bytes.length<=16*1024*1024&&bytes.subarray(0,8).toString("hex")==="89504e470d0a1a0a"&&
  bytes.readUInt32BE(16)===row.width&&bytes.readUInt32BE(20)===row.height,"Invalid comparison PNG.");
 return bytes;
}

async function runPage(browser,build,plan,result,out){
 const context=await browser.newContext({viewport:{width:1366,height:900},deviceScaleFactor:1,serviceWorkers:"block"});
 const errors=[];
 try{
  await context.route("**/*",async route=>{
   const req=route.request(),url=new URL(req.url());
   try{
    check(req.method()==="GET"&&url.origin===origin&&!url.username&&!url.password&&!url.search,
     "Render Lab attempted an external or unexpected request.");
    if(url.pathname==="/favicon.ico"&&!build.used.has(url.pathname)){
     await route.abort("blockedbyclient");return;
    }
    const body=await build.load(url.pathname);
    await route.fulfill({status:200,body,contentType:media[extname(url.pathname)]??"application/octet-stream"});
   }catch(error){
    errors.push(message(error));await route.abort("blockedbyclient").catch(()=>{});
   }
  });
  const page=await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("crash",()=>errors.push("Renderer process crashed."));
  page.on("pageerror",error=>errors.push(message(error)));
  page.on("console",event=>{
   if(/shader error|shader validation|uncaptured gpu|pipeline creation failed|device lost/i.test(event.text()))
    errors.push(message(event.text()));
  });
  await page.goto(origin+"/render-lab.html",{waitUntil:"domcontentloaded"});
  await page.locator("#lab-controls:not([inert])").waitFor();
  await page.locator("#fixture").selectOption(plan.stills?"arena-stills":"arena");
  await page.locator("#profile").selectOption(plan.profile);
  await page.locator("#target").selectOption("60");
  await page.locator("#reverse").setChecked(plan.reverse);
  await page.locator("#start").click();
  await page.waitForFunction(()=>!document.querySelector("#download").disabled&&
    document.querySelector("#results").textContent.includes('"comparison"'),null,{timeout:240_000});
  const bytes=await downloaded(page,page.locator("#download"));
  check(bytes.length<=8*1024*1024,"Render report too large.");
  const raw=plan.name+".json",sha256=digest(bytes);
  await save(out,raw,bytes);
  result.artifacts.push({raw,sha256});
  const parsed=JSON.parse(bytes);
  check(isDeepStrictEqual(parsed,JSON.parse(await page.locator("#results").textContent())),"Saved report differs from the page.");
  if(parsed.WebGPU?.status==="failed")errors.push("WebGPU failed. "+message(parsed.WebGPU.reason));
  if(plan.stills){
   for(const row of stillFrames(parsed,result.revision,plan)){
    const image=await capturePng(page,row);
    await save(out,row.path,image);
    result.screenshots.push({...row,raw,bytes:image.length,sha256:digest(image)});
   }
  }else result.runs.push({...timingRun(parsed,result.revision,plan),raw,sha256});
  check(!errors.length,errors[0]);
 }catch(error){
  throw Error(plan.name+" · "+(errors[0]??message(error)),{cause:error});
 }finally{await context.close();}
}

export function finishRender(result){
 result.hardware=hardwareClass(result.runs);
 if(result.requestedSoftware&&result.hardware==="verified")result.hardware="software";
 const authority=new Set(result.runs.flatMap(row=>backends.map(k=>row[k].authoritySha256).filter(Boolean)));
 if(authority.size>1)result.errors.push("Different terminal match states across timing runs.");
 const shots=new Map();
 const inventory=new Set();
 for(const shot of result.screenshots){
  const key=shot.phase,identity=[shot.tick,shot.authoritySha256].join("/");
  if(shots.has(key)&&shots.get(key)!==identity)result.errors.push("Different screenshot states across resolutions.");
  shots.set(key,identity);
  inventory.add([shot.width,shot.backend,shot.phase].join("/"));
 }
 const pairedOrders=renderPlan().filter(plan=>!plan.stills).every(plan=>result.runs.some(row=>
  row.width===plan.width&&row.height===plan.height&&isDeepStrictEqual(row.order,plan.order)));
 for(const backend of backends){
  const adapters=new Set([...result.runs.map(row=>row[backend].adapter),...result.screenshots
   .filter(shot=>shot.backend===backend).map(shot=>shot.adapter)].filter(Boolean));
  if(adapters.size>1)result.errors.push(backend+" adapter changed between samples.");
 }
 result.complete=!result.errors.length&&result.hardware==="verified"&&result.runs.length===4&&pairedOrders&&
  result.runs.every(row=>row.comparison==="matched-submission")&&result.screenshots.length===12&&
  result.screenshots.every(shot=>shot.paired&&shot.hardware==="verified")&&shots.size===3&&inventory.size===12;
 result.completedAt=now();
 return result;
}

export async function observeRender(options){
 const root=await realpath(options.root),out=options.out;
 const revision=cleanRevision(root,options.revision);
 const build=await offlineBuild(root);
 const result={schema:1,kind:"renaissance-render",revision,...build.identity,browser:null,
  fixture:"dome-arena-v1",profile:"balanced",authorityHz:60,targetHz:60,hardware:"unknown",
  runs:[],screenshots:[],artifacts:[],errors:[],startedAt:now(),complete:false};
 check(!out.startsWith(join(root,"dist")+sep)&&!out.startsWith(join(root,".git")+sep),"Choose a new evidence directory.");
 await mkdir(out,{mode:0o700});
 let browser;
 try{
  if(!build.supported){
   result.unavailable="Built checkout lacks the full Arena, the 1280 profile or untimed comparison stills.";
  }else{
   const {chromium}=await import("@playwright/test");
   const software=process.env.FRWF_SWIFTSHADER==="1";
   const metal=process.platform==="darwin"&&process.arch==="arm64";
   const args=software?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:metal?["--enable-gpu","--use-angle=metal"]:["--enable-gpu"];
   browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,args,timeout:30_000});
   result.browser="Chromium "+browser.version();result.requestedSoftware=software;
   for(const plan of renderPlan()){
    try{await runPage(browser,build,plan,result,out);}
    catch(error){result.errors.push(message(error));if(!browser.isConnected())break;}
   }
  }
 }catch(error){result.errors.push(message(error));}
 finally{
  try{await browser?.close();}catch(error){result.errors.push(message(error));}
  try{
   cleanRevision(root,revision);
   const after=await offlineBuild(root);
   check(isDeepStrictEqual(build.identity,after.identity),"Build changed during measurement.");
   for(const path of build.used)await after.load(path);
   result.verifiedAssetCount=build.used.size;
  }catch(error){result.errors.push(message(error));}
 }
 finishRender(result);
 await save(out,"render.json",json(result));
 return result;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  const options=renderOptions(process.argv.slice(2));
  const result=await observeRender(options);
  console.log(json({revision:result.revision,output:join(options.out,"render.json"),complete:result.complete,
   hardware:result.hardware,unavailable:result.unavailable??result.runs.find(row=>row.WebGPU.status==="unavailable")?.WebGPU.reason,
   runs:result.runs.length,screenshots:result.screenshots.length,errors:result.errors}));
  if(result.errors.length||options.requireHardware&&!result.complete)process.exitCode=1;
 }catch(error){console.error(message(error));process.exitCode=1;}
}
