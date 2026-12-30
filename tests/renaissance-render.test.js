import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,mkdir,writeFile,realpath,rm,symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {adapterType,finishRender,offlineBuild,renderOptions,renderPlan,stillFrames,timingRun} from "../tools/renaissance/render.mjs";
import {compareRenderResults} from "../src/render-lab-benchmark.js";
import {benchmarkMatch,captureArenaFrames} from "../src/render-lab-arena.js";

const revision="d".repeat(40),plans=renderPlan();
const state=tick=>JSON.stringify({tick,phase:"live",version:39,
 options:{seed:418001,venue:"dome",difficulty:"normal",ids:["chad","dale"],rules:39}});
function fixture(plan){
 const raw={schema:1,revision,profile:plan.profile,order:plan.order,targetHz:60,pixelRatio:1,productionShaderParity:false,
  viewport:[plan.width,plan.height],fixture:plan.stills?"dome-arena-stills-v1":"dome-arena-v1"};
 for(const backend of ["WebGL","WebGPU"]){
  const adapter={api:backend,renderer:"Apple M2 Pro",fallback:false,samples:4};
  if(plan.stills){
   raw[backend]={adapter,status:"captured",frames:[["opening",0],["resolution",12],["after",36]].map(([phase,tick])=>({
    authority:state(tick),tick,phase,width:plan.width,height:plan.height,backend,drawCalls:50,triangles:8100,
    file:"frwf2-"+backend+"-"+plan.width+"-"+phase+"-tick-"+tick+".png"
   }))};
  }else raw[backend]={adapter,status:"measured",frameIntervalMs:{count:120,p50:16,p95:17,max:21},
   renderCpuMs:{count:120,p50:6,p95:7,max:9},frameBudget:{targetHz:60,late:4,total:120},
   drawCalls:50,triangles:8100,workload:{terminal:state(149),submissions:Array.from({length:120},(_,i)=>[30+i,50,8100])},
   scene:{profile:"balanced",viewport:[plan.width,plan.height],gpuTimeMs:{status:"measured",p95Ms:9.3}}};
 }
 raw.comparison=plan.stills?{status:"untimed"}:compareRenderResults(raw.WebGL,raw.WebGPU);
 return raw;
}
const complete=()=>({errors:[],runs:plans.slice(0,4).map(p=>timingRun(fixture(p),revision,p)),
 screenshots:plans.slice(4).flatMap(p=>stillFrames(fixture(p),revision,p))});

test("offline observation requests both orders at both widths and separates image readback",()=>{
 assert.deepEqual(plans.map(p=>[p.width,p.height,p.order[0],p.stills]),[
  [960,540,"WebGL",false],[960,540,"WebGPU",false],[1280,720,"WebGPU",false],
  [1280,720,"WebGL",false],[960,540,"WebGL",true],[1280,720,"WebGPU",true]]);
 assert.throws(()=>renderOptions(["--root","."]),/Use/);
 assert.throws(()=>renderOptions(["--out","a","--revision","1234"]),/Use/);
 assert.throws(()=>renderOptions(["--out","a","--url","https:\/\/example.test"]));
 assert(renderOptions(["--out","a","--require-hardware"]).requireHardware);
 const receipt=finishRender(complete());
 assert(receipt.complete);assert.equal(receipt.screenshots.length,12);
 assert.equal(receipt.runs[0].WebGL.gpuP95Ms,9.3);
});

test("an unavailable native adapter, unknown identity and software cannot qualify hardware",()=>{
 assert.equal(adapterType("WebGPU",{api:"WebGPU",renderer:"SwiftShader",fallback:false}),"software");
 assert.equal(adapterType("WebGPU",{api:"WebGPU",fallback:true}),"software");
 assert.equal(adapterType("WebGL",{api:"WebGL",renderer:"WebKit WebGL"}),"unknown");
 const plan=plans[0],raw=fixture(plan);
 raw.WebGPU={status:"unavailable",reason:"no adapter"};raw.comparison={status:"incomplete"};
 const row=timingRun(raw,revision,plan);
 assert.equal(row.WebGL.frames,120);assert.equal(row.WebGPU.hardware,"unavailable");
 const report=complete();report.runs[0]=row;
 assert(!finishRender(report).complete);assert.equal(report.hardware,"unavailable");
 const software=complete();software.requestedSoftware=true;
 assert(!finishRender(software).complete);assert.equal(software.hardware,"software");
 const changed=complete();changed.runs[0].WebGL.adapter="Apple M1";
 assert(!finishRender(changed).complete);assert.match(changed.errors[0],/adapter changed/);
});

test("different submissions suppress deltas, incomplete windows and stale revisions fail closed",()=>{
 const plan=plans[0],raw=fixture(plan);
 raw.WebGPU.workload.submissions[79][2]++;
 assert.throws(()=>timingRun(raw,revision,plan),/Comparison/);
 raw.comparison=compareRenderResults(raw.WebGL,raw.WebGPU);
 assert.equal(timingRun(raw,revision,plan).comparison,"different-workload");
 raw.WebGPU.workload.submissions[5][0]=99;
 assert.throws(()=>timingRun(raw,revision,plan),/window/);
 for(const patch of [{revision:"e".repeat(40)},{targetHz:30},{viewport:[1280,720]},{order:["WebGPU","WebGL"]},{partial:true}])
  assert.throws(()=>timingRun({...fixture(plan),...patch},revision,plan),/settings/);
 const wrong=complete();wrong.runs[3]=wrong.runs[2];assert(!finishRender(wrong).complete);
});

test("capture comparisons reject mismatched identity, file names and duplicate or missing views",()=>{
 const plan=plans[4];
 const partial=fixture(plan);partial.WebGPU={status:"unavailable"};
 const onlyGL=stillFrames(partial,revision,plan);
 assert.equal(onlyGL.length,3);assert(onlyGL.every(x=>!x.paired));
 const raw=fixture(plan);raw.WebGPU.frames[1].authority=state(12).replace("dome","yard");
 assert.throws(()=>stillFrames(raw,revision,plan),/authority/);
 const unsafe=fixture(plan);unsafe.WebGPU.frames[2].file="../../file.png";
 assert.throws(()=>stillFrames(unsafe,revision,plan),/identity/);
 const drift=fixture(plan);drift.WebGPU.frames[2].tick++;
 assert.throws(()=>stillFrames(drift,revision,plan),/follow-through/);
 const repeat=complete();repeat.screenshots[5]=repeat.screenshots[0];
 assert(!finishRender(repeat).complete);
});

test("still path observes the actual seeded exchange and handles an interrupted encoder",async()=>{
 function prepare(){
  const {match,advance}=benchmarkMatch(),saved=[],controller=new AbortController();
  return {match,saved,signal:controller.signal,controller,adapter:{api:"WebGL"},next:async()=>{},
   draw:frame=>{advance(frame);return {drawCalls:21,triangles:340};},
   canvas:{width:960,height:540,toBlob:callback=>callback(new Blob(["stand-in"]))},
   save:(_image,frame)=>saved.push(frame)};
 }
 const a=prepare(),b=prepare();
 const clip=await captureArenaFrames(a);
 await captureArenaFrames(b);
 assert.equal(clip.frames.length,3);assert.deepEqual(a.saved,b.saved);
 assert.equal(a.saved[0].tick,0);assert.equal(a.saved[2].tick,a.saved[1].tick+24);
 for(const frame of a.saved)assert.equal(JSON.parse(frame.authority).tick,frame.tick);
 const interrupted=prepare();interrupted.canvas.toBlob=()=>interrupted.controller.abort();
 await assert.rejects(captureArenaFrames(interrupted),/cancelled/);
 assert.equal(interrupted.saved.length,0);
});

test("offline build accepts only listed unchanged bytes inside its own output",async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),"frwf-render-test-")));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const dist=join(root,"dist");await mkdir(dist);await mkdir(join(root,"src"));
 const worker="worker source";await writeFile(join(root,"src","pwa-worker.js"),worker);
 const source={"/index.html":"desk","/render-lab.html":'value="arena" value="arena-stills" value="hd"',"/outside":"worker source"};
 const hash=(v,format)=>createHash("sha256").update(v).digest(format);
 const integrity=v=>"sha256-"+hash(v,"base64");
 const assets=Object.entries(source).map(([url,data])=>({url,bytes:data.length,integrity:integrity(data)}));
 const identity={schema:1,assets,shell:[],documents:{},worker:integrity(worker)};
 await writeFile(join(dist,"pwa-assets.json"),JSON.stringify({...identity,build:hash(JSON.stringify(identity),"hex").slice(0,24)}));
 for(const file of ["index.html","render-lab.html"])await writeFile(join(dist,file),source["/"+file]);
 await symlink(join(root,"src","pwa-worker.js"),join(dist,"outside"));
 const files=await offlineBuild(root);assert(files.supported);
 await assert.rejects(files.load("/unknown"),/Unlisted/);
 await assert.rejects(files.load("/outside"),/path/);
 await writeFile(join(dist,"index.html"),"edit");
 await assert.rejects(files.load("/index.html"),/integrity/);
 await writeFile(join(root,"src","pwa-worker.js"),"drift");
 await assert.rejects(offlineBuild(root),/inventory/);
});
