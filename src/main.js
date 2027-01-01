import {meshPolicy,freeClimb,climbOffer,canPull,onTop,launchClear} from "./climb.js";
import {ringsidePolicy} from "./ringside-kit.js";
import {canDiveRoll} from "./crawl.js";
import {equipmentPolicy,equipped,escapeBy,canTurnChair} from "./held-combat.js";
import {kineticMode,kineticPolicy} from "./kinetic-recovery.js";
import {directedKickCue} from "./directed-kick.js";
import {signatureCue,liftCounter} from './signature-cue.js';
import {guardPolicy,defenseBadge} from "./guard-response.js";
import {portableStrikePolicy} from "./environment-moves.js";
import {gripPolicy} from "./grip-policy.js";
import {gripSlamOption} from "./grip-movement-polish.js";
import {movementV2Defaults as movementDefaults,movementV2Bounds as movementBounds,normalizeMovementTuning} from "./kinetic-movement.js";
import {payableSlam} from "./simulation.js";
import {installAdrenalineSettings,attachAdrenalineBadge} from "./adrenaline-ui.js";
import "./adrenaline.css";
import {showRingsideCall} from "./ringside-caption.js";
import {createRuntimeBoundary} from "./runtime-fault.js";
import {createVisualActionAudit} from "./visual-action-audit.js";
import {createDrawTiming} from "./arena-draw-timing.js";
import {createGameplayEvidence} from "./gameplay-evidence.js";
import {arenaEvidence,cameraEvidence} from "./arena-evidence.js";
import {waitForOpeningFrame,createSlowFrameYield,createOpeningPreparationEvidence} from "./opening-frame.js";
import {createCombatLiveness} from "./combat-liveness.js";
import {createCombatTrace} from "./combat-trace.js";
// Opt-in local browser qualification only; expose no mutable match or rig.
const reviewParams=["localhost","127.0.0.1"].includes(location.hostname)?new URLSearchParams(location.search):null;
const combatTrace=reviewParams?.get("combatTrace")==="1"?createCombatTrace():null;
const visualAudit=combatTrace||reviewParams?.get("visualAudit")==="1" ? createVisualActionAudit() : null;
if(visualAudit)Object.defineProperty(window,"frwfVisualAudit",{value:()=>visualAudit.report()});
if(combatTrace)Object.defineProperty(window,"frwfCombatTrace",{value:()=>combatTrace.report()});
const gameplayEvidence=reviewParams?.get("gameplayEvidence")==="1" ? createGameplayEvidence() : null;
const drawTiming=gameplayEvidence&&reviewParams.get("drawTiming")==="1"?createDrawTiming():null;
if(drawTiming)Object.defineProperty(window,"frwfDrawTiming",{value:()=>ws?null:drawTiming.report()});
const combatLiveness=gameplayEvidence||combatTrace?createCombatLiveness():null;
const openingPreparation=gameplayEvidence?createOpeningPreparationEvidence():null;
if(gameplayEvidence)Object.defineProperty(window,"frwfGameplayEvidence",{value:(compact=false)=>({
 ...gameplayEvidence.report(compact==='poll'?'poll':compact===true),
 graphics:{blocked:graphicsBlocked,losses:graphicsLosses,restores:graphicsRestores,tick:match?.tick??null,
   replacements:graphicsReplacements,replacedPose,performanceRetry},
 openingPreparation:openingPreparation.report(epoch),
 liveness:combatLiveness.report(performance.now())
})});
function syncCombatLiveness(admitFirstStep=false){
 if(!combatLiveness)return;
 combatLiveness.matchActivity(match,!graphicsBlocked && screen==="game" && !!match && match.version>=39 && match.phase==="live" &&
  !paused && !intro && !showing && !document.hidden && !replay && !ground &&
  (!ws||match.viewer===seat&&match.players[seat]?.slot===seat),performance.now(),admitFirstStep,ws??match);
}
function suspendCombatLiveness(){
 combatLiveness?.activity(false,performance.now());
 drawTiming?.suspend();
}
import {createOptionalFeedback} from "./optional-feedback.js";
const optionalFeedback=createOptionalFeedback((channel,error)=>console.warn("FRWF optional feedback disabled for this card",channel,error));
import {quickMatchOptions,waitForOpeningInput} from "./quick-match.js";
import {installDeskNavigation,revealDeskSection,syncDeskPwa} from "./desk-navigation.js";
import {surfaceImpactPolicy} from "./surface-impact.js";
import {floorStrikePolicy} from "./strike-context.js";
import {responsiveCombat,impactPaintGate,combatCredit,impactCredit,movingStrikePaint,contestedStrikePaint,exchangePaint} from "./combat-clock.js";
import {readVisits} from "./phase-maturity.js";
import {chooseImpactHaptic} from "./impact-haptics.js";
import {levelKick} from "./level-kick.js";
import {attachCalls,nextCombo} from "./call-pad.js";
import {attachContextLayout,liveControlFraming} from "./context-control-layout.js";
import {objectContext,objectLiftPriority} from "./object-context-calls.js";
import {previewContextTarget} from "./context-target.js";
import {arenaContextAdvice} from "./arena-context-calls.js";
import {variation} from "./variations.js";
import {breakoutCue} from "./struggle.js";
import {clutchReadout} from "./clutch-controls.js";
import {BoutStory,encoreGoals} from "./bout-story.js";
let story=null;
import {attachScore,scoreTable,rematchCue} from "./scoreboard.js";
import {dailyCard,finishDaily,readDaily,stars,progressLine} from "./daily.js";
import { TurningPoints, resumeAt } from "./turning-point.js";
import { kickWindow, enteringCover } from "./pin.js";
import { landings, landingPath } from "./carry.js";
import { guidance, runwayAdvice, carryAdvice, touchAdvice, pinPrompt, parryAdvice } from "./controls.js";
import { contextualChoice } from "./context-command.js";
import { groundedDefenseCue } from "./grounded-defense-cue.js";
import { bindPrimaryContext, gripTap, inputCaption, interruptedStrike, visibleWindup } from "./input-feedback.js";
import { inputOverflowCaption, recentInputSummary, recentInputSequence, FrameTimeSamples, PoseLatencySamples } from "./input-readout.js";
import {FramePhaseSamples,createFrameCaptureLifecycle,createFrameStatsOptIn,measureFramePhase,framePhaseCaption} from "./frame-phase-timing.js";
import {renderMetricsText} from "./render-metrics.js";
import {roomReceiptView,roomMotionView} from "./room-input-readout.js";
import {createRoomPresentation,feedContact,roomStrikeDue} from "./room-presentation.js";
const roomPresentation=createRoomPresentation();
let roomSubmittedAt=0;
import { fighterCondition } from "./condition-presentation.js";
import { angles, rates, cycle } from "./director.js";
import { toneAt, soundEvents, muteEffects, setImpactVolume } from "./sound.js";
import {
  roster,
  fighters,
  venues,
  drills,
  unlocked,
  unlockCode,
  balance,
  moves,
  moveAt,
} from "./league.js";
import {
  houseSpots,
  cupQualified,
  federationCup,
  finishBooking,
} from "./house.js";
import { createMatch, enableOpenRulesExhibition, currentRules, step, stepMountPractice,
  stepOpenRulesExhibition, DT, cleanInput, canCover, nearest } from "./simulation.js";
import {checkOnPress, slipOnPress} from "./rope-exchange.js";
import { equipment, landingAt, heldPiece, loosePiece } from "./environment.js";
import { canWriggle, apronWindow, partnerSpot } from "./simulation.js";
import {
  readGauntlet,
  gauntletCard,
  nextBilling,
  finishGauntlet,
  chooseCorner,
  gauntletLength,
} from "./gauntlet.js";
import { Highlight, readFrame, sampleFrame } from "./broadcast.js";
import { ArenaRuntime, loadArena } from "./arena-runtime.js";
import {emptySurface,retireSurface,prepareRecovery,startupRetry} from "./graphics-recovery.js";
import {createDeskPrefetch} from "./desk-prefetch.js";
import {attachPwa} from "./pwa.js";
import {archivedTraining} from "./archive/training.js";
import { setVenuePlate } from "./venue-images.js";
import { lessons, review } from "./corner.js";
import { crowdHeat, crowdCall } from "./crowd.js";
import { displayName } from "./creations.js";
import { installCreator } from "./creator-ui.js";
import {pressure} from "./pressure.js";
import {opening} from "./crossfire.js";
import { recipesFor,recipesForMatch } from "./impact.js";
import {confirmedGripAdvice} from "./confirmed-grip-advice.js";
import {gripActionGuide} from "./grip-action-guide.js";
import {tableOnFloor,cutsTable} from "./table.js";
import {chaseCue,chaseLesson,winding,runnerReadCue} from "./pursuit.js";
import { canFeint } from "./rhythm.js";
import { motion } from "./motion.js";
import { directions, throwChoice, standingStrike } from "./movebook.js";
import {
  circuitCard,
  readRun,
  advanceRun,
  billing,
  circuitLength,
  venueBooking,
} from "./circuit.js";
import {disciplines,strikes,throws} from "./spotbook.js";
import { exchangeLabel } from "./exchange.js";
import { hasReserve, reserveTicks, countsFalls, fallBreak, resetAt } from "./endurance.js";
import {surgeInput,surgeHint} from "./surge.js";
import {localCombatCommand,localCombatAdvice} from "./local-combat-context.js";
import {clearLocalLandingCall,pendingLandingCall,releaseLocalLandingCall} from "./local-landing-reservation.js";
import {clearRopeFollowup,ropeFollowupCoach,releaseRopeFollowup} from "./local-rope-followup.js";
import {legalLocalSenton,actions as matActions} from "./mat-exchange.js";
import {groundStrikePolicy,groundStrikes} from "./ground-strikes.js";
import {previewMatEntry} from "./mat-exchange.js";
import {bindFloorPad,floorLayout} from "./prone-controls.js";
import {groundRow} from "./ground-control-preview.js";
import {rushRoute as earlyRunRoute} from "./breakneck.js";
import {installSeedBook} from "./seed-book.js";
import {royals,blockParty,royalRole,royalPortraits} from "./royal-card.js";
import {studio,installStudio,localRate} from "./ultra.js";
import {arrangeResult} from "./result-card.js";
import {installReplayFeedback} from "./replay-feedback.js";
import "./replay-feedback.css";
import {makeReel,scenes,transport} from "./film-room.js";
import {slamRate} from "./wear.js";
import {rushLabels} from "./breakneck.js";
import { Input,extraKeys } from "./input.js";
import {moveRow} from "./continuations.js";
import { StrikeTiming } from "./strike-timing.js";
import {switchTape} from "./demonstration.js";
import {createLocalReplayCapture,createLocalReplayPlayback} from "./local-replays.js";
import {HighlightDesk,makeHighlightClip} from "./highlight-desk.js";
import {createReplayLibrary,indexedReplayStore} from "./replay-library.js";
import {validateReplayTape,replayAvailable,replayDescriptor} from "./replay-tape.js";
import {roomFormats,roomFormat,roomBySize} from "./room-formats.js";
import {joinRoom,ladder} from "./rooms.js";
import {directRoute} from "./direct-routes.js";
import {holdAdvice,beatOpen,gripTicks} from "./chain.js";
import {stageMoment} from "./performance.js";
import {createMatchCinema} from "./match-cinema.js";
import {createArenaFieldSession,settleArenaFieldResult} from "./arena-field.js";
import {readSeason,finishSeason,bookings,seasonLine,bookingLabel} from "./season.js";
import {checkpointChanged} from "./world-checkpoint.js";
import {createLocalCombatLearning,combatLearningStorageKey} from "./combat-learning.js";
const $ = (id) => document.getElementById(id);
const storage = {
  get(k, f) {
    try {
      return JSON.parse(localStorage.getItem("ringfall2." + k)) ?? f;
    } catch {
      return f;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("ringfall2." + k, JSON.stringify(v));
    } catch {
      /* Private browsing can disable storage. */
    }
  },
};
const combatLearning=createLocalCombatLearning({
  enabled:storage.get("cpu-learning-enabled",true)!==false,
  read:()=>JSON.parse(localStorage.getItem("ringfall2."+combatLearningStorageKey)),
  write:value=>localStorage.setItem("ringfall2."+combatLearningStorageKey,JSON.stringify(value)),
});
let mode = "singles",
  screen = "desk",
  arena,
  arenaRuntime,
  pageRetired = false,
  deskPrefetch=null,
  pwa=null,
  match,
  ground,
  paused = false,
  lastHudAt = 0,
  epoch = 0,
  eventsSeen = 0;
if(gameplayEvidence)Object.defineProperty(window,"frwfArenaEvidence",{value:()=>ws?null:arenaEvidence(arena,match)});
import {releaseHint} from "./breakfall.js";
import {deal,targets,rivalNames} from "./wild-card.js";
import {sequences} from "./gym-card.js";
import {freeMountLesson,freeMountCue} from "./free-mount.js";
import {openMatSeat,openMatPartner} from "./open-mat-drill.js";
import {openMatRoster,normalizeOpenMatCast} from "./open-mat-roster.js";
import {firstExchangeLesson, createFirstExchange, firstExchangeCue, firstExchangePartner, observeFirstExchange} from "./first-exchange.js";
import {counterClinicLesson,createCounterClinic,counterClinicCue,counterClinicPartner,observeCounterClinic} from "./counter-clinic.js";
import {throwClinicLesson,createThrowClinic,throwClinicCue,throwClinicPartner,observeThrowClinic} from "./throw-clinic.js";
import {matDefenseLesson,createMatDefense,matDefenseCue,matDefensePartner,observeMatDefense} from "./mat-defense-clinic.js";
import {motionLabLesson,createMotionLabDrill,motionLabCue,motionLabPartner,observeMotionLab} from "./motion-lab-drill.js";
import {motionLabOptions} from "./motion-lab-exchange.js";
let gym=null;
let takeover=null, chances=null;
let highlights = new Highlight(),
  showing = null,
  restoreOverlay = null,
  netPrevious = null,
  localPrevious = null,
  netArrival = 0;
let autoReplay = storage.get(
  "autoReplay",
  !matchMedia("(prefers-reduced-motion: reduce)").matches,
);
const seasons=storage.get("seasons",{});
let intro=null,celebration=null,openingPress=null;
// Match-cinema director: letterbox + shot timing for entrances and the
// finish. Presentation only; rebuilt per sequence from live settings so a
// reduced-motion or entrances-off player never sees a bar or a dip.
let matchCinema=null;
function setLetterbox(amount){
  const el=$("letterbox");
  if(el)el.style.setProperty("--lb",String(Math.max(0,Math.min(1,amount||0))));
}
function beginMatchCinema(kind){
  matchCinema=createMatchCinema({reduced:settings.reduced,entrances:settings.entrances});
  const started=kind==="intro"?matchCinema.startIntro():matchCinema.startFinish();
  if(!started)matchCinema=null;
  setLetterbox(0);
  return matchCinema;
}
let quickOpening=false;
const visits = readVisits(storage.get("showground", {}));
let groundOwner=null;
let arenaWalk=null,arenaWalkCard=null;
function saveGroundPosition(){
  if(!ground||groundOwner==null)return;
  const snapshot=ground.checkpoint();
  if(!snapshot.position)return;
  const previous=visits[groundOwner]??{};
  if(previous.track===snapshot.track&&!checkpointChanged(previous.position,snapshot.position))return;
  visits[groundOwner]={...previous,...snapshot};storage.set("showground",visits);
}
let excursion = null;
let campaign = null,
  runs = storage.get("circuit", {}),
  gauntlets = storage.get("gauntlets", {}),
  blood = storage.get("blood", true);
let ws,
  seat = 0,
  lastNet = 0,
  credit = 0,
  recording = [],
  lastInput = "",
  lastReplay = null,
  replay = null,
  replayCapture = null,
  replayPlayback = null,
  resultReplayDeadline = null;
// Keep the desk metadata-only. The private library owns the retained tape.
const browserStorage=name=>{try{return globalThis[name];}catch{return undefined;}};
const replayLibrary=createReplayLibrary({store:indexedReplayStore(browserStorage("indexedDB")),
  legacyStorage:browserStorage("localStorage"),maxRules:currentRules});
let replayListGeneration=0,replayRefresh=null,replayCleanupTimer=null,replayCleanupAt=null;
function syncReplayButton(){
  if(lastReplay&&!replayAvailable({schema:1,...lastReplay}))lastReplay=null;
  $("last-replay").hidden=!lastReplay;
}
function armReplayCleanup(deadline){
  if(!Number.isSafeInteger(deadline)||(replayCleanupAt!==null&&replayCleanupAt<=deadline))return;
  clearTimeout(replayCleanupTimer);replayCleanupAt=deadline;
  replayCleanupTimer=setTimeout(()=>{
    replayCleanupAt=null;replayCleanupTimer=null;syncReplayButton();void refreshLastReplay();
  },Math.max(0,deadline-Date.now()));
}
function refreshLastReplay(){
  if(replayRefresh)return replayRefresh;
  const generation=replayListGeneration;
  replayRefresh=replayLibrary.list().then(rows=>{
    if(generation!==replayListGeneration)return;
    lastReplay=rows[0]??null;syncReplayButton();
    clearTimeout(replayCleanupTimer);replayCleanupTimer=null;replayCleanupAt=null;
    for(const row of rows)armReplayCleanup(row.expiresAt);
  }).catch(()=>{}).finally(()=>{
    replayRefresh=null;
    if(generation!==replayListGeneration)void refreshLastReplay();
  });
  return replayRefresh;
}
let resultWrite=null,retainedReplayRequest=0;
function saveLocalReplay(game){
  const capture=replayCapture;replayCapture=null;
  if(!capture)return null;
  try{
    const tape=capture.finish(game,{id:crypto.randomUUID()});
    if(!tape)return null;
    replayListGeneration++;lastReplay=replayDescriptor(tape);
    resultReplayDeadline=tape.expiresAt;
    syncReplayButton();armReplayCleanup(tape.expiresAt);
    const ready=replayLibrary.save(tape).catch(()=>null);
    resultWrite={id:tape.id,ready};
    void ready.then(()=>refreshLastReplay());
    return tape.id;
  }catch{return null;}
}
async function watchRetainedReplay(id){
  if(!id)return;
  const token=epoch,request=++retainedReplayRequest;
  // The result button is available before its private recording has settled.
  // Wait only for that recording; a failed write may still leave a fallback.
  const ready=resultWrite?.id===id?resultWrite.ready:null;
  if(ready){
    try{await ready;}catch{/* Availability is decided by the subsequent read. */}
    if(token!==epoch||request!==retainedReplayRequest)return;
  }
  let tape;
  try{tape=await replayLibrary.get(id);}catch{/* Show the ordinary unavailable state. */}
  if(token!==epoch||request!==retainedReplayRequest)return;
  if(!tape){
    syncReplayButton();void refreshLastReplay();
    if(screen==="desk")$("setup-message").textContent="That replay has expired or is unavailable.";
    else overlay("Match review","Replay unavailable","The retained recording has expired or could not be loaded.",[["Match desk",leave]]);
    return;
  }
  void play(tape.options,tape);
}
async function reviewRetainedMotion(id,at=null,ready=null){
  const token=epoch,request=++retainedReplayRequest,back=restoreOverlay;
  const unavailable=message=>{
    if(token!==epoch||request!==retainedReplayRequest)return;
    overlay("Motion Lab","Review unavailable",message,
      [...(back?[["Back to result",back]]:[]),["Match desk",leave]]);
  };
  try{
    if(ready)await ready;
    if(token!==epoch||request!==retainedReplayRequest)return;
    const tape=await replayLibrary.get(id);
    if(token!==epoch||request!==retainedReplayRequest)return;
    if(!tape||tape.kind!=="command-replay"||tape.schema!==1||tape.v!==39||tape.options.mode!=="singles"||tape.options.ids.length!==2){
      unavailable("This review needs an unexpired recording of a two-fighter singles bout.");
      return;
    }
    // A separate page cannot read this tab's memory-only fallback. Persist the
    // same validated tape without changing its identity or retention deadline.
    const stored=await replayLibrary.save(tape);
    if(token!==epoch||request!==retainedReplayRequest)return;
    if(!stored.durable){
      unavailable("The recording could not be retained for Motion Lab. Return to the result to check whether its local replay is still available.");
      return;
    }
    if(pwa&&!pwa.canNavigate()){
      unavailable("Finish the pending app update or offline operation before opening Motion Lab.");
      return;
    }
    const query=new URLSearchParams({replay:id});
    if(Number.isSafeInteger(at)&&at>=0&&at<=tape.through)query.set("at",String(at));
    location.assign("/motion-lab?"+query);
  }catch{
    unavailable("The recording expired or could not be saved for Motion Lab.");
  }
}
let focusUntil = 0, pendingImpact = null, pendingNeutral = false;
let updateAt = performance.now(), frameAt = updateAt,
  flags = storage.get("unlocks", {}),
  record = storage.get("record", { wins: 0, bouts: 0 }),
  sound = storage.get("sound", false),
  audioCtx;
let inputFocused=true;
let graphicsBlocked=false,restorePending=false,graphicsLosses=0,graphicsRestores=0;
let graphicsReplacements=0,replacedPose=null,performanceRetry=false,replacementReady=false;
const slowFrames=createSlowFrameYield();
const input = new Input(() => !graphicsBlocked && inputFocused && !document.hidden && screen === "game" && (!paused||!!intro) && !$("help").open && ($("overlay").hidden || !!intro), serviceInput, previewCounter, () => match?.version ?? currentRules);
if(combatTrace)input.onTrace=(entry,source)=>{
  if(!ground&&!replay&&match?.version===currentRules){
    const slot=controlledSeat();
    combatTrace.capture(entry,source,slot,match.tick,performance.now(),match.players[slot]?.mode);
  }
};
const noteReservation=(cmd,status,reason)=>input.noteReservation(cmd,status,reason);
function closeLocalReservations(){
  clearLocalLandingCall(match);
  clearRopeFollowup(match);
}
input.onClear=closeLocalReservations;
const showCalls=attachCalls($("calls"),input);
let controlLower=null;
attachContextLayout($("game"),lower=>{
  controlLower=lower;
  if(arena?.controlFrame)arena.controlFrame.lower=lower;
});
// Keep background tracks off the critical path for a muted match desk.
function track(url) {
  const element = document.createElement("audio");
  element.preload = "none";
  element.src = url;
  return element;
}
const music = track("/audio/hollow-point-ritual.ccd7b9b89eee.mp3");
music.loop = true;
music.volume = 0.1;
const crowd = track("/audio/frwf-crowd.ef8d497c5c43.mp3");
crowd.volume = 0.31;
function paintAudio(){
  for(const id of ["audio","film-audio","live-audio"]){
    const button=$(id);
    button.setAttribute("aria-pressed",String(sound));
    if(id==="live-audio")button.title=sound?"Mute match sound":"Turn on match sound";
    else button.textContent=sound?"Sound on":"Sound off";
  }
}
function startAudio(){
  if(!sound || graphicsBlocked || document.hidden)return;
  try {
    if(!audioCtx||audioCtx.state==="closed")audioCtx=new AudioContext();
    setImpactVolume(audioCtx,studio.hitMix);
    if(audioCtx.state!=="running")audioCtx.resume().catch(()=>{});
  }catch{}
  if(screen==="game" && !showing && !paused && !match?.result && music.paused)
    music.play().catch(()=>{});
}
function quietMatch(){
  // Mute and page suspension must cancel scheduled impacts even if one
  // of the optional media elements has already lost its playback context.
  try{music.pause();}catch{}
  try{crowd.pause();}catch{}
  muteEffects(audioCtx);
}
function audio(on) {
  sound = on;
  storage.set("sound", on);
  paintAudio();
  if (on) {
    startAudio();
  } else {
    quietMatch();
  }
}
// On a direct play or film URL the saved preference can predate a user
// gesture. Retry inside the first real input, before sampling the attack.
function resumeAudio(){
  if(!sound || screen!=="game" || document.hidden)return;
  if(audioCtx?.state!=="running" || (!showing && !paused && music.paused))startAudio();
}
window.addEventListener("keydown",resumeAudio,true);
window.addEventListener("pointerdown",resumeAudio,true);
window.addEventListener("pointerup",resumeAudio,true);
function tone(freq, len) {
  if (!graphicsBlocked && !document.hidden && audioCtx && sound) toneAt(audioCtx, freq, len);
}
const settings={
  graphics:"auto",reduced:matchMedia("(prefers-reduced-motion: reduce)").matches,
  captions:true,entrances:false,stats:false,...storage.get("settings",{})
};
installAdrenalineSettings({document,anchor:$("kinetic-enabled").closest("details"),settings,
  persist:()=>storage.set("settings",settings)});
delete settings.commentary;
settings.movementTuning=normalizeMovementTuning(settings.movementTuning);
$("kinetic-enabled").checked=!!settings.movementTuning;
function movementControls(){
  const profile=settings.movementTuning??movementDefaults;
  for(const key of Object.keys(movementBounds)){
    const el=$("kinetic-"+key);el.value=profile[key]??movementDefaults[key];el.disabled=!$("kinetic-enabled").checked;
  }
}
function saveMovementControls(){
  const raw={version:2};
  for(const key of Object.keys(movementBounds))raw[key]=$("kinetic-"+key).valueAsNumber;
  settings.movementTuning=$("kinetic-enabled").checked?normalizeMovementTuning(raw):null;
  storage.set("settings",settings);movementControls();
}
$("kinetic-enabled").onchange=saveMovementControls;
for(const key of Object.keys(movementBounds))$("kinetic-"+key).onchange=saveMovementControls;
$("kinetic-reset").onclick=()=>{
  settings.movementTuning={...movementDefaults};$("kinetic-enabled").checked=true;
  storage.set("settings",settings);movementControls();
};
movementControls();
input.bind($("bindings"),$("reset-keys"),storage);
let pace = storage.get("pace",1);
if (!rates.includes(pace)) pace = 1;
const mobile = matchMedia("(pointer:coarse),(max-width:750px)");
const trayThrow=document.querySelector('#moves-tray [data-control="throw"]');
const trayHeadbutt=document.querySelector('#moves-tray [data-control="headbutt"]');
const padLabels = Object.fromEntries(["action","grapple","punch","guard","kick","jump","headbutt",...Object.values(extraKeys),"call1","call2","call3","call4"].map(k =>
  [k,document.querySelector('[data-control="'+k+'"]')]));
const showFloorPad=bindFloorPad($("game"),padLabels,input);
const showPrimaryContext=bindPrimaryContext($("game"),padLabels.punch.closest(".buttons"));
// Acknowledge physical input independently of the authority's hit result.
const keyLights=new Map();
// Mirror only the highlighted climb shortcut on keyboard and pad. All
// other primary actions still use their native axes and modifiers.
input.climbShortcut=()=>{
  const key=padLabels.action.dataset.command;
  return screen==="game" && match && !intro && !replay && match.version>=39 &&
    !ground && !paused && /^call[1-4]$/.test(key) ? key : null;
};
input.onCapture=act=>{
  const button=padLabels[act];
  if(!button || screen!=="game")return;
  clearTimeout(keyLights.get(act));
  const now=performance.now();
  if(act==="punch" || act==="kick" || act==="headbutt" || act==="kung" || act==="smack" || act==="fly") {
    const count=now-Number(button.dataset.tapAt)<650?Number(button.dataset.taps)+1:1;
    button.dataset.tapAt=String(now);
    button.dataset.taps=String(count);
    button.classList.toggle("tap-run",count>1);
    clearTimeout(button.hideTaps);
    button.hideTaps=setTimeout(()=>button.classList.remove("tap-run"),1300);
  }
  button.classList.add("pressed-edge");
  keyLights.set(act,setTimeout(()=>button.classList.remove("pressed-edge"),105));
};
function label(el,value) {
  if (el.textContent !== value) el.textContent = value;
  if(el.dataset.primary) {
    const primary=el.dataset.primary;
    const key=el.dataset.control==="guard"?"I":
      Object.keys(input.keys).find(k=>input.keys[k]===el.dataset.control)?.replace(/^(Key|Digit)/,"");
    const name=value===primary?primary:primary+" · "+value;
    if(el.getAttribute("aria-label")!==name)el.setAttribute("aria-label",name);
    if(key && el.dataset.key!==key)el.dataset.key=key;
    if(key && el.getAttribute("aria-keyshortcuts")!==key)el.setAttribute("aria-keyshortcuts",key);
    el.classList.toggle("contextual",value!==primary);
  }
}
// Prompt hints always name the player's current binding, never a
// default the player may have remapped away. A direct-move fallback
// (Kung, Smack, Slam, Drag, Fly) keeps its letter only while that key
// is not bound to a primary action; Guard is a fixed binding and is
// named literally wherever it appears.
function hintKey(act){
  const bound=Object.keys(input.keys).find(k=>input.keys[k]===act);
  if(bound)return bound.replace(/^(Key|Digit)/,"");
  const fallback=Object.keys(extraKeys).find(k=>extraKeys[k]===act);
  if(!fallback)return "";
  return input.keys[fallback]?"":fallback.replace(/^(Key|Digit)/,"");
}
function hintLine(pairs){
  return pairs.map(([act,name])=>{const key=hintKey(act);return key?key+" "+name:"";}).filter(Boolean).join(" · ");
}
$("pace").onclick = () => {
  if (ws || ground || !match || gym) return;
  if (timing) {
    timing.pace = cycle([1,.5,.75],timing.pace);
    label($("pace"),timing.pace+"×");
    return;
  }
  if (match.options.mode==="training") return;
  pace = cycle(rates,pace);
  storage.set("pace",pace);
  label($("pace"),pace+"×");
};
$("view-angle").onclick = () => {
  if (!arena || ground) return;
  arena.angle = cycle(angles,arena.angle);
  arena.snap = true;
  label($("view-angle"),"Cam · "+arena.angle);
  storage.set("angle",arena.angle);
};
let captionFloor=0,captionUntil=Infinity;
const frameTimes=new FrameTimeSamples();
const framePhases=new FramePhaseSamples();
const captureFrameStats=createFrameCaptureLifecycle(()=>{
  frameTimes.reset();framePhases.reset();arena?.resetFrameMetrics?.();
  $("frame-readout").hidden=true;
});
const requestedFrameStats=createFrameStatsOptIn();
function frameStatsRequested(){
  return requestedFrameStats(settings.stats,settings.stats?location.search:"");
}
function syncFrameCapture(){
  // The frame readout and all its measurement work are troubleshooting only.
  // Both the persisted preference and the live URL must opt in.
  const active=captureFrameStats(frameStatsRequested() &&
    screen==="game" && !paused && !graphicsBlocked && !intro && !showing && !celebration);
  if(arena)arena.frameMetricsEnabled=active;
  return active;
}
function frameStage(stage,operation){
  if(!syncFrameCapture())return runtimeBoundary.stage(stage,operation);
  return measureFramePhase(true,framePhases,stage,()=>runtimeBoundary.stage(stage,operation),()=>performance.now());
}
let timing = null;
for(const [key,id] of Object.entries({paced:"paced-escape",graphics:"graphics",reduced:"motion-reduced",captions:"captions",entrances:"entrances",stats:"frame-stats"})){
  const el=$(id),prop=key==="graphics"?"value":"checked";
  el[prop]=settings[key];
  el.onchange=()=>{
    settings[key]=el[prop];storage.set("settings",settings);
    if(key==="graphics")performanceRetry=false;
    arena?.configure(performanceRetry?"performance":settings.graphics,settings.reduced);
    syncFrameCapture();
    if(["stats","graphics","reduced"].includes(key)){frameTimes.reset();framePhases.reset();}
    if(!frameStatsRequested()){arena?.resetFrameMetrics?.();$("frame-readout").hidden=true;}
    if(!settings.captions)$("broadcast-call").hidden=true;
  };
}
function stopPresentation(){
  captureFrameStats(false);
  if(arena)arena.frameMetricsEnabled=false;
  intro=celebration=openingPress=null;matchCinema=null;setLetterbox(0);frameTimes.reset();framePhases.reset();captionFloor=0;captionUntil=Infinity;
  timing = null;
  for(const id of ["intro","broadcast-call","match-meter","frame-readout"])$(id).hidden=true;
}
function showEntrance(royal=false){
  paused=true;intro={time:0,royal};input.clear();
  beginMatchCinema("intro");
  syncFrameCapture();
  pwa?.refresh();
  $("intro").classList.toggle("arrival",royal);
  $("billing").textContent=venues[match.options.venue].name+" · "+(campaign?.season?"Rivalry season":"Tonight’s card");
  $("billing-name").textContent=match.players.slice(0,2).map(displayName).join(" vs ");
  if(royal)$("billing").textContent="Front Royal, VA    /    The spring under the Blue Ridge";
  $("intro").hidden=false;
}
function skipEntrance(first){
  if(!intro)return;
  matchCinema?.skip();matchCinema=null;setLetterbox(0);
  if(arena)arena.cinemaShot=null;
  // The first sample has already left the queue. Hand it to the exact
  // first simulation tick, retaining held modifiers and any later taps.
  openingPress=first?{command:first,at:input.lastEdgeAt}:null;
  intro=null;paused=false;credit=0;frameAt=updateAt=performance.now();
  syncFrameCapture();
  pwa?.refresh();
  $("intro").hidden=true;tone(780,.4);
}
$("skip-intro").onclick=()=>skipEntrance();
// A local sample ends when the first moving pose has been submitted.
// The display, compositor and physical device are outside this measurement.
const strokeTimes=new Map();
const poseLatencies=new PoseLatencySamples();
function controlledSeat(){
  // Free mat, scripted practice and private rooms already admit their seat.
  return seat;
}
function observeLocalInput(fighter){
  combatLiveness?.sample("authority",performance.now(),match.tick);
  input.observeAuthority(fighter);
  visualAudit?.receipts(fighter);
  combatTrace?.authority(match,fighter.slot,performance.now());
  if(gameplayEvidence&&!ws&&!replay)gameplayEvidence.authority(match);
  if(frameStatsRequested())rememberStroke(match.tick,input.strikeCaptureTime(fighter,match.tick));
}
function rememberStroke(tick,at){
  if(at==null)return;
  strokeTimes.set(tick,at);
  if(strokeTimes.size>8)strokeTimes.delete(strokeTimes.keys().next().value);
}
function measureStrike(visual) {
  const f=visual.players[controlledSeat()];
  if(f.mode!=="attack" || !f.strikeKey || f.age<1)return;
  const mark=strokeTimes.get(f.actionStart);
  if(mark==null)return;
  poseLatencies.observe(mark,performance.now());
  strokeTimes.delete(f.actionStart);
  return true;
}
function measureFrame(dt,newPose){
  if(!syncFrameCapture()||!Number.isFinite(dt)||dt<=0)return;
  framePhases.frame();
  const frame=frameTimes.observe(dt*1000,newPose);
  if(!frame)return;
  const {mean,p95}=frame;
  $("frame-readout").hidden=false;
  const queue = input.queueMs == null || replay ? "" : " · Input queue " + input.queueMs + " ms";
  const time=performance.now();
  const receipts=replay?[]:input.recentCaptures(ws ? roomReceiptView(match,seat) : match?.players[controlledSeat()]);
  const inputSummary=recentInputSummary(receipts,time)+recentInputSequence(receipts,time);
  const pose=replay?null:poseLatencies.summary();
  const poseNote=pose?" · Press to pose "+pose.last+" ms"+
    (pose.p95==null?"":" / p95 "+pose.p95+" ms ("+pose.count+" local strikes)"):"";
  $("frame-readout").textContent = Math.round(1000 / mean) + " fps · " +
    mean.toFixed(1) + " ms · p95 " + Math.ceil(p95) +
    " ms" + queue + poseNote + inputSummary + (Object.keys(optionalFeedback.summary()).length?" · Feedback disabled: "+Object.keys(optionalFeedback.summary()).join(", "):"")+
    "\n"+framePhaseCaption(framePhases.summary())+renderMetricsText(arena?.frameMetrics);
}
function updatePresentation(m,p,heat,clutch){
  const meter=$("match-meter"),lock=m.lock,pin=m.pin;
  const battle=breakoutCue(m,p);
  const counter=m.version>=5&&p.mode==="held";
  const grip=replay?"":gripTap(m,p,battle,settings.paced);
  if(grip){
    if(meter.dataset.gripTap!==grip)meter.dataset.gripTap=grip;
  }else if(meter.hasAttribute("data-grip-tap"))meter.removeAttribute("data-grip-tap");
  meter.classList.toggle("struggle",!!battle);
  meter.classList.toggle("spent",!!battle?.out);
  const involved=pin && (pin.defender===seat || pin.attacker===seat);
  meter.hidden=!(lock||involved||counter)||!!m.result||!!(involved && enteringCover(pin));
  meter.classList.toggle("pin-meter",!!involved);
  if(!meter.hidden){
    const rear=p.rear;
    const prompt=involved && pinPrompt(m,seat,input.keys,mobile.matches);
    const [age,period,lo,hi]=lock?[lock.age,42,20,36]:prompt?
      [pin.age,kickWindow.period,kickWindow.start-1,kickWindow.end-1]:[p.age,32,rear?10:5,rear?25:22];
    const mark=counter?Math.min(period,age):(clutch?.next??age)%period;
    const open=lock?beatOpen(age):prompt?prompt.open:mark>=lo&&mark<hi;
    $("pin-count").hidden=!prompt;
    label($("pin-count"),prompt ? "Count "+prompt.count+" / 3" : "");
    label($("pin-note"),prompt?.note ?? "");
    $("needle").parentElement.hidden=!!prompt && !prompt.defending;
    meter.classList.toggle("beat-spent",!!prompt?.spent);
    meter.style.setProperty("--from",100*lo/period+"%");
    meter.style.setProperty("--until",100*hi/period+"%");
    $("needle").style.left=100*mark/period+"%";
    $("pressure").parentElement.hidden=!lock;
    $("pressure").style.width=(lock?.score??0)+"%";
    $("meter-name").textContent=lock?"Riverbend clutch · "+(lock.owner===seat?"Action":"Grab"):prompt?prompt.cue:"Reversal · Grab";
    if (mobile.matches && counter) $("meter-name").textContent=open?"Counter now":"Reversal";
    if(battle) {
      const {points,need,out,title,kind,last}=battle;
      const early=kind==="grip";
      label($("meter-name"),out?"No strength left":title+" · "+points+" / "+need);
      label($("pin-note"),out?"":early?"Tap fast · Punch, Kick or Grab":
        battle.beat?"Bonus tap!":reserveTicks(m)>0?"Tap fast · Opening reserve active":"Tap fast · Punch, Kick, Grab or Action");
      $("pressure").parentElement.hidden=out;
      $("pressure").style.width=(100*points/need)+"%";
      if(m.version>=26 && !out) {
        const progress=lock?"Pressure "+lock.score+"%":early && battle.remaining?
          "Release in "+(battle.remaining/60).toFixed(1)+"s":battle.beat?"Bonus beat":"";
        const readyForTap=m.tick+1-last>=(settings.paced?6:3);
        const cue=grip==="opening"?"Tap now":grip==="release"?"Release between taps":settings.paced?(readyForTap?"Tap now":"Release"):kind==="pin"&&!readyForTap?"Release":"Tap to escape";
        label($("pin-note"),[cue,progress].filter(Boolean).join(" · "));
      }
      $("needle").parentElement.hidden=early || out;
      meter.style.setProperty("--surge",Math.max(0,1-(m.tick-last)/8));
    }
    if(clutch){
      const meterText=clutchReadout(clutch,battle,m.tick,settings.paced);
      label($("meter-name"),meterText.title);
      label($("pin-note"),meterText.note);
      meter.classList.toggle("beat-spent",clutch.spent);
      meter.classList.toggle("on-beat",clutch.ready && (!battle||battle.beat));
    }else meter.classList.toggle("on-beat",battle?!battle.out && (battle.beat || battle.kind!=="pin" && m.tick-battle.last<6):open);
  }
  padLabels.action.classList.toggle("on-target",!meter.hidden && (pin?.defender===seat || lock?.owner===seat));
  padLabels.jump.classList.toggle("on-target",!meter.hidden && pin?.defender===seat);
  padLabels.grapple.classList.toggle("on-target",!meter.hidden && (counter || !!lock && lock.owner!==seat));
  for(const key of ["punch","kick"])padLabels[key].classList.toggle("on-target",!!battle && !battle.out);
  captionUntil=showRingsideCall($("broadcast-call"),$("feed"),m,heat,captionFloor,settings.captions&&meter.hidden);
}
function option(select, val, label) {
  select.add(new Option(label, val));
}
const customs = new Map();
const selectedDesign = (key) => Object.hasOwn(royals,$(key).value)?royals[$(key).value]:customs.get($(key).value) ?? null;
const selectedBase = (key) => selectedDesign(key)?.base ?? $(key).value;
const seatFields=["player","opponent","partner","rival-partner","third-red","third-blue"];
function fillRoster() {
  for (const [id, fallback] of [
    ["player", "king"],
    ["opponent", "queen"],
    ["partner", "sonny"],
    ["rival-partner", "mondo"],
    ["third-red", "steve"],
    ["third-blue", "nova"],
  ]) {
    const select = $(id),
      value = select.value || fallback;
    select.replaceChildren();
    for(const [key,d] of Object.entries(royals))option(select,key,d.name);
    roster
      .filter((f) => unlocked(f, flags))
      .forEach((f) => option(select, f.id, f.name));
    for (const [id, c] of customs) option(select, id, c.name + " · custom");
    select.value=[...select.options].some(o=>o.value===value)?value:fallback;
  }
  updateCard();
}
const lines=[],adrenalineBadges=[];
let dailyLog=storage.get("daily",null);
function showDaily() {
  const card=dailyCard(selectedBase("player"));
  const log=readDaily(dailyLog,card.day);
  const count=stars(card,log).filter(Boolean).length;
  $("daily-label").textContent="Daily challenge · "+count+"/3";
  $("daily-bout").textContent="vs "+fighters[card.rival].name+" · "+venues[card.venue].name;
  $("daily-goals").textContent=progressLine(card,log);
  $("daily-record").textContent=log.streak+" day streak · Best "+log.record+" · "+log.crowns+" crowns · "+
    (storage.get("encore",0)===card.day?"Encore earned":"Encore · "+encoreGoals[card.day%encoreGoals.length]);
  $("daily").classList.toggle("cleared",count===3);
  $("daily-play").textContent=count===3?"Defend crown":log.attempts?"Try again":"Play daily";
}
function playDaily() {
  const player=selectedBase("player"),daily=dailyCard(player);
  const progress=readDaily(dailyLog,daily.day);
  play({mode:"singles",format:"standard",ids:[player,daily.rival],
    designs:[selectedDesign("player"),null],difficulty:"normal",seed:daily.seed,venue:daily.venue},
    null,{daily,progress});
}
$("daily-play").onclick=playDaily;
document.addEventListener("visibilitychange",()=>{
  if(!document.hidden && screen==="desk"){showDaily();prefetchDesk();}
});
function updateCard() {
  showDaily();
  for (const [field, s] of [
    ["player", "a"],
    ["opponent", "b"],
  ]) {
    const f = fighters[selectedBase(field)];
    if (!f) continue;
    const role=royalRole(selectedDesign(field));
    const portrait=role?royalPortraits[role]:f.portrait;
    const name=selectedDesign(field)?.name??f.name;
    for(const prefix of ["portrait-","quick-portrait-"]) {
      const el=$(prefix+s);
      el.dataset.royal=role??"";
      el.style.backgroundImage='url("'+(portrait?.url??"/archive/tournament-opening.png")+'")';
      el.style.backgroundPosition=portrait?.position??"center";
      el.setAttribute("role","img");el.setAttribute("aria-label",name);
    }
    $("quick-name-"+s).textContent=name;
    $("bio-" + s).textContent =
      (role==="king"?"Royal powerhouse":role==="queen"?"Royal high flyer":motion[selectedDesign(field)?.motion ?? f.id].name) + " · " + f.signature;
  }
  if (mode==="singles" || mode==="online")
    $("setup-message").textContent = $("format").value==="standard" ?
      "Opening 30s · No finishes. Above 50 HP, wrestlers can power out of pins and holds." : "";
  const room=roomFormat(mode);
  if(room?.mode==="tag")$("setup-message").textContent=
    "You lead red. Guests alternate blue and red in join order. First pin or knockout wins.";
  if(room?.mode==="royale")$("setup-message").textContent=
    "Everyone fights for themselves. The last wrestler standing wins.";
  if(mode==="ranked")$("setup-message").textContent="FRWF Arena · Standard builds · Your rating belongs to this browser.";
  if(mode==="season")$("setup-message").textContent=seasonLine(readSeason(seasons[$("player").value]));
  if (mode === "circuit") {
    const run = readRun(runs, $("player").value);
    $("setup-message").textContent =
      billing(selectedBase("player"), run.stage) +
      (run.titles ? " · " + run.titles + " title wins" : "");
  }
  if (mode === "tag")
    $("setup-message").textContent =
      "First pin or knockout wins for your team. Press Action beside a partner’s tie-up for a tandem powerbomb, or beside their cover to break the count.";
  if (mode === "royale")
    $("setup-message").textContent = venues[$("venue").value]?.ring
      ? "In a tie-up, press Corner to send a rival over the ropes. On the apron, time Action to get back in."
      : "Four-way elimination by pin or knockout.";
  if (mode === "gauntlet") {
    const r = readGauntlet(gauntlets[$("player").value]);
    $("setup-message").textContent =
      nextBilling(selectedBase("player"), r) +
      " · " +
      Math.ceil(r.hp) +
      " HP · Best " +
      r.best +
      "/4 · " +
      r.crowns +
      " crowns";
  }
  syncReplayButton();void refreshLastReplay();
  $("record").textContent = record.wins + " WINS / " + record.bouts + " BOUTS";
  prefetchDesk();
}
function setMode(value) {
  mode = value;
  if (value === "royale" && !venues[$("venue").value]?.ring)
    $("venue").value = "dome";
  if (value === "brawl" && venues[$("venue").value]?.ring)
    $("venue").value = "backstage";
  if (value === "walk") $("venue").value = "dome";
  const room=roomFormat(mode);
  const activeMode=room?(room.mode==="tag"?"online-tag":"online"):mode;
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === activeMode);
    b.setAttribute("aria-pressed", String(b.dataset.mode === activeMode));
  });
  $("room-size-field").hidden=!room;
  if(room)$("room-size").value=mode;
  const count=room?.size??(mode==="tag"?4:2);
  $("tag-field").hidden=count<=2;
  const labels=["Your partner","Opposing partner","Your second partner","Opposing second partner"];
  seatFields.slice(2).forEach((field,i)=>{
    const group=$(field).parentElement;
    group.hidden=i+2>=count;
    group.querySelector("label").textContent=room?.mode==="royale"?"Player "+(i+3):labels[i];
  });
  $("format-field").hidden = !["singles", "online"].includes(mode);
  $("drill-field").hidden = mode !== "training";
  $("discipline-field").hidden=!["singles","brawl","tag","royale"].includes(mode);
  $("difficulty-field").hidden = ![
    "royale",
    "singles",
    "brawl",
    "tag",
  ].includes(mode);
  $("opponent-card").hidden = ["ground","circuit","gauntlet","season","ranked"].includes(mode);
  $("venue").disabled = ["ground","walk","circuit","gauntlet","season","ranked"].includes(mode);
  $("setup-message").textContent = "";
  updateCard();
  updatePlate();
  $("start").textContent =
    {
      brawl: "Start brawl →",
      gauntlet: "Enter Midnight Gauntlet →",
      tag: "Start Tornado Tag →",
      circuit: "Fight for the title →",
      training: "Start drill →",
      ground: "Enter showground →",
      walk: "Walk the arena →",
      online:"Create private room →","online-tag":"Open four-player room →",ranked:"Find ranked match →",season:"Choose booking →",
    }[mode] ?? (room?"Open "+room.size+"-player room →":"Enter the ring →");
}
function updatePlate() {
  const key =
    mode === "gauntlet"
      ? gauntletCard(
          selectedBase("player"),
          readGauntlet(gauntlets[$("player").value]),
        ).venue
      : mode === "circuit"
        ? circuitCard(
            selectedBase("player"),
            readRun(runs, $("player").value).stage,
          ).venue
        : $("venue").value;
  if (!venues[key]) return;
  setVenuePlate(key);
  document.querySelector(".photo-credit").textContent =
    "VENUE ART  /  " +
    (key === "dome" ? "FRWF SHOWGROUND" : venues[key].name.toUpperCase());
}
function showMovebook() {
  const f = fighters[selectedBase("player")];
  $("move-title").textContent = selectedDesign("player")?.name ?? f.name;
  $("move-stance").textContent =
    motion[selectedDesign("player")?.motion ?? f.id].name +
    " · " +
    f.archetype +
    ". On a clean first hit, centre the stick and use Guard + Punch or Kick for a second attack. Punch opens a check hook or switch cut. Kick opens a corkscrew uppercut or pendulum kick. In a grapple, Punch keeps throwing hand strikes and Kick drives a knee. Throw or Action commits to a throw; steer to choose the route. Run + Grab whips toward the ropes. F (R3 or Lift / Gear) lifts a held or downed opponent. Steer, then Punch or Kick to release the carry. Land three inside strikes, then use Throw or Action for a chain finish. F beside loose gear starts a pickup. Punch sweeps, Guard + Punch swings overhead, and Kick or Throw releases it along your aim. Shove with H. From behind, a chair shove can seat your rival. Climb with R at a table, pallet, stack, rail, steps or a marked wall, cage or oak. Steer up, down or sideways. Aim and Jump to transfer, hold Guard to defend the top, or centre the stick and Jump for a crossbody. Grab to pull down a climber. Dodge early to escape the chair or roll clear of an incoming dive. Drop with E or F to wrestle again. R (LT or Corner) calls a turnbuckle whip. Punch or Kick commits to the rush. The attacker can Dodge early to stop short. The defender can Dodge late to slip the splash. Against a standing strike, steer perpendicular to the attack and Dodge just before impact, then Punch, Kick or Grab. When held, Guard + Grab reverses control up to twice. Dodge in your grip to switch behind. In local singles, tap Grab again to throw or use Guard + Grab to let go. Guard + Action chooses a front takedown. From behind, look for Riverbend clutch before pressing Guard + Action. H or More → Headbutt calls a headbutt. At 75 hype, Action in a tie-up calls " +
    f.signature +
    ".";
  const book = $("move-tables");
  book.replaceChildren();
  const axes = [
    [0, 0],
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const strikes = document.createElement("table");
  strikes.createCaption().textContent = "Standing strikes";
  const strikeHead = strikes.createTHead().insertRow();
  for (const label of [
    "Direction",
    "Punch",
    "Kick",
    "Guard + punch",
    "Guard + kick",
  ]) {
    const c = document.createElement("th");
    c.textContent = label;
    strikeHead.append(c);
  }
  const body = strikes.createTBody();
  axes.forEach(([x, z], i) => {
    const row = body.insertRow();
    row.insertCell().textContent = directions[i];
    for (const guard of [false, true])
      for (const act of ["punch", "kick"])
        row.insertCell().textContent =
          moves[standingStrike(f.id, { x, z, guard, act })].displayName;
  });
  book.append(strikes);
  const aimedTip=document.createElement("p");
  aimedTip.textContent="In local singles, hold Up (W or ↑) + Kick for a higher strike, or Down (S or ↓) + Kick for a low kick or sweep. Distance chooses the move; each tap keeps the direction you held when you pressed it. Running and jumping have their own kicks.";
  book.append(aimedTip);
  const pressureTip=document.createElement("p");
  pressureTip.textContent="In matches, tap Punch or Kick with a neutral stick for range assistance. Change levels twice in three clean hits for Aftershock. A miss or block breaks the run. Answer a plain block or miss with a fast hit for Riposte. Look for the gold timer. With 75 hype, tap Action to start a standing signature. Tap again during Pursue to step in for four stamina. A defender can guard or dodge.";
  book.append(pressureTip);
  const throws = document.createElement("table");
  const throwKey=Object.keys(input.keys).find(key=>input.keys[key]==="throw")?.replace(/^(Key|Digit)/,"");
  throws.createCaption().textContent = "Front grip · Throw"+(throwKey?" ("+throwKey+")":"")+" or Action · authored routes";
  const throwHead = throws.createTHead().insertRow();
  for (const text of ["Direction", "Throw / Action"]) {
    const th = document.createElement("th");
    th.textContent = text;
    throwHead.append(th);
  }
  const throwBody = throws.createTBody();
  axes.forEach(([x, z], i) => {
    const row = throwBody.insertRow();
    row.insertCell().textContent = directions[i];
    row.insertCell().textContent = moves[throwChoice(f.id, {x,z,guard:false,act:"action"})].displayName;
  });
  const throwNote = document.createElement("p");
  throwNote.textContent = "These are the front-grip starting routes. Position, nearby objects and recent moves can select a better legal throw. Action uses the signature when hype is ready; Throw keeps a normal release. Guard + Throw selects a takedown, or an arm drag when steering across the opponent. From behind, Throw uses a German suplex with a neutral or retreating stick, a full nelson slam toward the opponent, or an Olympic slam across them. In a two-person match inside the ring, use Guard + Action from behind when Riverbend clutch is available. Brawls exclude the hold. Punch and Kick remain inside strikes.";
  book.append(throws,throwNote);
  const rack=document.createElement("table");
  rack.createCaption().textContent="Shoulder carry · Lift from a tie-up (F / R3)";
  const row=rack.createTHead().insertRow();
  for(const name of ["Button","Release","With Guard"]) {
    const cell=document.createElement("th");
    cell.textContent=name;
    row.append(cell);
  }
  const rows=rack.createTBody();
  for(const [i,button] of ["Punch","Kick","Grab","Action"].entries()) {
    const row=rows.insertRow();
    row.insertCell().textContent=button;
    for(const index of [i,i+4])row.insertCell().textContent=moves[landings[index].id].displayName;
  }
  const note=document.createElement("p");
  note.textContent="Steer to aim. Change your choice during the lift or cancel it with Dodge. If lifted, press Grab on green to slip free. Guard + Grab takes the back for 16 stamina.";
  book.append(rack,note);
  const groundBook=document.createElement("table");
  groundBook.createCaption().textContent="Ground combat · beside a downed opponent";
  const groundHead=groundBook.createTHead().insertRow();
  for(const label of ["Position / button","Move"]) {
    const cell=document.createElement("th");cell.textContent=label;groundHead.append(cell);
  }
  const groundRows=groundBook.createTBody();
  const effort=(id,label=matActions[id].name)=>label+" · "+matActions[id].cost+" stamina";
  for(const [button,move] of [
    ["Punch",effort("elbow_drop")],["Kick",effort("leg_drop")],
    ["Guard + Kick",effort("head_plunge")],["Guard + Punch",effort("mount","Mount (pounce)")],
    ["Mounted Punch / Kick","Head strike / body hook on the next beat"],
    ["Local singles · Throw beside a downed rival","Neutral for hammerfist, left or right for heel stomp, up or down for double fist"],
    ["Local Open Rules · Slam beside a downed opponent","Stomp, knee drop, seated kick or rolling elbow by direction"],
    ["Open Rules · mounted Slam / Headbutt","Elbow / headbutt when the strike is available"],
    ["Guard + Grab after a mounted block","Bridge to your feet for 9 stamina"],
    ["Grab near their head",effort("hair_drag")],["Ringside Grab beside their boots",effort("pull_out")]
  ]) {
    const row=groundRows.insertRow();row.insertCell().textContent=button;row.insertCell().textContent=move;
  }
  const groundNote=document.createElement("p");
  groundNote.textContent="Wait for a clear landing and enough stamina. Step close for a lift. Jump / Pin covers when a pin is legal. Otherwise Jump can mount from the same ground position. Dodge or Action early to roll clear. Hold Guard against an impact. Grab during a drag, or between mounted punches, to escape. Dodge is in More on the on-screen pad. Play On the mat or Under the ropes in Training camp.";
  book.append(groundBook,groundNote);
  const list = document.createElement("p");
  list.textContent =
    "Strike chain · " +
    f.style.chain.map((id) => moves[id].displayName).join(" → ") +
    "   /   Kicks · " +
    f.kicks.map((id) => moves[id].displayName).join(", ");
  book.append(list);
  const title = document.createElement("h3");
  title.textContent = "Confirmed-hit combos";
  book.append(title);
  const combos = document.createElement("p");
  combos.textContent = Object.entries(recipesFor(currentRules))
    .map(([code, r]) => code + " · " + r.name)
    .join("   /   ");
  const links = document.createElement("p");
  links.textContent = "Leave the stick centered after a hit. PP · Railroad Cross / PK · Step-in Boot / KP · Riverside Shovel Hook / KK · Ridgeline Round Kick. A miss or block breaks the string. At the top rope, press Grab for a Skyline Frog Splash.";
  const variants=document.createElement("p");
  variants.textContent="Local Open Rules: confirmed strings can finish with a fitting alternate strike. Center the stick to use adaptive endings; direction, Guard and Run retain deliberate calls.";
  const localCombos=document.createElement("p");
  localCombos.textContent="Open Rules extensions · "+Object.entries(recipesForMatch({version:currentRules},true)).filter(([code])=>!recipesFor(currentRules)[code]).map(([code,r])=>code+" · "+r.name).join("   /   ");
  book.append(links,combos,variants,localCombos);
  $("move-list").showModal();
}
let cornerRequest = 0;
async function readCorner() {
  const request = ++cornerRequest,
    key = $("corner-lesson").value;
  $("corner-note").textContent = lessons[key].tip;
  $("corner-source").textContent = "Playbook · checking the corner";
  try {
    const response = await fetch("/api/corner?v=2&lesson=" + key, {
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error();
    const note = await response.json();
    if (request !== cornerRequest) return;
    $("corner-note").textContent = note.text;
    $("corner-source").textContent = note.source;
  } catch {
    if (request === cornerRequest) $("corner-source").textContent = "Playbook";
  }
}
function openCorner(report = { lesson: "combos", line: "" }) {
  $("corner-lesson").value = report.lesson;
  $("corner-summary").textContent = report.line;
  $("corner-panel").showModal();
  readCorner();
}
function resetShot(){
  if(arena){arena.snap=true;arena.poseTick=null;arena.lastShot=null;}
}
const filmTools=transport(()=>showing,resetShot,openReel);
const replayFeedback=installReplayFeedback({
  agent:!!gameplayEvidence,measure:cameraEvidence,freeze:filmTools.freeze,restore:resetShot,
  current:()=>showing && !graphicsBlocked && !runtimeBoundary.failure && !replayPlayback?.expired() ? {
    shot:showing,clip:highlights.best,frame:highlights.at(showing.tick),
    online:!!ws,quality:arena.quality,reduced:!!settings.reduced,blood:!!blood,
    build:typeof __FRWF_LAB_REVISION__==="string"?__FRWF_LAB_REVISION__:"",
    deadline:replay?.expiresAt??resultReplayDeadline
  }:null,
  draw:(tick,angle)=>{
    const clip=highlights.best;
    resetShot();
    drawArena(highlights.at(tick),1/60,{...clip.event,frames:clip.frames,reviewAngle:angle,freeze:true,scene:showing.scene});
    return arena;
  }
});
installStudio(storage,()=>{
  setImpactVolume(audioCtx,studio.hitMix);
  resetShot();
});
const rememberBooking=installSeedBook(storage,options=>play(options,null,null,null,null,{recordedBooking:true}));
async function openReel(scene,shot){
  if(!scenes.includes(scene))return;
  const token=beginView();
  if(token===null)return;
  try{
    const a=await getArena();
    if(!a||token!==epoch)return;
    const {game,film}=makeReel(scene);
    await a.setCard(game.options.ids,game.options.venue,game.options.designs);
    if(token!==epoch)return;
    match=game;highlights=film;restoreOverlay=leave;
    $("hud").hidden=true;
    openImpact(scene,shot);
  }catch(e){problem(e,token);}
}
$("review-desk").onclick=()=>openReel("dale");
function openImpact(scene,shot) {
  if(!scenes.includes(scene))scene=null;
  const clip = highlights.best;
  if (!clip || !restoreOverlay) return;
  paused = true;
  pwa?.refresh();
  input.clear();
  $("game").classList.remove("clean-feed");
  showing = filmTools.start(clip,scene,shot);
  syncFrameCapture();
  music.pause();
  crowd.pause();
  startAudio();
  arena.snap = true;
  arena.poseTick = null;
  $("overlay").hidden = true;
  $("replay-name").textContent = clip.event.label;
  $("exit-highlight").textContent =
    scene?"Match desk":match.phase === "result" ? "Back to result" : "Back to pause";
  $("replay-strip").hidden = false;
}
function closeImpact() {
  replayFeedback.close(false);
  if (!showing) return;
  $("game").classList.remove("clean-feed");
  if(sound)muteEffects(audioCtx);
  if(showing.scene){leave();return;}
  showing = null;
  $("replay-strip").hidden = true;
  syncFrameCapture();
  arena.snap = true;
  arena.poseTick = null;
  drawArena(match, 1 / 60);
  paintHud();
  restoreOverlay?.();
}
function runGauntlet() {
  if(pwa && !pwa.canNavigate())return;
  const id = $("player").value,
    base = selectedBase("player"),
    run = readGauntlet(gauntlets[id]);
  if (run.corner) {
    switchPage("game");
    $("hud").hidden = true;
    const branch = run.stage === 1;
    overlay(
      "MIDNIGHT GAUNTLET · LOCKER ROOM",
      "Your corner",
      Math.ceil(run.hp) +
        " HP · " +
        Math.floor(run.hype) +
        " hype · " +
        (branch ? "Choose the second booking." : nextBilling(base, run)),
      [
        [
          branch ? "Tape up · Backstage Brawl (+30 HP)" : "Tape up (+30 HP)",
          () => enter("tape"),
        ],
        [
          branch
            ? "Play to the crowd · Dome sprint (+32 hype)"
            : "Play to the crowd (+32 hype, +8 HP)",
          () => enter("crowd"),
        ],
        ["Match desk", leave],
      ],
    );
    return;
  }
  function enter(choice) {
    gauntlets[id] = chooseCorner(run, choice);
    storage.set("gauntlets", gauntlets);
    runGauntlet();
  }
  play(
    {
      ...card("singles"),
      ...gauntletCard(base, run),
      designs: [selectedDesign("player"), null],
    },
    null,
    { id, stage: run.stage, gauntlet: true },
  );
}
function runSeason(){
  const id=$("player").value,base=selectedBase("player");
  const season=readSeason(seasons[id]);
  if(beginView()===null)return;
  $("hud").hidden=true;
  const choices=bookings(base,season).map(booking=>[bookingLabel(booking,season),()=>play({...card("singles"),...booking,designs:[selectedDesign("player"),null]},null,{id,season:true,booking})]);
  overlay("RIVALRY SEASON · BOUT "+(season.bouts+1),season.champion?"Defend your belt":season.points===6?"Championship match":"Choose your opponent",
    seasonLine(season)+(season.last?" · Last opponent "+fighters[season.last].name:" · Reach six points for a title shot."),[...choices,["Match desk",leave]]);
}
function runCircuit() {
  const id = $("player").value,
    { stage } = readRun(runs, id);
  play(
    {
      ...card("singles"),
      ...circuitCard(selectedBase("player"), stage),
      format: "standard",
      designs: [selectedDesign("player"), null],
    },
    null,
    { id, stage },
  );
}
function overlay(kicker, title, description, actions = []) {
  $("overlay").classList.remove("match-result");
  $("overlay").classList.toggle("venue-load", title === "Loading the card");
  $("overlay").classList.toggle("victory",!!match?.result&&!ws&&!replay&&match.options.mode!=="training"&&match.result.winner!=null&&!settings.reduced);
  $("overlay-kicker").textContent = kicker;
  $("overlay-title").textContent = title;
  $("scorecard").hidden=true;
  $("overlay-text").textContent = description;
  $("overlay-actions").replaceChildren();
  actions.forEach(([label, fn]) => {
    const b = document.createElement("button");
    b.className = "overlay-action";
    b.textContent = label;
    b.onclick = fn;
    $("overlay-actions").append(b);
  });
  $("overlay").hidden = false;
}
function switchPage(page) {
  if(pwa && !pwa.canNavigate()&&page!=="desk")return false;
  screen = page;
  updateGraphicsNotice();
  if (page !== "game") {
    replayFeedback.close(false);
    $("game").classList.remove("clean-feed");
    showing = null;
    $("replay-strip").hidden = true;
  }
  $("desk").hidden = page !== "desk";
  $("archive").hidden = page !== "archive";
  $("game").hidden = page !== "game";
  // Keep covered navigation out of keyboard and assistive-technology focus.
  document.querySelector(".mast").inert = page === "game";
  document
    .querySelectorAll("[data-page]")
    .forEach((b) => b.classList.toggle("current", b.dataset.page === page));
  pwa?.refresh();
  return true;
}
function leave() {
  retireCombatLearning();
  suspendCombatLiveness();
  closeLocalReservations();
  runtimeBoundary.clear();
  closeGym();
  epoch++;stopPresentation();
  arena?.retireCard?.();
  if (ws) {
    roomPresentation.reset();
    ws.close();
    ws = null;
  }
  saveGroundPosition();ground?.close();
  ground = null;groundOwner=null;
  arenaWalk=null;arenaWalkCard=null;
  match = null;
  replay = null;replayCapture=null;replayPlayback=null;resultReplayDeadline=null;
  recording=[];highlights=new Highlight();showing=null;restoreOverlay=null;
  takeover=chances=null;story=null;
  input.clear();
  music.pause();
  crowd.pause();
  if(sound)muteEffects(audioCtx);
  paused = false;
  credit = 0;
  switchPage("desk");
  updateCard();
}
function cardCast(value = mode) {
  const fields=seatFields.slice(0,roomFormat(value)?.size??(value==="tag"?4:2));
  const ids=fields.map(selectedBase);
  if (value === "royale")
    ids.push(
      ...roster
        .filter((f) => unlocked(f, flags) && !ids.includes(f.id))
        .slice(0, 2)
        .map((f) => f.id),
    );
  return {ids,designs:fields.map(selectedDesign)};
}
function prefetchDesk() {
  if(deskPrefetch&&screen==="desk")deskPrefetch.request(cardCast());
}
function card(value = mode) {
  return {
    ...cardCast(value),
    format: value === "brawl" ? "brawl" : $("format").value,
    venue: value === "walk" ? "dome" : $("venue").value,
    mode: value === "brawl" ? "singles" : roomFormat(value)?.mode??value,
    ...(!["training","ground"].includes(value)?{adrenaline:{...settings.adrenaline}}:{}),
    ...(["singles","training","brawl"].includes(value)&&settings.movementTuning?{movementTuning:{...settings.movementTuning}}:{}),
    ...($("discipline").value!==""?{discipline:Number($("discipline").value)}:{}),
    difficulty: $("difficulty").value,
    drill: $("drill").value,
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
  };
}
function hud(m) {
  lines.length=0;
  adrenalineBadges.length=0;
  $("game").toggleAttribute("data-reduced",!!settings.reduced);
  $("daily-live").hidden=!campaign?.daily || !!ws || !!replay;
  $("race").hidden=!m.race;
  if(m.race)$("race").style.setProperty("--race-color","#"+targets[m.options.contract].color.toString(16).padStart(6,"0"));
  $("fighters-hud").replaceChildren();
  for (const f of m.players) {
    const box = document.createElement("div");
    box.className = "fighter-ui";
    box.innerHTML =
      '<span class="hud-tag"></span><span class="defense-badge" hidden></span><h3></h3><div class="meter"><b></b><i></i></div><div class="meter stam"><i></i></div><span class="fighter-stats"></span>';
    box.querySelector(".hud-tag").textContent =
      f.slot === seat
        ? "PLAYER " + (seat + 1)
        : ws || m.options.mode === "online"
          ? "PLAYER " + (f.slot + 1)
          : rivalNames[f.cornerStyle]??"CPU " + f.slot;
    if (m.options.mode === "tag")
      box.querySelector(".hud-tag").textContent =
        (f.slot % 2 === 0 ? "RED CORNER" : "BLUE CORNER") +
        (f.slot === seat ? " · YOU" : "");
    const name=displayName(f);
    const stamina=box.querySelector(".stam");
    stamina.setAttribute("role","meter");
    stamina.setAttribute("aria-label",name+" stamina");
    stamina.setAttribute("aria-valuemin","0");
    stamina.setAttribute("aria-valuemax","100");
    box.querySelector("h3").textContent = mobile.matches ? name.replace(/\s*[“"][^”"]*[”"]\s*/," ") : name;
    box.classList.toggle("long-name",name.length>20);
    box.querySelector("h3").title = name;
    box.classList.toggle("your-seat",seat===f.slot);
    if(f.slot===seat && !ws && !replay && m.options.mode!=="training" &&
       dailyLog?.cleared===dailyCard(f.id).day)
      box.classList.add("crowned");
    if(f.slot===seat && !ws && !replay && storage.get("encore",0)===dailyCard(f.id).day) {
      box.querySelector(".hud-tag").textContent+=" · ★ SECOND WIND";
    }
    lines.push(attachScore(box));
    adrenalineBadges.push(attachAdrenalineBadge(box));
    $("fighters-hud").append(box);
  }
  $("venue-name").textContent =
    (excursion?.cup
      ? "Federation Cup · "
      : campaign?.gauntlet
        ? "Midnight Gauntlet · " + (campaign.stage + 1) + "/4 · "
        : "") + venues[m.options.venue].name;
}
function standingPrompt(m, which) {
  const c = m.standCount,
    beat = Math.floor(c.age / 60),
    offset = c.age % 60;
  if (c.defender !== which || m.players[which].comeback)
    return "Standing ten-count · " + beat + " / 10";
  const cue =
    beat >= 2 && offset >= 36 && offset <= 52 && c.lastBeat !== beat
      ? "ACTION NOW"
      : "Wait for the beat";
  return cue + " · " + c.beats + "/3 to rise · count " + beat;
}
function paintFall(m) {
  const card = $("fall-card");
  card.hidden = !m.intermission;
  if (card.hidden) return;
  const age = m.tick - m.intermission.t;
  const {slot,method} = m.intermission;
  label($("fall-winner"), displayName(m.players[slot]) + " · " + method);
  label($("fall-score"), m.score.join(" – "));
  card.dataset.seat = String(slot);
  // Only conceal the cut back to the centre, with a beat to see both
  // wrestlers again before controls go live on the shared clock.
  card.style.opacity = Math.max(0, Math.min(1, age / (resetAt / 2), (fallBreak - age - 18) / 20));
}

function paintCounter(response) {
  label($("coach"),response.cue);
  if (response.drag!==undefined && !replay) {
    label(padLabels.slam,response.slam??"Slam");
    padLabels.slam.classList.toggle("set",!!response.caught);
    if(response.drag)label(padLabels.grapple,"Drag");
  }
  label(padLabels.kick,response.kick==="Crescent"?"High":response.kick);
  label(padLabels.punch,response.punch==="Uppercut"?"Upper":response.punch);
}

// The second thumb can land between simulation ticks. Update the targets
// on the stick event even while the next arena frame is being rendered.
function previewCounter() {
  if (!match || paused || replay || $("game").dataset.parry!=="reply") return;
  const p=match.players[seat];
  if (!p?.guardContact?.parry && !p?.guardContact?.evaded) return;
  const reply=parryAdvice(match,p,input.keys,mobile.matches,cleanInput(input.aim));
  if (reply?.stage==="reply") paintCounter(reply);
}

function retireCombatLearning() {
  combatLearning.start(null);
  const indicator=$("combat-learning-status");
  indicator.hidden=true;indicator.textContent="";indicator.title="";
}
function paintCombatLearning(m=match) {
  const state=combatLearning.status(m),indicator=$("combat-learning-status");
  indicator.hidden=!state.active;
  if(state.active){label(indicator,state.label);indicator.title=state.detail;}
}
function paintGuardWarning(m,p,floor) {
  const padRoot=$("game");
  const windup=ws||replay||floor||!mobile.matches?"":visibleWindup(m,p);
  if(windup){
    if(padRoot.dataset.windup!==windup)padRoot.dataset.windup=windup;
  }else if(padRoot.hasAttribute("data-windup"))padRoot.removeAttribute("data-windup");
}
function paintHud(m = match) {
  if (!m) return;
  paintCombatLearning(m);
  paintFall(m);
  if(m.race) {
    const {task,goal}=targets[m.options.contract];
    const [home,away]=m.race.scores;
    label($("race-call"),home===away && home>=goal?"Tied · Next point wins":
      m.options.contract==="levels" && m.race.seen[0].length?
        "Need "+["head","body","leg"].filter(z=>!m.race.seen[0].includes(z)).join(" + "):task);
    for(const [i,id] of ["home-points","away-points"].entries()) {
      label($(id),String(m.race.scores[i]));
      $(id).classList.toggle("scored",m.tick-m.race.last[i]<26);
    }
  }
  if(!$("daily-live").hidden && campaign?.daily)
    label($("daily-live"),progressLine(campaign.daily,campaign.progress,m.players[0]));
  const reserve = reserveTicks(m);
  $("reserve").hidden = !reserve;
  if (reserve) label($("reserve"), "Safe "+Math.ceil(reserve/60));
  $("tally").hidden = !mobile.matches || !countsFalls(m.options.format);
  if (!$("tally").hidden) label($("tally"), m.score.join("–"));
  m.players.forEach((p, i) => {
    const el = $("fighters-hud").children[i];
    if (!el) return;
    lines[i]?.(p);
    const boosted=adrenalineBadges[i]?.(m,p)??false;
    const defense=defenseBadge(m,p);
    const badge=el.querySelector(".defense-badge");
    if(badge.textContent!==defense){
      badge.textContent=defense;
      badge.hidden=!defense;
      badge.dataset.state=defense==="Guard up"?"held":defense==="Guard broken"?"broken":"response";
    }
    const meters = el.querySelectorAll("i");
    meters[0].style.transform = "scaleX(" + p.hp / 100 + ")";
    // A trailing white segment shows exactly the health spent on recent
    // hits. Sampling event time keeps this correct after a seek or reconnect.
    let trail=0, kind="";
    for (const event of m.events) {
      if (event.defender!==i || !["hit","block"].includes(event.outcome)) continue;
      const age=m.tick-event.t;
      if (age<0 || age>39) continue;
      trail+=event.loss*Math.min(1,(39-age)/22);
      if (age<11) kind=event.outcome;
    }
    el.querySelector(".meter b").style.transform="scaleX("+Math.min(1,(p.hp+trail)/100)+")";
    if (el.dataset.impact !== kind) el.dataset.impact=kind;
    const cap=balance.stamina.baseCap+(p.stats??fighters[p.id].stats).stamina*balance.stamina.statScale;
    const reserve=Math.max(0,Math.min(1,p.stamina/cap));
    meters[1].style.transform="scaleX("+reserve+")";
    const meter=meters[1].parentElement,percent=String(Math.round(reserve*100));
    if(meter.getAttribute("aria-valuenow")!==percent){
      meter.setAttribute("aria-valuenow",percent);
    }
    const staminaText=boosted?"Fatigue immunity active":"Stamina "+percent+"%";
    if(meter.title!==staminaText){meter.title=staminaText;meter.setAttribute("aria-valuetext",staminaText);}
    // An opening hit often spends less than one point of health.
    const hp=m.version>=31 && p.hp>99 && p.hp<100?p.hp.toFixed(1):Math.ceil(p.hp);
    const condition=m.version>=39&&!p.eliminated?fighterCondition(p).caption:"";
    const note=condition?" · "+condition:"";
    const stats=el.querySelector(".fighter-stats");
    if(stats.title!==condition)stats.title=condition;
    const compactCondition=condition.replace("Low reserve","Tired").replace("Left leg hurt","L leg hurt").replace("Right leg hurt","R leg hurt");
    label(stats,p.eliminated
      ? "Eliminated"
      : mobile.matches ? hp+" HP · "+Math.floor(p.hype)+" HYPE"+(compactCondition?"\n"+compactCondition:"")
      : hp +
        " HP   ·   " +
        Math.floor(p.hype) +
        " HYPE" +
        (m.version >= 2 ? " · " + Math.round(p.poise) + " BAL" : "") +
        (countsFalls(m.options.format) ? " · " + m.score[i] + " FALLS WON" : "") + note);
  });
  const sec =
    m.options.format === "brawl"
      ? Math.floor(m.tick / 60)
      : Math.ceil(Math.max(0, m.limit - m.tick) / 60);
  label($("clock"),Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"));
  const heat = crowdHeat(m.events, m.tick);
  label($("crowd-call"),
    excursion && !excursion.cup && m.houseSpots?.includes(seat)
      ? "House spot earned · " + houseSpots[m.options.venue].name
      : crowdCall(heat));
  const event = m.events.at(-1);
  if (event && event.n > eventsSeen) {
    const fresh = m.events.filter((e) => e.n > eventsSeen && m.tick - e.t < 24);
    eventsSeen = event.n;
    if((!gym || gym.practice) && !replay && !settings.reduced && !document.hidden) {
      optionalFeedback.run("haptics",()=>runtimeBoundary.stage("haptics",()=>{
        const contact=chooseImpactHaptic(fresh,seat,m.tick);
        if(contact)input.rumble(contact);
      }));
    }
    if(sound && audioCtx && !graphicsBlocked && !document.hidden)optionalFeedback.run("audio",()=>runtimeBoundary.stage("audio",()=>{
      if(soundEvents(audioCtx,fresh,audioCtx.currentTime,m.options.venue,
         combatTrace?(n,cueAt,voices)=>combatTrace.audio(n,cueAt,voices,performance.now()):undefined)) {
        crowd.volume = Math.min(0.9, 0.3 + heat * 0.006);
        crowd.currentTime = 0;
        crowd.play().catch(() => {});
      }
    }));
  }
  const splashRecovery = event?.type === "splash" && m.players[event.slot]?.mode === "stun";
  const feed = $("feed");
  // Name called strikes in live matches so the player can learn a sequence.
  const training = m.options.mode === "training";
  const feedback = event && m.tick-event.t<(training ? 48 : 29);
  const contact = feedback && feedContact(m,seat);
  const kind = contact ? (contact.outcome==="hit" && contact.defender===seat ? "taken" : contact.outcome) : "";
  if (feed.dataset.outcome!==kind) feed.dataset.outcome=kind;
  const quiet = (!training && !event?.aerialCatch && ["lift","grip","chain-slam"].includes(event?.type)) ||
    (m.pin && (m.pin.defender===seat || m.pin.attacker===seat) && ["cover","count"].includes(event?.type));
  const named=contact && (contact.move==="headbutt" || strikes[contact.move] || throws[contact.move] ||
    contact.mountFinish || contact.mat && contact.outcome==="hit" || event.type==="combo");
  const concise = m.version<31 && !training && contact && !named ? exchangeLabel(contact,seat).split(" · ")[0] : null;
  label(feed,!feedback || quiet ? "" : concise ?? (splashRecovery ? "Corner splash · recovering" :
    contact ? exchangeLabel(event.type==="combo" && event.slot===contact.attacker ? {...contact,label:event.label} : contact,seat) :
    event.type==="lift" ? "Lift · "+event.label : event.label));
  const p = m.players[seat] ?? m.players[0],
    d = (archivedTraining(m.version)?.drills??drills)[m.options.drill];
  const decision=inputCaption(p,m.tick,event?.t??-1);
  if(decision && !replay)label(feed,decision);
  const overflow=!replay&&inputOverflowCaption(input.rejected,performance.now());
  if(overflow)label(feed,overflow);
  if(feedback && event.type==="apron" && m.players[event.slot])
    label(feed,fighters[m.players[event.slot].id].name+" · Hanging on");
  if(combatTrace && contact && contact.attacker===seat && combatTrace.needsHud(contact.n)){
    const visible=!quiet&&!splashRecovery&&!decision&&!overflow&&event.type!=="apron"&&
      !document.hidden&&!!feed.textContent&&!!feed.getClientRects().length&&getComputedStyle(feed).visibility==="visible";
    combatTrace.hud(contact.n,feed.dataset.outcome,visible,performance.now());
  }
  const range = Math.min(
    ...m.players
      .filter((o) => o !== p && !o.eliminated)
      .map((o) => Math.hypot(p.x - o.x, p.z - o.z)),
  );
  label($("range"),m.options.mode === "training" ? range.toFixed(1) + " m" : "");
  const spot = partnerSpot(m, p);
  const path = p.mode==="carrier" && landingPath(p);
  const carryLanding = path && landingAt(m,path.x,path.z,p.outside,path.angle);
  const contextualTarget=m.version>=39?previewContextTarget(m,p,input.aim):nearest(m,p);
  const gear = heldPiece(m, p.slot),
    loose = p.mode === "ready" && !(m.version>=39&&objectLiftPriority(m,p,contextualTarget)) && loosePiece(m, p);
  const armed=!!gear && equipped(m) && !replay;
  $("game").classList.toggle("armed",armed);
  const objectGuide=objectContext(m,p,contextualTarget,input.aim.guard,input.aim);
  const arenaGuide=arenaContextAdvice(m,p,contextualTarget,input.aim.guard,input.aim);
  $("coach").textContent =
    m.version >= 6 && canFeint(p) && !gear
      ? "Punch now to break the taunt · Hold Guard for a body shot"
      : enteringCover(m.pin) && [m.pin.attacker, m.pin.defender].includes(seat)
      ? "Lateral press · Watch for the count"
      : p.mode === "carrier"
      ? "Carry · steer to land on " +
        (carryLanding === "table"
          ? "Table"
          : (equipment[carryLanding]?.name ?? "floor")) +
        " · Punch to powerbomb · Kick to slam"
      : p.mode === "carried"
        ? canWriggle(p.age)
          ? "GRAB NOW · Slip the carry"
          : "Carried · watch for the escape"
        : p.mode === "perched" && m.version >= 4
          ? "Top rope · Punch elbow / Kick missile / Jump crossbody"
          : p.gripLink
            ? m.version>=39 ? "Combo clinch · Action or Throw for your chain finish" : "Combo clinch · Punch or Kick for your chain finish"
            : p.mode === "grip" && m.options.drill === "wreckage"
              ? "Lift / Gear (F or R3) · shoulder the opponent"
              : p.mode === "ready" && gear
                ? equipment[gear.kind].name +
                  " · Punch to sweep · Guard + Punch for overhead · Kick to throw · Guard + Gear to set down"
                : loose && !spot && m.options.mode !== "training"
                  ? "Action or Gear · pick up " +
                    equipment[loose.kind].name
                  : spot
                    ? spot.kind === "save"
                      ? "ACTION · Break the cover on your partner"
                      : "ACTION · Join your partner for a tandem powerbomb"
                    : p.mode === "apron"
                      ? apronWindow(p.age)
                        ? "ACTION NOW · Pull yourself back in"
                        : "Hang on · wait for the rope-save cue"
                      : p.mode === "over-rope"
                        ? "Over the top · get ready to catch the ropes"
                        : p.mode === "grip" &&
                            m.options.mode === "royale" &&
                            venues[m.options.venue].ring
                          ? "Elimination whip · press Corner (R / LT)"
                          : m.standCount
                            ? standingPrompt(m, seat)
                            : p.mode === "rush" && m.version>=39
                              ? p.rush?.check ? "Pulling up" : checkOnPress(m,p) ? "Dodge · Stop short of the pads" : "Corner splash"
                            : p.mode === "cornered"
                                ? slipOnPress(m,p)
                                  ? "DODGE NOW · Slip the splash"
                                  : "Cornered · Watch the incoming rush"
                                : m.players.some(
                                      (o) =>
                                        o.mode === "cornered" &&
                                        o.target === seat,
                                    ) && p.mode === "ready"
                                  ? "Punch or kick · Commit to the corner splash"
                                  : m.options.mode === "training"
                                    ? d.title +
                                      "  " +
                                      m.progress +
                                      "/" +
                                      d.goal +
                                      "   ·   " +
                                      (p.mode === "grip"
                                        ? m.options.drill === "corner"
                                          ? "Tie-up secured. Press Corner (R or LT)."
                                          : m.version>=39 ? "Tie-up secured. Punch or Kick inside · Action or Throw to finish." : m.version>=30 ? "Tie-up secured. Guard + Punch or Kick inside · Release Guard and tap Punch or Kick to throw." : "Tie-up secured. Choose a direction + Punch, Kick or Grab."
                                        : d.instruction)
                                    : p.mode === "whipped"
                                      ? "Off the ropes · Punch or kick close to the opponent for a return strike"
                                      : p.mode === "perched"
                                        ? "Top rope · Punch or kick to dive, Action to climb down"
                                        : p.outside
                                          ? "Ringside · Move toward the ropes and press Action to re-enter"
                                          : p.mode === "grip"
                                            ? m.version>=39 ? "Tie-up · Punch or Kick inside · Action to throw · Run + Grab for ropes" : m.version>=30 ?
                                              p.claspAt!=null && m.tick-p.claspAt<gripTicks(m) ? "Clasping · One neutral Punch/Kick books a throw; two quick taps queue inside strikes" :
                                                "Tie-up · Guard + Punch/Kick inside · Neutral Punch/Kick to throw · Run + Grab for ropes" : "Tie-up · Direction + attack to throw · Run + Grab for ropes · R for corner"
                                            : (m.version>=39?liftCounter(m,p)==="open":
                                                p.mode==="thrown" && p.duration>=55 && p.age>=4 && p.age<=12)
                                              ? "Counter the lift · Grapple"
                                              : p.mode === "held"
                                                ? "Grab to escape · Guard + Grab to take control"
                                                : m.players.some(
                                                      (f) =>
                                                        f !== p &&
                                                        f.mode === "down" &&
                                                        !f.eliminated,
                                                    )
                                                  ? m.options.format === "brawl"
                                                    ? "Brawl · give them room, watch the recovery"
                                                    : "Action near a downed opponent to cover"
                                                  : p.hype >= 75
                                                    ? m.version>=39 && p.mode==="ready" && !signatureCue(m,p)?
                                                      "Recover stamina before the finish":"Signature ready · Action at close range"
                                                    : m.tick < 300
                                                      ? "Move with WASD · "+hintKey("punch")+" punch · "+hintKey("kick")+" kick · "+hintKey("grapple")+" grapple · I guard · "+hintKey("action")+" action"
                                                      : "";
  if (m.version >= 6 && venues[m.options.venue].ring && !m.pin) {
    const v = venues[m.options.venue];
    const nearX = Math.abs(p.x) > v.x - .96, nearZ = Math.abs(p.z) > v.z - .96;
    if (p.mode === "ring-out" || p.mode === "ring-in")
      $("coach").textContent = p.mode === "ring-out" ? "Under the ropes" : "Sliding back in";
    else if (p.mode === "ready" && p.outside)
      $("coach").textContent = "Ringside · Action near the apron to return";
    else if (p.mode === "ready" && p.launch)
      $("coach").textContent = "Off the ropes · Punch to strike · Guard to brake";
    else if (p.mode === "ready" && (nearX || nearZ))
      $("coach").textContent = m.version>=39?"Near the ropes · Move closer for exit or corner actions":
        nearX && nearZ ? "Action to climb · Outward + Action to exit" :
        "At the ropes · Action to exit · Run into them to rebound";
  }
  // A pin takes precedence over climbing or exiting at a turnbuckle.
  if (!spot && p.mode === "ready" && canCover(m, p, nearest(m, p)))
    $("coach").textContent = (m.version>=24 ? reserveTicks(m)>0 : hasReserve(m,nearest(m,p))) ?
      "Action to cover · A reserve escape costs them stamina" : "ACTION NOW · Cover the opponent";
  if (timing?.cue && ["ready", "attack", "stun"].includes(p.mode)) {
    const next = m.lastStrike && m.progress < d.goal ? (m.lastStrike==="punch" ? "Kick next" : "Punch next") : d.title;
    label($("coach"), next + "  " + m.progress + "/" + d.goal + " · " + timing.cue);
  }
  const holdCue=(archivedTraining(m.version)?.holdAdvice??holdAdvice)(m,p);
  if(holdCue)label($("coach"),holdCue);
  if (timing && m.runway && !m.lock && !m.pin) {
    const advice=runwayAdvice(m,p,input.keys,mobile.matches);
    if (advice) label($("coach"),m.progress+"/"+d.goal+" · "+advice);
  }
  const tip = guidance(m,p,input.keys,input.aim,contextualTarget);
  const localLandingCalls=!ws&&!gym&&!training&&!replay&&!m.result&&m.version>=39&&m.options.mode==="singles";
  const localGround=!ws&&!replay&&!m.result&&m.version===39&&!!(gym?.openRulesCard||gym?.lesson===freeMountLesson);
  const callsVisible=showCalls(m,p,nearest(m,p),tip,gear,!!replay,localLandingCalls,localGround);
  if (tip.cue && !m.lock && !m.pin && !m.standCount && !timing) label($("coach"),tip.cue);
  const aim = touchAdvice(m,p,tip,{gear,loose,spot,guard:input.aim.guard,coach:$("coach").textContent,
    waiting:!ws && !replay && !m.tick && m.options.mode!=="training"});
  const axes=p.guardContact?.parry || p.guardContact?.evaded ? cleanInput(input.aim) : undefined;
  const carry=carryAdvice(m,p,input.keys,mobile.matches,input.axes?.guard,carryLanding);
  // The timed slip is reachable without opening More: the same Slip
  // control that sits beside Dodge in the tray is surfaced in the
  // primary cluster for exactly the frames the local player is
  // carried, and lit while the wriggle window is open. Both buttons
  // send the one grapple command the authority already accepts.
  const slipLive=mobile.matches && !!carry && p.mode==="carried";
  for(const el of [$("tray-slip"),$("slip-context")]){
    if(!el)continue;
    if(el.hidden===slipLive)el.hidden=!slipLive;
    el.classList.toggle("urgent",slipLive && !!carry.urgent);
  }
  const response=carry??parryAdvice(m,p,input.keys,mobile.matches,axes);
  const reply=response?.stage==="reply";
  const inside=tip.tie && p.mode==="grip" && (m.version>=39 || input.aim.guard && !p.gripLink &&
    (!p.gripSpent || p.inside || p.insideLink?.until>=m.tick));
  padLabels.grapple.classList.toggle("urgent",!!tip.counter);
  if (!reply) {
    if (response || (mobile.matches && aim)) label($("coach"),response?.cue ?? aim.cue);
    label(padLabels.kick,inside?"Knee":carry?.kick??tip.kick??"Kick");
    label(padLabels.punch,inside?"Inside":carry?.punch??tip.punch);
  }
  $("game").dataset.parry=response?.stage??"";
  if(response?.stage)$("coach").style.setProperty("--remaining",Math.round(response.fill*100)+"%");
  const primary=m.version>=21;
  const action=primary && contextualChoice(m,p,contextualTarget,{...input.aim,act:"action"});
  const jump=primary && contextualChoice(m,p,contextualTarget,{...input.aim,act:"jump"});
  const actionWord=arenaGuide?.action??(objectGuide?.primary&&action?.word==="Pick up"?objectGuide.primary:
    action?.word==="Action" && !aim?.command ? aim?.word??tip.action : action?.word);
  label(padLabels.action,carry?.action ?? actionWord ?? aim?.word ?? tip.action);
  padLabels.action.dataset.command = primary?"action":carry?.command ?? aim?.command ?? "action";
  padLabels.action.classList.toggle("urgent",!!(arenaGuide?.urgent??action?.urgent??carry?.urgent??aim?.urgent));
  const localControls=!training&&!m.standCount&&(p.mode!=="throw"||callsVisible||gym?.openRulesCard)
    ? localCombatAdvice(m,p,nearest(m,p),input.aim,venues[m.options.venue],canCover,legalLocalSenton,{network:ws,replay,gym},earlyRunRoute)
    : null;
  label(padLabels.jump,localControls?.jump ?? jump?.word ?? (p.mode==="perched"?"Dive":"Jump"));
  padLabels.jump.dataset.command="jump";
  padLabels.jump.classList.toggle("urgent",!!(localControls?.jump==="Senton" || jump?.urgent));
  label(padLabels.grapple,localControls?.grab??carry?.grab??(reply?"Drag":tip.grab));
  label(padLabels.guard,tip.guard);
  padLabels.headbutt.hidden=m.version<31 || !!replay || !!p.climb || !!m.lock;
  $("rough").hidden=m.version<32 || !!replay || !!p.climb || !!m.lock;
  const rowTarget=nearest(m,p);
  const grounded=!gear&&groundRow(m,p,rowTarget,input.aim,localGround);
  const row=grounded||(m.version>=33?moveRow(p,rowTarget):["Kung kick","Smack","Slam","Drag","Headbutt"]);
  const rush=m.version>=38 && !gear?rushLabels(m,p,nearest(m,p),input.aim):{};
  label(padLabels.headbutt,objectGuide?.headbutt??localControls?.headbutt??rush.headbutt??row[4]);
  label(trayHeadbutt,objectGuide?.headbutt??"Headbutt");
  const matThrow=!gear&&!ws&&!replay&&rowTarget?.mode==="down"&&m.options.groundStrikes===groundStrikePolicy
    ?previewMatEntry(m,p,rowTarget,{...input.aim,act:"throw"}):null;
  label(trayThrow,groundStrikes[matThrow?.id]?.label??"Throw");
  const queuedSlam=p.commit??p.pendingPresses?.[0]?.command;
  const slamAim=queuedSlam?.act==="slam"?queuedSlam:input.aim;
  const guardedSlam=p.mode==="grip" && m.options.ringside===ringsidePolicy && !!slamAim.guard;
  const slamOption=!replay?gripSlamOption(m,p,m.players[p.target],payableSlam,moves,guardedSlam):null;
  if(!$("rough").hidden) {
    let i=0;
    for(const [code,act] of Object.entries(extraKeys)) {
      const assigned=Object.keys(input.keys).find(k=>input.keys[k]===act);
      const key=(assigned ?? (input.keys[code]?"":code)).replace(/^(Key|Digit)/,"");
      if(act==="fly")padLabels.fly.hidden=m.version<34;
      const diving=act==="fly" && (grounded?legalLocalSenton(m,p,rowTarget,{...input.aim,act}):
        row[0]==="Leg drop" || p.mode==="attack" && rowTarget?.mode==="down");
      const route=directRoute(m,p,p.mode==="grip"?m.players[p.target]:rowTarget,{...input.aim,act});
      const baseName=act==="fly"?(diving?"Senton":"Fly"):row[i++];
      const name=act==="slam" && guardedSlam ? slamOption?.name??"—" :
        objectGuide?.[act]??route?.label??localControls?.[act]??rush[act]??baseName;
      label(padLabels[act],name);
      if(padLabels[act].dataset.key!==key)padLabels[act].dataset.key=key;
    }
    padLabels.slam.classList.toggle("set",p.mode==="grip");
    padLabels.drag.classList.toggle("set",!!p.haul);
  }
  const traySlam=$("tray-slam");
  traySlam.hidden=!slamOption;traySlam.disabled=slamOption?.enabled===false;
  if(slamOption)label(traySlam,slamOption.name);
  for(const button of document.querySelectorAll("#moves-tray [data-key]")) {
    const code=Object.keys(input.keys).find(k=>input.keys[k]===button.dataset.control)??(button.dataset.control==="slam"&&!input.keys.KeyN?"KeyN":null);
    const key=code?.replace(/^(Key|Digit)/,"")??"";
    if(button.dataset.key!==key)button.dataset.key=key;
  }
  const covering=(p.mode==="ready" || p.mode==="grounded") && !!p.guard;
  padLabels.guard.classList.toggle("guard-active",covering);
  const pressed=String(!!(input.aim.guard||covering));
  if(padLabels.guard.getAttribute("aria-pressed")!==pressed)padLabels.guard.setAttribute("aria-pressed",pressed);
  const groundDefense=!replay && !ws ? groundedDefenseCue(m,p,input.aim.guard||p.guard):null;
  if(groundDefense && groundDefense.kind!=="roll" && tip.kick==="Roll")label(padLabels.kick,"Kick");
  const throwCue=matThrow && !p.guard && tip.mat
    ?((mobile.matches?"More":hintKey("throw")||"Throw")+" · ")+groundStrikes[matThrow.id].label+" · steer to vary":null;
  label($("guard-cue"),groundDefense?.label??throwCue??(tip.mat?(p.guard?"Guard up":"I / RB Guard"):tip.defense));
  $("guard-cue").classList.toggle("blocking",!!p.guard);
  if(m.options.mode==="training" && m.options.drill==="airborne" && p.mode==="ready")
    label($("coach"),m.progress?"1/2 · Jump then Kick":"0/2 · Jump then Punch");
  if(training && m.options.drill==="skycatch" && p.mode==="ready")
    label($("coach"),"Jump › Grab · Steer across to spin or forward to drive");
  if(training && m.options.drill==="thunder") {
    if(p.mode==="ready")label($("coach"),"Guard + Punch to mount · Release Guard");
    else if(p.mode==="mat" && p.action==="mount" && !p.matPlay?.queued && p.age<45)
      label($("coach"),"Punch › Kick › Punch · Tap all three now");
  }
  if(p.commit)label($("coach"),holdCue);
  const coach=$("coach");
  let exchange="";
  if(m.version>=27 && !training && !replay && !response && !m.pin && !m.lock && !m.intermission &&
     !m.standCount && !m.result && (p.mode==="ready" || p.mode==="attack")) {
    const opponent=nearest(m,p);
    const streak=pressure(m,p,opponent);
    const reply=opening(m,p,opponent);
    if(m.version>=28 && opponent && ["ready","attack","taunt","stun"].includes(opponent.mode) &&
       !gear && !p.airFrom && !p.flight && Math.hypot(p.x-opponent.x,p.z-opponent.z)<1.6) {
      if(reply?.ticks>=9 && p.mode==="ready" && p.stamina>=5) {
        exchange="reply";
        label(coach,"Riposte · Quick strike now");
        coach.style.setProperty("--exchange",Math.round(100*reply.ticks/26)+"%");
      } else if(streak && p.stamina>=5 && !p.inputFeedback?.beats) {
        exchange=streak.pressure===2?"finish":"link";
        const last={head:"High",body:"Body",leg:"Low"}[streak.zone];
        label(coach,last+" · "+streak.pressure+"/3 · "+(exchange==="finish"?"Change level for Aftershock":"Neutral tap to change level"));
        coach.style.setProperty("--exchange",Math.round(100*(1-(m.tick-streak.t)/75))+"%");
      }
    } else if(m.version===27 && streak?.pressure===2 && ["ready","attack","stun"].includes(opponent.mode))
      label(coach,"Aftershock · Change level again · Neutral Punch or Kick");
  }
  const chase=!replay && !response && chaseCue(m,p,nearest(m,p));
  if(chase) {
    label(coach,chase.cue);
    if(chase.word)label(padLabels.action,chase.word);
    if(!chase.defend)padLabels.action.classList.toggle("urgent",!!chase.fill);
    exchange=chase.defend?"defend":chase.fill?"finish":"";
    if(chase.fill)coach.style.setProperty("--exchange",Math.round(100*chase.fill)+"%");
  } else if(!replay && chaseLesson(m)) {
    label(coach,p.mode==="throw"?"Lift secured · Watch the landing":p.mode==="ready"?
      "Tap Action · Start a signature":"Opening closed · Let the wrestler reset");
  }
  // The same clock stays visible above the controls and under the
  // active button, including when simulation time slows or stops.
  const timed=chase?.fill && (chase.defend?padLabels.guard:padLabels.action);
  padLabels.action.classList.toggle("timed",timed===padLabels.action);
  padLabels.guard.classList.toggle("timed",timed===padLabels.guard);
  if(timed)timed.style.setProperty("--window",Math.round(100*chase.fill)+"%");
  if(coach.dataset.exchange!==exchange)coach.dataset.exchange=exchange;
  if(!replay && !m.tick && m.options.closeStart) {
    const key=act=>Object.keys(input.keys).find(k=>input.keys[k]===act)?.replace(/^Key/,"");
    const hands=mobile.matches?"Punch › Punch › Kick":key("punch")+" › "+key("punch")+" › "+key("kick")+"  /  A › A › B";
    const style=disciplines[m.options.discipline];
    label(coach,(style?style+" · ":"")+"In reach · "+hands+" to start");
  }
  if(!replay && p.groundPress) {
    const beats=p.groundPress.ride?.map(body=>body?"K":"P").join(" › ");
    label(coach,"Queued · "+p.groundPress.id.replaceAll("_"," ")+(beats?" · "+beats:"")+" · "+
      (m.version>=39&&p.groundPress.id==="senton"?"Guard or Dodge cancels":"Dodge cancels"));
  }
  const beats=p.inputFeedback?.beats;
  if(m.version>=25 && !training && !replay && p.mode==="attack" && p.strikeKey && beats &&
     p.inputFeedback.tick<=m.tick && m.tick-p.inputFeedback.tick<47) {
    const action=(m.version>=26 && variation(p)?.name)||moves[p.action]?.displayName||"Strike";
    const trail=beats.length>=4 && /^(K+|P+|H+)$/.test(beats)?
      ({K:"Kick",P:"Punch",H:"Headbutt"})[beats[0]]+" ×"+beats.length:beats.split("").join(" › ");
    label($("coach"),action+" · Next "+trail+" · Guard cancels");
  }
  if(!replay && training && m.options.drill==="ten") {
    const count=p.pendingPresses?.length??0;
    label(coach,"Kicks blocked "+m.progress+"/10 · "+(count?count+" queued · Guard cancels":"Tap Kick once per strike"));
  }
  const comboAim=input.aim;
  const manualComboOverride=m.version>=39 && (comboAim.run || Math.hypot(comboAim.x,comboAim.z)>=.48 ||
    (m.race && m.options.contract==="levels"));
  const comboRoute=m.version>=31 && !training && !replay && !response && !chase && !gear && !m.pin && !m.lock &&
    !m.standCount && !m.result && !m.intermission && !comboAim.guard && !manualComboOverride && ["ready","attack"].includes(p.mode) &&
    nextCombo(m,p,nearest(m,p),recipesForMatch(m,!!gym?.openRulesCard&&!ws&&!replay));
  const chainButtons=comboRoute?.choices?.map(choice=>choice.next)??[comboRoute?.next];
  padLabels.punch.classList.toggle("chain-next",chainButtons.includes("P"));
  padLabels.kick.classList.toggle("chain-next",chainButtons.includes("K"));
  const gripTarget=nearest(m,p);
  const gripLink=!ws&&!training&&!gym&&!replay&&!response&&!chase&&!gear&&!exchange&&
    !manualComboOverride&&!comboAim.guard&&gripTarget&&
    confirmedGripAdvice(m,p,gripTarget,tableOnFloor(m,p)&&cutsTable(m.table,p,gripTarget));
  padLabels.grapple.classList.toggle("chain-next",!!gripLink);
  if(comboRoute||gripLink)label(coach,[comboRoute?.cue,gripLink?.cue].filter(Boolean).join(" / "));
  if(!ws && !replay && !response && !gear && !chase && !exchange && !comboRoute && !gripLink && !input.aim.guard) {
    const runner=runnerReadCue(m,p,nearest(m,p));
    if(runner)label(coach,runner.cue);
  }
  if(m.version>=32 && !replay && !training && !m.tick && m.options.closeStart)
    label(coach,mobile.matches?"Tap any move to open · Drag then Slam":hintLine([["kung","Kung kick"],["smack","Smack"],["headbutt","Headbutt"]])+" · "+hintKey("drag")+" Drag → "+hintKey("slam")+" Slam");
  if(p.haul)label(coach,"Steer the drag · Slam to finish · Dodge to switch behind");
  if(m.version>=33 && !replay && !training) {
    if(p.mode==="grip" && !p.commit && !p.inside && !p.haul) {
      if(localControls?.grab)label(coach,mobile.matches
        ? p.rear?"Tap Throw or Slam to release from behind":"Tap Throw or Slam · Punch or Kick inside · Dodge to switch"
        : p.rear?"Grab again or Slam to throw from behind":"Grab again or Slam to throw · Punch or Kick inside · Dodge to switch");
      else if(!p.rear)label(coach,"Smack › Headbutt › Knee › Slam · Guard can stop the chain");
    }
    if(p.mode==="throw" && p.duration-p.age<=15)
      label(coach,p.afterThrow||pendingLandingCall(m,p)?"Follow-up queued · Guard cancels":localControls?.queued
        ? (mobile.matches?"Tap Senton to queue it · Guard cancels":"Jump to queue Senton · Guard cancels") :
        localLandingCalls&&!callsVisible?"No ground follow-up available · Reposition after landing":
        mobile.matches?(callsVisible?"Book the landing · Tap a move to queue it":"Book the landing · Leg drop · Mount · Plunge · Senton"):
        "Book the landing · "+hintLine([["kung","Leg drop"],["smack","Mount"],["headbutt","Plunge"],["drag","Drag"],["fly","Senton"]]));
    else if(p.mode==="throw"&&callsVisible)label(coach,pendingLandingCall(m,p)
      ?"Follow-up reserved · Guard cancels":"Choose the follow-up before landing");
    else if(localControls?.jump==="Senton"&&!p.groundPress)label(coach,localControls.queued
      ? (mobile.matches?"Tap Senton to queue it for the landing":"Run + Jump to queue Senton for the landing")
      : (mobile.matches?"Tap Senton · Release Run for normal Jump":"Run + Jump for Senton · Release Run for normal Jump"));
    if(p.mode==="carrier" && p.rack?.id)label(coach,moves[p.rack.id]?.displayName+" · Steer the carry · Dodge cancels release");
    if(p.mode==="grip" && p.tieFinish)label(coach,"Slam queued after inside strikes · Dodge to cancel");
  }
  if(m.version>=34 && !replay && !training) {
    const rival=nearest(m,p);
    if(!m.tick && m.options.closeStart)
      label(coach,m.race?rivalNames[rival?.cornerStyle]+" · Win the race or finish the fight":
        mobile.matches?"Steer + Fly · Drag then Slam":hintLine([["fly","Fly"],["kung","Kung kick"],["smack","Smack"],["headbutt","Headbutt"]])+" · "+hintKey("drag")+" Drag → "+hintKey("slam")+" Slam");
  }
  if(!replay && !training && m.version>=35) {
    const rival=nearest(m,p);
    if(!m.tick && !m.race && m.options.opening)label(coach,m.options.opening==="rush"?
      (mobile.matches?"Run, then Jump + Fly":"Hold Shift + D, then Space and U")+" · Both specials ready":m.options.opening==="space"?
      "Step in · Punch or Kick to leap into range":m.options.opening==="rail"?
      "In reach · Drive them into the ropes":m.options.opening==="back"?
      "In reach · Punch or Kick to spring off the ropes":"In reach · Punch › Kick › Punch or three kicks");
    if(p.wire)label(coach,p.wire.reply?"Return set · Guard to brace":"On the ropes · Punch or Kick to spring back · Guard to brace");
    else if(rival?.wire)label(coach,"On the ropes · Follow with Slam or guard the return");
  }
  const route=!replay && !ws && !training && surgeHint(m,studio.surge);
  if(p.mode==="perched" && localControls?.jump)label(coach,"Top rope · Jump for "+localControls.jump+" · Fly for Splash · Action to climb down");
  else if(route)label(coach,!m.tick && m.options.opening==="rush"?"Tap Punch or Kick to run in · Both specials ready":!m.tick?"Step in · Punch or Kick to leap into range · "+route:route);
  const lift=!replay && releaseHint(m,p);
  const keyName=act=>Object.keys(input.keys).find(k=>input.keys[k]===act)?.replace(/^(Key|Digit)/,"");
  const cue=lift && (lift.pick || lift.call);
  for(const [key,choice] of [["punch","sling"],["kick","drive"]]) {
    const button=padLabels[key];
    button.classList.toggle("lift-call",!!lift && (!cue || cue===choice));
    if(lift)label(button,lift.defend?choice===cue?"Escape":key==="punch"?"Punch":"Kick":
      choice==="sling"?"Sling":"Drive");
  }
  if(lift) {
    const hand=mobile.matches?"Punch":keyName("punch")+" / A";
    const leg=mobile.matches?"Kick":keyName("kick")+" / B";
    label(coach,lift.defend?"Breakfall · "+(cue==="sling"?hand:leg)+" now":
      cue?cue==="sling"?"Sling set · Wide release":"Drive set · Stay close for the follow-up":
      hand+" Sling   ·   "+leg+" Drive");
    coach.dataset.exchange=lift.defend?"defend":"finish";
    coach.style.setProperty("--exchange",Math.round(100*lift.fill)+"%");
  }
  const targetKick=!reply && !lift && p.mode==="ready" && !gear && !m.result &&
    levelKick(m,p,nearest(m,p),{...input.aim,act:"kick"});
  padLabels.kick.classList.toggle("level-target",!!targetKick);
  if(targetKick) {
    const name={head:"High kick",body:"Body kick",leg:"Low kick"}[targetKick.zone];
    label(padLabels.kick,name);
    label(coach,name+" · "+(mobile.matches?"Tap Kick":keyName("kick")+" / B")+" for "+targetKick.zone+" · Land it clean");
  }
  if(m.version>=37 && p.mode==="grip" && !p.rear && !lift && !training)
    label(padLabels.kick,"Knee");
  if(!lift && !reply && !targetKick && localControls?.kick)label(padLabels.kick,localControls.kick);
  const aimed=directedKickCue(localControls?.directedKick);
  if(aimed && !lift && !reply && !targetKick)label(coach,aimed);
  if(!lift && !reply && localControls?.punch)label(padLabels.punch,localControls.punch);
  if(objectGuide?.punch)label(padLabels.punch,objectGuide.punch);
  if(objectGuide?.kick)label(padLabels.kick,objectGuide.kick);
  if(arenaGuide?.grab)label(padLabels.grapple,arenaGuide.grab);
  if(Object.keys(rush).length && !lift && !m.pin && !m.lock && !reply)
    label(coach,localControls?.kick || localControls?.punch ? (p.jumpRun?"Air":"Sprint")+" · Punch or Kick · Diagonal for alternate" : (p.jumpRun?"Air":"Sprint")+" · Steer across for a second set · "+(rush.fly?.startsWith("★")?"Fly for "+rush.fly:["kung","smack","headbutt","fly"].map(hintKey).filter(Boolean).join(" / ")));
  if(!replay && !training && !lift && !chase && !response && !m.pin && !m.lock && !m.standCount) {
    const interrupted=interruptedStrike(m,p);
    if(interrupted)label(coach,interrupted);
  }
  const fightOut=breakoutCue(m,p);
  if(m.version>=38 && fightOut && !fightOut.out)label(padLabels.kick,fightOut.kind==="pin"?"Kick out":"Break");
  if(fightOut)label($("coach"),fightOut.out?"No strength left":
    m.version>=39 && fightOut.kind==="grip" && (!settings.paced||tip.counter||tip.guardCue)?tip.cue:settings.paced && m.version>=26?"Tap on each cue · Release between taps":fightOut.kind==="grip"?
    "Tap fast · Guard + Grab to reverse early":"Tap Punch, Kick, Grab or Action · Green counts double");
  $("director").classList.toggle("practice",!!timing && !ws);
  $("pace").hidden = !!ws || (training && !timing);
  if (!$("pace").hidden) label($("pace"),(timing?.pace ?? pace)+"×");
  const floor=!replay&&floorLayout(m,p,contextualTarget,input.aim,fightOut);
  updatePresentation(m,p,heat,floor?.clutch);
  if (m.intermission) label($("coach"), "Next fall · Get ready");
  const ropeFollow=!ws&&!gym&&!replay&&!m.result&&ropeFollowupCoach(m,p);
  if(ropeFollow)label(coach,ropeFollow);
  const gripGuide=(!gym||gym.openRulesCard)&&!replay&&!lift&&!response
    ? gripActionGuide(m,p,venues[m.options.venue],input.keys,mobile.matches,localControls?.grab==="Throw"):"";
  if(gripGuide&&p.mode==="grip"&&!p.rear&&!guardedSlam){
    const chosen=payableSlam(m,p,slamAim);
    label(padLabels.slam,chosen?"Slam · "+moves[chosen].displayName:"Slam · Low stamina");
  }
  // Keep the drill objective visible while preserving queued command feedback.
  const lessonCue=gripGuide && tip.gripLesson && !p.commit && !p.pendingPresses?.length;
  coach.classList.toggle("grip-action-guide",!!gripGuide && !lessonCue);
  if(gripGuide)label(coach,lessonCue?tip.cue:gripGuide);
  if(m.options.ringside===ringsidePolicy && !replay && !lessonCue){
    if(gripGuide && p.mode==="grip" && !p.commit && !p.inside && !p.pendingPresses?.length){
      if(!p.rear)label(coach,gripGuide+" · Guard + Slam for Voltage");
      else if(!p.outside && m.options.format!=="brawl")label(coach,gripGuide+" · Guard + Slam for Claw");
    }
    if(m.lock?.move==="clutch" && m.lock.age<=78)
      label(coach,m.lock.owner===p.slot?"Claw choke · Action on both beats":"Claw choke · Struggle to escape");
  }
  const contextGuide=p.mode!=='ready'&&p.mode!=='carrier'&&arenaGuide?.cue?arenaGuide:
    objectGuide?.cue?objectGuide:arenaGuide;
  // A nearby prop still has its shortcut while the local bell waits for
  // the first input. Keep the opening directions readable until that tap.
  const waitingAtBell=!ws&&!replay&&!training&&!m.tick&&p.mode==="ready"&&!armed&&
    waitForOpeningInput(m,{},{mobile:mobile.matches,quick:quickOpening});
  if(!waitingAtBell&&!replay&&contextGuide?.cue&&(!response||p.mode==='carrier')&&!fightOut&&!timing?.cue&&
     !m.pin&&!m.lock&&!m.standCount&&!m.intermission)label(coach,contextGuide.cue);
  if(reply)paintCounter(response);
  if(armed){
    label(padLabels.punch,objectGuide?.punch??"Swing");
    label(padLabels.kick,"Throw");
    if(p.mode==="ready" && !objectGuide?.headbutt)padLabels.headbutt.hidden=true;
    label(padLabels.headbutt,objectGuide?.headbutt??"Shove");
    label(padLabels.action,input.aim.guard?"Set down":"Drop");
    if(objectGuide?.cue)label(coach,objectGuide.cue);
  }
  if(!replay){
    const site=climbOffer(m,p);
    if(site)label(coach,hintKey("corner")+" Climb "+site.name+" · Attack from above or climb down");
    // A held direction at the post can mean Exit. Route the visible
    // Climb button through the same revalidated shortcut as the numbered
    // row, without stealing Pick up, Pin, Finish or a rope transition.
    if(callsVisible && p.mode==="ready" && (site || actionWord==="Climb") &&
       ["Action","Climb"].includes(action?.word) && !carry && !chase && !armed){
      const mount=$("calls").querySelector("button[data-traversal]:not([hidden]):enabled");
      if(mount){
        label(padLabels.action,"Climb");
        padLabels.action.dataset.command=mount.dataset.control;
        padLabels.action.classList.add("urgent");
      }
    }
    if(canPull(m,p,contextualTarget)){
      label(padLabels.grapple,contextualTarget.climb.kind==="table"?"Tip table":"Pull down");
      label(coach,"Grab before takeoff to interrupt the climb");
    }
    if(contextualTarget?.mode==="stun" && contextualTarget.reaction?.support?.source===p.slot &&
       contextualTarget.reaction.t+contextualTarget.age===m.tick && !heldPiece(m,p.slot))
      label(coach,"Off the "+contextualTarget.reaction.support.kind+" · Grab on the rebound");
    if(p.climb){
      const clear=launchClear(m,p,contextualTarget);
      label(padLabels.action,"Down");
      label(padLabels.punch,"Elbow");label(padLabels.kick,"Dive kick");
      label(padLabels.grapple,"Splash");label(padLabels.jump,freeClimb(m)?"Hop / Dive":"Crossbody");
      if(freeClimb(m)){
        const s=p.climb;
        label(coach,s.flight?"Jump to "+s.name:s.name+" · "+(s.down?"Climbing down":s.brace!=null?
          "Bracing · Hold Guard to repel a jumper":!s.top?"Steer up, down or across · Release to hold":
          "Aim + Jump to leap · Guard to brace"+(clear?" · Centre to dive":"")));
      }else label(coach,p.climb.name+" · "+(p.climb.down?"Climbing down":!onTop(p)?"Climbing · Action to return":
        clear?"Choose a dive or climb down":"No clear landing · Action to climb down"));
    }
  }
  if(p.mode==="seated")label(coach,canTurnChair(m,p)?"Guard + Grab to counter the drive":p.age<escapeBy?"Dodge now to slip the chair":"Brace for the fall");
  if(p.mode==="seating")label(coach,p.age<23?"Take a seat":"Shoulder drive");
  if(equipped(m) && canDiveRoll(m,p,contextualTarget))
    label(coach,"Incoming dive · Dodge to roll clear");
  if(gym) {
    $("pace").hidden=true;
    if(!gym.practice && gym.lesson.id!=="ten")label(coach,gym.lesson.hint);
    if(gym.lesson===freeMountLesson)label(coach,freeMountCue(m,seat));
    else if(gym.lesson===openRulesLesson && p.matPlay?.id==="mount")
      label(coach,freeMountCue(m,seat,p.mode==="grounded"));
    else if(gym.guide)label(coach,gymGuideCue(gym).label);
    else if(gym.practice && !m.tick)label(coach,"Your turn · "+gym.lesson.hint);
  }
  // Apply the defender's context last, after standing, object and chase cues.
  showFloorPad(floor);
  showPrimaryContext(m,p,floor);
  paintGuardWarning(m,p,floor);
  if(floor?.cue&&!gym&&!timing){
    const interrupted=p.mode==="down"&&!m.pin&&!m.lock&&!m.standCount&&floor.buttons.action==="Get up"?
      interruptedStrike(m,p):"";
    label(coach,interrupted?interrupted+" · "+floor.cue:floor.cue);
  }
  if(floor&&!m.pin&&!m.standCount)label($("guard-cue"),floor.cue??floor.buttons.guard??"");
  const watching=Boolean(p.eliminated && m.options.mode==="royale" && !replay);
  $("game").classList.toggle("eliminated-seat",watching);
  if(watching){
    $("match-meter").hidden=true;
    label(coach,m.result?"Eliminated":"Eliminated · Watching · "+m.players.filter(f=>!f.eliminated).length+" remaining");
  } else if(!replay && p.mode==="apron"){
    label(coach,arenaGuide?.cue??(apronWindow(p.age)?(mobile.matches?"Action":hintKey("action")||"Action")+" NOW · Pull yourself back in":
      p.age<22?"Hang on · wait for the rope-save cue":"Losing grip"));
  }
}
function offerOpeningRetry(error,current,resume){
  const retry=startupRetry(error,current,resume);
  if(!retry)return false;
  overlay("Match desk","Arena graphics unavailable",ws?
    "The room clock continues. Close other graphics-heavy apps and try a new Performance canvas.":
    "The match hasn’t started. Close other graphics-heavy apps and try Performance mode for this booking. Your saved settings stay the same.",
    [["Retry in Performance mode",retry],["Match desk",leave]]);
  $("overlay-actions").querySelector("button")?.focus();
  return true;
}
async function getArena(rules = currentRules,temporary=false) {
  if(pageRetired)return null;
  // A new booking must never inherit a lost context, or the fixed
  // antialiasing of a temporary Performance canvas.
  if(temporary||graphicsBlocked||arena?.recoverySurface){
    discardFailedArena();
    updateGraphicsNotice();
  }
  arenaRuntime ??= new ArenaRuntime($("arena"));
  const quality=temporary?"performance":settings.graphics;
  const owner=arenaRuntime;
  const next = await owner.get(rules,quality);
  if(owner!==arenaRuntime){
    retireSurface(next);
    return null;
  }
  if (arena !== next) {
    arena = next;
    const angle = new URLSearchParams(location.search).get("cam")==="live"?"Auto":storage.get("angle","Auto");
    arena.angle = angles.includes(angle) ? angle : "Auto";
    label($("view-angle"),"Cam · "+arena.angle);
    label($("pace"),pace+"×");
    if(temporary){arena.recoverySurface=true;performanceRetry=true;}
    arena.blood=blood;arena.configure(quality,settings.reduced);
    if(arena.controlFrame)arena.controlFrame.lower=controlLower;
  }
  arena.resize();
  return arena;
}
function drawArena(...args){
  // Ordinary tape playback is separate from Arena's highlight argument.
  // Read presentation state here; control rectangles are cached by observers.
  if(arena.controlFrame)arena.controlFrame.enabled=liveControlFraming({screen,paused,replay,showing,intro,celebration,ground});
  if(!syncFrameCapture())return arena.draw(...args);
  return measureFramePhase(true,framePhases,"arena",()=>arena.draw(...args),()=>performance.now());
}
function beginView() {
  // A menu window must not start a match after consenting to an app update.
  if(pwa && !pwa.canNavigate())return null;
  retireCombatLearning();
  closeLocalReservations();
  $("game").classList.remove("eliminated-seat");
  runtimeBoundary.clear();
  optionalFeedback.reset();
  if(visualAudit){visualAudit.reset();combatTrace?.reset();}
  gameplayEvidence?.reset();
  combatLiveness?.reset();
  drawTiming?.reset();
  openingPreparation?.reset();
  quickOpening=false;
  $("game").classList.remove("clean-feed");
  $("coach").classList.remove("grip-action-guide");
  music.pause();
  crowd.pause();
  muteEffects(audioCtx);
  $("race").hidden=true;
  closeGym();
  $("director").hidden = false;
  $("fall-card").hidden = true;
  stopPresentation();excursion=null;campaign=null;
  if (ws) {
    roomPresentation.reset();
    ws.close();
    ws = null;
  }
  saveGroundPosition();ground?.close();
  ground = null;groundOwner=null;
  arenaWalk=null;arenaWalkCard=null;
  match = null;
  showing = null;
  highlights = new Highlight();
  restoreOverlay = null;
  netPrevious = null;
  localPrevious = null;
  pendingImpact = null;
  // The old bout's input lease has ended. It must not consume the new
  // bout's first deliberate press while the entrance is being dismissed.
  pendingNeutral = false;
  $("replay-strip").hidden = true;
  seat = 0;
  eventsSeen = 0;
  story=null;
  takeover=chances=null;
  recording = [];
  strokeTimes.clear();
  poseLatencies.reset();
  lastInput = "";
  replay = null;replayCapture=null;replayPlayback=null;resultReplayDeadline=null;
  credit = 0;
  paused = true;
  input.clear();
  switchPage("game");
  $("hud").hidden = false;
  $("game").dataset.parry="";
  $("feed").textContent = "";
  $("crowd-call").textContent = "";
  $("coach").textContent = "";
  overlay(
    "FRWF · RINGFALL II",
    "Loading the card",
    "Preparing the venue and wrestler models.",
    [["Match desk", leave]],
  );
  return ++epoch;
}
function problem(e, token) {
  if(token!==epoch)return;
  retireCombatLearning();
  const message=e?.message || "Match resources are unavailable.";
  // Browsers can remember a failed lazy import for the life of this document.
  // Never loop a match startup, delete storage, or force an update over another session.
  const moduleFailure=/importing a module script failed|failed to fetch dynamically imported module|error loading dynamically imported module|failed to load module script|unable to preload css/i.test(String(message));
  if(moduleFailure){
    const update=pwa?.snapshot();
    const online=navigator.onLine!==false;
    const actions=[];
    if(online && update?.supported){
      actions.push(["Check for game update",()=>{
        if(token!==epoch)return;
        leave();
        revealDeskSection(document,"offline-play",{focus:true,scroll:true});
        void pwa.checkUpdate();
      }]);
    }else if(online){
      actions.push(["Reload match desk",()=>{
        if(token!==epoch)return;
        leave();
        // Do not preserve a deep-link launch that could reopen the failed match.
        location.assign("/");
      }]);
    }
    actions.push(["Return to desk",leave]);
    overlay("Match desk","Game files could not load",online
      ?"A game file failed to load. Check for an update, or reopen the match desk in a fresh tab after closing other FRWF2 windows. Your saved progress is kept."
      :"Reconnect to load the missing game files, then return to the desk. Your saved progress is kept.",
      actions);
    return;
  }
  overlay("Match desk","Unable to start",message,[["Return to desk",leave]]);
}
async function play(
  options = card(),
  saved = null,
  titleRun = null,
  outing = null,
  branch = null,
  presentation = {},
) {
  const token = beginView();
  if(token===null)return;
  quickOpening=!!presentation.quick && !saved && !branch;
  campaign = titleRun;
  excursion = outing;
  try {
    if(saved){
      validateReplayTape(saved,currentRules);
      if(saved.schema===1&&!replayAvailable(saved))throw Error("Replay retention has expired");
      options=saved.options;
    }
    setVenuePlate(options.venue);
    const selected = saved ? {...options,rules:saved.v} : options;
    let a;
    try{
      const rules=["ground","walk"].includes(options.mode)?currentRules:selected.rules;
      a=await getArena(rules,presentation.retryPerformance===true);
    }catch(error){
      // No inputs, learning episode or clock have started. Re-use the
      // already selected booking. Never retain a tape in a retry button.
      if(!saved&&!branch&&offerOpeningRetry(error,
        ()=>token===epoch&&screen==="game"&&!match&&!ws&&!runtimeBoundary.failure,
        ()=>play(options,null,titleRun,outing,null,{...presentation,retryPerformance:true})))return;
      throw error;
    }
    if (!a||token !== epoch) return;
    if (options.mode === "ground") {
      const { openGround } = await import("./showground.js");
      if(token!==epoch)return;
      const owner=$("player").value;
      const visit = await openGround(
        a,
        options.ids[0],
        options.designs?.[0],
        visits[owner],
        ()=>token===epoch,
      );
      if (token !== epoch) {
        visit?.close();
        return;
      }
      ground = visit;groundOwner=owner;
      $("director").hidden = true;
      padLabels.headbutt.hidden=true;
      $("rough").hidden=true;
      $("tray-slam").hidden=true;
      $("calls").hidden=true;
      padLabels.action.dataset.command="action";
      for(const [k,v] of Object.entries({action:"Action",grapple:"Grab",punch:"Punch",guard:"Guard",kick:"Kick",jump:"Jump"}))
        label(padLabels[k],v);
      $("hud").hidden = true;
    } else if (options.mode === "walk") {
      const { openArenaWalk, arenaWalkBounds, arenaWalkRingDistance, obstructsArenaWalk } =
        await import("./arena-walk.js");
      if (token !== epoch) return;
      const visit = await openArenaWalk(
        a,
        options.ids[0],
        options.designs?.[0],
        () => token === epoch,
      );
      if (token !== epoch) {
        visit?.close();
        return;
      }
      if (!visit) return;
      // The walk visit rides the showground's slot in the frame loop; the
      // arenaWalk marker reroutes its Action intent to the desk's own card.
      // The field session wraps the visit: the floor it walks is hidden
      // ground, read a probe at a time, and an ambush on it comes back as
      // an intent the frame loop books through the desk's own machinery.
      const fieldVisit = createArenaFieldSession(visit, {
        wrestler: options.ids[0],
        space: {
          bounds: arenaWalkBounds,
          ringDistance: arenaWalkRingDistance,
          obstructs: obstructsArenaWalk,
        },
        store: storage.get("arena-knowledge", {}),
        save: (store) => storage.set("arena-knowledge", store),
      });
      ground = fieldVisit;arenaWalk = fieldVisit;arenaWalkCard = options;
      $("director").hidden = true;
      padLabels.headbutt.hidden=true;
      $("rough").hidden=true;
      $("tray-slam").hidden=true;
      $("calls").hidden=true;
      padLabels.action.dataset.command="action";
      for(const [k,v] of Object.entries({action:"Action",grapple:"Grab",punch:"Punch",guard:"Guard",kick:"Kick",jump:"Jump"}))
        label(padLabels[k],v);
      $("hud").hidden = true;
    } else {
      focusUntil = 0;
      const {localMat,...initialOptions}=selected;
      let gameOptions=initialOptions;
      const openRules=options.gymId===openRulesLesson.id&&!saved&&!titleRun&&!outing&&!branch;
      if(!saved && !branch && !options.gymId && !presentation.recordedBooking &&
          gameOptions.mode!=="training" && !Object.hasOwn(gameOptions,"adrenaline"))
        gameOptions.adrenaline={...settings.adrenaline};
      // Fresh local cards opt in. Replays and branches use the setting
      // saved on their own match card, not the current game's default.
      if(!saved && !branch)Object.assign(gameOptions,{equipmentPolicy,traversal:meshPolicy,holdCorner:true});
      if(!saved && !branch && kineticMode(gameOptions.mode??"singles"))
        gameOptions.kineticPolicy=kineticPolicy;
      if(!saved && !branch && ["singles","training"].includes(gameOptions.mode))
        gameOptions.portableStrikes=portableStrikePolicy;
      if(!saved && !branch && (!options.gymId || openRules) && ["singles","training"].includes(gameOptions.mode))
        gameOptions.guardPolicy=guardPolicy;
      if(!saved && !branch && (!options.gymId || openRules) && gameOptions.mode==="singles"){
        gameOptions.groundStrikes=groundStrikePolicy;
        gameOptions.ringside=ringsidePolicy;
      }
      if(!saved && !branch && gameOptions.mode==="singles"){
        gameOptions.strikeFalls=true;
        gameOptions.strikeContact=floorStrikePolicy;
        gameOptions.impactPolicy=surfaceImpactPolicy;
      }
      if(!saved && !branch && !options.gymId && !titleRun && !outing &&
         ["singles","royale"].includes(gameOptions.mode)){
        gameOptions.spacing="footwork-v3";
        gameOptions.directRoutes="ring-v2";
        gameOptions.gripPolicy=gripPolicy;
      }
      const learningContext={replay:!!saved,branch:!!branch,practice:!!options.gymId,
        recorded:!!presentation.recordedBooking&&!presentation.refreshLearning,online:false};
      gameOptions=combatLearning.prepare(gameOptions,learningContext);
      const game = createMatch(gameOptions);
      if(openRules)enableOpenRulesExhibition(game);
      const capture=!saved&&!branch&&!options.gymId
        ?createLocalReplayCapture({options:gameOptions,match:game,desk:new HighlightDesk(),makeClip:makeHighlightClip}):null;
      const playback=saved?createLocalReplayPlayback(saved,game):null;
      await a.setCard(
        game.options.ids,
        game.options.venue,
        game.options.designs,
      );
      if (token !== epoch) return;
      // Keep local controls and the clock off until the real arena and
      // equipped fighters have made their first trip through the GPU.
      if(!branch && !saved && game.version===currentRules){
        if(a.controlFrame)a.controlFrame.enabled=false;
        const drawAt=openingPreparation?performance.now():0;
        a.draw(game,1/60);
        const drawMs=openingPreparation?performance.now()-drawAt:0;
        const fence=await waitForOpeningFrame(a.renderer.getContext(),()=>token===epoch,{diagnostics:!!openingPreparation});
        if(token!==epoch)return;
        openingPreparation?.record(token,drawMs,fence);
      }
      if(branch) {
        resumeAt(game,branch.point,branch.changes);
        eventsSeen=captionFloor=game.serial;
        takeover=branch;
      } else if(!options.gymId && !saved && !titleRun && !outing && game.options.mode==="singles" &&
                game.options.format==="standard")chances=new TurningPoints();
      if(playback?.expired())throw Error("Replay retention has expired");
      match = game;replayCapture=capture;replayPlayback=playback;
      combatLearning.start(game,{...learningContext,humanSlots:[0]});
      if(capture)recording=capture.changes;
      if(!saved && !branch && !options.gymId && !titleRun && !outing && game.options.mode==="singles")
        rememberBooking(game.options);
      if(options.gymId) {
        const lesson=gymLessons.find(l=>l.id===options.gymId);
        const guide=makeGymGuide(lesson,game);
        const isOpenMat=lesson===freeMountLesson;
        const matMode=isOpenMat?localMat?.mode??"passive":"passive";
        const matCast=isOpenMat?normalizeOpenMatCast(...game.options.ids):null;
        gym={lesson,practice:!!guide||isOpenMat||openRules,guide,rate:isOpenMat?localMat?.rate??1:1,
          next:0,matMode,matCast,matDraft:matCast,openRulesCard:openRules?gameOptions:null,
          motionLabCard:lesson===motionLabLesson?structuredClone(gameOptions):null};
        seat=isOpenMat?openMatSeat(matMode):lesson.seat??0;
        showGym();
      }
      if(!gym && !branch && game.players.length===2 && game.options.mode!=="training")story=new BoutStory();
      if (!saved && game.options.mode === "training" && ["timing","alternate","runway"].includes(game.options.drill))
        timing = new StrikeTiming();
      replay = saved;
      hud(game);
      paintHud();
      if(branch) {
        const [a,b]=game.players;
        drawArena(game,1/60);
        const seconds=Math.floor(game.tick/60);
        overlay("Change the finish · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+" elapsed",
          "Take over as "+displayName(a),
          Math.ceil(a.hp)+" HP against "+displayName(b)+" at "+Math.ceil(b.hp)+" HP. "+
          "The original ended by "+branch.finish.toLowerCase()+". This attempt is unranked.",
          [["Take control",pause],["Match desk",leave]]);
        return;
      }
    }
    paused = false;
    $("overlay").hidden = true;
    pwa?.refresh();
    frameAt = updateAt = performance.now();
    startAudio();
    const royal=match?.options.opening==="rush" && match.options.mode==="singles" &&
      match.players.every(p=>royalRole(p.design));
    if(!gym&&match&&!saved&&options.mode!=="training"&&!settings.reduced&&(settings.entrances||campaign?.season||royal))showEntrance(royal);
    else tone(780,.4);
  } catch (e) {
    problem(e, token);
  }
}
function finish() {
  suspendCombatLiveness();
  closeLocalReservations();
  paused = true;
  pwa?.refresh();
  const m = match,
    replayed = !!replay,
    online=!!ws;
  music.pause();
  const learned=(!replayed&&!online&&!takeover)?combatLearning.finish(m):null;
  let finishedReplayId=null;
  if (!replayed && !online && !takeover) {
    finishedReplayId=saveLocalReplay(m);
    if (m.options.mode !== "training") {
      record.bouts++;
      if (
        m.options.mode === "tag"
          ? m.result.team === seat % 2
          : m.result.winner === seat
      )
        record.wins++;
      storage.set("record", record);
    }
  }
  // A finished local match may be the confrontation a walk produced; its
  // result becomes street knowledge, and no other match touches the record.
  if (!replayed && !online && !takeover) settleArenaFieldResult(storage, m);
  const w = m.players[m.result.winner],
    title =
      m.result.method === "Drill complete"
        ? "Drill complete"
        : w
          ? m.options.mode === "tag"
            ? m.players
                .filter((p) => p.slot % 2 === m.result.team)
                .map(displayName)
                .join(" & ") + " win"
            : displayName(w) + " wins"
          : m.result.method==="No contest"?"A player left":"Time expired";
  const actions = [];
  let resultKicker = replayed ? "REPLAY · FINAL" : m.result.method;
  let scoreNote="";
  if(campaign?.daily && !replayed && !online && !takeover) {
    const daily=campaign.daily;
    dailyLog=finishDaily(storage.get("daily",dailyLog),daily,m);
    storage.set("daily",dailyLog);
    const progress=campaign.progress=readDaily(dailyLog,daily.day);
    const count=stars(daily,progress).filter(Boolean).length;
    resultKicker=count===3?"Daily crown · "+progress.streak+" day streak":"Daily challenge · "+count+"/3";
    const goal=daily.day%encoreGoals.length;
    if(story?.bonus.has(goal))storage.set("encore",daily.day);
    const star=storage.get("encore",0)===daily.day;
    scoreNote=progressLine(daily,progress)+" · Attempt "+progress.attempts+
      " · "+(star?"Second Wind banner earned":encoreGoals[goal]+" for a banner");
    actions.push([count===3?"Defend crown":"Retry daily",playDaily]);
  }else if(campaign?.season&&!replayed){
    const {id,booking}=campaign;
    const s=finishSeason(readSeason(seasons[id]),booking,m);
    seasons[id]=s;storage.set("seasons",seasons);
    resultKicker=seasonLine(s);
    actions.push(["Next booking",runSeason]);
  }else if (campaign?.gauntlet && !replayed) {
    const { id, stage } = campaign,
      previous = readGauntlet(gauntlets[id]);
    const won = m.result.winner === 0;
    const final = won && stage + 1 === gauntletLength;
    gauntlets[id] = finishGauntlet(previous, m);
    storage.set("gauntlets", gauntlets);
    resultKicker = final
      ? "MIDNIGHT GAUNTLET CHAMPION"
      : won
        ? "GAUNTLET · " + (stage + 1) + "/4 CLEARED"
        : "GAUNTLET ENDED · " + stage + "/4 CLEARED";
    actions.push([
      won && !final ? "Go to your corner" : "Start a new gauntlet",
      runGauntlet,
    ]);
  } else if (campaign && !replayed && !online) {
    const { id, stage } = campaign;
    const won = m.result.winner === 0;
    runs[id] = advanceRun(runs, id, stage, m.result.winner);
    storage.set("circuit", runs);
    resultKicker =
      won && stage + 1 === circuitLength
        ? "FRWF CHAMPION"
        : "Title circuit · bout " + (stage + 1);
    actions.push([
      won
        ? stage + 1 === circuitLength
          ? "Defend the title"
          : "Next opponent"
        : "Retry this bout",
      runCircuit,
    ]);
  }
  if(excursion?.training&&!online&&!replayed){
    const {id,training}=excursion;
    const visit=visits[id]??{};
    if(m.result.method==="Drill complete"){
      visit.drills=[...new Set([...(visit.drills??[]),training])];
      storage.set("showground",visits);
      resultKicker="Training Hall · "+visit.drills.length+"/3 mats cleared";
    }
    actions.push(["Return to showground",()=>play(card("ground"))]);
  }else if (excursion && !online && !replayed) {
    const { id, cup } = excursion;
    const old = visits[id] ?? {};
    visits[id] = finishBooking(old, m, cup);
    if (cup)
      resultKicker =
        m.result.winner === 0
          ? "FEDERATION CUP CHAMPION · " +
            visits[id].cups +
            (visits[id].cups === 1 ? " CUP" : " CUPS")
          : "FEDERATION CUP · CHALLENGE ENDED";
    else if (!cupQualified(old) && cupQualified(visits[id]))
      resultKicker += " · FEDERATION CUP UNLOCKED";
    else if (m.houseSpots?.includes(0) && !old.spots?.includes(m.options.venue))
      resultKicker += " · " + houseSpots[m.options.venue].name + " earned";
    storage.set("showground", visits);
    actions.push(["Return to showground", () => play(card("ground"))]);
  }
  if (!online) {
    if(m.race)actions.push(["Next Wild Card",wildCard]);
    const point=chances?.select(m);
    if(takeover || point) {
      const retry=takeover ?? {point,changes:recording,finish:m.result.method};
      if(takeover)resultKicker="Alternate finish · "+m.result.method;
      actions.push([takeover?"Retry from here":"Change the finish",
        ()=>play(m.options,null,null,null,retry)]);
    }
    if (!campaign)
      actions.push([replay?.demo?"Try the switch":"Rematch", () => play(m.options.mode === "training" ? m.options :
        { ...m.options, seed: crypto.getRandomValues(new Uint32Array(1))[0],
          reply:m.result.winner===0?story?.adjustment():undefined }, null, null, excursion,null,
        {recordedBooking:true,refreshLearning:true})]);
    if(story && !campaign && !excursion && m.options.mode==="singles") {
      const rows=story.rows(m,m.players.map(displayName));
      actions.push(["Timeline",()=>{
        overlay("Match review","Turning points","",
          [["Same seed",()=>play(m.options,null,null,null,null,{recordedBooking:true})],["Back to result",()=>restoreOverlay()]]);
        for(const row of rows){
          const line=document.createElement("span");
          line.style.display="block";
          line.textContent=row;
          $("overlay-text").append(line);
        }
      }]);
    }
    if (replay?.demo) actions.push(["Watch again", () => play(replay.options,replay)]);
    else if(!takeover && (finishedReplayId||replay?.schema===1)){
      const id=finishedReplayId??replay.id;
      actions.push(["Watch replay",()=>watchRetainedReplay(id)]);
      if((finishedReplayId||replay?.kind==="command-replay")&&m.version===39&&m.options.mode==="singles"&&m.players.length===2)
        actions.push(["Review in Motion Lab",()=>reviewRetainedMotion(id,highlights.best?.event?.t,resultWrite?.id===id?resultWrite.ready:null)]);
    }
  }
  if (highlights.best) actions.push(["Impact replay", openImpact]);
  actions.push(["Corner coach", () => openCorner(review(m, seat))]);
  actions.push(["Match desk", leave]);
  restoreOverlay = () => {
    overlay(
      resultKicker,
      title,
      Math.ceil(m.tick / 60) +
        " seconds · " +
        m.players.reduce((n,p)=>n+p.hits,0)+" hits landed · "+m.result.method+(timing?.summary() ?? ""),
      actions,
    );
    if(learned&&m.options.cpuPolicy==="brain-v2-learning"){
      const note=document.createElement("span");
      note.className="combat-learning-result";
      note.textContent=learned.label+" · "+learned.detail;
      $("overlay-text").append(note);
    }
    arrangeResult($("overlay"),$("overlay-actions"));
    scoreTable($("scorecard"),m,scoreNote || (!replayed && !online && !campaign ? rematchCue(m,seat) : ""));
  };
  restoreOverlay();
  paintHud();
  if(replay?.demo && highlights.best && !settings.reduced){openImpact();return;}
  if(!replayed&&!online&&!settings.reduced&&m.options.mode!=="training"&&w){celebration={time:0};beginMatchCinema("finish");}
  if (
    autoReplay &&
    !settings.reduced &&
    !online &&
    !replayed &&
    m.result.method === "Knockout" &&
    highlights.best &&
    m.tick - highlights.best.event.t < 7
  )
    openImpact();
}
function pause() {
  if(graphicsBlocked || runtimeBoundary.failure)return;
  suspendCombatLiveness();
  releaseRoomInput();
  if(celebration){celebration=null;matchCinema?.skip();matchCinema=null;setLetterbox(0);if(arena)arena.cinemaShot=null;return;}
  if(intro){skipEntrance();return;}
  if (showing) {
    closeImpact();
    return;
  }
  if (screen !== "game" || (!match && !ground) || match?.phase === "result")
    return;
  if (ws) {
    overlay(
      "Private room",
      "Live match",
      "The room clock continues while this menu is open.",
      [
        [
          "Return",
          () => {
            $("overlay").hidden = true;
          },
        ],
        ["Leave match", leave],
      ],
    );
    return;
  }
  if (paused) {
    paused = false;
    syncFrameCapture();
    pwa?.refresh();
    startAudio();
    input.clear();
    $("overlay").hidden = true;
    frameAt = updateAt = performance.now();
    return;
  }
  paused = true;
  music.pause();
  syncFrameCapture();
  pwa?.refresh();
  crowd.pause();
  input.clear();
  restoreOverlay = () =>
    overlay("FRWF · RINGFALL II", "Paused", "", [
      ...(highlights.best ? [["Impact replay", openImpact]] : []),
      ["Resume", pause],
      ...(match?.race && !replay?[["Next Wild Card",wildCard]]:[]),
      ...(excursion
        ? [["Return to showground", () => play(card("ground"))]]
        : []),
      ...(arenaWalk
        ? [["Start match", () => play({ ...arenaWalkCard, mode: "singles", venue: "dome" })]]
        : []),
      ["Controls", () => $("help").showModal()],
      ["Match desk", leave],
    ]);
  restoreOverlay();
}
function groundPrompt(venue) {
  const visit = visits[$("player").value] ?? {};
  if(venue.startsWith("gym/"))return "Training Hall · "+drills[venue.slice(4)].title+" · Action to practice"+(visit.drills?.includes(venue)?" · Cleared":"");
  if (venue === "cup") {
    const cup = federationCup(selectedBase("player"), visit);
    return cup
      ? "Federation Cup · " +
          fighters[cup.ids[1]].name +
          " · Two out of three falls · Action to challenge · " +
          (visit.cups ?? 0) +
          (visit.cups === 1 ? " cup won" : " cups won")
      : "Federation Cup · Earn all five house spots to challenge · " +
          (visit.spots?.length ?? 0) +
          "/5 earned";
  }
  const booking = venueBooking(selectedBase("player"), venue),
    wins = visits[$("player").value]?.wins ?? [];
  return (
    venues[venue].name +
    " · " +
    fighters[booking.ids[1]].name +
    " · " +
    (booking.format === "brawl" ? "Brawl" : "One on one") +
    " · " +
    (wins.includes(venue) ? "Rematch" : "Action to challenge") +
    " · " +
    wins.length +
    "/5 venues won · " +
    (visits[$("player").value]?.spots?.includes(venue)
      ? "House spot earned"
      : houseSpots[venue].goal)
  );
}
// A missed paint must not strand a tap in the input queue or stall a room.
// Share one monotonic clock with requestAnimationFrame and cap unseen local
// play, so a blocked GPU cannot run a whole exchange behind a frozen screen.
function preserveMovingStrike(now,painting,seat=0) {
  const pose=movingStrikePaint(match,replay,ws,now,painting,credit,DT,seat) ??
    contestedStrikePaint(match,replay,ws,now,painting,credit,DT,seat) ??
    exchangePaint(match,replay,ws,moveAt,now,painting,credit,DT,seat);
  if(pose?.resetInterpolation)localPrevious=null;
  if(pose?.hold)pendingImpact=pose.hold;
}
function advancePlay(now, singleStep = false, painting = false) {
    // A timer can get to contact ahead of rAF. Hand the exact tick to the
    // renderer once, without blocking a hidden page or a room authority.
    const realTime=responsiveCombat(match,replay,ws,studio);
    if(pendingImpact){
      if(impactPaintGate(pendingImpact,match,ws,now,singleStep,realTime,painting)==="wait"){
        // A draw latch must not consume elapsed combat time in responsive play.
        if(!realTime&&!pendingImpact.strikePose)updateAt=Math.max(updateAt,now);
        return;
      }
      pendingImpact=null;
    }
    const elapsed = Math.max(0, now - updateAt);
    const dt = Math.min(.12, elapsed / 1000);
    updateAt = Math.max(now, updateAt);
    // A short, continuous easing on emphatic local contacts. Input is still
    // sampled every simulation step. Remote clocks never change speed.
    const focus = realTime?0:Math.max(0, Math.min(1,(focusUntil-now)/166));
    // Slow the lesson around the catch. Never change a network or match clock.
    const lesson=!ws && !ground && match?.options.mode==="training" && ["parry","weave"].includes(match.options.drill);
    const partner=lesson && match.players[1];
    const escapeLesson=!ws && !ground && match?.options.mode==="training" &&
      match.options.drill==="escape" && match.players[0].mode==="carried";
    // In the local lesson a missed paint can hide an entire mounted cue.
    // Ease into the first beat until the player responds. Once accepted,
    // play the hit at full speed. Neither rooms nor replays spend extra ticks.
    const rider=!ws && !ground && !replay && match?.options.mode==="training" &&
      ["mat","thunder"].includes(match.options.drill) && match.players[0];
    const teachMount=rider && rider.matPlay?.id==="mount" && rider.matPlay.landed &&
      !rider.matPlay.queued && rider.matPlay.impacts?.length===1 && rider.age<87;
    const insideLesson=!ws && !ground && match?.options.mode==="training" &&
      match.options.drill==="inside" && match.players[0].mode==="grip";
    const learnAir=!ws && !replay && match?.options.mode==="training" &&
      ["airborne","skycatch"].includes(match.options.drill) && match.players[0].mode==="jump";
    const learnChase=!ws && !replay && !ground && match && chaseLesson(match) &&
      winding(match.players[0]) && !match.players[0].stepIn?.drive &&
      match.players[0].age<Math.round(moves[match.players[0].action].anticipationDuration*60)-11;
    // The whip lesson ends at rope contact. Give the outbound flight time
    // on screen before the result overlay, even when paints are sparse.
    const learnWhip=!ws && !ground && !replay && match?.version>=39 &&
      match.options.mode==="training" && match.options.drill==="whip" &&
      match.players[1]?.mode==="whipped" && !match.players[1].whip?.returning;
    const rate = gym ? gym.rate : learnWhip ? .42 : learnChase ? .24 : learnAir ? .38 : insideLesson ? .64 : teachMount ? .36 : escapeLesson ? .24 : partner?.mode==="attack" ?
      (!partner.hit && partner.age>=9 ? .14 : partner.hit && (match.players[0].guardContact?.parry || match.players[0].guardContact?.evaded) ? .3 : .5) :
      ws || ground ? 1 : match?.options.mode==="training" ? (timing?.pace ?? 1) :
      localRate(match,pace,replay?1:slamRate(match,settings.reduced),1-.45*focus*focus);
    credit = combatCredit(credit,dt*1000,rate,singleStep);
    while (credit >= DT && !paused) {
      credit -= DT;
      if (ground && arenaWalk) {
        const intent = ground.move(input.sample());
        $("coach").textContent = ground.direction;
        if (intent === "arena:enter") {
          play({ ...arenaWalkCard, mode: "singles", venue: "dome" });
          break;
        } else if (intent === "arena:ambush" && arenaWalk.ambush) {
          // The confrontation is an ordinary desk booking against the
          // rival the ground produced, with a fresh seed of its own.
          play({
            ...arenaWalkCard,
            mode: "singles",
            venue: "dome",
            ids: [arenaWalkCard.ids[0], arenaWalk.ambush.rival],
            designs: [arenaWalkCard.designs?.[0] ?? null, null],
            seed: crypto.getRandomValues(new Uint32Array(1))[0],
          });
          break;
        }
      } else if (ground) {
        const venue = ground.move(input.sample());
        if(ground.m.tick%180===0)saveGroundPosition();
        $("coach").textContent = ground.near
          ? groundPrompt(ground.near.id)
          : ground.direction;
        if (venue) {
          saveGroundPosition();
          const key = groundOwner??$("player").value,
            prior = visits[key] ?? {};
          if(venue.startsWith("gym/")){
            visits[key]={...prior,last:venue,track:"gym"};storage.set("showground",visits);
            play({...card("training"),venue:"dome",drill:venue.slice(4)},null,null,{id:key,training:venue});
            break;
          }
          const cup = venue === "cup";
          const booking = cup
            ? federationCup(selectedBase("player"), prior)
            : venueBooking(selectedBase("player"), venue);
          if (!booking) continue;
          $("venue").value = booking.venue;
          visits[key] = { ...prior, last: venue, track: ground.route };
          storage.set("showground", visits);
          play(
            {
              ...card("singles"),
              ...booking,
              designs: [selectedDesign("player"), null],
            },
            null,
            null,
            { id: key, cup },
          );
          break;
        }
      } else if (match) {
        if(gym) {
          if(gym.openRulesCard) {
            const player=match.players[0];
            const physical=sampleControls(player,match.version);
            const cmd=runtimeBoundary.stage("input",()=>{
              const translated=localCombatCommand(match,player,nearest(match,player),physical,venues[match.options.venue],earlyRunRoute,canCover,legalLocalSenton,{network:ws,replay,gym});
              input.noteTranslation(physical,translated);
              return translated;
            });
            if(match.tick===0)syncCombatLiveness(true);
            frameStage("simulation",()=>stepOpenRulesExhibition(match,{0:cmd}));
            observeLocalInput(match.players[0]);
            preserveMovingStrike(now,painting,0);
            if(match.result){
              paused=true;
              pwa?.refresh();
              credit=0;
              input.clear();
              const winner=match.players[match.result.winner];
              overlay("Open Rules Exhibition",winner?displayName(winner)+" wins":"Exhibition complete",
                match.result.method+" · No win record or replay saved",
                [["Rematch",()=>resetGym(true)],["Match desk",leave]]);
              break;
            }
            if(pendingImpact)break;
            continue;
          }
          if(!gym.practice && input.pendingAction) {
            resetGym(true,true);
            break;
          }
          if(gym.next) {
            if(now>=gym.next)resetGym(gym.practice);
            else credit=0;
            break;
          }
          const openMat=gym.practice&&gym.lesson===freeMountLesson;
          const activeSeat=openMat?openMatSeat(gym.matMode):gym.lesson.seat??0;
          const cmd=gym.practice?runtimeBoundary.stage("input",()=>takePendingNeutral(match.version)??input.sample(match.players[activeSeat],match.version)):gym.lesson.script[match.tick]??{};
          if(gym.practice && (activeSeat===0||gym.lesson.waitForPlayer) && !gym.lesson.rival && !match.tick && !cmd.act && !cmd.guard && !cmd.run && !cmd.x && !cmd.z) {
            credit=0;
            break;
          }
          const partner=openMat?openMatPartner(match,gym.matMode):gym.guide?gymGuidePartner(gym,match):
            gym.lesson.rival?.[match.tick]??{guard:!!gym.lesson.guard};
          const gymStep=openMat?stepMountPractice:step;
          if(gym.practice && match.tick===0)syncCombatLiveness(true);
          frameStage("simulation",()=>gymStep(match,{[activeSeat]:cmd,[1-activeSeat]:partner}));
          if(gym.practice && match.version>=39)observeLocalInput(match.players[activeSeat]);
          if(gym.guide&&observeGymGuide(gym,match,cmd))showGym();
          preserveMovingStrike(now,painting,activeSeat);
          if(match.phase!=="live" || ((!gym.practice || gym.lesson.rival) && match.tick>=gym.lesson.end)) {
            gym.next=now+(gym.practice?1400:680);
            break;
          }
          if(pendingImpact)break;
          continue;
        }
        if (ws) {
          sendRoomControls(now);
          break;
        }
        let cmd, capturedAt=null;
        if (replay) {
          cmd=runtimeBoundary.stage("replay",()=>replayPlayback.command(match.tick));
        } else {
          if(pendingNeutral || !openingPress) {
            cmd=sampleControls(match.version >= 9 ? match.players[0] : undefined,match.version);
            capturedAt=input.lastEdgeAt;
          } else {
            cmd=cleanInput({...openingPress.command,paced:settings.paced},match.version);
            capturedAt=openingPress.at;
            openingPress=null;
          }
          if(!gym){
            runtimeBoundary.stage("input",()=>{
              const player=match.players[0];
              const target=nearest(match,player);
              cmd=releaseRopeFollowup(match,player,target,cmd,noteReservation);
              const admitted=cmd;
              cmd=localCombatCommand(match,player,target,cmd,venues[match.options.venue],earlyRunRoute,canCover,legalLocalSenton,{network:ws,replay,gym});
              input.noteTranslation(admitted,cmd);
              cmd=releaseLocalLandingCall(match,player,target,cmd,noteReservation);
              cmd=surgeInput(match,cmd,studio.surge);
            });
          }
          // Keep the opponent at the bell until both the renderer and player
          // are ready. This never stops a room clock or a recorded bout.
          if (waitForOpeningInput(match,cmd,{mobile:mobile.matches,quick:quickOpening})) {
            credit = 0;
            break;
          }
          if(replayCapture&&!replayCapture.record(match.tick,cmd)){
            replayCapture=null;
            lastInput=recording.length?JSON.stringify(recording.at(-1)[1]):"";
          }
          // Preserve the existing unranked alternate-finish tape even if
          // optional retained capture cannot certify the whole match.
          if(!replayCapture){
            const packed=JSON.stringify(cmd);
            if(packed!==lastInput){recording.push([match.tick,cmd]);lastInput=packed;}
          }
        }
        // The pre-step snapshot is the renderer's interpolation bridge. It
        // is kept on local action steps too: sampleFrame presents the new
        // action from its own tick, so blending through a press keeps every
        // position continuous instead of jumping whole ticks between paints.
        if (credit < DT)
          localPrevious = {
            ...match,
            pin: match.pin && { ...match.pin },
            players: match.players.map((p) => ({ ...p })),
            events: [...match.events],
            table: { ...match.table },
          };
        if(!replay && match.tick===0)syncCombatLiveness(true);
        const beforeStep=match.tick;
        frameStage("simulation",()=>step(match, { 0: cmd }));
        if(replay)runtimeBoundary.stage("replay",()=>replayPlayback.advanced(match,beforeStep));
        else {
          replayCapture?.observe(match);
          combatLearning.observe(match);
        }
        if(!replay && match.version>=39)observeLocalInput(match.players[0]);
        if(!replay && match.players[0].actionStart===match.tick) {
          if(match.version<39 && frameStatsRequested() && cmd.act && capturedAt!=null &&
             match.players[0].inputFeedback?.pressedAt===match.tick) {
            rememberStroke(match.tick,capturedAt);
          }
        }
        chances?.observe(match);
        story?.observe(match);
        if (match.version >= 9 && match.phase === "live") {
          const impact = match.events.findLast(e => e.t === match.tick &&
            (e.outcome === "hit" || e.outcome === "block" || e.type === "corner-hit"));
          // A normal exchange must not wait for a paint between consecutive
          // ticks, and it keeps the interpolation snapshot: the sampler shows
          // the contact on its own tick inside the blend. Heavier contacts
          // below still owe the exact-tick paint, so only they discard it.
          if(impact && match.version>=32 && (impact.outcome==="block" || ["punch","kick"].includes(impact.type))) {
          } else if (impact) {
            if (!realTime && !settings.reduced && match.options.mode !== "training" &&
                (match.version<31 || !impact.outcome || !["punch","kick"].includes(impact.type) || impact.pressure===3) &&
                match.options.format === "standard" && impact.outcome === "hit" &&
                (impact.impulse >= .84 || impact.type === "signature")) focusUntil = now + 166;
            // Hold only the picture on local contacts. Taps are still queued,
            // and neither the fixed-step clock nor any network tick is lost.
            if (!realTime && !settings.reduced && match.options.mode !== "training") {
              const hold = impact.slamPower?Math.round(39+21*impact.slamPower):match.version>=31 ?
                (impact.pressure===3 ? 32 : impact.riposte ? 22 : impact.outcome==="block" ? 0 :
                 ["punch","kick"].includes(impact.type) ? 0 : 34) :
                impact.pressure===3 ? 65 : impact.riposte ? 53 : impact.outcome === "block" ? 16 : (impact.impulse ?? .6) >= .84 ? 48 : 28;
              updateAt = Math.max(updateAt, now + hold*studio.hold);
            }
            pendingImpact = { game:match, tick:match.tick, at:now };
            localPrevious = null;
            credit = impactCredit(credit,realTime);
          }
        }
        // Legacy openings have a distinct latch. Current openings use the
        // same strike pose as later attacks, including a late first paint.
        if (!replay && match.version<39 && match.tick === 2 && match.players[0].mode === "attack" &&
            match.players[0].strikeKey && match.players[0].age === 1) {
          localPrevious = null;
          pendingImpact = { game:match, tick:match.tick, at:now };
        } else if (!pendingImpact) preserveMovingStrike(now,painting);
        timing?.observe(match, cmd);
        highlights.record(match);
        if (match.phase === "result") finish();
        if (pendingImpact) break;
      }
    }
}

// A held movement/guard is a short lease. Losing focus must release it even
// when the browser stops scheduling frames and the room clock keeps running.
function takePendingNeutral(version) {
  if(!pendingNeutral)return null;
  pendingNeutral=false;
  return cleanInput({x:0,z:0,guard:false,run:false,act:null,...(version>=39?{neutral:true}:{})},version);
}
function sampleControls(player,version) {
  return takePendingNeutral(version)??runtimeBoundary.stage("input",()=>cleanInput({...input.sample(player,version),paced:settings.paced},version));
}

function sendRoomControls(now) {
  if(ws.readyState!==1)return;
  const command=sampleControls(match.players[seat],match.version);
  const packed=JSON.stringify(command);
  if(!command.act && !command.neutral && packed===lastInput && now-lastNet<=250)return;
  if(ws.sendInput(command)){
    lastNet=now;
    lastInput=packed;
  }else{
    // Do not renew a failed lease or carry attacks over to a replacement seat.
    if(command.neutral)pendingNeutral=true;
    if(command.act)input.noteReservation(command,"rejected","connection");
  }
}

function releaseRoomInput() {
  closeLocalReservations();
  openingPress=null;
  input.clear();
  pendingNeutral=true;
  if (ws?.readyState !== 1) return;
  const neutral = {x:0,z:0,guard:false,run:false,act:null,neutral:true};
  if(!ws.sendInput(neutral))return;
  lastInput=JSON.stringify(neutral);
  lastNet=performance.now();
  pendingNeutral=false;
}

// WebGL can silently discard a render while timers, audio and rAF continue.
// Keep this separate from pause, fault recovery and the remote room clock.
const recovery=$("graphics-recovery");
recovery.addEventListener("cancel",event=>event.preventDefault());
$("graphics-exit").onclick=leave;
function updateGraphicsNotice(){
  if(!graphicsBlocked || screen!=="game"){
    if(recovery.open)recovery.close();
    return;
  }
  const button=$("graphics-retry");
  button.hidden=!canRetryGraphics()&&!retry;
  button.disabled=!!retry;
  recovery.querySelector("p").textContent=(ws
    ?"Controls released. The room clock continues."
    :"Play is suspended.")+" "+(retry?"Checking a new arena in Performance mode…":
      retryFailed?"The new canvas couldn’t draw the match. Close other graphics apps and retry, or wait for recovery.":
      button.hidden?"Waiting for the display to recover.":
      "Wait for the display to recover, or try Performance mode for this match. Your saved settings stay the same.");
  if(!recovery.open)recovery.showModal();
}
function loseGraphics(){
  restorePending=false;
  if(graphicsBlocked)return;
  graphicsBlocked=true;
  graphicsLosses++;
  credit=0;
  localPrevious=null;
  // Do not allow one failing subsystem to suppress the remaining cleanup.
  let first;
  const attempt=(stage,operation)=>{
    try{operation();}catch(error){
      if(!first)first={stage,error};
      else try{console.warn("Secondary graphics-loss cleanup failure",stage,error);}catch{}
    }
  };
  attempt("input",releaseRoomInput);
  attempt("audio",()=>music.pause());
  attempt("audio",()=>crowd.pause());
  if(sound)attempt("audio",()=>muteEffects(audioCtx));
  attempt("liveness",suspendCombatLiveness);
  attempt("frame-metrics",syncFrameCapture);
  // A runtime fault owns the recovery UI instead of a graphics modal.
  if(first)runtimeBoundary.stage(first.stage,()=>{throw first.error;});
  runtimeBoundary.stage("graphics-notice",updateGraphicsNotice);
}
let retry=null,retryFailed=false,unbindArena=watchArena($("arena"));
function watchArena(canvas){
  const lost=event=>{
    event.preventDefault();
    // The new surface may itself be lost before its first visible redraw.
    replacementReady=false;
    runtimeBoundary.run("graphics-loss",()=>match??ground?.m,loseGraphics);
  };
  const restored=()=>{
    // Three rebuilds its state in the same event. Wait for the next frame.
    if(graphicsBlocked)restorePending=true;
  };
  canvas.addEventListener("webglcontextlost",lost);
  canvas.addEventListener("webglcontextrestored",restored);
  return ()=>{
    canvas.removeEventListener("webglcontextlost",lost);
    canvas.removeEventListener("webglcontextrestored",restored);
  };
}
function graphicsLost(){
  if(arena?.renderer.getContext().isContextLost())loseGraphics();
  return graphicsBlocked;
}
function replaceArenaSurface(surface,runtime,next){
  const old=arena,canvas=$("arena");
  const unbind=watchArena(surface);
  canvas.replaceWith(surface);
  surface.id=canvas.id;
  unbindArena();
  unbindArena=unbind;
  arenaRuntime=runtime;
  arena=next;
  retireSurface(old);
}
function discardFailedArena(){
  retry=null;
  replaceArenaSurface(emptySurface($("arena")),null,null);
  graphicsBlocked=restorePending=retryFailed=replacementReady=performanceRetry=false;
}
function canRetryGraphics(){
  return graphicsBlocked&&!restorePending&&!runtimeBoundary.failure&&screen==="game"&&
    arena&&!arena.disposed&&!ground&&match?.version===currentRules&&match.options?.ids?.length&&
    !showing&&!celebration&&match.phase==="live"&&!replayPlayback?.expired();
}
$("graphics-retry").onclick=async()=>{
  if(retry||!canRetryGraphics())return;
  const source=arena,token=epoch,loss=graphicsLosses,room=ws,local=match,owner={};
  const current=()=>retry===owner&&canRetryGraphics()&&token===epoch&&source===arena&&room===ws&&
    (room||local===match)&&loss===graphicsLosses&&!document.hidden;
  retry=owner;
  retryFailed=false;
  updateGraphicsNotice();
  try{
    const outcome=await prepareRecovery({
      canvas:$("arena"),current,read:()=>intro?entrancePose():match,
      configure:next=>{
        next.recoverySurface=true;
        next.angle=source.angle;
        next.blood=blood;
        next.configure("performance",settings.reduced);
        if(next.controlFrame){
          next.controlFrame.lower=controlLower;
          next.controlFrame.enabled=liveControlFraming({screen,paused,replay,showing,intro,celebration,ground});
        }
      },
      commit:(canvas,runtime,next,tick)=>{
        replaceArenaSurface(canvas,runtime,next);
        performanceRetry=replacementReady=restorePending=true;
        graphicsReplacements++;
        replacedPose=tick;
      }
    });
    if(current()&&outcome!=="ready")retryFailed=true;
  }catch(error){
    if(current()){
      retryFailed=true;
      console.warn("Performance recovery unavailable",error);
    }
  }finally{
    if(retry===owner){
      retry=null;
      updateGraphicsNotice();
    }
  }
};
function abandonGraphicsRecovery(){
  // A faulted match cannot resume. Release the graphics modal so that the
  // runtime recovery UI, rather than a stale recovery promise, owns the exit.
  restorePending=false;
  graphicsBlocked=false;
  try{updateGraphicsNotice();}
  catch(error){
    try{console.warn("Graphics recovery notice failed",error);}catch{}
  }
}
function restoreGraphics(){
  if(runtimeBoundary.failure){abandonGraphicsRecovery();return;}
  const completed=runtimeBoundary.run("graphics-restore",()=>match??ground?.m,()=>{
    runtimeBoundary.stage("frame-metrics",syncFrameCapture);
    // A loss during first submission can precede assignment of the card.
    // Offer retry as soon as it owns an actual match and legible pose.
    if(!retry&&!restorePending&&screen==="game"&&$("graphics-retry").hidden===!!canRetryGraphics())
      runtimeBoundary.stage("graphics-notice",updateGraphicsNotice);
    if(!restorePending || document.hidden || arena?.renderer.getContext().isContextLost())return;
    restorePending=false;
    if(arena && !arena.disposed){
      if(!replacementReady)arena.restoreGraphics?.();
      replacementReady=false;
      resetShot();
      arena.resize();
      // Re-submit the held pose before any tick can spend the outage time.
      const held=ground?.m??match;
      if(screen==="game" && held && !intro && !showing && !celebration){
        drawArena(held,0);
        pendingImpact=null;
      }
      if(arena.renderer.getContext().isContextLost())return;
    }
    runtimeBoundary.stage("input",()=>input.clear());
    frameAt=updateAt=performance.now();
    retry=null;
    retryFailed=false;
    graphicsBlocked=false;
    runtimeBoundary.stage("frame-metrics",syncFrameCapture);
    runtimeBoundary.stage("graphics-notice",updateGraphicsNotice);
    if(screen==="game" && !paused)runtimeBoundary.stage("audio",startAudio);
    graphicsRestores++;
  });
  if(!completed && runtimeBoundary.failure)abandonGraphicsRecovery();
}
function serviceInput(){
  // A task already queued when the page retired may outlive its interval.
  if(pageRetired)return;
  runtimeBoundary.run("input-timer",()=>match??ground?.m,()=>{
    runtimeBoundary.stage("frame-metrics",syncFrameCapture);
    if(graphicsBlocked)return;
    runtimeBoundary.stage("liveness",syncCombatLiveness);
    serviceInputWork();
    runtimeBoundary.stage("liveness",()=>combatLiveness?.sample("input",performance.now()));
  });
}
function serviceInputWork() {
  // Capture short pad presses between frames, including the entrance.
  runtimeBoundary.stage("input",()=>input.pollGamepad(true));
  if(!input.active() || !match || paused || graphicsLost())return;
  const now = performance.now();
  // The room owns the tick. Dispatch a captured edge in its input task even
  // when the last paint just spent the browser's fractional tick credit.
  // A queued focus release still has priority over any new press.
  if(ws && match.version===currentRules && input.pendingAction && !pendingNeutral){
    sendRoomControls(now);
    return;
  }
  const pending=input.pendingAction||input.pendingMovement;
  // Let advancePlay account for fractional credit and the actual lesson
  // speed. A pending press can use the next due tick, never an early tick.
  if (now<=updateAt || (!pending && now-updateAt<40)) return;
  // While presentation is stalled, spend at most one tick on a queued
  // action or steering tap; a hidden CPU exchange or replay must not run ahead.
  const stalled = !ws && now - frameAt > 140;
  if (stalled && (replay || ground || !pending)) return;
  advancePlay(now, stalled);
  if (!ws && !pendingImpact && match && (match.phase === "result" || match.events.at(-1)?.n > eventsSeen)) frameStage("hud",()=>paintHud());
}

function entrancePose(){
  const stage=stageMoment(match,intro.time*2.25/(intro.royal?3.25:2.25),false);
  if(intro.royal)stage.royalArrival=Math.min(1,intro.time/3.25);
  return stage;
}
function drawFrame(roomSample=false) {
  // rAF's timestamp can predate the input microtask by a full GPU queue.
  // Sample the same monotonic clock on the input and rendering paths.
  const now = performance.now();
  const elapsed=Math.max(0,(now-frameAt)/1000),dt=Math.min(.12,elapsed);
  const slowCard=(ws||performanceRetry||settings.graphics==="performance") && screen==="game" &&
    !paused && !intro && !celebration && !showing && !replay && !ground &&
    match?.version===currentRules && match.phase==="live" && match.options.mode!=="training"
    ?(ws??match):null;
  // A room swaps its match object on every packet. Yield by connection after
  // an expensive submission, keeping leases and confirmed strike paints live.
  if(!roomSample && slowFrames.defer(slowCard,now)){
    if(ws)advancePlay(now,false,true);
    return;
  }
  frameAt=now;
  if(screen==="game"&&intro){
    intro.time+=dt;
    const length=intro.royal?3.25:2.25;
    const first=runtimeBoundary.stage("input",()=>input.sample(undefined,match.version));
    if(first.act||first.x||first.z||first.guard||first.run)skipEntrance(first);
    else if(intro.time>=length)skipEntrance();
    else {
      const stage=entrancePose();
      if(matchCinema){
        const state=matchCinema.update(dt);
        setLetterbox(state?.letterbox??0);
        if(arena)arena.cinemaShot=state?{shot:state.shot,local:state.local}:null;
      }
      runtimeBoundary.stage("render",()=>drawArena(stage,dt));
    }
  }
  if(screen==="game"&&celebration&&!showing){
    celebration.time+=dt;runtimeBoundary.stage("render",()=>drawArena(stageMoment(match,celebration.time,true),dt));
    // The finish cinema shares the celebration clock: bars hold through
    // the push-in and lift as the results panel takes over. Without a
    // director (reduced motion, online, replay) the original timing and
    // bare frame are untouched.
    if(matchCinema){
      const state=matchCinema.update(dt);
      setLetterbox(state?.letterbox??0);
      if(arena)arena.cinemaShot=state?{shot:state.shot,local:state.local}:null;
      if(!state){celebration=null;matchCinema=null;setLetterbox(0);if(arena)arena.cinemaShot=null;}
    }else if(celebration.time>=2.35)celebration=null;
  }
  let newPose=false;
  if (screen === "game" && showing) {
    const clip = highlights.best;
    const prior=showing.tick;
    if(filmTools.frame(showing,clip,$("studio").open?0:dt,settings.reduced)){
      if(showing.playing || !arena.reviewStill || arena.poseTick!==showing.tick) {
        const event={...clip.event,frames:clip.frames,reviewAngle:showing.angle,freeze:!showing.playing,scene:showing.scene};
        const frame=highlights.at(showing.tick);
        runtimeBoundary.stage("render",()=>drawArena(frame,dt,event));
        if(sound && audioCtx && !graphicsBlocked && !document.hidden && showing.playing && showing.tick>prior){
          const hits=frame.events.filter(e=>e.t>prior && e.t<=showing.tick);
          if(hits.length)runtimeBoundary.stage("audio",()=>soundEvents(audioCtx,hits,audioCtx.currentTime,frame.options?.venue ?? match.options.venue));
        }
      }
    }else closeImpact();
  }
  if (screen === "game" && !paused) {
    // A late room draw only presents an already received sample. The
    // normal frame and input timer retain exclusive command ownership.
    if(!roomSample)advancePlay(now,false,true);
    if (ground) runtimeBoundary.stage("render",()=>drawArena(ground.m, dt));
    else if (match) {
      const previous = ws ? netPrevious : localPrevious;
      const visual = !previous || match.phase!=="live" ? match :
        ws ? roomPresentation.sample(previous,match,previous.tick+(now-netArrival)*.06,now,roomSample) :
          sampleFrame(previous,match,previous.tick+credit/DT);
      const evidenceActive=gameplayEvidence&&!ws&&!replay&&visual.phase==="live";
      if(evidenceActive)for(const actor of arena.actors)actor.qualification??={};
      const timing=drawTiming&&evidenceActive&&match.version===currentRules&&match.players.length===2?drawTiming:null;
      const drawAt=evidenceActive?performance.now():0;
      timing?.begin(drawAt);
      runtimeBoundary.stage("render",()=>timing?drawArena(visual,dt,null,null,timing):drawArena(visual, dt));
      if(graphicsLost())return;
      if(ws)roomSubmittedAt=performance.now();
      if(slowCard)slowFrames.submitted(slowCard,ws?Math.max(elapsed,(roomSubmittedAt-now)/1000):elapsed);
      if(combatLiveness && !replay && visual.phase==="live"){
        const done=performance.now();
        timing?.end(done,arena,match,visual);
        combatLiveness.sample("render",done,visual.tick);
        if(evidenceActive)runtimeBoundary.stage("diagnostics",()=>gameplayEvidence.frame(match,visual,arena.actors,done,done-drawAt));
      }
      if(visualAudit && !replay && visual.phase==="live" && (!ws||visual.viewer===seat)){
        const seat=controlledSeat();
        runtimeBoundary.stage("diagnostics",()=>{
          const at=performance.now(),sample=visualAudit.frame(visual.players[seat],arena.actors[seat],at);
          combatTrace?.frame(visual,arena.actors,sample,at);
        });
      }
      if(!ws && !replay && frameStatsRequested())newPose=measureStrike(visual);
      pendingImpact = null;
      // Match network sound and damage feedback to the displayed packet time.
      const hudState = ws ? visual : match;
      // The label can expire between 30 Hz HUD updates. Refresh it on
      // the first displayed frame at that tick, including interpolated rooms.
      if (hudState.events.at(-1)?.n > eventsSeen || hudState.tick>=captionUntil || now-lastHudAt >= 1000/30) {
        lastHudAt=now;
        frameStage("hud",()=>paintHud(hudState));
      }else if(!ws&&!replay&&mobile.matches&&hudState.phase==="live"){
        // A short windup can start between two full HUD paints. Draw the
        // Guard rim with that frame without repainting the entire score.
        frameStage("hud",()=>paintGuardWarning(hudState,hudState.players[seat]??hudState.players[0],
          $("game").hasAttribute("data-floor")));
      }
    }
  }
  if(screen==="game"&&!paused&&frameStatsRequested())measureFrame(elapsed,newPose);
}
const runtimeBoundary=createRuntimeBoundary((failure,error)=>{
  // Freeze the damaged match before optional diagnostics or browser lifecycle work.
  paused=true;credit=0;pendingImpact=null;localPrevious=null;
  const cleanup=(stage,operation)=>{
    try{operation();}
    catch(cause){
      let message="Unprintable cleanup error";
      try{message=String(cause?.message??cause);}catch{}
      (failure.cleanupErrors??=[]).push({stage,message});
    }
  };
  // One failing subsystem must not prevent input release or the other audio cleanup.
  cleanup("liveness",suspendCombatLiveness);
  cleanup("input",releaseRoomInput);
  cleanup("music",()=>music.pause());
  cleanup("crowd",()=>crowd.pause());
  if(sound)cleanup("effects",()=>muteEffects(audioCtx));
  cleanup("pwa",()=>pwa?.refresh());
  cleanup("evidence",()=>gameplayEvidence?.fault(ws?{stage:failure.stage,tick:failure.tick}:failure));
  cleanup("console",()=>console.error("FRWF runtime fault",failure,error));
  const details=JSON.stringify(failure,null,2);
  const message="Tick "+(failure.tick??"unknown")+" · "+failure.stage+" · "+failure.message;
  overlay("FRWF · Runtime recovery",replay?"Replay interrupted":"Combat interrupted",message,[
    ["Copy diagnostic",()=>{navigator.clipboard?.writeText(details).then(()=>{
      $("overlay-text").textContent=message+" · Diagnostic copied";
    }).catch(()=>{$("overlay-text").textContent=details;});if(!navigator.clipboard)$("overlay-text").textContent=details;}],
    ["Match desk",leave]
  ]);
},combatLiveness?.measureStage);
function frame(){
  if(pageRetired)return;
  // Keep a live frame pump even after a fault; never step the damaged match.
  requestAnimationFrame(frame);
  if(screen==="game"&&(replayPlayback?.expired()||
      resultReplayDeadline!==null&&Date.now()>=resultReplayDeadline)){
    leave();$("setup-message").textContent="The recording reached its 12-hour retention deadline.";return;
  }
  // Graphics restoration owns its existing independent recovery boundary.
  if(graphicsBlocked){restoreGraphics();return;}
  runtimeBoundary.run("animation-frame",()=>match??ground?.m,()=>{
    runtimeBoundary.stage("frame-metrics",syncFrameCapture);
    if(screen==="game" && runtimeBoundary.stage("graphics-check",graphicsLost))return;
    runtimeBoundary.stage("liveness",()=>{
      syncCombatLiveness();
      combatLiveness?.sample("frame",performance.now());
    });
    drawFrame();
  });
}
function networkAvailable(activity){
  if(navigator.onLine!==false)return true;
  $("setup-message").textContent=activity+" need a connection. Your downloaded local matches and practice remain available offline.";
  return false;
}
async function rankedMatch(){
  if(!networkAvailable("Ranked matches"))return;
  const token=beginView(),id=selectedBase("player");
  if(token===null)return;
  $("hud").hidden=true;
  const cancel=()=>{ladder("cancel",id).catch(()=>{});leave();};
  try{
    const [profile,standings]=await Promise.all([ladder("profile",id),fetch("/api/ladder").then(r=>r.json())]);
    if(token!==epoch)return;
    const leaders=standings.rows.slice(0,3).map(row=>fighters[row.wrestler].name+" #"+row.badge+" · "+row.rating);
    overlay("RANKED SINGLES · #"+profile.badge,"Finding a rival",
      profile.rating+" rating · "+profile.wins+" wins / "+profile.played+" matches"+(leaders.length?" · Leaders "+leaders.join(" / "):""),[["Cancel search",cancel]]);
    while(token===epoch){
      const result=await ladder("join",id);
      if(token!==epoch)return;
      if(result.code){online(result.code,result.host);return;}
      await new Promise(done=>setTimeout(done,2200));
    }
  }catch(error){problem(error,token);}
}
async function online(existing,pass){
  if(!networkAvailable("Online rooms"))return;
  const token=beginView();
  if(token===null)return;
  let active=false,latest=null,loading=0,capacity=2,ranked=!!pass,disconnected=false,openingPending=false;
  try{
    let code=existing,host=pass;
    if(!code){
      const response=await fetch("/api/rooms",{method:"POST",headers:{"Content-Type":"application/json","x-ringfall-rules":String(currentRules)},
        body:JSON.stringify(card(mode))});
      const booking=await response.json().catch(()=>null);
      if(response.status!==201)throw Error(typeof booking?.error==="string"?booking.error:
        "Could not open a private room on the game server.");
      ({code,host}=booking);
    }
    if(token!==epoch)return;
    const join=new URL(location.origin+location.pathname);
    join.searchParams.set("room",code);
    const roomName=total=>ranked?"Ranked singles":total===4?"Online Tag":total===2?"Private room":roomBySize(total)?.label;
    const lobby=(count,total)=>overlay(roomName(total)+(total>2?" · "+count+"/"+total+" joined":""),
      total===2?"Waiting for opponent":roomBySize(total)?.mode==="tag"?"Waiting for teams":"Waiting for players",ranked?"Both wrestlers must connect within 30 seconds.":join.href,
      [...(ranked?[]:[["Copy invite",async()=>{try{await navigator.clipboard.writeText(join.href);$("overlay-kicker").textContent="Invite copied";}catch{$("overlay-text").textContent=join.href;}}]]),["Match desk",leave]]);
    lobby(1,existing?2:roomFormat(mode).size);
    function reconnect(){
      paused=true;suspendCombatLiveness();roomPresentation.reset();input.clear();
      syncFrameCapture();
      pwa?.refresh();
      overlay("Match paused","Reconnecting","The room holds each disconnected seat for 12 seconds.",[["Leave match",leave]]);
    }
    function resumeReady(){
      $("overlay").hidden=true;paused=false;
      syncFrameCapture();pwa?.refresh();frameAt=updateAt=performance.now();lastInput="";
      syncCombatLiveness(true);
      if(openingPending){openingPending=false;startAudio();tone(780,.3);}
    }
    function observeRoomFrame(frame){
      const view=visualAudit?roomMotionView(frame,seat):roomReceiptView(frame,seat);
      if(!view)return;
      input.observeAuthority(view);
      if(!visualAudit&&!combatLiveness)return;
      const at=performance.now();
      // Only a received packet may advance the room's authority heartbeat.
      // Project the local seat before observing motion or reporting receipts.
      combatLiveness?.sample("authority",at,frame.tick);
      visualAudit?.receipts(view);
      combatTrace?.authority(frame,seat,at,view);
    }
    function onLost(retrying){
      if(token!==epoch)return;
      if(latest?.phase==="result"){$("rematch-vote")?.remove();return;}
      if(retrying){if(!active)++loading;reconnect();return;}
      ++loading;active=false;
      paused=true;
      syncFrameCapture();
      pwa?.refresh();
      overlay("Room closed","Connection ended","The booking expired or a player left.",[["Match desk",leave]]);
    }
    async function handle(msg){
      if(token!==epoch)return;
      if(msg.type==="seat"){seat=msg.slot;capacity=msg.capacity;ranked=msg.ranked;return;}
      if(msg.type==="input" && msg.status==="rejected") {
        input.rejected={reason:msg.reason,at:performance.now()};return;
      }
      if(msg.type==="lobby"){lobby(msg.count,msg.total);return;}
      if(msg.type==="connection"){
        disconnected=msg.waiting>0;
        if(disconnected)reconnect();
        else if(active&&!latest?.result)resumeReady();
        return;
      }
      if(msg.type==="votes"&&latest?.result){
        let button=$("rematch-vote");
        if(!button){
          button=document.createElement("button");
          button.id="rematch-vote";button.className="overlay-action";
          button.onclick=()=>{ws.send(JSON.stringify({type:"rematch"}));button.disabled=true;};
          $("overlay-actions").prepend(button);
        }
        button.textContent="Rematch · "+msg.count+"/"+capacity;
        return;
      }
      if(msg.type==="rank"){
        $("overlay-kicker").textContent=latest.result.method+" · Rating "+msg.ratings[seat];return;
      }
      if(msg.type==="start"){
        const generation=++loading;openingPending=true;
        roomPresentation.reset();
        if(!msg.resumed){
          visualAudit?.reset();combatTrace?.reset();combatLiveness?.reset();
        }
        latest=msg.match;captionFloor=0;active=false;paused=true;netPrevious=null;lastInput="";eventsSeen=latest.serial;
        syncFrameCapture();
        pwa?.refresh();
        optionalFeedback.reset();
        highlights=new Highlight();input.clear();showing=null;$("replay-strip").hidden=true;
        overlay(roomName(capacity),
          "Preparing the match","Players connected. Loading the arena and wrestlers. Controls activate when the arena is ready.",
          [["Leave match",leave]]);
        const current=()=>token===epoch&&generation===loading&&!active;
        async function admit(temporary=false){
          if(!current())return;
          if(temporary)overlay("Private room","Preparing the match","Opening a Performance canvas.",[["Leave match",leave]]);
          let a;
          try{
            try{a=await getArena(msg.match.version,temporary);}
            catch(error){
              if(offerOpeningRetry(error,current,()=>admit(true)))return;
              throw error;
            }
            if(!a||!current())return;
            await a.setCard(msg.match.options.ids,msg.match.options.venue,msg.match.options.designs);
            if(!current())return;
            // Keep receiving v4 frames during a retry. Never rewind to the
            // start packet or duplicate the seat, connection or match.
            match=latest;observeRoomFrame(match);
            active=true;hud(match);paintHud();frameAt=updateAt=performance.now();
            if(match.result){openingPending=false;finish();return;}
            if(disconnected){reconnect();return;}
            resumeReady();
          }catch(error){
            if(token===epoch&&generation===loading)problem(error,token);
          }
        }
        await admit();
      }
      if(msg.type==="frame"||msg.type==="sample"){
        netPrevious=latest;netArrival=performance.now();
        latest=msg.type==="frame"?msg.match:readFrame(latest,msg.frame);
        if(msg.type==="frame"&&latest.version===currentRules){
          // A re-admission replaces ownership even when the tick is equal.
          // Never interpolate through a retired seat's pending controls.
          netPrevious=null;roomPresentation.reset();
        }else if(active&&!paused&&!document.hidden&&!graphicsBlocked)
          roomPresentation.receive(netPrevious,latest,netArrival);
        else roomPresentation.reset();
        // Keep admitted-seat decisions even when a slow paint misses a receipt page.
        observeRoomFrame(latest);
        highlights.record(latest);
        if(active){
          match=latest;
          if(match.result)finish();
          else if(msg.type==="sample" && ws && screen==="game" && !pageRetired &&
              !paused && !graphicsBlocked && !document.hidden && !replay && !showing &&
              !intro && !celebration && !ground &&
              roomStrikeDue(netPrevious,match,seat,netArrival,frameAt,roomSubmittedAt)){
            runtimeBoundary.run("room-paint",()=>match,()=>{
              if(!runtimeBoundary.stage("graphics-check",graphicsLost))drawFrame(true);
            });
          }
        }
      }
    }
    ws=joinRoom({code,host,onMessage:msg=>handle(msg).catch(e=>problem(e,token)),onLost});
  }catch(error){problem(error,token);}
}
async function openArchive() {
  if(!switchPage("archive"))return;
  if ($("gallery").childElementCount) return;
  try {
    const list = await (await fetch("/archive/manifest.json")).json();
    for (const item of list) {
      const fig = document.createElement("figure"),
        img = new Image(),
        cap = document.createElement("figcaption");
      img.src = item.url;
      img.loading = "lazy";
      img.alt = item.title;
      cap.textContent = item.title;
      fig.append(img, cap);
      $("gallery").append(fig);
    }
  } catch {
    $("gallery").textContent = "Archive unavailable.";
  }
}
Object.entries(venues).forEach(([id, v]) => option($("venue"), id, v.name));
disciplines.forEach((name,i)=>option($("discipline"),String(i),name));
Object.entries(drills).forEach(([id, d]) => option($("drill"), id, d.title));
for(const {kind,label,size} of roomFormats){
  for(const id of ["friend-kind","room-size"])option($(id),kind,label+" · "+size+" players");
}
$("room-size").onchange=()=>setMode($("room-size").value);
fillRoster();
$("drill").value="timing";
const requestedDrill = new URLSearchParams(location.search).get("drill");
if (Object.hasOwn(drills, requestedDrill)) $("drill").value = requestedDrill;
const requestedMode = new URLSearchParams(location.search).get("mode");
const requestedFormat = new URLSearchParams(location.search).get("format");
if ([...$("format").options].some(o=>o.value === requestedFormat)) $("format").value = requestedFormat;
const modeButtons = [...document.querySelectorAll("[data-mode]")];
setMode(
  roomFormat(requestedMode) || modeButtons.some((button) => button.dataset.mode === requestedMode)
    ? requestedMode
    : "singles",
);
paintAudio();
for (const b of document.querySelectorAll("[data-mode]"))
  b.onclick = () => setMode(b.dataset.mode);
for (const b of document.querySelectorAll("[data-page]"))
  b.onclick = () => (b.dataset.page === "archive" ? openArchive() : leave());
$("player").onchange = $("opponent").onchange = () => {
  updateCard();
  updatePlate();
};
for(const id of seatFields.slice(2))$(id).onchange=prefetchDesk;
$("format").onchange = updateCard;
$("venue").onchange = () => {
  updatePlate();
  updateCard();
};
$("home").onclick = (e) => {
  e.preventDefault();
  leave();
};
$("live-audio").onclick=$("film-audio").onclick=$("audio").onclick=()=>audio(!sound);
$("last-replay").onclick = () => {
  if(lastReplay)void watchRetainedReplay(lastReplay.id);
};
$("watch-switch").onclick=()=>{
  const tape=switchTape(card("training"));
  play(tape.options,tape);
};
function wildCard() {
  const {options,history}=deal(card("singles"),roster.filter(f=>unlocked(f,flags)),venues,storage.get("shuffle",{}));
  storage.set("shuffle",history);
  play(options);
}
$("wild").onclick=wildCard;
const layouts=["rail","back","pocket","space"];
function quickMatch(force) {
  const options=card("singles");
  if(!layouts.includes(force))return play(quickMatchOptions(options),null,null,null,null,{quick:true});
  if(force==="rail" || force==="back")options.venue="dome";
  const starts=venues[options.venue].ring?["rail","pocket","space"]:["pocket","space"];
  const previous=storage.get("lastOpening","");
  const candidates=starts.filter(s=>s!==previous);
  const opening=layouts.includes(force)?force:previous?candidates[options.seed%candidates.length]:starts[0];
  storage.set("lastOpening",opening);
  play({...options,opening,closeStart:true});
}
$("quick").onclick=()=>{
  if(pwa&&!pwa.canNavigate()){revealDeskSection(document,"offline-play",{focus:true,scroll:true});return;}
  quickMatch();
};
$("block-party").onclick=()=>play(blockParty(card("singles")));
const deskNavigation=installDeskNavigation({
  document,window,navigator,
  canNavigate:()=>!pwa||pwa.canNavigate(),
  roomKind:()=>mode,
  describeSelection:kind=>{
    const name=id=>$(id).selectedOptions[0]?.textContent??"";
    const room=roomFormat(kind),names=seatFields.slice(0,room.size).map(name);
    const side=corner=>names.filter((_,i)=>i%2===corner).join(" + ");
    const cast=room.mode==="tag"?side(0)+" vs "+side(1):names.join(" vs ");
    return cast+" · "+(venues[$("venue").value]?.name??"");
  },
  onRoomKind:kind=>deskPrefetch?.request(cardCast(kind)),
  onCustomize:kind=>setMode(kind),
  onHost:kind=>{setMode(kind);void online();},
  onJoin:code=>{void online(code);},
});
if(roomFormat(requestedMode)||modeButtons.some(button=>button.dataset.mode===requestedMode)||Object.hasOwn(drills,requestedDrill)||
  [...$("format").options].some(option=>option.value===requestedFormat))deskNavigation.reveal("custom-match");

// A featured booking supplies only normal singles options. Player one
// takes the left corner and every input from the bell is theirs.
async function loadFeatured(retry=true) {
  const response=await fetch("/api/fight-lab");
  if(!response.ok)return;
  const {match:b}=await response.json();
  if(!b && retry) {
    setTimeout(()=>loadFeatured(false).catch(()=>{}),4500);
    return;
  }
  if(!b || b.rules!==currentRules || !Object.hasOwn(venues,b.venue) ||
     b.ids?.length!==2 || !b.ids.every(id=>Object.hasOwn(fighters,id) && unlocked(fighters[id])))return;
  $("bill-pair").textContent=b.ids.map(id=>fighters[id].name).join("  vs  ");
  $("bill-label").textContent="Fight Lab  /  Hard";
  $("bill-venue").textContent=venues[b.venue].name+" · Play as "+fighters[b.ids[0]].name;
  $("bill-film").href="/exhibition.html?"+new URLSearchParams({
    a:b.ids[0],b:b.ids[1],venue:b.venue,seed:b.seed,rules:b.rules,tick:b.moment
  });
  const options={ids:b.ids,venue:b.venue,seed:b.seed,mode:"singles",format:"standard",difficulty:"hard"};
  $("bill-play").onclick=()=>play(options);
  $("bill-turn").hidden=!b.point;
  $("bill-turn").onclick=()=>play(options,null,null,null,{point:b.point,finish:b.finish});
  $("featured").hidden=false;
}
loadFeatured().catch(()=>{});
$("start").onclick = () =>
  mode==="season"?runSeason():mode==="ranked"?rankedMatch():roomFormat(mode)
    ? online()
    : mode === "gauntlet"
      ? runGauntlet()
      : mode === "circuit"
        ? runCircuit()
        : play();
for (const [key, lesson] of Object.entries(lessons))
  $("corner-lesson").add(new Option(lesson.title, key));
$("move-coach").onclick = () => openCorner();
$("corner-lesson").onchange = readCorner;
$("close-corner").onclick = () => $("corner-panel").close();
$("practice-note").onclick = () => {
  const drill = lessons[$("corner-lesson").value].drill;
  $("corner-panel").close();
  if ($("move-list").open) $("move-list").close();
  setMode("training");
  $("drill").value = drill;
  play({
    ...card("training"),
    venue: drill === "whip" ? "dome" : $("venue").value,
  });
};
$("open-moves").onclick = showMovebook;
$("close-moves").onclick = () => $("move-list").close();
$("exit-highlight").onclick = closeImpact;
$("auto-replay").checked = autoReplay;
$("auto-replay").onchange = (e) => {
  autoReplay = e.target.checked;
  storage.set("autoReplay", autoReplay);
};
$("impact-blood").checked = blood;
$("impact-blood").onchange = (e) => {
  blood = e.target.checked;
  storage.set("blood", blood);
  if (arena) {
    arena.blood = blood;
    arena.poseTick = null;
  }
};
installCreator(customs, fillRoster, updateCard);
$("pause").onclick = pause;
$("controls").onclick = () => {releaseRoomInput();$("help").showModal();};
$("close-help").onclick = () => $("help").close();
let codeBuffer = "";
window.addEventListener("keydown", (e) => {
  if ($("studio").open || $("feedback-panel").open) return;
  if(e.code==="F2" && !e.repeat && screen==="game" && !$("help").open){
    e.preventDefault();
    $("game").classList.toggle("clean-feed");
    return;
  }
  if (e.key === "Escape" && !$("help").open) {
    // One physical Escape press owns one pause transition.
    if (screen === "game" && !e.repeat) pause();
    return;
  }
  if (screen==="game" && !e.repeat && !paused && !showing && !intro && !$("help").open &&
      e.code==="KeyC" && !input.keys.KeyC && !e.ctrlKey && !e.metaKey && !e.altKey)
    $("view-angle").click();
  if (screen !== "desk" || e.repeat) return;
  const key =
    { ArrowUp: "u", ArrowDown: "d", ArrowLeft: "l", ArrowRight: "r" }[e.key] ??
    e.key.toLowerCase();
  codeBuffer = (codeBuffer + key).slice(-10);
  const keyFlag = unlockCode(codeBuffer);
  if (keyFlag && !flags[keyFlag]) {
    flags[keyFlag] = true;
    storage.set("unlocks", flags);
    fillRoster();
    $("setup-message").textContent =
      keyFlag === "mike"
        ? "Mike McMahan unlocked."
        : "Young wrestlers unlocked.";
  }
});
// Browsers can cache a departing document and defer transport teardown.
window.addEventListener("pagehide", e => {
  if(pageRetired)return;
  try{
    saveGroundPosition();releaseRoomInput();
    if(sound)quietMatch();
    ws?.close(true);
  }finally{
    // A cached tab still owns its surface. On a final exit stop the frame
    // pump and pending loads before releasing the context. A deliberate
    // loss must never open recovery UI or create a replacement canvas.
    if(!e.persisted){
      pageRetired=true;
      clearInterval(inputTimer);
      epoch++;
      retry=null;
      unbindArena();
      const owner=arenaRuntime;
      arenaRuntime=arena=null;
      owner?.close(retireSurface);
    }
  }
});
window.addEventListener("blur", () => {
  inputFocused=false;
  releaseRoomInput();
});
function resumeGameInput(){
  // Duplicate visible/focus notifications share an ownership epoch and
  // cannot retire the player's first attack after a join or tab switch.
  if(inputFocused||document.hidden)return;
  input.clear();inputFocused=true;
}
window.addEventListener("focus", resumeGameInput);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    inputFocused=false;suspendCombatLiveness();saveGroundPosition();releaseRoomInput();
    if(sound)quietMatch();
  } else {
    if(document.hasFocus?.()!==false)resumeGameInput();
    if(screen==="game"&&!paused)resumeAudio();
  }
  if (document.hidden && screen === "game" && !paused && !ws) pause();
});
// Gym matches are local, use both input seats, and never call finish(),
// update records, load a recorded tape or save a result to the desk.
const openRulesLesson=Object.freeze({
  id:"open-rules",title:"Open Rules Exhibition",
  line:"Offline singles · Guard + Punch to mount · No records or replay",
  hint:"Fight the CPU. Mount a downed opponent with Guard + Punch.",
  script:Object.freeze({})
});
const gymLessons=[firstExchangeLesson,counterClinicLesson,throwClinicLesson,matDefenseLesson,motionLabLesson,freeMountLesson,openRulesLesson,...sequences];
const guideByLesson=new Map([
  [firstExchangeLesson,{create:createFirstExchange,cue:firstExchangeCue,partner:firstExchangePartner,observe:observeFirstExchange}],
  [counterClinicLesson,{create:createCounterClinic,cue:counterClinicCue,partner:counterClinicPartner,observe:observeCounterClinic}],
  [throwClinicLesson,{create:createThrowClinic,cue:throwClinicCue,partner:throwClinicPartner,observe:observeThrowClinic}],
  [matDefenseLesson,{create:createMatDefense,cue:matDefenseCue,partner:matDefensePartner,observe:observeMatDefense}],
  [motionLabLesson,{create:createMotionLabDrill,cue:motionLabCue,partner:motionLabPartner,observe:observeMotionLab}],
]);
const makeGymGuide=(lesson,m)=>guideByLesson.get(lesson)?.create(m)??null;
const gymGuideCue=g=>guideByLesson.get(g.lesson).cue(g.guide,match,input.aim.guard);
const gymGuidePartner=(g,m)=>guideByLesson.get(g.lesson).partner(g.guide,m);
const observeGymGuide=(g,m,cmd)=>guideByLesson.get(g.lesson).observe(g.guide,m,cmd);
const gymOptions=(lesson,localMat={})=>{
  if(lesson===motionLabLesson){
    const cast=cardCast("singles");
    return {...motionLabOptions({ids:[...cast.ids].reverse(),designs:[...cast.designs].reverse(),approach:false}),gymId:lesson.id};
  }
  if(lesson===openRulesLesson){
    const {adrenaline:_,...practiceCard}=card("singles");
    return {...practiceCard,mode:"singles",format:"standard",gymId:lesson.id};
  }
  const options={ids:["chad","dale"],venue:"dome",seed:17,closeStart:true,opening:lesson.opening,
    mode:lesson.drill?"training":"singles",drill:lesson.drill,discipline:lesson.discipline,gymId:lesson.id};
  if(lesson===freeMountLesson){
    options.ids=normalizeOpenMatCast(...(localMat.cast??[]));
    options.localMat={mode:localMat.mode??"passive",rate:localMat.rate??1};
  }
  return options;
};
function showOpenMatCast() {
  const inMat=gym.lesson===freeMountLesson;
  $("open-mat-cast").hidden=!inMat;
  if(!inMat)return;
  const [top,bottom]=gym.matDraft;
  $("open-mat-top").value=top;
  $("open-mat-bottom").value=bottom;
  $("open-mat-load").disabled=top===gym.matCast[0]&&bottom===gym.matCast[1];
}
function closeGym() {
  gym=null;
  $("gym-bar").hidden=true;
}
function showGym() {
  $("gym-bar").hidden=false;
  $("gym-choice").value=gym.lesson.id;
  const matMode=$("open-mat-role");
  matMode.hidden=gym.lesson!==freeMountLesson;
  matMode.value=gym.matMode??"passive";
  showOpenMatCast();
  $("gym-watch").setAttribute("aria-pressed",String(!gym.practice));
  $("gym-try").setAttribute("aria-pressed",String(gym.practice));
  label($("gym-try"),gym.practice?"Reset":"Your turn");
  label($("gym-speed"),gym.rate+"×");
  const cue=gym.guide&&gymGuideCue(gym);
  $("gym-watch").hidden=!!cue||gym.lesson===freeMountLesson||gym.lesson===openRulesLesson;
  $("gym-quick").hidden=!cue?.complete;
  label($("gym-line"),cue?gym.lesson.title+"   /   "+(cue.goal??cue.label):
    (gym.practice?"Your turn   /   ":"Watch   /   ")+
    (gym.lesson===freeMountLesson&&seat===1?"Hold Guard · Grab or Dodge when you see an opening":gym.lesson.line));
}
function resetGym(practice,keepPress=false) {
  if(!gym || !arena)return;
  if(!keepPress)input.clear();
  gym.practice=practice;
  gym.next=0;
  strokeTimes.clear();
  poseLatencies.reset();
  const {localMat:_,...gameOptions}=gymOptions(gym.lesson,{cast:gym.matCast,mode:gym.matMode,rate:gym.rate});
  match=createMatch(gym.openRulesCard??gym.motionLabCard??{...gameOptions,equipmentPolicy,traversal:meshPolicy,holdCorner:true});
  if(gym.openRulesCard)enableOpenRulesExhibition(match);
  // Restarted ticks and action serials must not borrow the preceding card's evidence.
  if(visualAudit){visualAudit.reset();combatTrace?.reset();}
  gameplayEvidence?.reset();
  combatLiveness?.reset();
  drawTiming?.reset();
  openingPreparation?.reset();
  seat=gym.lesson===freeMountLesson?openMatSeat(gym.matMode):gym.lesson.seat??0;
  gym.guide=makeGymGuide(gym.lesson,match);
  eventsSeen=captionFloor=credit=focusUntil=0;
  optionalFeedback.reset();
  localPrevious=pendingImpact=null;
  arena.snap=true;
  arena.poseTick=null;
  frameTimes.reset();framePhases.reset();
  $("frame-readout").hidden=true;
  $("feed").textContent="";
  $("broadcast-call").hidden=true;
  paused=false;
  pwa?.refresh();
  $("overlay").hidden=true;
  frameAt=updateAt=performance.now();
  showGym();
  hud(match);
  paintHud();
}
for(const lesson of gymLessons)$("gym-choice").add(new Option(lesson.title,lesson.id));
$("first-exchange").onclick=()=>play(gymOptions(firstExchangeLesson));
$("counter-clinic").onclick=()=>play(gymOptions(counterClinicLesson));
$("throw-clinic").onclick=()=>play(gymOptions(throwClinicLesson));
$("mat-defense-clinic").onclick=()=>play(gymOptions(matDefenseLesson));
$("motion-lab-practice").onclick=()=>play(gymOptions(motionLabLesson));
$("gym-quick").onclick=()=>quickMatch();
$("gym").onclick=()=>play(gymOptions(sequences[0]));
$("open-mat-practice").onclick=()=>play(gymOptions(freeMountLesson));
$("open-rules-exhibition").onclick=()=>play(gymOptions(openRulesLesson));
for(const id of ["open-mat-top","open-mat-bottom"]){
  const selector=$(id);
  for(const {id,name} of openMatRoster)option(selector,id,name);
  selector.onchange=()=>{
    if(gym?.lesson!==freeMountLesson)return;
    gym.matDraft=normalizeOpenMatCast($("open-mat-top").value,$("open-mat-bottom").value);
    showOpenMatCast();
  };
}
$("open-mat-load").onclick=()=>{
  if(gym?.lesson!==freeMountLesson || $("open-mat-load").disabled)return;
  play(gymOptions(freeMountLesson,{cast:gym.matDraft,mode:gym.matMode,rate:gym.rate}));
};
$("gym-choice").onchange=()=>{
  if(!gym)return;
  const previous=gym.lesson,lesson=gymLessons.find(l=>l.id===$("gym-choice").value);
  $("gym-choice").blur();
  if(!lesson || previous===lesson)return;
  // Crossing the Open Mat boundary can change both rigs. Use the normal
  // awaited setCard lifecycle instead of a simulation-only reset.
  if([freeMountLesson,openRulesLesson,motionLabLesson].includes(lesson) || [freeMountLesson,openRulesLesson,motionLabLesson].includes(previous)){
    play(gymOptions(lesson));
    return;
  }
  gym.lesson=lesson;
  resetGym(guideByLesson.has(lesson));
};
$("gym-bar").addEventListener("keydown",e=>e.stopPropagation());
$("gym-bar").addEventListener("click",e=>{if(e.target.tagName==="BUTTON")e.target.blur();});
$("open-mat-role").onchange=event=>{
  if(!gym || gym.lesson!==freeMountLesson)return;
  gym.matMode=event.currentTarget.value;
  event.currentTarget.blur();
  resetGym(true);
};
$("gym-watch").onclick=()=>resetGym(false);
$("gym-try").onclick=()=>resetGym(true);
$("gym-speed").onclick=()=>{
  if(gym){gym.rate=cycle([1,.5,.25],gym.rate);showGym();}
};
$("gym-exit").onclick=leave;
$("cpu-learning").checked=combatLearning.status().enabled;
$("cpu-learning").onchange=event=>{
  const enabled=combatLearning.setEnabled(event.currentTarget.checked);
  storage.set("cpu-learning-enabled",enabled);
  $("combat-learning-summary").textContent=enabled
    ?"Learning is on for new local singles bouts. Earlier recorded matches keep their original behavior."
    :"Learning is off for new local singles bouts. Saved history is retained.";
};
$("clear-combat-learning").onclick=()=>{
  const state=combatLearning.clear();
  $("combat-learning-summary").textContent=state.persistence==="memory-only"
    ?"Learning reset for this session. This browser could not update the saved history."
    :"Local learning history reset. New bouts start without earlier outcomes.";
};
$("desk").removeAttribute("inert");
document.querySelector(".mast").removeAttribute("inert");
$("desk-startup").hidden=true;
pwa=attachPwa({
  mount:$("pwa-panel"),
  production:import.meta.env.PROD,
  isIdle:()=>screen!=="game",
  isPlaying:()=>screen==="game"&&!paused,
  onState:state=>syncDeskPwa(document,state),
  onUpdateLock:locked=>{
    document.querySelectorAll('[data-page="archive"]').forEach(button=>{button.disabled=locked;});
  },
  onLaunch:url=>location.assign(url),
});
if(gameplayEvidence)Object.defineProperty(window,"frwfPwaEvidence",{value:()=>pwa.snapshot()});
pwa.whenReady(()=>{
  const request=new URLSearchParams(location.search);
  const requestedQuick=request.get("quick");
  const requestedGym=gymLessons.find(l=>l.id===request.get("gym"));
  const invite = request.get("room");
  if (invite && /^[0-9a-f-]{36}$/.test(invite)) online(invite);
  else if(requestedGym)play(gymOptions(requestedGym));
  else if(scenes.includes(request.get("film")))openReel(request.get("film"),request);
  else if(requestedQuick==="royal")play(blockParty(card("singles")));
  else if(requestedQuick==="rush")
    play({...card("singles"),ids:["chad","mondo"],designs:[null,null],venue:"dome",
      format:"brawl",closeStart:true,opening:"rush"});
  else if(request.get("wild")==="levels")
    play({...card("singles"),ids:["chad","mondo"],designs:[null,null],venue:"backstage",
      format:"brawl",contract:"levels",closeStart:true,opening:"pocket"});
  else if(request.get("wild")==="1")wildCard();
  else if(requestedQuick==="1" || layouts.includes(requestedQuick))quickMatch(requestedQuick);
});
deskPrefetch=createDeskPrefetch({
  active:()=>screen==="desk"&&!document.hidden&&pwa.canNavigate(),
  loadRuntime:async()=>{
    await loadArena(currentRules);
    return (await import("./actor-sources.js")).prefetchActorSources;
  },
});
pwa.whenReady(prefetchDesk);
const inputTimer=setInterval(serviceInput, 8);
requestAnimationFrame(frame);
