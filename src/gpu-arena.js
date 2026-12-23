// src/gpu-arena.js
import * as T from "three";
import {fixture} from "./render-lab-scene.js";
import {addFightFixture} from "./render-lab-fighters.js";
import {qualifyWebGPU,summarizeFrames} from "./render-lab-benchmark.js";
import {roster,venues} from "./league.js";
import {canCover,nearest,cleanInput} from "./simulation.js";
import {rushRoute} from "./breakneck.js";
import {simpleCombatInput} from "./simple-combat-input.js";
import {matChoice as localMatChoice,actions as localMatActions} from "./mat-exchange.js";
import {FixedClock} from "./gpu-arena-clock.js";
import {arenaControls} from "./gpu-arena-controls.js";
import {soundEvents,muteEffects} from "./sound.js";
import {gpuImpactFX} from "./gpu-impact-fx.js";
import {stageGpuEquipment} from "./gpu-arena-equipment.js";
import {pressTrace,traceSummary} from "./gpu-impact-samples.js";
import {renderDimensions,resolutionDecision} from "./phase-maturity.js";
import {fighterCondition} from "./condition-presentation.js";
import {attachPwa} from "./pwa.js";
const $=id=>document.getElementById(id);
for(const id of ["player","rival"])for(const fighter of roster){
 const option=document.createElement("option");option.value=fighter.id;option.textContent=fighter.name;$(id).append(option);
}
$("player").value="chad";$("rival").value="dale";
const clock=new FixedClock();
let running=null,loading=false,paused=true,epoch=0,frameHandle=0,lastReport=null,exporting=false;
let pwa;
const controls=arenaControls($("controls"),()=>!!running&&!paused&&!loading&&!exporting&&(pwa?.canNavigate()??true));
const media=matchMedia("(prefers-reduced-motion: reduce)");
pwa=attachPwa({mount:$("pwa-settings"),production:import.meta.env.PROD,
 isIdle:()=>!running&&!loading&&!exporting,isPlaying:()=>!!running&&!paused&&!loading,
 onUpdateLock:locked=>{$("arena-settings").inert=locked;$("controls").inert=locked;controls.reset();},
 onLaunch:url=>{if(pwa?.canNavigate())location.assign(url);},
});
document.addEventListener("click",event=>{
 if(event.target.closest?.("a[href]")&&!pwa.canNavigate())event.preventDefault();
},true);
function report(state){
 const m=state.fight.match;
 return {schema:1,experimental:true,productionShaderParity:false,requested:state.requested,backend:state.backend,
  fallback:state.fallback??null,card:m.options,tick:m.tick,result:m.result??null,events:state.events,
  receipts:state.receipts,physicalInput:traceSummary(state.presses,state.receipts),inputChanges:state.inputs,droppedInput:controls.dropped-state.droppedAtStart,
  droppedWallMs:state.droppedMs+clock.dropped,frameIntervals:state.frames.length?summarizeFrames(state.frames):null,
  resolutionScale:state.scale,resolutionChanges:state.resolutionChanges,viewport:[state.renderer.domElement.width,state.renderer.domElement.height]};
}
function close(){
 const state=running;running=null;cancelAnimationFrame(frameHandle);controls.reset();paused=true;
 $("end").disabled=true;$("pause").disabled=true;
 if(!state){pwa?.refresh();return;}
 lastReport=report(state);
 state.props.close();state.fx.close();state.fight.close();state.scene.close();state.ground.geometry.dispose();state.ground.material.dispose();
 state.renderer.domElement.remove();state.renderer.dispose();
 if(state.audio){muteEffects(state.audio);state.audio.close().catch(()=>{});}
 pwa?.refresh();
}
async function rendererFor(requested){
 let fallback;
 if(requested!=="webgl"){
  const probe=await qualifyWebGPU({supported:!!navigator.gpu,create:async()=>{
   const {WebGPURenderer}=await import("three/webgpu");return new WebGPURenderer({antialias:true});
  },initialize:r=>r.init(),native:r=>r.backend?.isWebGPUBackend===true,dispose:r=>r.dispose()});
  if(probe.status==="ready")return {renderer:probe.renderer,backend:"WebGPU"};
  if(requested==="webgpu")throw Error(probe.reason);
  fallback=probe.reason;
 }
 return {renderer:new T.WebGLRenderer({antialias:true}),backend:"WebGL",fallback};
}
function resize(state){
 const [width,height]=renderDimensions($("view").clientWidth,state.scale);
 state.renderer.setPixelRatio(1);state.renderer.setSize(width,height,false);
 state.scene.camera.aspect=width/height;state.scene.camera.updateProjectionMatrix();
}
function camera(state){
 const m=state.fight.match,[a,b]=m.players;
 const x=(a.x+b.x)/2,z=(a.z+b.z)/2,d=Math.hypot(a.x-b.x,a.z-b.z);
 const low=a.mode==="down"||b.mode==="down",floor=a.outside&&b.outside?-.67:0;
 const target=new T.Vector3(x,floor+(low?.65:1),z);
 const eye=new T.Vector3(x,floor+3.8+Math.min(2,d*.28),z+Math.max(6.8,4.9+d*.9));
 const cam=state.scene.camera;
 if(state.first||media.matches){cam.position.copy(eye);state.look.copy(target);state.first=false;}
 else{cam.position.lerp(eye,.12);state.look.lerp(target,.12);}
 cam.lookAt(state.look);
}
async function stage(requested,card,reduce){
 let backend,scene,fight,ground,fx,props;
 try{
  backend=await rendererFor(requested);
  scene=fixture(960,540);
  ground=new T.Mesh(new T.PlaneGeometry(30,30),new T.MeshStandardMaterial({color:0x242831,roughness:.94}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.67;scene.scene.add(ground);
  fight=await addFightFixture(scene.scene,{...card,reduced:reduce});
  props=await stageGpuEquipment(scene.scene,"dome");
  fx=gpuImpactFX(scene.scene);
  const state={...backend,requested,scene,fight,ground,fx,props,blood:card.blood,reduced:reduce,events:[],receipts:[],presses:[],inputs:[],frames:[],
   lastInput:null,lastReceipt:0,lastEvent:0,lastFrame:null,droppedAtStart:controls.dropped,droppedMs:0,
   look:new T.Vector3(),first:true,audio:null,scale:1,windowFrames:[],resolutionChanges:[]};
  backend.renderer.toneMapping=T.ACESFilmicToneMapping;backend.renderer.toneMappingExposure=1.03;
  resize(state);scene.advance(0,false,fight.match.events,reduce);fight.draw();props.draw(fight.match,fight.actors,reduce);camera(state);
  await backend.renderer.compileAsync(scene.scene,scene.camera);
  backend.renderer.render(scene.scene,scene.camera);
  return state;
 }catch(error){
  props?.close();fx?.close();fight?.close();scene?.close();ground?.geometry.dispose();ground?.material.dispose();backend?.renderer.dispose();
  throw error;
 }
}
function hud(state){
 const m=state.fight.match,[a,b]=m.players;
 $("p-hp").value=a.hp;$("r-hp").value=b.hp;
 const condition=f=>{const c=fighterCondition(f);return ["Reserve "+Math.round(c.reserve*100)+"%",f.mode,c.caption,Number.isFinite(f.poise)?"Balance "+Math.round(f.poise):""].filter(Boolean).join(" · ");};
 $("p-energy").textContent=condition(a);$("r-energy").textContent=condition(b);
 const last=state.events.findLast(e=>e.outcome);
 if(last)$("contact").textContent=(last.label??last.move??last.type)+" · "+(last.outcome??last.type);
 if(m.result)$("status").textContent="Bout complete · "+m.result.method+" · "+(m.result.winner==null?"Draw":m.result.winner===0?"Player wins":"Opponent wins");
}
function updateTick(state){
 const m=state.fight.match,[f]=m.players,p=nearest(m,f);
 const raw=cleanInput(controls.sample(),m.version);
 const command=simpleCombatInput(m,f,p,raw,venues[m.options.venue],rushRoute,canCover,(m,f,p,cmd)=>{
                const id=localMatChoice(m,f,p,cmd);
                return id==="senton"&&f.stamina>=localMatActions[id].cost;
              });
 const physical=pressTrace(raw,command,m.tick);
 if(physical)state.presses.push(physical);
 const encoded=JSON.stringify(command);
 if(encoded!==state.lastInput){state.inputs.push([m.tick,command]);state.lastInput=encoded;}
 state.fight.tick(command);
 const events=m.events.filter(e=>e.n>state.lastEvent);
 for(const event of events){state.lastEvent=Math.max(state.lastEvent,event.n);state.events.push({...event});}
 for(const r of f.inputReceipts??[])if(r.seq>state.lastReceipt){state.receipts.push({...r});state.lastReceipt=r.seq;}
 if(state.audio&&events.length)soundEvents(state.audio,events,state.audio.currentTime,m.options.venue);
 // Diagnostics are capped, not the combat simulation.
 if(state.events.length>4000)state.events.splice(0,state.events.length-4000);
 if(state.receipts.length>4000)state.receipts.splice(0,state.receipts.length-4000);
 if(state.presses.length>2000)state.presses.splice(0,state.presses.length-2000);
 if(state.inputs.length>20000)state.inputs.splice(0,state.inputs.length-20000);
}
function frame(now){
 const state=running;if(!state||paused||document.hidden)return;
 try{
  if(state.lastFrame!==null){const interval=Math.max(0,now-state.lastFrame);state.frames.push(interval);state.windowFrames.push(interval);if(state.frames.length>360)state.frames.shift();}
  state.lastFrame=now;
  clock.frame(now,()=>{if(!state.fight.match.result)updateTick(state);});
  const match=state.fight.match,reduce=media.matches,blood=$("blood").checked;
  if(state.windowFrames.length>=120){
   const next=$("adaptive").checked?resolutionDecision(state.scale,state.windowFrames):1;
   state.windowFrames.length=0;
   if(next!==state.scale){state.scale=next;resize(state);state.resolutionChanges.push({tick:match.tick,scale:next});if(state.resolutionChanges.length>128)state.resolutionChanges.shift();}
  }
  state.scene.advance(match.tick,false,match.events,reduce);state.fight.draw({blood,reduced:reduce});
  state.props.draw(match,state.fight.actors,reduce);
  state.fx.draw(match,state.fight.actors,blood,reduce);camera(state);
  state.renderer.render(state.scene.scene,state.scene.camera);hud(state);
  if(state.fight.match.tick%30<5)$("diagnostics").textContent=JSON.stringify({
   backend:state.backend,tick:state.fight.match.tick,frames:state.frames.length?summarizeFrames(state.frames):null,
   physicalInput:traceSummary(state.presses.slice(-12),state.receipts),lastReceipt:state.receipts.at(-1),lastEvent:state.events.at(-1),drawCalls:state.renderer.info.render.drawCalls??state.renderer.info.render.calls
  },null,2);
  if(state.fight.match.result){setPause(true);return;}
  frameHandle=requestAnimationFrame(frame);
 }catch(error){
  setPause(true);$("status").textContent=state.backend+" rendering stopped: "+String(error.message??error)+". Choose WebGL and restart.";
 }
}
function setPause(value){
 if(!running||!value&&!pwa.canNavigate())return;
 paused=value;controls.reset();cancelAnimationFrame(frameHandle);running.droppedMs+=clock.dropped;clock.reset();running.lastFrame=null;running.windowFrames.length=0;
 if(value){if(running.audio)muteEffects(running.audio);}
 else {$("view").focus({preventScroll:true});frameHandle=requestAnimationFrame(frame);}
 $("pause").textContent=value?"Resume":"Pause";
 $("pause").disabled=!!running.fight.match.result;
 pwa.refresh();
}
$("start").onclick=async()=>{
 if(loading||exporting||!pwa.canNavigate())return;loading=true;pwa.refresh();const token=++epoch;close();
 $("start").disabled=true;$("pause").disabled=true;$("status").textContent="Loading original wrestler rigs…";
 let audio;
 try{
  try{audio=new AudioContext();await audio.resume();}catch{audio?.close().catch(()=>{});audio=null;}
  const requested=$("backend").value,card={ids:[$("player").value,$("rival").value],
   difficulty:$("difficulty").value,blood:$("blood").checked,seed:418001};
  let state;
  try{state=await stage(requested,card,media.matches);}
  catch(error){if(requested!=="auto")throw error;state=await stage("webgl",card,media.matches);state.requested="auto";state.fallback=String(error.message??error);}
  running=state;state.audio=audio;audio=null;clock.reset();lastReport=null;
  if(token!==epoch||document.hidden){close();return;}
  $("view").replaceChildren(state.renderer.domElement);$("view").focus({preventScroll:true});
  $("p-name").textContent=$("player").selectedOptions[0].textContent;
  $("r-name").textContent=$("rival").selectedOptions[0].textContent;
  $("status").textContent=state.backend+" · "+(state.fallback?"Fallback: "+state.fallback:"Experimental stock-material arena");
  $("contact").textContent="No contact yet.";hud(state);
  $("export").disabled=false;setPause(false);
 }catch(error){close();$("status").textContent="Could not start: "+String(error.message??error);}
 finally{audio?.close().catch(()=>{});loading=false;$("start").disabled=false;$("end").disabled=!running;pwa.refresh();}
};
$("pause").onclick=()=>setPause(!paused);
$("end").onclick=()=>{
 // Ending is a safe exit even if a controller change locked a still-open bout.
 if(loading||exporting)return;
 epoch++;close();$("status").textContent="Bout ended. Diagnostics remain available to download.";
 $("export").disabled=!lastReport;
};
$("export").onclick=()=>{
 if(loading||exporting||!pwa.canNavigate())return;
 const data=running?report(running):lastReport;if(!data)return;
 exporting=true;pwa.refresh();
 try {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"})),a=document.createElement("a");
  a.href=url;a.download="frwf2-gpu-arena-diagnostics.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }finally{exporting=false;pwa.refresh();}
};
window.addEventListener("resize",()=>{if(running){try{resize(running);if(paused)running.renderer.render(running.scene.scene,running.scene.camera);}catch(error){setPause(true);$("status").textContent="Resize failed: "+String(error.message??error);}}});
document.addEventListener("visibilitychange",()=>{if(document.hidden){epoch++;setPause(true);}});
window.addEventListener("pagehide",()=>{epoch++;close();controls.dispose();});
