// src/exhibition.js
import art from "./data/visuals.json" with {type:"json"};
import {attachScore} from "./scoreboard.js";
import {formats,shortlist,selectShow,showCard,showHistory,recordPattern} from "./show.js";
import { exchangeLabel } from "./exchange.js";
import { angles, cycle } from "./director.js";
import { poseCard } from "./ensemble.js";
import { ArenaRuntime } from "./arena-runtime.js";
import { fighters, venues } from "./league.js";
import { Tabletop, supportsAR } from "./tabletop.js";
import { HZ, currentRules } from "./simulation.js";
import { Recorder } from "./recorder.js";
import { HighlightDesk, makeHighlightClip, highlightFrame, highlightTickCost, exhibitionLink, readSharedHighlight, resolveSharedHighlight } from "./highlight-desk.js";
import { soundEvents, toneAt, muteEffects, captureSoundDestination } from "./sound.js";
import { crowdHeat } from "./crowd.js";
import {filmEditList} from "./film-edit-list.js";
import {recordCanvas,videoFilename,chooseVideoType} from "./clip-video.js";
import { sampleFrame } from "./broadcast.js";
import { readReplayFX, writeReplayFX, replayPresentation, replayFXLabel, replayChapters, replayChapterAt } from "./replay-controls.js";
import {createPwaController} from "./pwa.js";

// Once admitted, even a paused show owns rendering, replay/export and possible XR work.
let showStarted=false;
const pwa=createPwaController({production:import.meta.env.PROD,isIdle:()=>!showStarted,
  onLaunch:url=>location.assign(url),
  onUpdateLock:locked=>{
    document.querySelector("main").inert=locked;document.querySelector("footer").inert=locked;
  },
  onState:state=>{
    const pending=state.pendingLaunch,blocked=!pending||state.updateLocked||state.busy;
    const open=document.getElementById("pwa-show-open");
    document.getElementById("pwa-show-launch").hidden=!pending;
    if(blocked)open.removeAttribute("href");else open.href=pending;
    open.setAttribute("aria-disabled",String(blocked));open.tabIndex=blocked?-1:0;
    document.getElementById("pwa-show-status").textContent=state.admission==="checking"?"Checking offline work…":state.error||
      (pending&&!blocked?"A new FRWF2 link is waiting. End this show to open it, or dismiss it.":state.message);
    document.getElementById("pwa-show-recover").hidden=!state.recoveryAvailable;
    document.getElementById("pwa-show-recover").disabled=state.recovering;
    document.getElementById("pwa-show-reload").hidden=state.update!=="reload";
    document.getElementById("pwa-show-reload").disabled=!state.reloadReady;
  },
});
document.getElementById("pwa-show-recover").addEventListener("click",()=>{void pwa.recoverPending();});
document.getElementById("pwa-show-reload").addEventListener("click",()=>pwa.reload());
const openReceivedShowLink=event=>{
  // Consent to leave the show is explicit; a cached link cannot bypass fresh ownership.
  pwa.refresh();
  const state=pwa.snapshot();
  if(!pwa.canNavigate()||state.updateLocked||state.busy||!state.pendingLaunch){event.preventDefault();return;}
  document.getElementById("pwa-show-open").href=state.pendingLaunch;
};
document.getElementById("pwa-show-open").addEventListener("click",openReceivedShowLink);
document.getElementById("pwa-show-open").addEventListener("auxclick",openReceivedShowLink);
document.getElementById("pwa-show-dismiss").addEventListener("click",()=>pwa.dismissPendingLaunch());

const $ = id => document.getElementById(id);
// Loading and capture own show transport; the app controller owns its separate aside.
const showControls=()=>document.querySelectorAll("main button, main input, main select, footer button, footer input, footer select");
const chapterBar = $("replay-chapters");
const chapterButtons = [...chapterBar.querySelectorAll("[data-replay-chapter]")];
const lines=[0,1].map(i=>attachScore($("hp"+i).parentElement));
const url = new URL(location.href);
const arenaRuntime = new ArenaRuntime($("view"), true);
let arena;
const table = new Tabletop(null);
const getId = (key, fallback) => {
  const id = url.searchParams.get(key);
  return Object.hasOwn(fighters, id) ? id : fallback;
};
const selected = url.searchParams.get("venue");
const requestedRules = Number(url.searchParams.get("rules"));
const options = {
  format:formats.includes(url.searchParams.get("format"))?url.searchParams.get("format"):"standard",
  rules: Number.isInteger(requestedRules) && requestedRules >= 7 && requestedRules <= currentRules ? requestedRules : undefined,
  ids: [getId("a","beer_bandit_bill"), getId("b","atlas")],
  venue: Object.hasOwn(venues, selected) ? selected : "dome",
  difficulty: "hard", seed: Number(url.searchParams.get("seed") ?? crypto.getRandomValues(new Uint32Array(1))[0]) >>> 0,
  strategy:["pressure","variety","counter"].includes(url.searchParams.get("strategy"))?url.searchParams.get("strategy"):undefined,
};
const cheers = new Audio("/audio/frwf-crowd.ef8d497c5c43.mp3");
let tape, m, prior, clock, debt, audio, sound = false, paused = false;
let highlightDesk, shownHighlightRevision, highlightClip, highlightAngle;
let videoCapture=null,videoPreparing=false,videoRequest=0;
const videoSupported=()=>typeof MediaRecorder==="function"&&typeof $("view").captureStream==="function"&&!!chooseVideoType(type=>MediaRecorder.isTypeSupported(type));
const highlightOptions = new WeakMap();
let loading = true, requesting = false, available = false, speed = 1;
let replayFX=readReplayFX({getItem:key=>localStorage.getItem(key)});
const WIDE_REPLAY=Object.freeze({});

const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
let continuous=url.searchParams.get("live")==="1" || (url.searchParams.get("live")!=="0" && !url.searchParams.has("seed"));
let shared=continuous && (url.searchParams.get("broadcast")==="1" || !["seed","a","b","venue"].some(key=>url.searchParams.has(key)));
let worker, workerTimer, scoutingId=0, candidates=[], fallback, changeAt=0, changeTimer, lastMove, opening=[], pattern=[], failedAt=0;
let advancing=false, broadcast, serverOffset=0, sharedRequest, nextSync=0, bookId=0;
let historyLog=[];
const storeKey="ringfall2.ringside.20";
try {
  historyLog=showHistory(JSON.parse(localStorage.getItem(storeKey)));
} catch {}
if(!url.searchParams.has("seed") && !url.searchParams.has("a") && !url.searchParams.has("b") && !selected)
  Object.assign(options,shortlist(historyLog,randomSeed(),1)[0]);
const serverNow=()=>Date.now()+serverOffset;
function clearChange(){
  clearTimeout(changeTimer);
  changeTimer=null;
  changeAt=0;
}
// The broadcast clock must survive a slow GPU or a throttled animation loop.
// Only deliberate viewer controls pause the changeover; rendering dt is capped
// for interpolation and must never be used to measure five real seconds.
function queueChange(retry){
  if(!continuous || paused || loading || requesting || table.session ||
      (!m?.result && !(shared && broadcast)))return;
  if(!changeAt || retry!=null)changeAt=performance.now()+
    (retry??(shared?Math.max(0,broadcast.end-serverNow()):5000));
  clearTimeout(changeTimer);
  const id=bookId;
  changeTimer=setTimeout(()=>{
    changeTimer=null;
    if(id!==bookId || !continuous || paused || loading || requesting || table.session)return;
    if(advancing){queueChange(100);return;}
    // The shared authority already finished this bout. Catch up its real seed
    // before recording history when the display could not keep up with time.
    if(shared)while(!m.result && m.tick<m.limit)advance();
    nextCard(false);
  },Math.max(0,changeAt-performance.now()));
}
function sourceLabel(detail="") {
  $("join-air").hidden=shared;
  $("source").textContent=(shared?"Federation broadcast":continuous?"Local continuous show":"Seed replay")+(detail?" · "+detail:"");
}
function switchLabel(){
  $("live").textContent=continuous?"Live · On":"Live · Off";
  $("live").setAttribute("aria-pressed",String(continuous));
  sourceLabel();
}
function stopScouting(){
  clearTimeout(workerTimer);
  worker?.terminate();
  worker=null;
  scoutingId++;
}
function scout(){
  stopScouting();
  candidates=[];
  const cards=shortlist([...historyLog,options],randomSeed(),6,options.strategy);
  fallback=cards[0];
  if(!continuous || shared)return;
  const id=scoutingId;
  try {
    const task=worker=new Worker(new URL("./show-worker.js",import.meta.url),{type:"module"});
    workerTimer=setTimeout(()=>{
      if(worker===task){stopScouting();sourceLabel(candidates.length?"Next card ready":"Fresh-match fallback");}
    },6000);
    task.onmessage=({data})=>{
      if(worker!==task || data?.id!==id)return;
      if(data.type==="bout" && showCard(data.bout))candidates.push(data.bout);
      if(data.type==="complete"){
        stopScouting();
        sourceLabel(candidates.length?"Next card ready":"Fresh-match fallback");
      }
    };
    task.onerror=()=>{
      if(worker===task){stopScouting();sourceLabel("Fresh-match fallback");}
    };
    task.postMessage({type:"scout",id,cards});
  } catch { stopScouting();sourceLabel("Fresh-match fallback"); }
}
function remember(){
  if(!m || !m.tick || m.options.seed!==options.seed ||
      historyLog.at(-1)?.seed===options.seed && historyLog.at(-1)?.ids.join("/")===options.ids.join("/"))return;
  historyLog=showHistory([...historyLog,{...options,opening,lastMove,pattern:pattern.join("-"),finish:m.result?.method,winner:m.result?.winner}]);
  try {localStorage.setItem(storeKey,JSON.stringify(historyLog));} catch {}
}
function localView(){
  if(!shared)return;
  shared=false;
  warmCard(null);
  clearChange();
  broadcast=null;
  url.searchParams.delete("broadcast");
  history.replaceState(null,"",url);
  sourceLabel();
  scout();
}
// Only warm the public fighters. Keep the current bout and low-data
// viewers ahead of speculative downloads, including on a slow connection.
const warmModels=new Map();
function warmCard(card){
  const link=navigator.connection;
  const skip=document.hidden || link?.saveData || /2g|3g/.test(link?.effectiveType) ||
    navigator.deviceMemory<4;
  const models=new Set((skip?[]:card?.ids??[]).slice(0,2)
    .map(id=>art.fighters[id]?.model).filter(Boolean));
  for(const [path,node] of warmModels)if(!models.has(path)){
    node.remove();warmModels.delete(path);
  }
  for(const path of models)if(!warmModels.has(path)){
    const node=Object.assign(document.createElement("link"),{
      rel:"prefetch",as:"fetch",crossOrigin:"anonymous",href:path,fetchPriority:"low"
    });
    warmModels.set(path,node);document.head.append(node);
  }
}
async function broadcastCard(){
  sharedRequest?.abort();
  const request=sharedRequest=new AbortController();
  const timeout=setTimeout(()=>request.abort(),3500);
  try {
    const response=await fetch("/api/show",{cache:"no-store",signal:request.signal});
    if(!response.ok)throw Error("Broadcast unavailable");
    const data=await response.json();
    if(!Number.isFinite(data.now) || Math.abs(data.now-Date.now())>86400000)return null;
    const valid=value=>{
      const card=showCard(value);
      return card && card.rules<=currentRules && Number.isFinite(value.start) && Number.isFinite(value.end) &&
        value.end>value.start && value.end-value.start<=370000 ? {...card,start:value.start,end:value.end}:null;
    };
    const current=valid(data.current), next=valid(data.next);
    if(!request.signal.aborted && shared)warmCard(next);
    serverOffset=data.now-Date.now();
    const target=next && next.start<=serverNow()?next:current;
    return target && target.start<=serverNow()+1000 && target.end>serverNow()?target:null;
  } catch { return null; }
  finally { clearTimeout(timeout);if(sharedRequest===request)sharedRequest=null; }
}
function setCard(card){
  Object.assign(options,card,{rules:card.rules,strategy:card.strategy});
}
async function nextCard(manual=true){
  if(advancing || loading && !failedAt || table.session || requesting)return;
  advancing=true;
  clearChange();
  try {
    remember();
    if(manual)localView();
    if(shared){
      const card=await broadcastCard();
      if(card){
        if(broadcast && card.seed===options.seed && card.ids.join("/")===options.ids.join("/")){
          queueChange(1000);
          return;
        }
        broadcast=card;
        setCard(card);
        await book();
        return;
      }
      localView();
    }
    const next=selectShow(candidates,historyLog,randomSeed())??fallback??shortlist(historyLog,randomSeed(),1,options.strategy)[0];
    setCard(next);
    await book();
  } finally { advancing=false; }
}
$("join-air").onclick=()=>{
  if(loading || requesting || advancing || table.session)return;
  continuous=shared=true;
  url.searchParams.set("live","1");url.searchParams.set("broadcast","1");
  history.replaceState(null,"",url);
  stopScouting();
  switchLabel();
  nextCard(false);
};
$("live").onclick=()=>{
  continuous=!continuous;
  localView();
  url.searchParams.set("live",continuous?"1":"0");
  history.replaceState(null,"",url);
  switchLabel();
  scout();
  clearChange();
  queueChange();
};
switchLabel();
function pause(value) {
  paused = value;
  if (paused) {
    clearChange();
    prior = null;
    debt = 0;
    cheers.pause();
  }
  $("pause").textContent = paused ? "Resume" : "Pause";
  if(!paused)queueChange();
}
function restart() {
  clearChange();
  opening=[];pattern=[];lastMove=undefined;
  clearHighlight();
  tape = new Recorder(options);
  m = tape.match;
  clock = prior = null;
  debt = 0;
  arena.snap = true;
  arena.poseTick = null;
  pause(false);
  $("pause").disabled = false;
  highlightDesk = new HighlightDesk();
  shownHighlightRevision = -1;
  $("moments").length = 1;
  $("moments").value = "";
  $("call").textContent = "";
  cheers.pause();
}
function placement() {
  $("tabletop").hidden = !available || !venues[options.venue].ring;
  $("note").textContent = !$("tabletop").hidden
    ? "Aim at a level surface and tap the orange ring to start a 0.8 m match."
    : venues[options.venue].name + " · "+options.format.toUpperCase()+" · CPU vs CPU · Hard";
}
async function book(openTick = 0, cue = null) {
  videoRequest++;videoCapture?.handle.cancel("Match changed");
  const id=++bookId;
  clearChange();
  loading = true;failedAt=0;
  scout();
  for (const button of showControls()) button.disabled = true;
  cheers.pause();
  $("call").textContent = "Loading the ring…";
  try {
    const next = await arenaRuntime.get(options.rules ?? currentRules);
    if(id!==bookId)return;
    if (arena !== next) {
      next.angle = arena?.angle;
      arena = next;
      table.arena = arena;
      try {
        arena.blood=localStorage.getItem("ringfall2.blood") !== "false";
        if (JSON.parse(localStorage.getItem("ringfall2.settings"))?.reduced)
          arena.configure("auto",true);
      } catch { arena.blood=false; }
      arena.renderer.setAnimationLoop(draw);
    }
    await arena.setCard(options.ids,options.venue);
    if(id!==bookId)return;
    arena.inspect = undefined;
    $("camera").textContent = "Close-up";
    restart();
    $("left").textContent = fighters[options.ids[0]].name;
    $("right").textContent = fighters[options.ids[1]].name;
    $("seed").textContent = "SEED " + options.seed;
    url.searchParams.set("live",continuous?"1":"0");
    if(shared)url.searchParams.set("broadcast","1");
    else url.searchParams.delete("broadcast");
    url.searchParams.set("a", options.ids[0]);
    url.searchParams.set("b", options.ids[1]);
    url.searchParams.set("format",options.format);
    url.searchParams.set("venue", options.venue);
    url.searchParams.set("seed", options.seed);
    url.searchParams.set("rules", m.version);
    if(options.strategy)url.searchParams.set("strategy",options.strategy);
    else url.searchParams.delete("strategy");
    url.searchParams.delete("highlight");
    if(openTick>0 && !cue) url.searchParams.set("tick",openTick);
    else url.searchParams.delete("tick");
    history.replaceState(null, "", url);
    for (const button of showControls()) button.disabled = false;
    loading = false;
    if(shared && broadcast)openTick=Math.max(0,Math.floor((serverNow()-broadcast.start)*HZ/1000));
    if(openTick>0) {
      // Run from the bell to reproduce the same CPU decisions, then warm
      // the final pose history as for a manual seek. Never trust URL state.
      while (m.tick < Math.min(openTick,m.limit) && !m.result) advance();
      highlightClip=resolveSharedHighlight(cue,highlightDesk.rows,tape.length);
      warmPose(highlightClip?.start ?? m.tick);
      if (highlightClip){
        url.searchParams.set("highlight",[highlightClip.start,highlightClip.tick,highlightClip.end].join("-"));
        history.replaceState(null,"",url);
      }
      pause(false);
    }
    queueChange();
    nextSync=performance.now()+15000;
    placement();
    sourceLabel();
  } catch {
    if(id!==bookId)return;
    localView();
    $("call").textContent = "Couldn’t load this card. Try a new matchup.";
    failedAt=performance.now()+4500;
    changeTimer=setTimeout(()=>{
      if(id===bookId && continuous && failedAt)nextCard(false);
    },4500);
    $("live").disabled=$("next").disabled = false;
  }
}
function time(t) {
  const sec = Math.floor(t / HZ);
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2,"0");
}
function currentChapters() {
  return loading || table.session ? null : replayChapters(highlightClip,tape?.length);
}
function updateReplayChapters() {
  const chapters=currentChapters(), current=replayChapterAt(chapters,m?.tick);
  chapterBar.hidden=!chapters;
  for(const button of chapterButtons) {
    const key=button.dataset.replayChapter;
    button.disabled=chapters?.[key]==null;
    if(key===current) {
      if(button.getAttribute("aria-current")!=="step")button.setAttribute("aria-current","step");
    } else if(button.hasAttribute("aria-current"))button.removeAttribute("aria-current");
  }
  return chapters;
}
function update() {
  $("time").textContent = time(m.tick);
  $("frame").textContent = m.tick + " · 60 Hz";
  $("seek").max = tape.length;
  $("seek").value = m.tick;
  const chapters=updateReplayChapters();
  $("prev").disabled = m.tick <= (chapters ? highlightClip.start : 0);
  $("step").disabled = !!m.result || !!chapters && m.tick>=highlightClip.end;
  $("pause").disabled = false;
  const picker=$("moments");
  // Don't move a keyboard or touch user's active selection mid-bout.
  if (shownHighlightRevision !== highlightDesk.revision && document.activeElement !== picker) {
    picker.length = 1;
    for (const mark of highlightDesk.rows) {
      const option = new Option(time(mark.tick) + " · " + mark.kind + ": " + mark.label, mark.tick);
      highlightOptions.set(option,mark);
      picker.add(option);
    }
    shownHighlightRevision = highlightDesk.revision;
  }
  picker.disabled = picker.length===1;
  $("export-reel").disabled=loading||!!table.session||!highlightDesk.rows.length;
  $("export-video").disabled=!videoCapture&&(loading||!!table.session||!highlightClip||!videoSupported());
  for (const f of m.players) {
    $("hp"+f.slot).value=f.hp;
    lines[f.slot](f);
  }
  const last = m.events.at(-1);
  const subject = m.players[arena.inspect];
  const phase=highlightFrame(highlightClip,m.tick,false)?.phase;
  const call=$("call");
  if (phase) {
    call.dataset.highlightPhase=phase;
    const message = phase==="end" ? "Highlight complete · Resume for the match" :
      "Replay · "+highlightClip.kind+": "+highlightClip.label;
    if(call.textContent!==message)call.textContent=message;
  } else if (subject && !table.session) {
    $("call").textContent = fighters[subject.id].name + (paused ? " · Paused" : "");
  } else if (m.result) {
    $("call").textContent = m.result.winner == null ? "Draw" :
      fighters[options.ids[m.result.winner]].name + " · " + m.result.method;
  } else $("call").textContent = paused ? "Paused" : last && m.tick - last.t < 52 ? exchangeLabel(last) : "";
  if(videoCapture){
    for(const node of videoCapture.controls.keys())node.disabled=true;
    $("export-video").disabled=false;
  }
}
function clearHighlight(){
  if(!highlightClip)return;
  highlightClip=null;
  highlightAngle=null;
  if(arena)arena.snap=true;
  delete $("call").dataset.highlightPhase;
  chapterBar.hidden=true;
}
function draw(now, frame) {
  if (loading) {
    if(failedAt && continuous && now>=failedAt && !table.session)nextCard(false);
    return;
  }
  if (frame && !table.placement) return table.scan(frame);
  if (!frame && (requesting || table.session)) return;
  const dt = clock == null ? 0 : Math.max(0, Math.min(.15, (now - clock) / 1000));
  clock = now;
  const {cinematic,retime,wide}=replayPresentation({clip:highlightClip,enabled:replayFX,
    reduced:arena.minimizeMotion?.matches,angle:arena.angle,inspect:arena.inspect,ar:!!frame,speed});
  // Live keeps its one-tick clock. Recorded clips bill each individual
  // tick's elapsed time so contact pacing is independent of frame batching.
  let cost=highlightTickCost(highlightClip,m.tick,retime);
  if (!paused && !m.result) debt += dt * HZ * speed;
  while (!paused && !m.result && debt >= cost && (!highlightClip || m.tick<highlightClip.end)) {
    prior = { ...m, pin: m.pin && { ...m.pin }, players: m.players.map(f => ({ ...f })) };
    const events = advance();
    if (sound && events.length && soundEvents(audio,events,audio.currentTime,m.options.venue)) {
      cheers.volume = .19 + crowdHeat(m.events,m.tick)*.004;
      cheers.currentTime = 0;
      cheers.play().catch(()=>{});
    }
    if(videoCapture?.audio && events.length)soundEvents(videoCapture.audio,events,videoCapture.audio.currentTime,m.options.venue);
    if (sound && m.result) toneAt(audio,780,.6);
    if(videoCapture?.audio && m.result)toneAt(videoCapture.audio,780,.6);
    debt-=cost;
    cost=highlightTickCost(highlightClip,m.tick,retime);
  }
  if (highlightClip && !paused && (m.tick>=highlightClip.end || m.result)) pause(true);
  const fraction=highlightClip ? Math.min(1,debt/cost) : debt;
  const view = paused || m.result || !prior ? m : sampleFrame(prior, m, prior.tick + fraction);
  const plannedShot = highlightFrame(highlightClip,view.tick,cinematic)?.shot;
  const rate = highlightFrame(highlightClip,view.tick,retime)?.rate ?? 1;
  const shot = plannedShot && [plannedShot.slot,plannedShot.target].every(
    slot=>view.players[slot] && !view.players[slot].eliminated) ? plannedShot : null;
  const angle = shot?.reviewAngle ?? null;
  if (angle!==highlightAngle && highlightClip)arena.snap=true;
  highlightAngle=angle;
  arena.draw(view, paused ? 0 : dt*speed*rate, shot ?? (wide ? WIDE_REPLAY : null), frame ? table : null);
  if(videoCapture&&(m.tick>=videoCapture.clip.end||m.result)&&!videoCapture.finished){
    videoCapture.finished=true;videoCapture.handle.finish();
  }
  update();
  if(continuous && !paused && m.result && !table.session && !requesting){
    if(!changeAt)queueChange();
    $("call").textContent+=" · Next bout in "+Math.max(1,Math.ceil((changeAt-now)/1000));
  }
  if(shared && !paused && now>=nextSync && !m.result && !table.session){
    nextSync=now+15000;
    const target=Math.floor((serverNow()-broadcast.start)*HZ/1000);
    if(target-m.tick>HZ*2){
      while(m.tick<Math.min(target,m.limit) && !m.result)advance();
      warmPose(m.tick);
    }
  }
}
function advance(){
  const fresh=m.tick===tape.length;
  const events=tape.advance()??[];
  if(fresh)highlightDesk.observe(m.tick,events,m.result);
  if(fresh)for(const event of events){
    recordPattern(pattern,event);
    if(event.outcome!=="hit" || !event.move)continue;
    lastMove=event.move;
    if(opening.length<4)opening.push(event.move);
  }
  return events;
}
function warmPose(tick){
  // Warm the same short transition and joint history used at full speed.
  const start = Math.max(0,tick - 22);
  m = tape.seek(start);
  prior = clock = null;
  debt = 0;
  arena.snap = true;
  arena.poseTick = null;
  for (const [i, actor] of arena.actors.entries()) {
    actor.transition.mode = null;
    actor.transition.tick = -99;
    actor.tipTick = actor.kickTick = undefined;
    actor.lastGround = null;
    actor.root.rotation.y = m.players[i].angle;
  }
  while (m.tick < tick && !m.result) {
    poseCard(arena.actors,m,arena.blood);
    tape.advance();
  }
  update();
}
function seek(tick) {
  if (loading || table.session) return;
  clearHighlight();
  localView();
  pause(true);
  if (tick > tape.length && !m.result) advance();
  warmPose(tick);
}
$("seek").oninput = e => seek(e.target.valueAsNumber);
function seekChapterTick(tick) {
  if(!currentChapters() || !Number.isSafeInteger(tick) ||
     tick<highlightClip.start || tick>highlightClip.end) return;
  pause(true);
  warmPose(tick);
}
function stepBy(direction) {
  if(loading || table.session) return;
  if(currentChapters())seekChapterTick(m.tick+direction);
  else seek(m.tick+direction);
}
$("prev").onclick = () => stepBy(-1);
$("step").onclick = () => stepBy(1);
for(const button of chapterButtons)button.onclick=()=>{
  const tick=currentChapters()?.[button.dataset.replayChapter];
  seekChapterTick(tick);
};
$("moments").onchange = e => {
  if (loading || table.session) return;
  const clip=makeHighlightClip(highlightOptions.get(e.target.selectedOptions[0]),tape.length);
  if(!clip)return;
  seek(clip.start);
  highlightClip=clip;
  e.target.value = "";
  pause(false);
  update();
};
$("next").onclick=()=>nextCard(true);
$("view-angle").onclick = () => {
  arena.inspect = undefined;
  arena.angle = cycle(angles,arena.angle ?? "Auto");
  arena.snap = true;
  $("camera").textContent = "Close-up";
  $("view-angle").textContent = "Cam · "+arena.angle;
  update();
};
$("camera").onclick = () => {
  arena.inspect = arena.inspect == null ? 0 : arena.inspect === 0 ? 1 : undefined;
  $("camera").textContent = ["Other corner","Ringside"][arena.inspect] ?? "Close-up";
  update();
};
function syncReplayFX() {
  const button=$("replay-fx");
  button.textContent=replayFXLabel(replayFX);
  button.setAttribute("aria-pressed",String(replayFX));
}
syncReplayFX();
$("replay-fx").onclick = () => {
  replayFX=!replayFX;
  writeReplayFX({setItem:(key,value)=>localStorage.setItem(key,value)},replayFX);
  // No rewind, pause, clock reset or live-feed switch for a display setting.
  syncReplayFX();
};
$("speed").onclick = () => {
  localView();
  speed = speed === 1 ? .5 : speed === .5 ? .25 : 1;
  $("speed").textContent = speed+"×";
};
$("pause").onclick = () => {
  localView();
  if (paused && highlightClip && (m.tick>=highlightClip.end || m.result))clearHighlight();
  pause(!paused);
  update();
};
$("audio").onclick = async () => {
  if (!sound) {
    try {
      audio ??= new AudioContext();
      await audio.resume();
      toneAt(audio,780,.24);
    } catch { $("audio").textContent = "Audio unavailable"; return; }
  } else {muteEffects(audio);cheers.pause();}
  sound = !sound;
  $("audio").textContent = sound ? "Sound on" : "Sound off";
  $("audio").setAttribute("aria-pressed", String(sound));
};
$("replay").onclick = ()=>{
  localView();
  url.searchParams.delete("highlight");
  url.searchParams.delete("tick");
  history.replaceState(null,"",url);
  restart();
  // Reset the scrubber in the click handler, even while a frame is pending.
  update();
};
let restoreLink;
$("share").onclick=async()=>{
  const button=$("share");
  const at=exhibitionLink(url,m.tick,highlightClip);
  try {
    await navigator.clipboard.writeText(at.href);
    button.textContent="Copied";
  } catch {
    history.replaceState(null,"",at);
    button.textContent="In URL";
  }
  clearTimeout(restoreLink);
  restoreLink=setTimeout(()=>{button.textContent="Link";},2000);
};
$("export-reel").onclick=()=>{
  if(loading||!tape||!highlightDesk||table.session)return;
  const exportThrough=Math.min(tape.length,21600);
  const report=filmEditList({marks:highlightDesk.rows,recordedThrough:exportThrough,href:url.href,
    card:m.options,cinematic:replayFX&&!arena.minimizeMotion?.matches});
  if(exportThrough<tape.length)report.truncatedAtPublicReplayLimit=true;
  const blob=new Blob([JSON.stringify(report,null,2)+"\n"],{type:"application/json"});
  const objectURL=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=objectURL;a.download="frwf2-reel-"+m.options.seed+".json";a.click();
  setTimeout(()=>URL.revokeObjectURL(objectURL),1000);
};
$("export-video").onclick=async()=>{
  if(videoCapture){videoCapture.handle.cancel();return;}
  if(videoPreparing||!highlightClip||loading||table.session||requesting||advancing||!videoSupported())return;
  videoPreparing=true;const request=++videoRequest;
  const includeAudio=$("video-audio").checked;
  const clip=highlightClip,seed=m.options.seed;
  // A video export explicitly switches to local replay and restarts this clip.
  localView();pause(true);warmPose(clip.start);
  const controls=new Map([...showControls()].filter(n=>n!==$("export-video")).map(n=>[n,n.disabled]));
  const state={clip,controls,handle:null,timer:null,finished:false,audio:null,destination:null};
  const cleanup=()=>{
    if(state.audio){muteEffects(state.audio);state.audio.close().catch(()=>{});}
    for(const track of state.destination?.stream.getTracks()??[])track.stop();
  };
  const done=(error,blob)=>{
    if(videoCapture!==state)return;
    clearTimeout(state.timer);videoCapture=null;cleanup();pause(true);
    for(const [node,disabled] of controls)node.disabled=disabled;
    $("export-video").textContent="Video clip";
    if(error){$("video-status").textContent=error.message;update();return;}
    if(blob){
      const url=URL.createObjectURL(blob),link=document.createElement("a");
      link.href=url;link.download=videoFilename(seed,clip.tick,blob.type);
      link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      $("video-status").textContent=includeAudio?"Video exported with game effects.":"Silent video exported.";
    }
    update();
  };
  try{
    if(includeAudio){
      state.audio=new AudioContext();
      state.destination=state.audio.createMediaStreamDestination();
      captureSoundDestination(state.audio,state.destination);
      await state.audio.resume();
      if(state.audio.state!=="running")throw Error("Game audio encoder unavailable");
    }
    if(request!==videoRequest||document.hidden||highlightClip!==clip||loading||table.session)throw Error("Recording canceled before start");
    state.handle=recordCanvas($("view"),{onDone:done,audioTracks:state.destination?.stream.getAudioTracks()??[]});
    videoCapture=state;
    state.timer=setTimeout(()=>state.handle.cancel("Recording time limit reached"),45000);
    $("export-video").textContent="Cancel video";
    $("video-status").textContent=includeAudio?"Recording highlight with game effects…":"Recording silent highlight…";
    pause(false);update();
  }catch(error){
    cleanup();
    if(request===videoRequest){for(const [node,disabled] of controls)node.disabled=disabled;
      $("video-status").textContent=String(error.message??error);update();}
  }finally{videoPreparing=false;}
};
supportsAR(navigator.xr, window.isSecureContext).then(ok => { available = ok; placement(); });
$("tabletop").onclick = async () => {
  if (requesting || table.session || loading) return;
  requesting = true;
  chapterBar.hidden=true;
  localView();
  $("tabletop").disabled = true;
  try {
    await table.start(navigator.xr, restart, () => {
      clock = null;
      $("tabletop").disabled = false;
    });
  } catch {
    $("note").textContent = "AR unavailable or declined. The ringside view is still available.";
    $("tabletop").disabled = false;
  } finally { requesting = false; }
};
const openTick=Number(url.searchParams.get("tick"));
const sharedHighlight=readSharedHighlight(url.searchParams);
async function start(){
  if(shared){
    broadcast=await broadcastCard();
    if(broadcast)setCard(broadcast);
    else shared=false;
  }
  const at=Number.isSafeInteger(openTick) && openTick>0 && openTick<=360*HZ ? openTick : 0;
  await book(sharedHighlight?.end ?? at,sharedHighlight);
}
document.addEventListener("visibilitychange",()=>{
  clock=null;
  debt=0;
  if(document.hidden){videoRequest++;videoCapture?.handle.cancel("Tab hidden");cheers.pause();return;}
  if(shared && !loading && !advancing){
    if(serverNow()>=broadcast.end)nextCard(false);
    else nextSync=0;
  }
});
window.addEventListener("pagehide",()=>{videoRequest++;videoCapture?.handle.cancel("Page closed");clearChange();stopScouting();sharedRequest?.abort();cheers.pause();});
window.addEventListener("pageshow",event=>{
  if(event.persisted && continuous){if(!shared)scout();queueChange();}
});
pwa.whenReady(()=>{showStarted=true;pwa.refresh();void start();});
