// src/render-lab.js
import * as T from "three";
import {fixture} from "./render-lab-scene.js";
import {addFightFixture} from "./render-lab-fighters.js";
import {qualifyWebGPU,runRenderSample,renderLabProfiles,compareRenderResults} from "./render-lab-benchmark.js";
import {attachPwa} from "./pwa.js";
const preview = document.querySelector("#preview");
const output = document.querySelector("#results");
const start = document.querySelector("#start");
const stop = document.querySelector("#stop");
const reverse = document.querySelector("#reverse");
const profileSelect=document.querySelector("#profile");
const targetSelect=document.querySelector("#target");
const fixtureSelect=document.querySelector("#fixture");
const download=document.querySelector("#download");
const stills=document.querySelector("#stills");
const stillUrls=[];
function clearStills(){
  for(const url of stillUrls)URL.revokeObjectURL(url);
  stillUrls.length=0;stills.replaceChildren();stills.hidden=true;
}
function saveStill(image,frame){
  const link=document.createElement("a");
  link.href=URL.createObjectURL(image);stillUrls.push(link.href);
  link.download=frame.file;link.style.color="#a9d2ff";link.style.display="block";
  link.textContent=frame.backend+" · "+frame.phase+" · tick "+frame.tick+" · PNG";
  stills.append(link);stills.hidden=false;
}
let lastReport,benchmarkController=null;
let benchmarking=false,exporting=false;
const labControls=document.getElementById("lab-controls");
let pwa;
pwa=attachPwa({mount:document.getElementById("pwa-settings"),production:import.meta.env.PROD,
  isIdle:()=>!benchmarking&&!exporting,isPlaying:()=>benchmarking,
  onUpdateLock:locked=>{labControls.inert=locked;},
  onLaunch:url=>{if(pwa?.canNavigate())location.assign(url);},
});
document.addEventListener("click",event=>{
  if(event.target.closest?.("a[href]")&&!pwa.canNavigate())event.preventDefault();
},true);
window.addEventListener("pagehide",()=>{benchmarkController?.abort();clearStills();});
start.addEventListener("click",()=>{if(!benchmarking&&pwa.canNavigate())clearStills();});


async function measure(renderer,controller,width,height,targetHz,kind,cleanupErrors=[]) {
  const check=()=>{if(controller.signal.aborted)throw new Error("Benchmark cancelled or tab hidden");};
  check();
  preview.append(renderer.domElement);
  renderer.setPixelRatio(1);
  renderer.setSize(width,height,false);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.03;
  if(kind==="arena"||kind==="arena-stills"){
    const {measureArena}=await import("./render-lab-arena.js");
    check();
    return measureArena(renderer,controller,width,height,targetHz,cleanupErrors,kind==="arena-stills"?saveStill:null);
  }
  const {scene,camera,advance,close}=fixture(width,height);
  let fight, failed=false;
  try {
    if(kind==="fighters")fight=await addFightFixture(scene);
    check(); // A cancelled actor load still owns its fixture until cleanup.
    advance(0);fight?.advance(0);
    check();
    await renderer.compileAsync(scene,camera);
    check();
    let frameRequest;
    const timing=await runRenderSample({
      render:frame=>{advance(frame);fight?.advance(frame); renderer.render(scene,camera);},
      nextFrame:()=>new Promise(r=>{frameRequest=requestAnimationFrame(r);}),now:()=>performance.now(),
      signal:controller.signal,cancelFrame:()=>cancelAnimationFrame(frameRequest),
      targetHz,interrupted:()=>controller.signal.aborted || document.hidden,
    });
    const drawCalls = renderer.info.render.drawCalls ?? renderer.info.render.calls;
    const triangles = renderer.info.render.triangles;
    if (!(Number.isSafeInteger(drawCalls) && drawCalls > 0 && Number.isSafeInteger(triangles) && triangles > 0)) throw new Error("The fixture did not report any submitted geometry");
    return {...timing,drawCalls,triangles};
  } catch(error) {
    failed=true;
    throw error;
  } finally {
    // Both fixtures retain independent cleanup obligations; keep the primary failure.
    let cleanupFailed=false,cleanupError;
    for(const dispose of [()=>fight?.close(),close]) {
      try{dispose();}catch(error){
        cleanupErrors.push(String(error?.message ?? error));
        if(!cleanupFailed){cleanupFailed=true;cleanupError=error;}
      }
    }
    if(!failed&&cleanupFailed)throw cleanupError;
  }
}

download.addEventListener("click",()=>{
  if(!lastReport||benchmarking||exporting||!pwa.canNavigate())return;
  exporting=true;pwa.refresh();
  try {
    const file=new Blob([JSON.stringify(lastReport,null,2)+"\n"],{type:"application/json"});
    const link=document.createElement("a"),url=URL.createObjectURL(file);
    link.href=url;link.download="ringfall-render-"+lastReport.profile+".json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }finally {exporting=false;pwa.refresh();}
});

start.addEventListener("click",async()=>{
  if(benchmarking||exporting||!pwa.canNavigate())return;
  benchmarking=true;pwa.refresh();
  start.disabled=reverse.disabled=profileSelect.disabled=targetSelect.disabled=fixtureSelect.disabled=download.disabled=true;
  stop.disabled=false;
  const controller=benchmarkController=new AbortController();
  const cancel=()=>controller.abort();
  const visibility=()=>{if(document.hidden)cancel();};
  stop.addEventListener("click",cancel);
  document.addEventListener("visibilitychange",visibility);
  const profile=profileSelect.value;
  const [width,height]=renderLabProfiles[profile]??renderLabProfiles.standard;
  const targetHz=Number(targetSelect.value);
  const kind=["fighters","arena","arena-stills"].includes(fixtureSelect.value)?fixtureSelect.value:"deck";
  const report={schema:1,fixture:kind==="arena-stills"?"dome-arena-stills-v1":kind==="arena"?"dome-arena-v1":kind==="fighters"?"dome-fighters-stock-v1":"dome-deck-v1",
    revision:typeof __FRWF_LAB_REVISION__==="string"?__FRWF_LAB_REVISION__:null,
    productionShaderParity:false,profile,viewport:[width,height],pixelRatio:1,targetHz,
    order:reverse.checked?["WebGPU","WebGL"]:["WebGL","WebGPU"]};
  try {
    for(const backend of report.order) {
      if(controller.signal.aborted || document.hidden)break;
      output.textContent=(kind==="arena-stills"?"Capturing ":"Measuring ")+backend+"…";
      let renderer;
      const cleanupErrors=[];
      try {
        if(backend==="WebGL")renderer=new T.WebGLRenderer({antialias:true});
        else {
          const attempt=await qualifyWebGPU({
            supported:Boolean(navigator.gpu),signal:controller.signal,
            create:async()=>{
              const {WebGPURenderer}=await import("three/webgpu");
              return new WebGPURenderer({antialias:true});
            },
            initialize:r=>r.init(),native:r=>r.backend?.isWebGPUBackend===true,
            dispose:r=>{
              try{r.dispose();}catch(error){cleanupErrors.push(String(error?.message ?? error));throw error;}
            },
          });
          if(attempt.status!=="ready"){
            // Qualification preserves the primary failure but suppresses disposal errors.
            if(cleanupErrors.length){
              report[backend]={...attempt,status:attempt.status==="cancelled"?"cancelled":"failed",cleanupErrors};
              report.partial=true;break;
            }
            report[backend]=attempt;continue;
          }
          renderer=attempt.renderer;
        }
        const result=await measure(renderer,controller,width,height,targetHz,kind,cleanupErrors);
        report[backend]={status:kind==="arena-stills"?"captured":"measured",...result};
      } catch(error) {
        report[backend]={status:controller.signal.aborted?"cancelled":"failed",
          reason:String(error?.message ?? error)};
      } finally {
        if(renderer) {
          // Fixture and renderer cleanup faults invalidate further backend admission.
          for(const dispose of [()=>renderer.domElement.remove(),()=>renderer.dispose()]) {
            try{dispose();}catch(error){cleanupErrors.push(String(error?.message ?? error));}
          }
          if(cleanupErrors.length) {
            const result=report[backend];
            report[backend]={status:result?.status==="cancelled"?"cancelled":"failed",
              reason:result?.status==="measured"?cleanupErrors[0]:result?.reason??cleanupErrors[0],cleanupErrors};
            report.partial=true;
          }
        }
      }
      if(report.partial)break;
    }
    if(controller.signal.aborted) report.partial=true;
    report.comparison=kind==="arena-stills"?{status:"untimed"}:compareRenderResults(report.WebGL,report.WebGPU);
  } finally {
    lastReport=report;
    output.textContent=JSON.stringify(report,null,2);
    stop.removeEventListener("click",cancel);
    document.removeEventListener("visibilitychange",visibility);
    start.disabled=reverse.disabled=profileSelect.disabled=targetSelect.disabled=fixtureSelect.disabled=download.disabled=false;
    stop.disabled=true;
    benchmarkController=null;benchmarking=false;pwa.refresh();
  }
});
