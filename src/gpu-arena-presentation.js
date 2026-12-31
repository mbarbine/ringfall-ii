// Opt-in host shared by GPU Arena and the full-scene Render Lab fixture.
// Each host owns its scene and post targets. The caller owns the renderer.
import {LoadingManager,TextureLoader,REVISION} from "three";
import {Arena} from "./arena.js";
import {arenaEvidence} from "./arena-evidence.js";
import {disposeArena} from "./arena-runtime.js";
import {cinemaLens} from "./cinema.js";
import {setKitClothScale} from "./fight-kit.js";
import {arenaDirector} from "./gpu-arena-director.js";
import {fittedCast} from "./gpu-arena-cast.js";
import {arenaDimensions,profiles} from "./gpu-arena-quality.js";
import {summarizeFrames} from "./render-lab-benchmark.js";

function loadVenue(arena,match){
 const manager=new LoadingManager();
 let pending=false,finish;
 const textures=new Promise(resolve=>{finish=resolve;});
 const failed=[];
 manager.onStart=()=>{pending=true;};
 manager.onError=url=>failed.push(url);
 manager.onLoad=()=>finish();
 arena.textureLoader=new TextureLoader(manager);
 const card=arena.setCard(match.options.ids,match.options.venue,match.options.designs);
 return Promise.allSettled([card,pending?textures:null]).then(([loaded])=>{
  if(loaded.status==="rejected")throw loaded.reason;
  if(failed.length)throw Error("Venue texture load failed ("+failed.length+")");
  if(fittedCast(arena.actors,match).some(seat=>!seat.matched))throw Error("Fitted wrestlers do not match the booking");
 });
}

const none=()=>null;
export async function createArenaView(renderer,match,{
 profile="balanced",width=960,coarse=false,fixedSize=null,blood=false,reduced=false,angle="Auto",
 effects={},director=true,signal,onFailure=()=>{}
}={}){
 const selected=profiles[profile];
 if(!selected)throw RangeError("Unknown graphics profile");
 const native=renderer.backend?.isWebGPUBackend===true;
 const adapter=native?await import("./gpu-arena-nodes.js"):null;
 const film=selected.film?(native?(await import("./gpu-arena-film.js")).nativeFilm:r=>cinemaLens(r,true)):
  profile==="balanced"&&!native?(await import("./gpu-arena-output.js")).balancedOutput:none;
 const canvas=renderer.domElement,tracker=arenaDirector();
 const gpu=[];
 let timer=adapter?.gpuTimer(renderer),pending=false;
 const previous={auto:renderer.info.autoReset,frame:renderer.frameAutoUpdate,device:renderer.onDeviceLost,
  error:renderer.onError,shader:renderer.debug?.onShaderError};
 let arena,materials,closed=false,started=false,failure,scale=1,css=width;
 let counter=0,stats=null;
 const limit=native?renderer.backend.device?.limits?.maxTextureDimension2D:renderer.capabilities.maxTextureSize;
 const host={
  native,renderer,display:{matches:coarse},effects:{...effects},probe:adapter?.probe,lens:film,
  preparing:true,director,direct:tracker.direct,fullPair:true,orbit:null,playing:false,
  submissions:()=>native?renderer.info.render.calls:renderer.info.render.frame,
  resize(current){
   const still=current.reviewStill&&!host.playing;
   const [w,h]=fixedSize??arenaDimensions(profile,css,scale,still,limit);
   if(canvas.width!==w||canvas.height!==h){
    current.expose?.releaseTarget();
    renderer.setSize(w,h,false);
   }
   current.viewHeight=css*h/w;
   current.camera.aspect=w/h;
   current.camera.updateProjectionMatrix();
  }
 };
 function failed(reason){
  if(closed||failure)return;
  failure=reason instanceof Error?reason:Error(String(reason?.message??reason));
  if(started)queueMicrotask(()=>{if(!closed)onFailure(failure);});
 }
 function contextLost(event){event.preventDefault();failed("Graphics context lost");}
 function check(){
  if(closed||signal?.aborted)throw Error("Arena preparation cancelled");
  if(failure)throw failure;
 }
 function close(){
  if(closed)return;
  closed=true;
  canvas.removeEventListener("webglcontextlost",contextLost);
  if(native){
   renderer.frameAutoUpdate=previous.frame;
   renderer.onError=previous.error;
   renderer.onDeviceLost=previous.device;
  }else if(renderer.debug)renderer.debug.onShaderError=previous.shader;
  renderer.info.autoReset=previous.auto;
  try{materials?.dispose();}
  finally{
   try{disposeArena(arena,{retainRenderer:true});}
   finally{setKitClothScale(1);}
  }
 }
 function resize(nextWidth=css,nextScale=scale){
  check();css=nextWidth;scale=nextScale;
  arena.resize();
 }
 function draw(current,dt=0,options={}){
  check();
  const review=options.review??null;
  const motion=options.reduced??arena.minimizeMotion.matches;
  const red=options.blood??arena.blood;
  const playing=!!options.playing;
  const angle=options.angle??arena.angle;
  const reset=motion!==arena.minimizeMotion.matches||red!==arena.blood||angle!==arena.angle||
   !!review!==!!arena.reviewStill||!!options.reset;
  if(motion!==arena.minimizeMotion.matches)arena.configure(selected.quality,motion);
  if(reset){
   arena.poseTick=null;arena.snap=true;arena.retreat=0;tracker.reset();
   arena.expose?.releaseTarget();
  }else if(review&&options.cameraCut){
   // Snap the lens and invalidate only camera history. The fitted pose,
   // replay impact origin and render targets still belong to this cut.
   arena.snap=true;arena.retreat=0;tracker.reset();
   arena.expose?.resetHistory?.();
  }
  if(options.effects)Object.assign(host.effects,options.effects);
  host.orbit=options.orbit??null;
  host.fullPair=!options.detail;
  if(playing!==host.playing){host.playing=playing;arena.resize();}
  arena.angle=angle;arena.blood=red;
  const seconds=Number.isFinite(dt)?Math.min(.1,Math.max(0,dt)):0;
  if(native)renderer.updateFrame(seconds);
  renderer.info.reset();
  const before=host.submissions();
  const sample=timer&&!pending&&!review&&counter%6===0;
  if(sample)try{timer.begin();}catch{timer=null;}
  try{arena.draw(current,seconds,review);}
  finally{
   if(sample&&timer)try{
    pending=true;
    timer.end().then(result=>{
     if(closed)return;
     if(!Number.isFinite(result?.delta)||result.delta<=0){timer=null;gpu.length=0;return;}
     gpu.push(result.delta);if(gpu.length>60)gpu.shift();
    }).catch(()=>{timer=null;gpu.length=0;}).finally(()=>{pending=false;});
   }catch{timer=null;pending=false;gpu.length=0;}
  }
  check();
  const info=renderer.info.render;
  const calls=native?info.drawCalls:info.calls;
  if(!arena.cinemaEvidence.presented||host.submissions()<=before||!(calls>0&&info.triangles>0))
   throw Error("Arena did not submit a visible frame");
  stats??={viewport:[0,0]};
  stats.frame=++counter;stats.tick=current.tick;stats.drawCalls=calls;stats.triangles=info.triangles;
  stats.passes=host.submissions()-before;
  stats.viewport[0]=canvas.width;stats.viewport[1]=canvas.height;
  stats.textures=renderer.info.memory.textures;stats.geometries=renderer.info.memory.geometries;
  return stats;
 }
 function evidence(current){
  check();
  const snapshot=arenaEvidence(arena,current);
  const gpuTime=native?{status:!timer?"unavailable":gpu.length?"measured":"pending",
   ...(gpu.length?summarizeFrames(gpu):{}),samplingEvery:6}:arena.frameMetrics?.snapshot()?.gpu;
  return {three:REVISION,profile,quality:arena.quality,scale,angle:arena.angle,projection:tracker.evidence,
   cast:fittedCast(arena.actors,current),
   nativeMaterials:materials?.counts??null,probe:!!arena.scene.environment,shadowSize:renderer.shadowMap.enabled?arena.key.shadow.mapSize.x:0,
   film:selected.film&&!!arena.expose,
   output:profile==="balanced"&&(native?renderer.needsFrameBufferTarget:arena.expose)?"linear-composite":
    selected.film&&arena.expose?"cinematic":"direct",
   effects:{...host.effects},blood:arena.blood,submitted:structuredClone(stats),gpuTimeMs:gpuTime,arena:snapshot};
 }
 const device=native&&renderer.backend.device;
 let scope=false;
 try{
  check();
  renderer.info.autoReset=false;
  if(native){
   renderer.frameAutoUpdate=false;
   renderer.onDeviceLost=failed;renderer.onError=failed;
   if(device?.pushErrorScope){device.pushErrorScope("validation");scope=true;}
  }else{
   canvas.addEventListener("webglcontextlost",contextLost);
   if(renderer.debug)renderer.debug.onShaderError=(gl,program)=>{
    failed(Error("Arena shader link failed. "+(gl.getProgramInfoLog(program)??"")));
   };
  }
  renderer.setPixelRatio(1);
  arena=new Arena(canvas,false,selected.quality,host);
  arena.frameMetricsEnabled=!native;
  arena.configure(selected.quality,reduced);
  arena.blood=blood;arena.angle=angle;
  await loadVenue(arena,match);check();
  // The first pose populates cloth, crowd, condition, lighting, probe,
  // equipment and camera visibility before the pipeline warm-up. Bind
  // native materials after the lazy mat atlas exists, before any submission.
  arena.draw(match,0);check();
  if(native)materials=adapter.installNativeMaterials(arena);
  await renderer.compileAsync(arena.scene,arena.camera);check();
  host.preparing=false;
  draw(match);
  if(scope){
   scope=false;
   const error=await device.popErrorScope();
   if(error)failed(error);
  }
  check();started=true;
  function cues(cursor,match,play){
   if(!closed&&match.tick===stats?.tick)cursor.sample(match,arena.actors,arena.camera,play);
  }
  return {close,resize,draw,evidence,cues,get stats(){return stats;}};
 }catch(error){
  if(scope)await device.popErrorScope().catch(()=>{});
  close();
  throw error;
 }
}
