import {createMatch,currentRules,step} from "./simulation.js";
import {replayState} from "./replay-tape.js";
import {createArenaView} from "./gpu-arena-presentation.js";
import {runRenderSample,waitForFrame} from "./render-lab-benchmark.js";

// Identical authority frames for both devices, independently reconstructed.
// Fixed viewport and no adaptive scaling, even on a slow device.
export function benchmarkMatch(){
 const match=createMatch({ids:["chad","dale"],seed:418001,venue:"dome",rules:currentRules,closeStart:true,difficulty:"normal"});
 return {match,advance(frame){
  if(!Number.isInteger(frame)||frame<match.tick||frame>=150)throw RangeError("Invalid Arena sample frame");
  while(match.tick<frame){
   if(match.phase!=="live")throw Error("Arena fixture ended before measurement");
   const act=match.tick===0?"kick":match.tick===57?"punch":match.tick===99?"grapple":null;
   step(match,{0:act?{act,pressId:match.tick+1}:{}});
  }
 }};
}

// Read the adapter that rendered the sample. A second adapter request can
// select a different GPU on a multi-device machine.
function adapterName(renderer){
 if(renderer.backend?.isWebGPUBackend){
  const info=renderer.backend.device?.adapterInfo;
  return {api:"WebGPU",renderer:info?.description||null,vendor:info?.vendor||null,
   architecture:info?.architecture||null,fallback:info?.isFallbackAdapter??null,samples:renderer.samples};
 }
 const gl=renderer.getContext(),result={api:"WebGL",renderer:null,samples:gl.getParameter(gl.SAMPLES)};
 try{
  const ext=gl.getExtension("WEBGL_debug_renderer_info");
  result.renderer=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
 }catch{/* Keep a redacted device unknown. */}
 return result;
}

function png(canvas,signal){
 return new Promise((resolve,reject)=>{
  const done=(error,blob)=>{
   clearTimeout(timeout);signal.removeEventListener("abort",cancel);
   if(error)reject(error);else resolve(blob);
  };
  const cancel=()=>done(Error("Still capture cancelled"));
  const timeout=setTimeout(()=>done(Error("PNG capture timed out")),15000);
  if(signal.aborted){cancel();return;}
  signal.addEventListener("abort",cancel,{once:true});
  try{canvas.toBlob(blob=>done(blob?.size?null:Error("Empty comparison image"),blob),"image/png");}
  catch(error){done(error);}
 });
}

// The still path has its own run. Readbacks cannot extend a timed interval,
// change a draw count or select an invented impact on the measured path.
export async function captureArenaFrames({match,draw,next,save,adapter,canvas,signal}){
 const frames=[];
 let selected=null;
 for(let frame=0;frame<=54;frame++){
  await next();
  if(signal.aborted)throw Error("Still capture cancelled");
  const stats=draw(frame);
  const event=match.events.find(e=>e.t===frame&&e.slot===0&&(e.outcome||e.type==="kick"));
  let phase;
  if(frame===0)phase="opening";
  else if(selected===null&&(event||frame===30)){
   selected=frame;phase=event?"resolution":"exchange";
  }else if(selected!==null&&frame===selected+24)phase="after";
  if(!phase)continue;
  const image=await png(canvas,signal);
  if(signal.aborted)throw Error("Still capture cancelled");
  const record={backend:adapter.api,tick:match.tick,phase,width:canvas.width,height:canvas.height,
   event:event?{n:event.n,type:event.type,outcome:event.outcome??null}:null,
   authority:replayState(match),drawCalls:stats.drawCalls,triangles:stats.triangles,
   file:"frwf2-"+adapter.api+"-"+canvas.width+"-"+phase+"-tick-"+match.tick+".png"};
  save(image,record);frames.push(record);
  if(phase==="after")break;
 }
 return {adapter,frames};
}

export async function measureArena(renderer,controller,width,height,targetHz,cleanupErrors,onStill=null){
 const {match,advance}=benchmarkMatch();
 const {signal}=controller;
 let failure,frameRequest,deviceError;
 const view=await createArenaView(renderer,match,{signal,width,profile:"balanced",fixedSize:[width,height],
  blood:false,onFailure:error=>{deviceError=error;}});
 try{
  const submissions=[],adapter=adapterName(renderer);
  const nextFrame=()=>new Promise(resolve=>{frameRequest=requestAnimationFrame(resolve);});
  const cancelFrame=()=>cancelAnimationFrame(frameRequest);
  const draw=frame=>{
    if(deviceError)throw deviceError;
    advance(frame);
    return view.draw(match,frame===0?0:1/60);
  };
  if(onStill){
   const result=await captureArenaFrames({match,draw,save:onStill,adapter,canvas:renderer.domElement,signal,
    next:()=>waitForFrame(nextFrame,signal,cancelFrame)});
   if(deviceError)throw deviceError;
   return result;
  }
  const timing=await runRenderSample({
   warmup:30,count:120,targetHz,signal,
   render:frame=>{
    const stats=draw(frame);
    if(frame>=30)submissions.push([stats.tick,stats.drawCalls,stats.triangles]);
   },
   nextFrame,cancelFrame,now:()=>performance.now(),
   interrupted:()=>signal.aborted||document.hidden
  });
  if(deviceError)throw deviceError;
  const {drawCalls,triangles}=view.stats;
  const evidence=view.evidence(match);
  return {...timing,drawCalls,triangles,adapter,workload:{submissions,terminal:replayState(match)},
   scene:{profile:evidence.profile,output:evidence.output,viewport:evidence.submitted.viewport,quality:evidence.quality,
    nativeMaterials:evidence.nativeMaterials,probe:evidence.probe,shadowSize:evidence.shadowSize,gpuTimeMs:evidence.gpuTimeMs,
    camera:evidence.arena.camera,events:match.events.map(e=>({tick:e.t,type:e.type,outcome:e.outcome}))}};
 }catch(error){failure=error;throw error;}
 finally{
  try{view.close();}catch(error){cleanupErrors.push(String(error.message??error));if(!failure)throw error;}
 }
}
