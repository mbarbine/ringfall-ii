// Experimental, local Arena host. Authority is the ordinary 60 Hz match.
import * as T from "three";
import {qualifyWebGPU,summarizeFrames} from "./render-lab-benchmark.js";
import {roster,venues} from "./league.js";
import {canCover,nearest,cleanInput,createMatch,currentRules,step} from "./simulation.js";
import {rushRoute} from "./breakneck.js";
import {simpleCombatInput} from "./simple-combat-input.js";
import {matChoice as localMatChoice,actions as localMatActions} from "./mat-exchange.js";
import {FixedClock} from "./gpu-arena-clock.js";
import {arenaControls} from "./gpu-arena-controls.js";
import {selectProfile,profiles,ArenaPacing} from "./gpu-arena-quality.js";
import {createArenaView} from "./gpu-arena-presentation.js";
import {ArenaReview} from "./gpu-arena-review.js";
import {filmDesk} from "./gpu-arena-studio.js";
import {angles} from "./director.js";
import {soundEvents,muteEffects,arenaCue} from "./sound.js";
import {ArenaCues} from "./gpu-arena-cues.js";
import {pressTrace,traceSummary} from "./gpu-impact-samples.js";
import {fighterCondition} from "./condition-presentation.js";
import {attachPwa} from "./pwa.js";

const $=id=>document.getElementById(id);
function option(id,value,text){
 const item=document.createElement("option");item.value=value;item.textContent=text;$(id).append(item);
}
for(const id of ["player","rival"])for(const fighter of roster)option(id,fighter.id,fighter.name);
for(const [id,venue] of Object.entries(venues))option("venue",id,venue.name);
for(const [id,preset] of Object.entries(profiles))option("profile",id,preset.label);
for(const angle of angles)option("angle",angle,angle==="Auto"?"Auto · tracking":angle);
$("player").value="chad";$("rival").value="dale";$("venue").value="dome";$("angle").value="Auto";
function billing(){
 for(const [select,side] of [["player","left"],["rival","right"]]){
  const fighter=roster.find(f=>f.id===$(select).value);
  const img=$(side+"-portrait");
  img.src=fighter.portrait?.url??"/archive/tournament-opening.png";
  img.style.objectPosition=fighter.portrait?.position??"center";
  $(side+"-name").textContent=fighter.name;
 }
}
$("player").onchange=$("rival").onchange=billing;
billing();

const clock=new FixedClock(),media=matchMedia("(prefers-reduced-motion: reduce)");
const coarse=matchMedia("(pointer:coarse),(max-width:750px)");
const effects=["grade","vignette","bloom","focus","grain","exposure","ambient","temporal","shutter"];
const getProfile=()=>selectProfile($("profile").value,{coarse:coarse.matches,cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory});
const motion=()=>media.matches||$("reduced").checked;
let running=null,loading=false,paused=true,frameHandle=0,lastReport=null,exporting=false,preparation=null,pwa;
const gate=()=>!!running&&!loading&&!document.hidden&&(pwa?.canNavigate()??true);
const controls=arenaControls($("controls"),()=>gate()&&!paused&&!exporting,id=>{
 const waiting=running.pendingInput;
 waiting.set(id,{edge:performance.now()});
 if(waiting.size>64)waiting.delete(waiting.keys().next().value);
});
const status=text=>{$("status").textContent=text;};

function configureEffects(){
 const selected=profiles[running?.profile??getProfile()];
 const native=running?running.backend==="WebGPU":$("backend").value!=="webgl";
 const enabled=selected.film&&(!running||running.hasFilm);
 const nativeOnly=["temporal","ambient","shutter"];
 const moving=["temporal","shutter","focus","grain","bloom","exposure"];
 for(const id of effects)$(id).disabled=!enabled||(!native&&nativeOnly.includes(id))||(motion()&&moving.includes(id));
 $("effect-note").textContent=!selected.film?"Choose Cinematic, Ultra or Capture to enable post-processing.":
  !enabled?"The WebGL device cannot render the HDR lens. Using direct filmic output.":
  "Focus and shutter effects apply only in replay. Temporal AA, ambient occlusion and replay blur require native WebGPU.";
}
const options=()=>({blood:$("blood").checked,reduced:motion(),angle:$("angle").value,
 effects:Object.fromEntries(effects.map(id=>[id,$(id).checked&&!$(id).disabled]))});
function updateButtons(){
 $("booking").disabled=loading||!!running;
 $("start").disabled=loading||exporting||!!running;
 $("end").disabled=loading||exporting||!running;
 $("pause").disabled=loading||exporting||!running||!!running.match.result||!!running.error;
 $("pause").textContent=running&&paused?"Resume":"Pause";
 $("export").disabled=loading||exporting||!(running||lastReport);
 $("review").disabled=loading||exporting||!running||!!running.error||!running.match.tick;
 $("review").textContent=desk.current?"Back to bout":"Instant replay";
 $("controls").inert=paused||!pwa.canNavigate();
 $("arena-settings").inert=exporting||!pwa.canNavigate();
 $("mode").textContent=loading?"Preparing":!running?"On deck":desk.current?"Film Studio":running.match.result?"Final":paused?"Paused":"Live";
 pwa.refresh();
}
function save(blob,filename){
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;
 try{a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
const desk=filmDesk({$,gate,canvas:()=>running.renderer.domElement,save,
 setBusy:value=>{exporting=value;updateButtons();},
 submit:(match,review)=>{present(running,match,0,review);},
 failed:error=>renderFailure(running,error)
});
pwa=attachPwa({mount:$("pwa-settings"),production:import.meta.env.PROD,
 isIdle:()=>!running&&!loading&&!exporting,isPlaying:()=>!!running&&(!paused||desk.playing||exporting)&&!loading,
 onUpdateLock:locked=>{
  $("arena-settings").inert=locked;$("controls").inert=locked||paused;$("film").inert=locked;
  controls.reset();if(locked&&running){desk.stop();setPause(true);}
 },
 onLaunch:url=>{if(pwa?.canNavigate())location.assign(url);}
});
document.addEventListener("click",event=>{
 if(event.target.closest?.("a[href]")&&!pwa.canNavigate())event.preventDefault();
},true);

function report(state){
 const m=state.match;
 let presentation;
 try{presentation=state.view.evidence(desk.current??m);}
 catch(error){presentation={error:String(error.message??error),last:state.view.stats};}
 return {schema:2,experimental:true,productionShaderParity:false,requested:state.requested,backend:state.backend,
  fallback:state.fallback??null,card:m.options,tick:m.tick,result:m.result??null,events:state.events,
  receipts:state.receipts,physicalInput:traceSummary(state.presses,state.receipts),inputChanges:state.inputs,droppedInput:controls.dropped-state.droppedAtStart,
  droppedWallMs:state.droppedMs+clock.dropped,frameIntervals:state.frames.length?summarizeFrames(state.frames):null,
  cpuSubmitMs:state.submit.length?summarizeFrames(state.submit):null,loadMs:state.loadMs,
  tickCpuMs:state.steps.length?summarizeFrames(state.steps):null,spatialCues:{...state.cues.counts},
  resolutionScale:state.pacing.scale,resolutionChanges:state.resolutionChanges,viewport:[state.renderer.domElement.width,state.renderer.domElement.height],
  profile:state.profile,presentation,cut:desk.evidence(),muted:$("mute").checked,error:state.error??null};
}
function release(state){
 try{state.view.close();}
 finally{state.renderer.domElement.remove();state.renderer.dispose();}
}
function close(){
 cancelAnimationFrame(frameHandle);controls.reset();paused=true;
 const state=running;
 if(state)lastReport=report(state);
 running=null;desk.close();
 try{if(state)release(state);}
 finally{
  if(state?.audio){muteEffects(state.audio);state.audio.close().catch(()=>{});}
  document.body.classList.remove("live");$("poster").hidden=false;
  $("readout").textContent="Local · 60 Hz match clock";
  configureEffects();updateButtons();
 }
}

async function rendererFor(requested,profile,signal){
 const antialias=profiles[profile].antialias;
 let fallback;
 if(requested!=="webgl"){
  const probe=await qualifyWebGPU({supported:!!navigator.gpu,signal,create:async()=>{
   const {WebGPURenderer}=await import("three/webgpu");
   return new WebGPURenderer({antialias:antialias&&!options().effects.temporal,powerPreference:"high-performance"});
  },initialize:r=>r.init(),native:r=>r.backend?.isWebGPUBackend===true,dispose:r=>r.dispose()});
  if(probe.status==="ready")return {renderer:probe.renderer,backend:"WebGPU"};
  if(requested==="webgpu"||signal.aborted)throw Error(probe.reason);
  fallback=probe.reason;
 }
 return {renderer:new T.WebGLRenderer({antialias,powerPreference:"high-performance"}),backend:"WebGL",fallback};
}
async function stage(requested,profile,match,signal){
 const backend=await rendererFor(requested,profile,signal);
 let view;
 try{
  view=await createArenaView(backend.renderer,match,{
   profile,signal,coarse:coarse.matches,width:$("view").clientWidth,...options(),
   onFailure:error=>{if(running?.renderer===backend.renderer)renderFailure(running,error);}
  });
  return {...backend,view,hasFilm:view.evidence(match).film};
 }catch(error){
  try{view?.close();}finally{backend.renderer.dispose();}
  if(requested!=="auto"||backend.backend!=="WebGPU"||signal.aborted)throw error;
  return {...await stage("webgl",profile,match,signal),fallback:String(error.message??error)};
 }
}
async function renderFailure(state,error){
 if(!state||state!==running||loading||state.error)return;
 state.error=String(error.message??error);
 desk.close();setPause(true);
 const lostGL=state.backend==="WebGL"&&state.error==="Graphics context lost"&&!state.recovered;
 if(!lostGL&&(state.backend!=="WebGPU"||state.requested!=="auto")){
  status(state.backend+" stopped. "+state.error+". End the bout and choose WebGL or a lower profile.");
  return;
 }
 loading=true;status("Graphics device interrupted. Restoring the paused bout in WebGL…");
 const task=preparation=new AbortController();
 updateButtons();
 try{
  const next=await stage("webgl",state.profile,state.match,task.signal);
  if(task.signal.aborted||state!==running){release(next);return;}
  release(state);
  const fallback=state.error;
  Object.assign(state,next,{fallback,error:null,recovered:true});
  state.frames.length=state.submit.length=0;
  state.pacing=new ArenaPacing();
  $("view").replaceChildren(state.renderer.domElement);
  configureEffects();state.settings=options();
  status("WebGL restored at tick "+state.match.tick+". Resume when ready.");
 }catch(reason){if(state===running)status("Recovery failed. "+String(reason.message??reason));}
 finally{loading=false;preparation=null;updateButtons();}
}
function hud(state,m){
 const [a,b]=m.players;
 $("p-hp").value=a.hp;$("r-hp").value=b.hp;
 const condition=f=>{const c=fighterCondition(f);return ["Reserve "+Math.round(c.reserve*100)+"%",f.mode,c.caption,Number.isFinite(f.poise)?"Balance "+Math.round(f.poise):""].filter(Boolean).join(" · ");};
 $("p-energy").textContent=condition(a);$("r-energy").textContent=condition(b);
 const last=m.events.findLast(e=>e.outcome||e.slamPower);
 $("contact").textContent=last?(last.label??last.move??last.type)+" · "+(last.outcome??last.type):"No contact yet.";
 const stats=state.view.stats;
 $("readout").textContent=[state.backend,profiles[state.profile].label,stats.viewport.join(" × "),"Tick "+m.tick].join(" · ");
 if(m===state.match&&m.result)status("Bout complete · "+m.result.method+" · "+(m.result.winner==null?"Draw":m.result.winner===0?"Player wins":"Opponent wins"));
 if($("stats").open&&(!state.lastStats||m.tick-state.lastStats>=30||paused)){
  state.lastStats=m.tick;
  $("diagnostics").textContent=JSON.stringify({backend:state.backend,tick:m.tick,submitted:stats,
   frameIntervalsMs:state.frames.length?summarizeFrames(state.frames):null,
   physicalInput:traceSummary(state.presses.slice(-12),state.receipts),
   lastReceipt:state.receipts.at(-1),lastEvent:m.events.at(-1)},null,2);
 }
}
function updateTick(state){
 const m=state.match,[f]=m.players,p=nearest(m,f);
 const raw=cleanInput(controls.sample(),m.version);
 const command=simpleCombatInput(m,f,p,raw,venues[m.options.venue],rushRoute,canCover,(m,f,p,cmd)=>{
  const id=localMatChoice(m,f,p,cmd);
  return id==="senton"&&f.stamina>=localMatActions[id].cost;
 });
 const physical=pressTrace(raw,command,m.tick);
 if(physical){
  state.presses.push(physical);
  const timing=state.pendingInput.get(physical.pressId);
  if(timing)timing.physical=physical;
 }
 const encoded=JSON.stringify(command);
 if(encoded!==state.lastInput){state.inputs.push([m.tick,command]);state.lastInput=encoded;}
 state.review.capture(m,command);
 const started=performance.now();
 step(m,{0:command});
 state.steps.push(performance.now()-started);if(state.steps.length>360)state.steps.shift();
 const events=m.events.filter(e=>e.n>state.lastEvent);
 for(const event of events){state.lastEvent=Math.max(state.lastEvent,event.n);state.events.push({...event});}
 for(const r of f.inputReceipts??[])if(r.seq>state.lastReceipt){
  state.receipts.push({...r});state.lastReceipt=r.seq;
  const timing=state.pendingInput.get(r.pressId);
  if(!timing?.physical||r.status==="queued")continue;
  if(r.status==="started"){
   timing.start=performance.now();timing.physical.edgeToStartMs=timing.start-timing.edge;
   state.awaitingFrame.push(timing);
  }
  state.pendingInput.delete(r.pressId);
 }
 if(state.audio&&events.length&&!$("mute").checked)soundEvents(state.audio,events,state.audio.currentTime,m.options.venue);
 if(state.events.length>4000)state.events.splice(0,state.events.length-4000);
 if(state.receipts.length>4000)state.receipts.splice(0,state.receipts.length-4000);
 if(state.presses.length>2000)state.presses.splice(0,state.presses.length-2000);
 if(state.inputs.length>20000)state.inputs.splice(0,state.inputs.length-20000);
}
function present(state,match,dt,extra={}){
 const start=performance.now();
 state.view.draw(match,dt,{...state.settings,...extra});
 if(!paused){
  const submitted=performance.now();
  state.submit.push(submitted-start);
  for(const timing of state.awaitingFrame)timing.physical.startToSubmitMs=submitted-timing.start;
  state.awaitingFrame.length=0;
  if(state.submit.length>360)state.submit.shift();
  if(state.audio?.state==="running"&&!$("mute").checked)
   state.view.cues(state.cues,match,cue=>arenaCue(state.audio,cue,match.options.venue));
 }
 if(paused||match.result||state.lastHud==null||match.tick-state.lastHud>=6||state.hudSerial!==match.serial){
  hud(state,match);state.lastHud=match.tick;state.hudSerial=match.serial;
 }
}
function frame(now){
 const state=running;
 if(!state||paused||document.hidden||loading)return;
 try{
  const interval=state.lastFrame===null?0:Math.max(0,now-state.lastFrame);
  if(interval>0){state.frames.push(interval);if(state.frames.length>360)state.frames.shift();}
  state.lastFrame=now;
  clock.frame(now,()=>{if(!state.match.result)updateTick(state);});
  const change=state.pacing.observe(interval,state.match,$("adaptive").checked);
  if(change){
   state.view.resize($("view").clientWidth,change.scale);
   state.resolutionChanges.push(change);if(state.resolutionChanges.length>128)state.resolutionChanges.shift();
  }
  present(state,state.match,interval/1000);
  if(state.match.tick&&$("review").disabled)$("review").disabled=false;
  if(state.match.result){setPause(true,true);return;}
  frameHandle=requestAnimationFrame(frame);
 }catch(error){renderFailure(state,error);}
}
function setPause(value,finish=false){
 if(!running||!value&&(!gate()||running.match.result||running.error))return;
 const state=running;
 paused=value;controls.reset();cancelAnimationFrame(frameHandle);
 state.pendingInput.clear();state.awaitingFrame.length=0;state.lastHud=null;
 state.droppedMs+=clock.dropped;clock.reset();state.lastFrame=null;state.pacing.reset();
 if(value){state.cues.reset();if(state.audio&&!finish)muteEffects(state.audio);}
 else{
  if(desk.current){desk.close();state.settings=options();}
  $("view").focus({preventScroll:true});
  frameHandle=requestAnimationFrame(frame);
 }
 updateButtons();
}

$("start").onclick=async()=>{
 if(loading||exporting||running||!pwa.canNavigate())return;
 loading=true;const task=preparation=new AbortController(),started=performance.now();
 updateButtons();status("Loading the venue and original wrestler rigs…");
 let audio;
 try{
  const requested=$("backend").value,profile=getProfile();
  const match=createMatch({ids:[$("player").value,$("rival").value],venue:$("venue").value,
   rules:currentRules,closeStart:true,difficulty:$("difficulty").value,seed:418001});
  try{audio=new AudioContext();await audio.resume();}catch{audio?.close().catch(()=>{});audio=null;}
  if(task.signal.aborted)return;
  const backend=await stage(requested,profile,match,task.signal);
  if(task.signal.aborted||document.hidden){release(backend);return;}
  running={...backend,requested,profile,match,audio,pacing:new ArenaPacing(),review:new ArenaReview(),
   events:[],receipts:[],presses:[],inputs:[],frames:[],submit:[],resolutionChanges:[],steps:[],loadMs:performance.now()-started,
   pendingInput:new Map(),awaitingFrame:[],cues:new ArenaCues(),
   lastInput:null,lastReceipt:0,lastEvent:0,lastFrame:null,droppedAtStart:controls.dropped,droppedMs:0};
  audio=null;clock.reset();lastReport=null;
  configureEffects();running.settings=options();
  $("view").replaceChildren(running.renderer.domElement);
  $("poster").hidden=true;document.body.classList.add("live");
  $("p-name").textContent=$("player").selectedOptions[0].textContent;
  $("r-name").textContent=$("rival").selectedOptions[0].textContent;
  status(venues[match.options.venue].name+" · "+running.backend+(running.fallback?" fallback · "+running.fallback:""));
  hud(running,match);
  loading=false;setPause(false);
  if(coarse.matches)$("view").scrollIntoView({block:"start"});
 }catch(error){close();status("Could not start. "+String(error.message??error));}
 finally{
  if(task.signal.aborted)status("Preparation interrupted. Start again when the page is visible.");
  audio?.close().catch(()=>{});loading=false;preparation=null;updateButtons();
 }
};
$("pause").onclick=()=>{if(!loading&&!exporting)setPause(!paused);};
$("end").onclick=()=>{
 // End remains available even while a controller change locks the page.
 if(loading||exporting)return;
 close();status("Bout ended. Diagnostics remain available to download.");
};
$("review").onclick=()=>{
 if(!gate()||exporting||running.error)return;
 try{
  setPause(true);
  if(desk.current){desk.close();present(running,running.match,0,{reset:true});}
  else desk.open(running.review,running.match);
 }catch(error){desk.close();status("Cannot open replay. "+String(error.message??error));}
 updateButtons();
};
$("export").onclick=()=>{
 if(loading||exporting||!pwa.canNavigate())return;
 const data=running?report(running):lastReport;if(!data)return;
 exporting=true;pwa.refresh();
 try{save(new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"}),"frwf2-gpu-arena-diagnostics.json");}
 finally{exporting=false;pwa.refresh();}
};
function redraw(){
 configureEffects();
 if(!running||loading||running.error)return;
 running.settings=options();
 if(!paused)return;
 if(desk.current)desk.render();
 else try{present(running,running.match,0);}catch(error){renderFailure(running,error);}
}
for(const id of ["backend","profile","angle","blood","reduced",...effects])$(id).onchange=redraw;
$("mute").onchange=()=>{
 running?.cues.reset();
 if($("mute").checked&&running?.audio)muteEffects(running.audio);
};
media.addEventListener?.("change",redraw);
window.addEventListener("resize",()=>{
 if(!running||loading||running.error||exporting)return;
 try{running.view.resize($("view").clientWidth);redraw();}
 catch(error){renderFailure(running,error);}
});
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){preparation?.abort();desk.stop();setPause(true);}
});
window.addEventListener("pagehide",()=>{preparation?.abort();close();});
configureEffects();updateButtons();
