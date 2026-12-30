import {jumpFrom} from "./free-climb.js";
import {initializeAdrenaline,advanceAdrenaline,settleAdrenaline,resetAdrenalineReserve} from "./adrenaline.js";
import {aiming} from "./support-map.js";
import {freeClimb,freePolicy,meshPolicy,originalMesh,startPull,pullStep,loadSupport,recoilStep,clearSupports,traversalPolicy,traversal,climbOffer,mount,climbInput,scaleStep,launchClear,canPull,dropFromSupport,chooseClimb,chainOptions,riseAt} from "./climb.js";
import {ringside,ringsidePolicy,sections,stageSections} from "./ringside-kit.js";
import {equipmentPolicy,equipped,lockedOut,seatAvailable,beginSeat,advanceSeat,rearHit} from "./held-combat.js";
import {groundStrikePolicy} from "./ground-strikes.js";
import {guardPolicy,readsGuard,coverTap,guardEvasion,slipTravel} from "./guard-response.js";
import {kineticMode,kinetic,knownKineticPolicy,responsive,timing,canGuard,standingReplyWindow,recoveryRate,staminaCap,plantWeight,plantedTravel} from "./kinetic-recovery.js";
import {cornerLanes,canSlip,canCheckRush,returnAvailable,returnStart,returnWindow,returnTicks as whipBufferTicks} from "./rope-exchange.js";
import {carryRelease,bufferedLanding} from "./carry-release.js";
import {ropeControl,rearControl,linkedClinch,carryTransfer,entryOnly,engaged,gripSelection,liftPending} from "./grip-policy.js";
import {reserveWeaveReply,releaseWeaveReply} from "./weave-command.js";
import {captureAttackEntry,captureReturnEntry} from "./combat-entry.js";
import {controlledHeading,rearTurnActive} from "./grip-movement-polish.js";
import {liveLockFault} from "./hold-stability.js";
import {surfaceTraction,steerVelocity,airVelocity,airStep,landingRecord,touchdown,landingRetention} from "./movement-dynamics.js";
import {normalizeMovementTuning,brakeVelocity,beginSkid,releaseSkid,jumpTakeoff} from "./kinetic-movement.js";
import {dispatchLiveAction,resolveLiveMat} from "./live-action-pipeline.js";
import {preservedAuthority,historicalMatchAuthority} from "./archive/authority.js";
import {cpuCommand} from "./cpu-brain.js";
import {combatLearningPolicy,normalizeCombatLearning} from "./combat-learning.js";
import {DIFFICULTY_TABLES,currentDifficultyTableVersion} from "./cpu-difficulty-table.js";
import {openRulesMountCPU} from "./open-rules-mount-cpu.js";
import {affordableKick,levelKick} from "./level-kick.js";
import {aimedKickBand,pickAimedKick} from "./directed-kick.js";
import {usesSituationalStrikes,describeStrikeContact,floorStrikePolicy} from "./strike-context.js";
import {clearStrikeFall,strikeFallContactAge} from "./fall-surface.js";
import {surfaceImpactPolicy,stampSurfaceImpact,strikeSurface} from "./surface-impact.js";
// A single fixed-step rules engine runs local bouts, replays and authoritative rooms.
import {
  setPieces,
  heldPiece,
  loosePiece,
  releasePiece,
  updatePiece,
  equipment,
  landingAt,
  recordLanding,
  breakOnDescent,
  lanePolicy,usesLanes,fixedBetween,
} from "./environment.js";
import {envSwingMove,isEnvMove,heldThrust,portableStrikePolicy,thrustRange} from "./environment-moves.js";
import {variation} from "./variations.js";
import {gripTicks} from "./chain.js";
import {captureGuard,redirect,redirectStep,slowGuard} from "./defensive-step.js";
import {liveStruggle,resistance,struggle,struggleBot} from "./struggle.js";
import {directRoute,perchedDive} from "./direct-routes.js";
import {landingThrow} from "./first-bell.js";
import {crawlStep,diveRollStep,bookDiveRoll} from "./crawl.js";
import {rushRoute,isSpecial} from "./breakneck.js";
import { airChoice, flightPlan, profiles, fly, relative, sprintKick, canFlyGrab } from "./breakaway.js";
import { runningPunch,leapingPunch } from "./run-choice.js";
import {planRearLanding,clearFloorDescent,clearancePairs,clearBodies} from "./body-clearance.js";
import {contextualCommand,canContextCover} from "./context-command.js";
import {surfaceStep} from "./surface-response.js";
import {sceneryImpact} from "./scenery-impact.js";
import { clearLooseProps } from "./prop-clearance.js";
import {pressure,strikeRun} from "./pressure.js";
import {advanceChase,bookChase,chaseIntent,chaseLesson,initialApproach,winding} from "./pursuit.js";
import {opening,riposte} from "./crossfire.js";
import { commitStep,assistedStrike,flurry,chooseStrike,chooseThrow,castShape,linkStrike } from "./fight-sense.js";
import { throwStage } from "./performance.js";
import { earnedSpot, landingSoreness } from "./house.js";
import { reachLimit, strikeWindow, linkTime, followUp, resolveStrike } from "./exchange.js";
import { design, attributes } from "./creations.js";
import {contactZone,recipesForMatch,hitBalance,recoverBalance} from "./impact.js";
import {chooseComboFinish,isComboFinish,comboMayContinue,confirmedComboPrefix} from "./modern-combo-catalog.js";
import { throwChoice, throwTicks, standingStrike, calledStrike } from "./movebook.js";
import { currentRules, fighters, moves, moveAt, balance, venues, drills } from "./league.js";
import {counterOpen,counterCost,controlMoves,beatOpen,tactic,lowThrow} from "./chain.js";
import { canFeint, easeInOut, strikeEnvelope } from "./rhythm.js";
import { crossing, crossingPlan, crossStep, springOff, reboundInput, inStride, canDrive, coastTicks } from "./running.js";
import { stampContact, approachClass } from "./contact-record.js";
import { enterPress, canKickOut, kicksRequired } from "./pin.js";
import {clearCover,floorDetour,settleSecondSurface} from "./clear-lanes.js";
import { sample, approach, gripResponse, varyStrike, followDown, aerialRoute, chooseDive, linkAttack } from "./initiative.js";
import { regulation, reserveTicks, hasReserve, longForm, damageFactor, timedFalls, countsFalls, timeLimit, fallBreak, resetAt } from "./endurance.js";
import { canSnare, scramble } from "./scramble.js";
import { stressKit, leaveMark, recordDamage } from "./wear.js";
import { bodyOnTable, clearTable, cutsTable, skirtTable, tableOnFloor } from "./table.js";
import { runIn } from "./run-in.js";
import {landingInput} from "./continuations.js";
import {releaseChoice,landingArc,canChooseRelease} from "./breakfall.js";
import {placeOpening,surge,loadRope,springReturn,reachIn} from "./live-wire.js";
import {startCard,scoreCard,specialty} from "./wild-card.js";
import { acceleration,directActions,handCall,slamCall,launchCall,roughThrows } from "./roughhouse.js";
import {orphanedPairs} from "./pair-recovery.js";
import {unleashedThrows} from "./unleashed-moves.js";
import { legLoad, recordLeg } from "./footwork.js";
import { counterWindow, insideBot, steerTie, arcs, pressureInside } from "./infighting.js";
import { finishBeat, insideCommand, resolveInside } from "./inside.js";
import { tactics, changeLevel } from "./tactics.js";
import { returnTicks, weaveSide, guardEdge, deflectable, catchStrike, returnOpen, returnOptions, rehearsing, trainingPartner, defend } from "./parry.js";
import { canWriggle, carryPlan, fightCarry, landingPath, releaseTick, selectLanding } from "./carry.js";
export { canWriggle };
import {advanceMat,matBot,matOption} from "./mat-exchange.js";
import {groundCPU} from "./ground-move-catalog.js";
import {sequence,takeBeat,commandFor,beatLabels,inputReceipt,cancelPresses,gripActionAt,consumeImmediatePress,normalizeAuthorityInput} from "./command-queue.js";
import {initializeActions,beginActions,finishActions,completeTransition,startActionInstance,amendActionInstance,resetActionHistory} from "./action-state.js";
import {surgeCommand} from "./surge.js";
import {objectAction,objectTick} from "./object-combat.js";
import {beginExchange,decisionTarget,deferContact,deferTerminal,settleExchange,clearExchange} from "./symmetric-exchange.js";
import {observeVisible,selectTarget,observedCounter} from "./intent-model.js";
import {committedOpponent} from "./target-ownership.js";
import {beginPerchReach,ownsPerchReach} from "./perch-reach.js";
import {gripThrow,gripContest} from "./grip-intent.js";
import {readApproach,recordDecision,settleDecisions} from "./exchange-read.js";
import {contextualStrike,matchesButton} from "./combat-intent.js";
import { advanceGait } from "./locomotion.js";
export { currentRules };
export const HZ = 60;
export const DT = 1 / HZ;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ticks = (sec) => Math.max(1, Math.round(sec * HZ));
export const ACTIONS = [
  ...directActions,
  "punch",
  "kick",
  "grapple",
  "action",
  "dodge",
  "corner",
  "prop",
  "jump",
  "taunt",
  "headbutt",
  "throw",
];
export function cleanInput(raw = {}, rules = currentRules) {
  const legacy=preservedAuthority(rules);
  if(legacy)return legacy.cleanInput(raw);
  const axis = (v) =>
    Number.isFinite(v) ? Math.round(clamp(v, -1, 1) * 127) / 127 : 0;
  return {
    x: axis(raw.x),
    z: axis(raw.z),
    guard: raw.guard === true,
    run: raw.run === true,
    ...(raw.paced===true && ACTIONS.includes(raw.act)?{paced:true}:{}),
    act: ACTIONS.includes(raw.act) ? raw.act : null,
    ...(Number.isSafeInteger(raw.pressId) && raw.pressId>=0?{pressId:raw.pressId}:{}),
    ...(raw.neutral===true?{neutral:true}:{}),
    ...(rules>=39 && raw.surge===true?{surge:true}:{}),
    ...(rules>=39 && raw.act==="kick" && raw.aimKick===true?{aimKick:true}:{}),
  };
}
function makeFighter(id, slot, total, creation = null) {
  const stats = attributes(id, creation),
    angle = (slot * 2 * Math.PI) / total;
  const x = total === 2 ? (slot === 0 ? -1.65 : 1.65) : Math.cos(angle) * 2.4;
  const z = total === 2 ? 0 : Math.sin(angle) * 2.4;
  return {
    id,
    design: creation,
    stats,
    scout: { strike: 0, grip: 0, guard: 0, seen: 0 },
    slot,
    x,
    z,
    angle: Math.atan2(-x, -z),
    hp: 100,
    poise: 100,
    reaction: null,
    combo: null,
    strikeKey: null,
    stamina:
      balance.stamina.baseCap + stats.stamina * balance.stamina.statScale,
    hype: 0,
    mode: "ready",
    age: 0,
    duration: 0,
    action: null,
    hit: false,
    target: null,
    guard: false,
    chain: 0,
    kicks: 0,
    throws: 0,
    outside: false,
    landed: false,
    airFrom: null,
    lastAttacks: [],
    distance: 0,
    speed: 0,
    vx: 0,
    vz: 0,
    runTicks: 0,
    rebound: 0,
    eliminated: false,
    buffer: null,
    aiUntil: 0,
    aiIntent: {},
    hits: 0,
    blocks: 0,
    falls: 0,
  };
}
const freshExhibitionCandidates=new WeakSet(), openRulesExhibitions=new WeakSet(),activeOpenRules=new WeakSet();
const matchRecipes=m=>recipesForMatch(m,activeOpenRules.has(m));
const matchPrefix=(m,f,p,next)=>confirmedComboPrefix(f,p.slot,m.tick,matchRecipes(m),next);
function comboFinisher(m,f,p,input,code){
 const base=matchRecipes(m)[code];
 if(!activeOpenRules.has(m))return base?.move;
 return chooseComboFinish({code,base,f,p,input,moveFor:id=>moveAt(id,m.version),matchesButton,reachLimit,zoneFor:contactZone});
}
export function createMatch(options = {}) {
  const legacy=historicalMatchAuthority(options.rules);
  if(legacy)return legacy.createMatch(options);
  const mode = [
    "singles",
    "royale",
    "training",
    "online",
    "gauntlet",
    "tag",
  ].includes(options.mode)
    ? options.mode
    : "singles";
  const ids = (options.ids ?? ["chad", "dale", "mondo", "sonny"]).slice(
    0,
    ["royale", "tag"].includes(mode) ? 4 : 2,
  );
  if (
    (mode === "tag" && ids.length !== 4) ||
    ids.length < 2 ||
    ids.some((id) => !Object.hasOwn(fighters, id))
  )
    throw Error("Invalid match card");
  const selectedVenue = Object.hasOwn(venues, options.venue)
    ? options.venue
    : "dome";
  const venue =
    mode==="training" && options.drill==="apron" ? "dome" :
    mode === "training" && options.drill === "wreckage"
      ? "backstage"
      : mode === "training" &&
          ["whip", "corner", "slip"].includes(options.drill) &&
          !venues[selectedVenue].ring
        ? "dome"
        : selectedVenue;
  const seed = (options.seed ?? 17) >>> 0;
  const rules = currentRules;
  const format =
    ["online", "singles", "gauntlet"].includes(mode) &&
    (["best-of-three", "sprint", "brawl","ironman"].includes(options.format) ||
      (options.format === "ironman-5" && mode !== "gauntlet"))
      ? options.format
      : "standard";
  const designs = ids.map((id, i) => {
    const d = design(options.designs?.[i]);
    return d?.base === id ? d : null;
  });
  const match = {
    version: rules,
    options: {
      rules,
      mode,
      venue,
      ids: [...ids],
      designs,
      format,
      seed,
      drill: Object.hasOwn(drills, options.drill) ? options.drill : "timing",
      difficulty: ["rookie", "normal", "hard"].includes(options.difficulty)
        ? options.difficulty
        : "normal",
    },
    tick: 0,
    rng: seed,
    phase: "live",
    players: ids.map((id, i) => makeFighter(id, i, ids.length, designs[i])),
    score: ids.map(() => 0),
    events: [],
    serial: 0,
    pin: null,
    standCount: null,
    progress: 0,
    result: null,
    table: {
      broken: false,
      x: venues[venue].ring ? venues[venue].x + 1.4 : 0,
      z: venues[venue].ring ? 0 : -3.6,
    },
    limit: HZ * timeLimit(format, mode, rules),
  };
  const movementTuning=["singles","training"].includes(mode)?normalizeMovementTuning(options.movementTuning):null;
  initializeAdrenaline(match,options.adrenaline);
  if(movementTuning)match.options.movementTuning=movementTuning;
  if(["singles","training"].includes(mode) && options.portableStrikes===portableStrikePolicy)
    match.options.portableStrikes=portableStrikePolicy;
  if(options.equipmentPolicy===equipmentPolicy){
    match.options.equipmentPolicy=equipmentPolicy;
    if(options.holdCorner===true)match.options.holdCorner=true;
    if([traversalPolicy,freePolicy,meshPolicy,originalMesh].includes(options.traversal))match.options.traversal=options.traversal;
    match.options.portableStrikes=portableStrikePolicy;
  }
  if(["singles","training"].includes(mode) && options.guardPolicy===guardPolicy)
    match.options.guardPolicy=guardPolicy;
  if(mode==="singles" && options.groundStrikes===groundStrikePolicy)
    match.options.groundStrikes=groundStrikePolicy;
  if(kineticMode(mode) && knownKineticPolicy(options.kineticPolicy))match.options.kineticPolicy=options.kineticPolicy;
  if(mode==="singles" && options.closeStart===true && options.intent!=="classic") {
    startCard(match,options.contract);
    match.players[1].cornerStyle=Math.floor(sample(match,match.players[1],0,2409)*4);
  }
  if(mode==="singles" && options.closeStart===true) {
    match.options.closeStart=true;
    match.players[0].x=-.55;
    match.players[1].x=.55;
  }
  placeOpening(match,venues[venue],options.opening);
  if(["singles","tag","royale"].includes(mode) &&
     Number.isInteger(options.discipline) && options.discipline>=0 && options.discipline<4)
    match.options.discipline=options.discipline;
  if(mode==="singles" && ["angle","press","circle"].includes(options.reply))
    match.options.reply=options.reply;
  if(mode==="singles" && ["pressure","variety","counter"].includes(options.strategy))
    match.options.strategy=options.strategy;
  match.options.intentPolicy=options.intentPolicy==="classic"?"classic":"observed-v1";
  // AI combat pass (docs/ai-combat-pass.md): the CPU decision layer is
  // the default for new matches; "classic" pins the pre-pass policy.
  // The difficulty table version is pinned per match so a bout always
  // resolves identically from its seed plus its table version.
  if(["footwork-v1","footwork-v2","footwork-v3"].includes(options.spacing) && ["singles","royale"].includes(mode))
    match.options.spacing=options.spacing;
  if(["ring-v1","ring-v2"].includes(options.directRoutes) && ["singles","royale"].includes(mode))match.options.directRoutes=options.directRoutes;
  if(entryOnly({options}) && ["singles","royale"].includes(mode))match.options.gripPolicy=options.gripPolicy;
  match.options.cpuPolicy=options.cpuPolicy==="classic"?"classic":
    mode==="singles" && options.cpuPolicy===combatLearningPolicy?combatLearningPolicy:"brain-v1";
  if(match.options.cpuPolicy===combatLearningPolicy)
    match.options.cpuLearning=normalizeCombatLearning(options.cpuLearning,ids);
  match.options.difficultyTable=DIFFICULTY_TABLES[options.difficultyTable]
    ?options.difficultyTable:currentDifficultyTableVersion;
  // Recorded on new local cards; absent on historical rules-39 tapes.
  if(mode==="singles" && options.strikeFalls===true)match.options.strikeFalls=true;
  if(mode==="singles" && options.lanePolicy===lanePolicy && !venues[venue].ring)
    match.options.lanePolicy=lanePolicy;
  if(match.options.strikeFalls && ["situational-v1",floorStrikePolicy].includes(options.strikeContact))match.options.strikeContact=options.strikeContact;
  if(mode==="singles" && options.impactPolicy===surfaceImpactPolicy)match.options.impactPolicy=surfaceImpactPolicy;
  if(mode==="training" && ["mat","apron","thunder"].includes(match.options.drill))
    resetMatDrill(match);
  match.lock=null;
  if(mode==="singles" && options.scouting){
    const scout=match.players[1].scout;
    for(const k of ["guard","grip","strike"])scout[k]=clamp(Number(options.scouting[k])||0,0,.65);
    match.options.scouting={...scout};
  }
  if(mode==="training" && ["switch","pressure","iron","inside","clutch"].includes(match.options.drill)){
    const [a,b]=match.players;
    a.x=-.45;b.x=.45;
    if(["iron","clutch"].includes(match.options.drill))applyLock(match,b,a);
  }
  if (mode==="training" && match.options.drill==="runway") {
    match.players[0].x=-2.45;
    match.players[1].x=.75;
    match.runway=[];
  }
  if (mode==="training" && match.options.drill==="alternate") {
    match.players[0].x=-.54;
    match.players[1].x=.54;
  }
  if (rehearsing(match)) {
    match.players[0].x=-.52;
    match.players[1].x=.52;
  }
  match.objects = setPieces(venue);
  if(mode==="singles" && options.ringside===ringsidePolicy){
    match.options.ringside=ringsidePolicy;
    match.options.portableStrikes=portableStrikePolicy;
    stageSections(match);
  }
  match.marks = [];
  if(mode==="training" && options.drill==="escape") {
    match.players[0].x=-.48;
    match.players[1].x=.48;
  }
  if (mode === "training" && options.drill === "wreckage") {
    match.players[0].x = match.players[1].x = 0;
    match.players[0].z = 0.2;
    match.players[1].z = -0.78;
  }
  if (mode === "gauntlet") {
    const c = options.carry ?? {},
      p = match.players[0];
    const safe = (v, low, high, defaultValue) =>
      Number.isFinite(v) ? clamp(v, low, high) : defaultValue;
    p.hp = safe(c.hp, 1, 100, 100);
    p.hype = safe(c.hype, 0, 100, 0);
    p.wear = [0, 1].map((i) => safe(c.wear?.[i], 0, 1, 0));
    match.options.carry = { hp: p.hp, hype: p.hype, wear: [...p.wear] };
  }
  if (mode === "training" && match.options.drill === "rise") {
    const p = match.players[0];
    p.hp = 0;
    p.landed = true;
    state(p, "down", 720);
    match.standCount = {
      attacker: 1,
      defender: 0,
      age: 0,
      beats: 0,
      lastBeat: -1,
    };
  }
  if(mode==="training") {
    const [f,p]=match.players;
    if(chaseLesson(match)) {
      f.x=-.56;p.x=.56;f.hype=100;
    }
    if(["airborne","ten","hardline","skycatch"].includes(match.options.drill)) {
      f.x=-.56;p.x=.56;
    }
    if(match.options.drill==="breakout") {
      f.x=-.24;p.x=.78;
      state(f,"down",160);f.landed=true;f.age=29;f.hp=52;
      performAction(match,p,f,cleanInput({act:"action"}));
    }
  }
  initializeActions(match);
  if(mode==="singles")freshExhibitionCandidates.add(match);
  return match;
}
function random(m) {
  m.rng = (Math.imul(1664525, m.rng) + 1013904223) >>> 0;
  return m.rng / 4294967296;
}
export function nearest(m, f) {
  const legacy=historicalMatchAuthority(m.version);
  if(legacy)return legacy.nearest(m, f);
  if(m.options.intentPolicy!=="classic") {
    const committed=committedOpponent(m,f);
    if(committed)return committed;
    const selected=m.players[f.intentTarget];
    if(selected && selected!==f && !selected.eliminated && !onRopes(selected) &&
      !(m.options.mode==="tag" && selected.slot%2===f.slot%2) && selected.outside===f.outside)return selected;
  }
  let best = null,
    range = Infinity;
  for (const p of m.players)
    if (
      p !== f &&
      !(m.options.mode === "tag" && p.slot % 2 === f.slot % 2) &&
      !p.eliminated &&
      !onRopes(p) &&
      dist(f, p) < range
    ) {
      best = p;
      range = dist(f, p);
    }
  return best;
}
function emit(m, type, f, target, label) {
  m.events.push({
    n: ++m.serial,
    t: m.tick,
    type,
    slot: f.slot,
    target: target?.slot ?? null,
    label,
  });
  if (m.version >= 6 && venues[m.options.venue].ring) {
    const body = type === "rope" ? f : target;
    const e = m.events.at(-1);
    if (body && !body.outside) {
      if (["rope", "buckles", "corner-hit"].includes(type)) e.edge = [body.x, body.z];
      if (["throw", "signature", "corner-hit", "dive-hit", "cover"].includes(type)) {
        const weight = fighters[body.id].physics.massKg / 105;
        const intensity = type === "cover" ? 0.25 : type === "signature" ? 1.18 : 1;
        e.deck = [body.x - Math.sin(body.angle), body.z - Math.cos(body.angle),
          clamp(weight * intensity, 0.14, 1.55)];
      }
    }
  }
  if (
    m.version >= 4 &&
    earnedSpot(m.options.venue, m.events.at(-1)) &&
    !m.houseSpots?.includes(f.slot)
  )
    m.houseSpots = [...(m.houseSpots ?? []), f.slot];
  if (m.events.length > 24) m.events.shift();
  return m.events.at(-1);
}
function resetMatDrill(m) {
  const [a,b]=m.players,apron=m.options.drill==="apron";
  ready(a);state(b,"down",900);
  Object.assign(a,{stamina:92,x:apron?-6.18:.28,z:apron?0:-1.25,angle:apron?Math.PI/2:0,outside:apron});
  Object.assign(b,{hp:100,x:apron?-5.43:-.9,z:0,angle:-Math.PI/2,outside:false,age:26,landed:true,matSafeUntil:0});
}
function state(f, mode, duration = 0, action = null, target = null) {
  if(f.rules>=39) {
    completeTransition(f);
    const surgeJump=mode==="jump" && f.surge?.phase==="approach" &&
      f.surge.jumpPressId===f.activePressId;
    if(!surgeJump && (!["ready","attack","grip"].includes(mode) ||
       f.mode==="grip" && mode==="ready" ||
       (f.groundPress && mode!=="ready" || f.afterThrow && mode!=="ready" ||
        f.rideInputs || f.mode==="mat" && f.matPlay?.press)))
      cancelPresses(f,f.clock,"interrupted");
  }
  if(f.climb)delete f.climb;
  if(f.dropHeight!=null)delete f.dropHeight;
  if(f.attackEntry)delete f.attackEntry;
  if(f.tieTurnSpent!=null)delete f.tieTurnSpent;
  if(f.landingMotion)delete f.landingMotion;
  if(f.kineticBrake)delete f.kineticBrake;
  if(f.jumpMotion)delete f.jumpMotion;
  if(f.crawl)delete f.crawl;
  if(f.downStrikeFall)delete f.downStrikeFall;
  if(f.reaction?.strikeFall){
    const {strikeFall:_,...reaction}=f.reaction;
    f.reaction=reaction;
  }
  if(f.wire)delete f.wire;
  if(f.releaseMove)delete f.releaseMove;
  if(f.missedLift)delete f.missedLift;
  if(f.haul)delete f.haul;
  if(f.actionStart!=null)delete f.actionStart;
  if(f.claspAt!=null)delete f.claspAt;
  if(f.rules>=31 && f.gripReadyAt!=null)delete f.gripReadyAt;
  if(f.commit)delete f.commit;
  // Only rules 26+ tag the launch. Retain the older tape state verbatim.
  if(f.airFrom?.call)f.airFrom=null;
  if(f.gripCarry)delete f.gripCarry;
  if(f.gripRelease)delete f.gripRelease;
  if(f.rearLanding)delete f.rearLanding;
  if(f.flight)f.flight=null;
  if(f.jumpRun)f.jumpRun=false;
  if(f.spring)f.spring=null;
  if(f.pursued)delete f.pursued;
  if(f.aerialCatch)delete f.aerialCatch;
  if(f.breakout)f.breakout=null;
  if(f.matPlay)f.matPlay=null;
  if (f.weaveReply) f.weaveReply=null;
  if (f.coast) f.runTicks=f.coast=0;
  if (f.runningKnee) f.runningKnee=false;
  if (f.rack) f.rack=null;
  if (f.guardContact?.parry || f.guardContact?.weave) f.guardContact=null;
  if (f.guardStart!=null) f.guardStart=null;
  if (f.returning) f.returning=false;
  if (f.cornerLanding) f.cornerLanding=null;
  if(f.padRecoil)delete f.padRecoil;
  if(f.cornerSlip)delete f.cornerSlip;
  if (f.perchReach!=null) delete f.perchReach;
  if(f.insideLink)f.insideLink=null;
  if(f.insideFinish)f.insideFinish=false;
  if (f.inside || f.gripSpent) { f.inside=null; f.gripSpent=false; }
  Object.assign(f, {
    mode,
    wake: null,
    pressSide: null,
    dragSide: null,
    feint: false,
    strikeKey: null,
    confirmed: false,
    stepIn: null,
    takeoff: null,
    launch: null,
    cross: null,
    gripLink: null,
    rear:false, switches:0, turnStart:null,
    fromCarry: false,
    spillLanding: null,
    whip: null,
    vx: 0,
    vz: 0,
    duration,
    age: 0,
    action,
    target,
    hit: false,
    guard: false,
    speed: 0,
  });
  if(f.rules>=39) {
    if(mode==="attack")f.actionStart=f.clock;
    startActionInstance(f);
  }
}
function ready(f) {
  state(f, "ready");
}
function end(m, winner, method) {
  if(m.version>=31)for(const p of m.players)cancelPresses(p,m.tick,"match-ended");
  m.phase = "result";
  m.result = { winner: winner?.slot ?? null, method, tick: m.tick };
  if (m.options.mode === "tag" && winner) m.result.team = winner.slot % 2;
  m.pin = null;
}
function awardFall(m, winner, method) {
  if (m.intermission) return;
  if (!countsFalls(m.options.format)) {
    end(m, winner, method);
    return;
  }
  m.score[winner.slot]++;
  if (m.options.format === "ironman-5") {
    m.intermission = { t: m.tick, slot: winner.slot, method };
    emit(m, "round", winner, null, method + " · " + m.score.join("–"));
    m.pin = m.lock = null;
    return;
  }
  if (m.options.format==="best-of-three" && m.score[winner.slot] >= 2) {
    end(m, winner, method);
    return;
  }
  emit(
    m,
    "round",
    winner,
    null,
    "Fall " + m.score.join("–") + " · back to center",
  );
  for (const p of m.players) {
    if (m.version >= 4) releasePiece(m, p);
    const next = makeFighter(p.id, p.slot, 2, p.design);
    if(m.version>=31){cancelPresses(p,m.tick,"round");resetActionHistory(m,p,next);}
    if(m.version>=6)Object.assign(p,{bait:null,feint:false,pressSide:null});
    if(m.version>=5)Object.assign(p,{rear:false,switches:0,turnStart:null,sell:null,guardContact:null});
    if (p.coast) p.coast=0;
    if(p.downStrikeFall)delete p.downStrikeFall;
    // A fresh fighter omits flight. Merging it into the airborne scorer
    // would otherwise leave a launch path with no action on the next tick.
    if(m.version>=39 && p.flight)p.flight=null;
    Object.assign(p, next, {
      scout: p.scout,
      hits: p.hits,
      blocks: p.blocks,
      falls: p.falls,
    });
  }
  resetAdrenalineReserve(m);
  m.pin = null;
}
function qualify(m, f, type) {
  if (m.options.mode !== "training" || f.slot !== 0) return;
  const event = {
    ten:"guard-kick",hardline:"headbutt",skycatch:"caught-throw",thunder:"mount-finish",
    pursuit:"pursuit",mat:"mat-hit",apron:"pull-out",escape:"dismount", parry: "return", weave:"weave-return",
    inside:"inside-finish",airborne:"air-hit",breakout:"kick-out",
    timing: "punch",
    alternate: "alternate",
    runway: "runway",
    guard: "block",
    throw: "cover",
    combo: "one-two",
    whip: "rope",
    rise: "stand",
    corner: "corner-cover",
    slip: "slipped",
    switch:"rear-throw", pressure:"tap", iron:"break-lock", clutch:"break-lock", wreckage: "wreckage",
  }[m.options.drill];
  if (type === event && ++m.progress >= drills[m.options.drill].goal)
    end(m, f, "Drill complete");
}
function knockdown(m, p, duration = 1.65, landed = false) {
  if (m.version >= 4) releasePiece(m, p);
  const falling=p.mode!=="down";
  state(p, "down", ticks(duration));
  p.landed = landed;
  if(m.version<23 || falling)p.falls++;
}
export function throwFamily(id = "") {
  if (/suplex|german|exploder|gutwrench/.test(id)) return "arch";
  if (/cutter|ddt|stko|neckbreaker/.test(id)) return "drop";
  if (/side|whirl|spin|toss|olympic/.test(id)) return "turn";
  return "lift";
}
function eliminate(m, owner, victim, label) {
  if (m.version >= 4) releasePiece(m, victim);
  victim.eliminated = true;
  state(victim, "out");
  if (m.pin && [m.pin.defender, m.pin.attacker].includes(victim.slot))
    m.pin = null;
  emit(m, "elimination", owner, victim, label);
  const remaining = m.players.filter((p) => !p.eliminated);
  if (remaining.length === 1) end(m, remaining[0], "Last wrestler standing");
}
export function apronWindow(age) {
  return age >= 22 && age <= 44;
}
const onRopes = (f) =>
  ["over-rope", "apron", "climb-in", "spilling"].includes(f.mode);
function apronStep(m, f, input) {
  const line = f.ropeLine;
  if (!line || !onRopes(f)) return false;
  const u = clamp(f.age / (f.duration || 1), 0, 1),
    eased = u * u * (3 - 2 * u);
  const crossing = f.mode === "over-rope",
    saving = f.mode === "climb-in",
    falling = f.mode === "spilling";
  const offset = crossing
    ? -0.28 + 0.65 * eased
    : saving
      ? 0.37 - 1.12 * eased
      : falling
        ? 0.37 + 0.81 * eased
        : 0.37;
  f.x = line.x + line.nx * offset;
  f.z = line.z + line.nz * offset;
  f.angle = Math.atan2(line.nx, line.nz) + Math.PI * (crossing ? eased : 1);
  if (crossing && f.age >= f.duration) {
    state(f, "apron", 66, null, line.owner);
    emit(m, "apron", f, m.players[line.owner], "Hanging on · watch the ropes");
  } else if (f.mode === "apron") {
    if (input.act === "action" && apronWindow(f.age)) {
      state(f, "climb-in", 24, null, line.owner);
      f.hype = Math.min(100, f.hype + 14);
      emit(m, "rope-save", f, m.players[line.owner], "Skin of the teeth");
    } else if (f.age >= f.duration) {
      state(f, "spilling", 26, null, line.owner);
      emit(m, "spill", m.players[line.owner], f, "Over the top rope");
    }
  } else if (saving && f.age >= f.duration) {
    ready(f);
    f.ropeLine = null;
  } else if (falling && f.age >= f.duration) {
    f.outside = true;
    f.ropeLine = null;
    eliminate(m, m.players[line.owner], f, "Both feet down · eliminated");
  }
  return true;
}
function terminal(m, f, p) {
  if (p.hp > 0) return;
  if(m.version>=31 && deferTerminal(m,f,p))return;
  if (reserveTicks(m)) {
    // A decisive shot still earns the knockdown and a chance to follow up.
    p.hp = 6;
    p.poise = 0;
    if (p.mode !== "down") knockdown(m,p,2.2);
    emit(m,"rally",p,f,"Still in it");
    return;
  }
  if (m.options.mode === "training") {
    p.hp = 60;
    return;
  }
  if (m.options.format === "brawl") {
    state(f, "ready");
    if(m.version>=23 && p.mode!=="down")p.falls++;
    state(p, "down", 720);
    p.landed = true;
    m.standCount = {
      attacker: f.slot,
      defender: p.slot,
      age: 0,
      beats: 0,
      lastBeat: -1,
    };
    emit(m, "standing-count", f, p, "Standing ten-count");
    return;
  }
  if (m.options.mode === "royale") {
    eliminate(m, f, p, "Elimination");
  } else {
    if(m.version>=25 && p.mode!=="down")knockdown(m,p,2.2);
    awardFall(m, f, "Knockout");
  }
}
function startMove(f, id, p, version, fromGrip=false) {
  const move = moveAt(id,version);
  if (!move || (!fromGrip && f.stamina < move.staminaCost)) {
    if(f.rules>=31)f.actionRefusal={reason:move?"stamina":"unavailable",
      ...(move?{required:move.staminaCost,available:f.stamina}:{})};
    return false;
  }
  if (move.category !== "utility") {
    f.lastAttacks.push(move.category);
    if (f.lastAttacks.length > 6) f.lastAttacks.shift();
  }
  const entry=captureAttackEntry(f,p,move);
  if(!fromGrip)f.stamina -= move.staminaCost;
  state(
    f,
    "attack",
    ticks(
      move.anticipationDuration + move.activeDuration + move.recoveryDuration,
    ),
    id,
    p.slot,
  );
  if(entry)f.attackEntry=entry;
  f.angle = Math.atan2(p.x - f.x, p.z - f.z);
  if(f.rules>=31) {
    f.continueAt=Math.min(f.duration,Math.ceil(linkTime(move,version)*HZ-(version>=31?1e-8:0)));
    f.continueRecovery=move.category==="quick"?4:7;
  }
  return true;
}
function launchStrike(m,f,p,input,id) {
  const path=flightPlan(f,p,input,id),kick=profiles[id].kick;
  if(!startMove(f,id,p,m.version))return false;
  f.flight=path;
  f.combo=f.buffer=null;
  f.runTicks=f.rebound=0;
  f.strikeKey=kick?"K":"P";
  if(kick)f.kicks++;else f.chain++;
  const lift=emit(m,"takeoff",f,p,moves[id].displayName);
  if(m.version>=34)lift.arc=profiles[id].sell;
  return true;
}
function strikeDamage(m, f, p, a, kind) {
  const strong = f.stats.power;
  const fresh=m.version>=5 && m.options.mode!=="training" && kind!=="signature"
    ? 1-.47*clamp((p.hp-18)/55,0,1) : 1;
  return a.damage*balance.damageScale*(.77+strong*.003)*fresh*damageFactor(m,p,kind==="signature");
}

function observeHit(m, f, p, a, kind, profile=null) {
  const before = p.hp;
  const dmg = strikeDamage(m, f, p, a, kind)*(profile?.damageScale??1);
  p.hp = Math.max(0, p.hp - dmg);
  f.hype = clamp(
    f.hype +
      a.momentumGain * (m.version >= 2 ? 0.86 + f.stats.charisma * 0.002 : 1),
    0,
    100,
  );
  f.hits++;
  const event = emit(m, kind, f, p, a.displayName);
  if (m.version>=9 && (f.mode==="throw" || f.mode==="attack" ||
      (kind==="corner-hit" && m.options.directRoutes==="ring-v2"))) {
    resolveStrike(event,f,p,"hit",before);
    if (f.fromCarry) event.carry=true;
    if (f.mode==="throw") event.impulse = Math.min(1.4,.65+a.damage*.022);
  }
  // Rules 39 tape fields (proposals 1+2): when this hit lands a thrown
  // receiver, record the hang time and the landing force on the event
  // itself, so presentation reads committed record data instead of
  // re-deriving them. airTicks is the receiver's age in the thrown state
  // (state() zeroes age on entry, so age at the landing hit is the tick
  // count airborne); landingForce is the impulse scaled by the receiver's
  // mass exactly as the articulated layer computes it. Additive record
  // data only: no outcome, damage or state transition reads these fields,
  // and older rules write neither.
  if (m.version>=39 && p.mode==="thrown" && Number.isFinite(event.impulse) &&
      Number.isFinite(p.age)) {
    event.airTicks = p.age;
    event.landingForce = clamp(
      event.impulse * Math.sqrt(105 / fighters[p.id].physics.massKg), .15, 1.7);
  }
  if(m.version>=5 && f.mode==="throw"){event.axis=f.angle;event.rear=!!f.rear;}
  if (f.returning) {
    event.counter=true;
    qualify(m,f,f.returning==="weave"?"weave-return":"return");
  }
  if(m.version>=26) {
    const shape=variation(f);
    if(shape)event.performance=shape.id;
  }
  if (kind === "punch") qualify(m, f, "punch");
  if (m.runway && f.slot===0 && f.mode==="attack" && !m.runway.includes(a.id) &&
      (a.id==="rebound" || a.id==="spear" || (a.id==="jumping_knee" && f.runningKnee))) {
    m.runway.push(a.id);
    qualify(m,f,"runway");
  }
  if (m.options.mode==="training" && m.options.drill==="alternate" && f.slot===0 &&
      f.mode==="attack" && f.strikeKey && (kind==="punch" || kind==="kick") &&
      m.lastStrike!==kind) {
    m.lastStrike=kind;
    qualify(m,f,"alternate");
  }
  return event;
}
const matDive = id => id === "aerial_elbow" || id === "frog_splash";
// Rules 39 perch takedown: the collar reach (grapple_miss) connects with a
// perched climber's hold at its expiry. Shaped like the flying catch's fall:
// no HP damage, a landed fall, and the corner-landing ease the splash victim
// already uses, so the way they come off reads from the same single record.
function resolvePerchTakedown(m, f, climber) {
  const dx=-Math.sign(climber.x)*1.12, dz=-Math.sign(climber.z)*0.94,
    outward=Math.atan2(climber.x,climber.z),
    turn=outward-climber.angle;
  knockdown(m, climber, 2.15, true);
  climber.cornerLanding={x:climber.x, z:climber.z, dx, dz,
    angle:climber.angle, turn:Math.atan2(Math.sin(turn),Math.cos(turn))};
  stampContact(emit(m,"perch-takedown",f,climber,"Dragged off the top rope"),
    {kind:"takedown", surface:"rope", x:climber.x, z:climber.z, outcome:"takedown"});
}
function tryStrike(m,f,p) {
  const move = moveAt(f.action,m.version);
  if (m.version < 9 || !move || (!f.strikeKey && move.environment?.verb!=="thrust" && f.action !== "grapple_miss" && move.category!=="finisher")) {
    contact(m,f,p);
    return;
  }
  if (f.hit || !p) return;
  const window=strikeWindow(move,f.age,HZ);
  if(window==="active"&&f.action!=="grapple_miss")contact(m,f,p);
  if(f.hit||window!=="expire")return;
  if (m.version>=39 && f.action==="grapple_miss" && f.perchReach!=null) {
    const record=f.perchReach,climber=m.players[record.slot];
    delete f.perchReach;
    if (ownsPerchReach(record,f,climber) &&
        !(tableOnFloor(m,f) && cutsTable(m.table,f,climber))) {
      resolvePerchTakedown(m,f,climber);
      f.combo=null;
      return;
    }
  }
  const evaded = ["dodge","jump","sidestep"].includes(p.mode);
  const short = f.outside !== p.outside || dist(f,p) > (f.action==="grapple_miss" ? 1.4 :
    move.environment?.verb==="thrust" ? thrustRange :
    Math.min(reachLimit(move),strikeEnvelope(move,move.anticipationDuration,fighters[f.id].physics,f.feint,p.guard)));
  const event = emit(m,"miss",f,p,move.displayName);
  resolveStrike(event,f,p,evaded?"evade":short?"short":"miss",p.hp);
  f.combo = null;
}

function contactFrame(m, f, p) {
  if(m.version>=31 && f.action==="prop_throw")return;
  const a = moveAt(f.action,m.version),
    age = f.age * DT;
  if (
    !a ||
    f.hit ||
    age < a.anticipationDuration ||
    age > a.anticipationDuration + a.activeDuration
  )
    return;
  if (
    !p ||
    p.eliminated ||
    (p.mode==="dodge" && !(p.guardContact?.weave && p.guardContact.attacker===f.slot)) ||
    onRopes(p) ||
    (crossing(p) || ["mat","grounded","carried", "carrier"].includes(p.mode)) ||
    f.outside !== p.outside ||
    [
      "jump",
      ...(m.version >= 4 && a.category === "aerial" ? [] : ["down"]),
      "held",
      "grip",
      "throw",
      "thrown",
      "snare",
      "caught",
      "covered",
      "cover",
      "kickout",
      "peel",
      "out",
    ].includes(p.mode)
  )
    return;
  if(p.climb && riseAt(p)>1.22 && a.category!=="aerial")return;
  const elbow = m.version>=8 && matDive(f.action) && f.airFrom;
  const down = elbow && p.mode==="down";
  const dx = p.x - f.x - (down ? Math.sin(p.angle)*1.2 : 0),
    dz = p.z - f.z - (down ? Math.cos(p.angle)*1.2 : 0),
    range = Math.hypot(dx, dz);
  const forward = dx * Math.sin(f.angle) + dz * Math.cos(f.angle);
  const lateral = Math.abs(dx * Math.cos(f.angle) - dz * Math.sin(f.angle));
  // Compact two-handed sections have less reach than an unfolded chair.
  // The receiver must still be in the stroke lane when the face arrives.
  const section=a.environment && sections[f.objectMove?.kind];
  if(section && (heldPiece(m,f.slot)?.kind!==f.objectMove.kind ||
     range>Math.min(1.5,1.31+section.rz) || lateral>section.rx+.15))return;
  // A straight two-hand drive cannot sweep sideways or connect after disarm.
  if(a.environment?.verb==="thrust" && (range>thrustRange || lateral>.38 ||
     heldThrust(m,heldPiece(m,f.slot))!==f.action))return;
  const limit=Math.min(a.maximumRange,elbow?1.02:2.65,
    m.version>=9 && f.strikeKey?reachLimit(a):Infinity);
  if(range>limit || forward<(elbow?-.21:.12) || lateral>.62 ||
     (m.version>=9 && a.category==="finisher" && range>1.13) ||
     (m.version>=8 && f.action==="rebound" && range>1.13) ||
     (tableOnFloor(m,f) && !elbow && cutsTable(m.table,f,p)) ||
     (!f.flight && !p.flight && !elbow && fixedBetween(m,f,p)))return;
  const envelope=m.version>=6?strikeEnvelope(a,age,fighters[f.id].physics,f.feint,p.guard):Infinity;
  if(range>envelope)return;
  const guarding=p.guard && Math.cos(p.angle-Math.atan2(-dx,-dz))>.1;
  // An actively stepping Open Rules exhibition runs the same floor
  // strike-contact configuration as the live game, selected through the
  // process-local registry (never match options, tapes or packets), so
  // exhibition strikes produce the established collapse records while the
  // match state itself stays identical to ordinary play.
  const situational=!guarding && p.mode!=="dodge" &&
    (usesSituationalStrikes(m,f,p,a,venues[m.options.venue]) ||
     (activeOpenRules.has(m) && usesSituationalStrikes(m,f,p,a,venues[m.options.venue],floorStrikePolicy,true))) &&
    !heldPiece(m,f.slot);
  const profile=situational?describeStrikeContact(f,p,a,{dx,dz,range,lateral,
    reach:Math.min(limit,envelope)},contactZone(f.action),m.tick):null;
  return {a,age,elbow,down,dx,dz,range,profile,
    ...(m.version>=31?{pressure:pressure(m,f,p),reply:opening(m,f,p)}:{}),
    guarding,
    parry:m.version>=14 && p.guardStart!=null && p.mode==="ready" &&
      !heldPiece(m,p.slot) && (deflectable(f) || m.version>=26 && p.guardStep?.low &&
        f.strikeKey==="K" && contactZone(f.action)==="leg"),dodge:p.mode==="dodge"};
}
function guardRead(f){
  return {move:f.action,zone:contactZone(f.action),start:f.actionStartedAt};
}
function contact(m,f,p,prepared=null) {
  if(!prepared){
    // Reject impossible contacts before creating a reciprocal batch entry.
    // Eligibility still runs after both seats advance.
    const move=moveAt(f.action,m.version),age=f.age*DT;
    if(!move||!p||f.hit||age<move.anticipationDuration||
       age>move.anticipationDuration+move.activeDuration||f.action==="prop_throw")return;
    if(m.version>=31&&deferContact(m,f,p))return;
  }
  const frame=prepared??contactFrame(m,f,p);
  if(!frame)return;
  const {a,elbow,down,dx,dz,guarding,parry,dodge}=frame;
  // Only an actual contact inside the normal range and angle earns a reply.
  if (dodge) {
    const c=p.guardContact;
    if(!deflectable(f) || c.evaded || m.tick>c.impact)return;
    f.hit=true;
    f.buffer=f.combo=p.combo=null;
    if(m.version>=31)cancelPresses(f,m.tick,"defended");
    else if(m.version>=25 && f.pendingPresses?.length) {
      f.pendingPresses.length=0;
      f.inputFeedback=null;
    }
    c.evaded=true;
    c.until=m.tick+returnTicks;
    f.duration=Math.max(f.duration,f.age+returnTicks+2);
    const event=emit(m,"miss",f,p,a.displayName);
    resolveStrike(event,f,p,"evade",p.hp);
    event.weave=true;
    if(c.duck)event.duck=true;
    return;
  }
  f.hit = true;
  const heldGear = (f.action === "prop" || (m.version>=39 && isEnvMove(f.action))) && heldPiece(m, f.slot);
  const rear=heldGear && equipped(m) && !guarding && rearHit(p,Math.atan2(dx,dz));
  const seat=rear && a.environment?.verb==="thrust" && seatAvailable(m,f,p,heldGear);
  if (heldGear && !seat) spendPiece(m, f, heldGear.kind);
  if (guarding && parry) {
    catchStrike(m,p,f);
    if(readsGuard(m))p.guardContact.read=guardRead(f);
    if(m.version>=26)redirect(m,p,f);
    if(m.version>=31)cancelPresses(f,m.tick,"defended");
    else if(m.version>=25 && f.pendingPresses?.length) {
      f.pendingPresses.length=0;
      f.inputFeedback=null;
    }
    if(m.version>=24 && f.flight) {
      p.hype=Math.min(100,p.hype+8);
      p.stamina=Math.min(balance.stamina.baseCap+p.stats.stamina*balance.stamina.statScale,p.stamina+4);
    }
    const e=emit(m,"parry",p,f,a.displayName);
    resolveStrike(e,f,p,"block",p.hp);
    Object.assign(e,{zone:"guard",impulse:.58,side:p.guardContact.side});
    return;
  }
  if (guarding) {
    const before = p.hp;
    p.stamina = Math.max(
      0,
      p.stamina - a.damage * balance.block.strikeStaminaMultiplier,
    );
    // Early damage scaling used to make a guarded jab hurt more than a clean hit.
    const chip = a.damage * balance.block.chipDamageMultiplier;
    const blockedDamage = m.version >= 9 ? Math.min(chip, .2 * strikeDamage(m,f,p,a,"block")) : chip;
    p.hp = Math.max(1, p.hp - blockedDamage);
    p.blocks++;
    const blocked = emit(m, "block", p, f, "Guard");
    if (m.version >= 9) {
      resolveStrike(blocked,f,p,"block",before);
      blocked.label = a.displayName;
      blocked.impulse = Math.min(1,.34+a.damage*.026);
      f.combo = null;
    }
    if (m.version >= 3) {
      p.guardContact = {
        t: m.tick,
        side: f.action==="left_hook"?-1:f.action==="right_hook" || m.version<25?1:
          (f.strikeKey==="K"?f.kicks:f.chain)%2?1:-1,
        force: Math.min(1, 0.32 + a.damage * 0.026),
      };
      if(readsGuard(m))p.guardContact.read=guardRead(f);
      blocked.zone = "guard";
    }
    if(m.version>=26 && m.options.mode!=="training" && slowGuard(m,p,a)) {
      blocked.brokenGuard=true;
      blocked.label="Guard broken";
      state(p,"stun",21);
    }
    qualify(m, p, "block");
    if(m.version>=31 && f.strikeKey==="K")qualify(m,f,"guard-kick");
    if (p.stamina <= 0)
      state(p, "stun", ticks(balance.block.guardBreakStagger));
    if(m.version>=39&&p.mode==="stun"&&p.guardContact?.t===m.tick&&(blocked.brokenGuard||p.stamina<=0))
      p.guardContact={...p.guardContact,brokenGuard:true};
    return;
  }
  if(m.version>=31 && f.flight?.finish) {
    const id=f.flight.finish, duration=throwTicks(id),pressId=f.actionPressId;
    for(const actor of [f,p]) {
      if(m.version>=32)cancelPresses(actor,m.tick,"caught");
      actor.combo=actor.buffer=null;
      if(actor.pendingPresses)actor.pendingPresses.length=0;
    }
    f.throws++;
    f.recentThrows=[...(f.recentThrows??[]).slice(-2),id];
    if(m.version>=32)f.activePressId=pressId;
    state(f,"throw",duration,id,p.slot);
    state(p,"thrown",duration,id,f.slot);
    if(m.version>=32)f.activePressId=null;
    const caught=emit(m,"lift",f,p,moves[id].displayName);
    caught.aerialCatch=f.aerialCatch=true;
    return;
  }
  // A standing signature commits to a real lift. An evasion during the approach
  // or a reversal during the gather denies the landing and all its damage.
  if (m.version>=9 && a.category==="finisher") {
    if(m.version>=31 && frame.captureClash) {
      state(f,"stun",12,null,p.slot);state(p,"stun",12,null,f.slot);
      emit(m,"grip-contest",f,p,"Even signature tie · Both break away");
      return;
    }
    const chased=!!f.stepIn?.drive;
    const duration = Math.max(55,throwTicks(f.action));
    f.throws++;
    state(f,"throw",duration,a.id,p.slot);
    state(p,"thrown",duration,a.id,f.slot);
    const gathered=emit(m,"lift",f,p,a.displayName);
    if(chased)f.pursued=gathered.pursued=true;
    return;
  }
  const kind =
    m.version >= 2 && f.strikeKey
      ? f.strikeKey === "P"
        ? "punch"
        : "kick"
      : a.category === "quick"
        ? "punch"
        : a.category === "finisher"
          ? "signature"
          : "kick";
  // Eligible simultaneous contacts read the same preceding exchange. An
  // earlier seat's newly emitted hit cannot erase the other's earned reply.
  const prior=m.version>=31?frame.pressure:m.version>=27?pressure(m,f,p):null;
  const reply=m.version>=31?frame.reply:opening(m,f,p);
  if(m.version>=28 && m.options.mode!=="training") {
    // Getting caught ends the old string even if its 96-tick timer is alive.
    if(m.version>=31)cancelPresses(p,m.tick,"interrupted");
    p.combo=p.buffer=null;
    if(m.version<31 && p.pendingPresses?.length)p.pendingPresses.length=0;
  }
  const profile=heldGear?null:frame.profile;
  const hit = observeHit(m, f, p, a, heldGear ? "gear-hit" : kind,profile);
  if(profile){
    hit.contactQuality=profile.quality<.68?"glancing":profile.driven?"into-motion":"clean";
    if(hit.contactQuality==="glancing")hit.label+=" · Glancing";
  }
  if (heldGear) hit.label = equipment[heldGear.kind].name + " · Hardware Check";
  if(p.climb){
    dropFromSupport(m,p,f,objectAPI,false);
    return;
  }
  if (m.version >= 4 && a.category === "aerial") {
    if (elbow) f.airFrom = {...f.airFrom, connected:true,
      dx:dx-1.2*Math.sin(p.angle)*(down?0:1),dz:dz-1.2*Math.cos(p.angle)*(down?0:1)};
    if(f.spring){
      f.hype=Math.min(100,f.hype+5);
      hit.label=(f.spring.flip?"Somersault · ":"Corkscrew · ")+hit.label;
    }
    knockdown(m, p, f.spring?2.42:2.15, m.version<8 || p.mode==="down");
    f.hype = Math.min(100, f.hype + 7);
    const landing=stampContact(emit(m, "dive-hit", f, p, a.displayName),
      { kind: "aerial", surface: f.outside ? "floor" : "mat", x: p.x, z: p.z, outcome: "hit" });
    if(m.version>=39)landing.move=a.id;
    if(f.airFrom?.transfers){
      landing.transfers=f.airFrom.transfers;
      landing.support=f.airFrom.support;
      f.hype=Math.min(100,f.hype+Math.min(9,3*landing.transfers));
      landing.label=landing.transfers+(landing.transfers===1?" hop · ":" hops · ")+landing.label;
      landing.impulse=hit.impulse??1.3;
      if(hit.side)landing.side=hit.side;
    }
    const prop=recordLanding(m, f, p, 1.3, emit);
    stampSurfaceImpact(m,landing,p,"aerial",prop);
    terminal(m, f, p);
    return;
  }
  if (m.version >= 2) {
    f.confirmed = true;
    if(m.version>=31 && f.action==="headbutt")qualify(m,f,"headbutt");
    if(f.flight) {
      if(m.version>=34 && venues[m.options.venue].ring && !p.outside)
        hit.deck=[p.x,p.z,.39*a.knockdownStrength];
      f.hype=Math.min(100,f.hype+3);
      hit.flight=profiles[f.action].sell;
      if(m.options.mode==="training" && m.options.drill==="airborne" && f.slot===0 &&
         f.flight.rise>0 && f.strikeKey===(m.progress===0?"P":"K"))qualify(m,f,"air-hit");
    }
    if (f.strikeKey && ["quick", "heavy"].includes(a.category)) {
      const code=matchPrefix(m,f,p,f.strikeKey)+f.strikeKey;
      f.combo = { code, target: p.slot, until: m.tick + 96 };
      if(m.version>=22 && code.length===1)f.combo.opener=f.action;
      const recipe=matchRecipes(m)[code],modern=activeOpenRules.has(m);
      if(recipe&&isComboFinish(code,recipe,f.action,modern)){
        f.hype=Math.min(100,f.hype+4);
        const event=emit(m,"combo",f,p,recipe.name);
        if(modern)Object.assign(event,{move:f.action,comboCode:code});
        if(code==="PPK")qualify(m,f,"one-two");
      }
    }
    const venue=venues[m.options.venue];
    const floorContacts=m.options.strikeContact===floorStrikePolicy || activeOpenRules.has(m);
    const directional=floorContacts ? !!profile : m.options.strikeFalls && venue.ring && !p.outside && !heldGear &&
      !f.flight && !f.airFrom && f.action!=="spear" && ["quick","heavy"].includes(a.category);
    const {fall,duration,plan}=hitBalance(f,p,a,m.tick,m.version,directional,profile);
    if (m.version >= 3) {
      const { zone, side, impulse } = p.reaction;
      Object.assign(hit, { zone, side, impulse });
      strikeRun(m,f,p,prior,hit);
      riposte(m,f,p,hit,reply);
      surge(m,f,p,hit);
      if (m.version>=11 && zone==="body") stressKit(p,.046+.072*impulse);
      if (m.version>=11 && zone==="leg") {
        hit.legSide=recordLeg(p,m.tick,f.action,impulse);
        p.reaction.side=hit.legSide;
      }
      if (zone === "head") {
        const index = side === 1 ? 1 : 0;
        const wear = [...(p.wear ?? [0, 0])];
        const cut=m.version>=34 && f.flight?.side && a.damage>=14?.14:m.version>=32 ? f.action==="headbutt"?.174:f.action.endsWith("_slap")?.087:0 : 0;
        wear[index] = Math.min(1, m.version>=31 ? wear[index]+.205+impulse*.207+cut :
          m.version>=20 ? wear[index]+.17+impulse*.17 : wear[index]+.13+impulse*.14);
        p.wear = wear;
        hit.mark = wear[index] >= 0.48;
        if (m.version>=11 && hit.mark) leaveMark(m,p,side,wear[index]);
      }
    }
    if(rear){
      hit.rear=true;
      p.reaction.rearGear=a.environment?.verb==="thrust"?"drive":"spin";
      p.reaction.angle=f.angle;
      if(seat){
        if(p.hp>0){beginSeat(m,f,p,hit,objectAPI);return;}
        spendPiece(m,f,heldGear.kind);
      }
    }
    if (m.version>=8 && f.action==="spear") {
      knockdown(m,p,1.86);
      emit(m,"drive",f,p,"Circuit Breaker Spear");
    } else if (fall) {
      // Single knockdown pass (repair of the #85 restructure, which ran
      // this branch and the collapse block below it as two sequential
      // if/else pairs: a fall with a collapse record was knocked down
      // twice with the same duration, re-timing the down, and the
      // downStrikeFall recording was gated on reaction.collapse, so
      // plain directional falls without a rules-39 collapse record
      // starved it).
      knockdown(m,p,1.05+(100-p.hp)*.011);
      const collapsePlan=p.reaction?.collapse;
      if(collapsePlan) {
        // #85 event enrichment: expose the collapse summary on the hit.
        const {kind,direction,axis}=collapsePlan;
        hit.collapse={kind,direction,axis};
        // #85: presentation (matwork strikePlan) reads the actual down
        // duration back off the collapse record.
        if(collapsePlan.fall)collapsePlan.downDuration=p.duration;
      }
      if(plan) {
        const x=Math.sin(plan.axis),z=Math.cos(plan.axis);
        // The established mat position is boot-based. Keep the new mat
        // trajectory off ropes/props when the whole body cannot fit.
        // The canonical ground facing is applied only when the fall
        // clears, as established: a fall that does not fit retains the
        // established rope-side pose (strike-fall-match fixture).
        const extent=Math.max(1.95,1.77+p.reaction.travel);
        const clear=floorContacts ? clearStrikeFall(m,venue,p,plan.axis,extent) :
          Math.abs(p.x+extent*x)<venue.x-.12 && Math.abs(p.z+extent*z)<venue.z-.12 &&
          !bodyOnTable(m,{...p,angle:plan.groundFacing});
        if(clear) {
          p.angle=plan.groundFacing;
          p.reaction.angle=plan.axis;
          p.downStrikeFall={...plan,source:f.slot};
          if(floorContacts) {
            const surface=strikeSurface(venue,p.outside);
            p.downStrikeFall.surface=surface;
            hit.landing={surface,direction:plan.direction,at:m.tick+strikeFallContactAge};
          }
          hit.fallDirection=plan.direction;
        }
      }
    } else {
      const wire=loadRope(m,f,p,venue,hit,a);
      state(p,"stun",wire?24:hit.flurry?Math.max(17,duration):duration);
      if(wire){p.wire=wire;if(p.reaction?.collapse)delete p.reaction.collapse;}
      else if(plan) {
        // #85 event enrichment for standing collapse reactions
        // (check/stagger/knee/knees): a rope wire deletes the record
        // first, exactly as the #85 sequencing did, so wired hits
        // carry no collapse on the event either.
        if(p.reaction?.collapse) {
          const {kind,direction,axis}=p.reaction.collapse;
          hit.collapse={kind,direction,axis};
        }
        p.reaction.strikeFall=plan;
        p.reaction.angle=plan.axis;
        if(plan.zone==="leg")p.reaction.travel*=plan.kind==="knee"||plan.kind==="knees"?.36:.58;
        hit.balance=plan.kind;
      }
      if(!wire)loadSupport(m,f,p,hit);
    }
    terminal(m, f, p);
    return;
  }
  const push = Math.min(a.knockback * 0.22, 0.55);
  p.x += Math.sin(f.angle) * push;
  p.z += Math.cos(f.angle) * push;
  if (a.knockdownStrength >= 0.72 || kind === "signature") knockdown(m, p);
  else state(p, "stun", ticks(0.12));
  terminal(m, f, p);
}
export {canSlip,canCheckRush};
export function partnerSpot(m, f) {
  const legacy=historicalMatchAuthority(m.version);
  if(legacy)return legacy.partnerSpot(m, f);
  if (m.options.mode !== "tag" || f.mode !== "ready") return null;
  const mate = m.players[(f.slot + 2) % 4];
  if (!mate || mate.outside !== f.outside || mate.eliminated) return null;
  if (
    m.pin?.defender === mate.slot &&
    dist(f, mate) < 1.9 &&
    m.pin.age > 12 &&
    f.stamina >= 9
  )
    return { kind: "save", mate };
  const held = m.players[mate.target];
  if (
    mate.mode === "grip" &&
    held?.mode === "held" &&
    held.target === mate.slot &&
    dist(f, held) < 1.75 &&
    f.stamina >= 14 &&
    mate.stamina >= 6
  )
    return { kind: "tandem", mate, held };
  return null;
}
function tagAction(m, f, spot) {
  const { mate, held } = spot;
  if (spot.kind === "save") {
    const rival = m.players[m.pin.attacker], path = m.pin.path;
    m.pin = null;
    f.stamina -= 9;
    f.hype = Math.min(100, f.hype + 9);
    if (path) releasePress(rival, mate, path.side);
    else ready(mate);
    f.angle = Math.atan2(rival.x - f.x, rival.z - f.z);
    state(f, "stun", 8);
    if (!path) state(rival, "stun", 21);
    emit(m, "pin-save", f, rival, "Partner breaks the count");
    return;
  }
  const id = "powerbomb",
    duration = throwTicks(id);
  f.stamina -= 14;
  mate.stamina -= 6;
  mate.throws++;
  state(mate, "throw", duration, id, held.slot);
  state(held, "thrown", duration, id, mate.slot);
  state(f, "assist", duration, id, held.slot);
  emit(m, "team-lift", mate, held, "Tandem powerbomb");
}
function startCarry(m, f, p) {
  const linked=engaged(m,f,p);
  if (!p || (!linked && f.stamina < 12) || p.outside !== f.outside) return;
  releasePiece(m, f);
  releasePiece(m, p);
  if(!linked)f.stamina -= 9;
  f.angle = Math.atan2(p.x - f.x, p.z - f.z);
  const origin=m.version>=17 && p.mode==="down" ?
    {mode:p.mode,x:p.x,z:p.z,angle:p.angle,age:p.age,duration:p.duration,landed:p.landed}:null;
  // Transfer one same-target release before state() clears the grip queue.
  const next=linked && carryTransfer(m) && f.pendingPresses?.[0];
  const release=next && next.target===p.slot && next.deadline>=m.tick && bufferedLanding(f,next.command);
  if(release)f.pendingPresses.shift();
  state(f, "carrier", 360, null, p.slot);
  state(p, "carried", 360, null, f.slot);
  if(linked)f.gripCarry=true;
  if (m.version >= 6) p.takeoff = { x: p.x, z: p.z, angle: p.angle };
  if (m.version>=17) {
    f.rack={};
    p.rack=origin?{origin}:{};
  }
  if(release)f.rack=release;
  emit(m, "hoist", f, p, "Shoulder carry");
}
// A carry is a single clock. Resolve the defender first even if the
// controller in seat zero has already queued the release.
function advanceCarries(m,inputs) {
  let paired=0;
  for(const owner of m.players) {
    if(owner.mode!=="carrier")continue;
    const rider=m.players[owner.target];
    if(rider?.mode!=="carried" || rider.target!==owner.slot) {
      ready(owner);
      continue;
    }
    paired|=(1<<owner.slot)|(1<<rider.slot);
    rider.age=++owner.age;
    const defense=inputs[rider.slot];
    if(defense.act==="grapple" && canWriggle(rider.age)) {
      if(m.version>=31)rider.activePressId=defense.pressId??null;
      const reverse=defense.guard && rider.stamina>=16;
      if(reverse) {
        rider.stamina-=16;
        switchBehind(m,rider,owner,1);
        rider.rack={exit:true};
        emit(m,"reversal",rider,owner,"Slipped behind").carry=true;
      } else {
        releaseCarry(m,owner,rider,defense);
      }
      if(m.version>=31) {
        inputReceipt(rider,m.tick,defense,"started","escape",{move:"carry-escape",actionInstance:rider.actionInstance});
        rider.activePressId=null;
      }
      if(m.version>=39 && inputs[owner.slot].act)
        inputReceipt(owner,m.tick,inputs[owner.slot],"canceled","defender-escaped");
      continue;
    }
    if(m.version>=31 && defense.act)inputReceipt(rider,m.tick,defense,"rejected","busy");
    carryTick(m,owner,inputs[owner.slot]);
  }
  return paired;
}
function releaseCarry(m,owner,rider,input) {
  const {side}=selectLanding(owner,{...input,act:"grapple"});
  state(owner,"stun",28);
  state(rider,"sidestep",21,null,owner.slot);
  rider.rack={exit:true};
  rider.slideX=.039*side*Math.cos(owner.angle);
  rider.slideZ=-.039*side*Math.sin(owner.angle);
  emit(m,"escape",rider,owner,"Slipped the carry").carry=true;
}
function carryTick(m, f, input) {
  if(m.version>=31)input=carryRelease(input);
  if (f.mode === "carried") {
    const owner = m.players[f.target];
    if (owner?.mode !== "carrier") {
      ready(f);
      return true;
    }
    if (input.act === "grapple" && canWriggle(f.age)) {
      state(owner, "stun", 22);
      state(f, "sidestep", 14);
      f.slideX = 0.042 * Math.cos(owner.angle);
      f.slideZ = -0.042 * Math.sin(owner.angle);
      emit(m, "escape", f, owner, "Slipped the carry");
    }
    return true;
  }
  if (f.mode !== "carrier") return false;
  if(m.version>=39&&input.act==="slam")input={...input,act:"punch",requestedAct:"slam"};
  const p = m.players[f.target];
  if (p?.mode !== "carried") {
    ready(f);
    return true;
  }
  const load = fighters[p.id].physics.massKg / fighters[f.id].physics.massKg;
  const mag = Math.hypot(input.x, input.z),
    speed = clamp(1.92 / Math.sqrt(load), 1.19, 2.33);
  if (f.age > 12 && mag > 0.05) {
    const turn = Math.atan2(input.x, input.z) - f.angle;
    f.angle += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.115, 0.115);
    f.speed = speed * Math.min(1, mag);
    f.distance += f.speed * DT;
    f.x += (input.x / mag) * f.speed * DT;
    f.z += (input.z / mag) * f.speed * DT;
  } else f.speed = 0;
  if(!f.gripCarry)f.stamina = Math.max(0, f.stamina - DT * (3.6 + load * 2.1));
  clearTable(m,f);
  p.x = f.x + Math.sin(f.angle) * 0.36;
  p.z = f.z + Math.cos(f.angle) * 0.36;
  p.angle = f.angle + Math.PI;
  if (p.takeoff && f.age < 14) {
    const from = p.takeoff, t = easeInOut(f.age / 14);
    p.x = from.x + (p.x - from.x) * t;
    p.z = from.z + (p.z - from.z) * t;
    const yaw = p.angle - from.angle;
    p.angle = from.angle + Math.atan2(Math.sin(yaw), Math.cos(yaw)) * t;
  }
  if ((!f.gripCarry && f.stamina <= 0) || f.age >= 350) {
    if(m.version>=17) {
      releaseCarry(m,f,p,input);
      if(m.version>=39 && input.act)inputReceipt(f,m.tick,input,"canceled","carry-expired");
      return true;
    }
    ready(p);
    state(f, "stun", 25);
    emit(m, "escape", p, f, "Carrier loses the hold");
    return true;
  }
  if(m.version>=17) {
    if(input.act==="dodge") {
      if(m.version>=31 && f.rack?.press)inputReceipt(f,m.tick,f.rack.press,"canceled","defense");
      f.rack={};
      if(m.version>=31)inputReceipt(f,m.tick,input,"started","release-canceled");
    } else {
      const chosen=selectLanding(f,input);
      if(chosen) {
        if(m.version>=31 && f.rack?.press)inputReceipt(f,m.tick,f.rack.press,"canceled","replaced");
        f.rack=m.version>=31 && input.pressId!=null?{...chosen,press:{...input}}:chosen;
        if(m.version>=31 && input.act)inputReceipt(f,m.tick,input,"queued","carry",{move:chosen.id});
      }else if(m.version>=31 && input.act)inputReceipt(f,m.tick,input,"rejected","unavailable");
    }
    if(f.age<releaseTick || !f.rack.id)return true;
  } else if (f.age < 14 || !["punch", "kick", "action", "grapple"].includes(input.act))
    return true;
  const rack=f.rack;
  const move = rack ? rack.id :
    input.act === "punch"
      ? "powerbomb"
      : input.act === "kick"
        ? "powerslam"
        : input.act === "grapple"
          ? "side_slam"
          : fighters[f.id].style.powerMoves[0];
  const id = moves[move] ? move : "slam",
    duration = throwTicks(id);
  if(m.version>=31 && rack?.press) {
    f.activePressId=rack.press.pressId;
    f.rack={...rack,press:null};
  }
  const linked=f.gripCarry;
  state(f, "throw", duration, id, p.slot);
  if(linked)f.gripRelease=true;
  state(p, "thrown", duration, id, f.slot);
  f.throws++;
  f.fromCarry = true;
  p.fromCarry = true;
  if(rack) {
    f.rack=p.rack=m.version>=31?{...rack,press:null}:rack;
    f.lastCarry=id;
  }
  if(m.version>=31 && rack?.press) {
    inputReceipt(f,m.tick,rack.press,"started",undefined,{move:id,actionInstance:f.actionInstance});
    f.activePressId=null;
  }
  const v = venues[m.options.venue],
    x = f.x + Math.sin(f.angle) * 1.74,
    z = f.z + Math.cos(f.angle) * 1.74;
  if (
    v.ring &&
    (!rack || landingPath(f).spill) &&
    !f.outside &&
    ((Math.abs(f.x) > v.x - 0.65 && Math.abs(x) > v.x + 0.5) ||
      (Math.abs(f.z) > v.z - 0.65 && Math.abs(z) > v.z + 0.5))
  )
    p.spillLanding = { x, z };
  emit(m, "lift", f, p, moves[id].displayName);
  return true;
}
function spendPiece(m, f, kind) {
  const piece = heldPiece(m, f.slot);
  if (!piece) return;
  const uses = piece.uses - 1;
  updatePiece(m, piece.kind, {
    uses,
    owner: uses ? f.slot : null,
    brokenAt: uses ? null : m.tick,
    x: f.x,
    z: f.z,
    outside: f.outside,
  });
  if (!uses)
    emit(m, "gear-break", f, null, equipment[kind].name + " gives out");
}
function gearFlight(m) {
  for (const p of m.objects ?? []) {
    const air = p.flight;
    if (!air || m.version>=31 && air.physical) continue;
    const age = m.tick - air.t,
      u = clamp(age / air.duration, 0, 1);
    const x = air.x + (air.toX - air.x) * u,
      z = air.z + (air.toZ - air.z) * u;
    const source = m.players[air.slot],
      v = venues[m.options.venue];
    const outside = v.ring && (Math.abs(x) > v.x || Math.abs(z) > v.z);
    const hit =
      age > 3 &&
      m.players.find(
        (f) =>
          f !== source &&
          !f.eliminated &&
          f.outside === outside &&
          (m.options.mode !== "tag" || f.slot % 2 !== source.slot % 2) &&
          ["ready", "attack", "stun", "taunt"].includes(f.mode) &&
          Math.hypot(f.x - x, f.z - z) < 0.55,
      );
    if (hit) {
      if (hit.guard) {
        hit.stamina = Math.max(0, hit.stamina - 7);
        emit(m, "block", hit, source, "Blocked the flying gear");
      } else {
        observeHit(m, source, hit, moves.prop_throw, "gear-hit");
        state(hit, "stun", 21);
        hit.poise = Math.max(0, hit.poise - 18);
        terminal(m, source, hit);
      }
    }
    const down = hit || u === 1;
    updatePiece(m, p.kind, {
      x,
      z,
      outside,
      flight: down ? null : air,
      brokenAt: down && p.uses === 0 ? m.tick : null,
    });
  }
}
// The same button serves both purposes. A nearby wrestler takes priority,
// so a CPU looking for a pickup must defer to its knockdown decision.
function carryTarget(m, f, p) {
  return p.mode === "down" && dist(f, p) < 1.55 && f.outside === p.outside &&
    !(!p.landed && p.age < 13 && bodyOnTable(m,p)) &&
    !(tableOnFloor(m,f) && cutsTable(m.table,f,p)) && !fixedBetween(m,f,p);
}
function doGear(m, f, p, key) {
  if (m.version < 4) return false;
  if (key === "prop" && f.mode === "grip") {
    startCarry(m, f, m.players[f.target]);
    return true;
  }
  if (f.mode !== "ready") return false;
  const held = heldPiece(m, f.slot);
  if (key === "prop") {
    if (held) {
      releasePiece(m, f);
      emit(m, "gear-drop", f, null, "Gear dropped");
      return true;
    }
    if (carryTarget(m, f, p)) {
      startCarry(m, f, p);
      return true;
    }
    const piece = loosePiece(m, f);
    if (piece) {
      updatePiece(m, piece.kind, { owner: f.slot });
      state(f, "pickup", 15);
      emit(m, "pickup", f, null, equipment[piece.kind].name);
    }
    return true;
  }
  if (!held) return false;
  if (key === "punch") {
    startMove(f, "prop", p);
    return true;
  }
  if (key === "kick" && startMove(f, "prop_throw", p)) {
    const range = clamp(dist(f, p) + 0.3, 1.1, 4.6),
      v = venues[m.options.venue];
    const margin = v.ring ? 2.35 : -0.2;
    updatePiece(m, held.kind, {
      owner: null,
      uses: held.uses - 1,
      outside: f.outside,
      x: f.x,
      z: f.z,
      flight: {
        t: m.tick,
        duration: Math.round(13 + range * 3.2),
        slot: f.slot,
        x: f.x,
        z: f.z,
        toX: clamp(
          f.x + Math.sin(f.angle) * range,
          -v.x - margin,
          v.x + margin,
        ),
        toZ: clamp(
          f.z + Math.cos(f.angle) * range,
          -v.z - margin,
          v.z + margin,
        ),
      },
    });
    emit(m, "gear-throw", f, p, "Air Mail · " + equipment[held.kind].name);
    return true;
  }
  if (key === "grapple") releasePiece(m, f);
  return false;
}

function switchBehind(m,f,p,depth){
  const length=m.options.mode==="training"?240:86;
  const start=Math.atan2(p.x-f.x,p.z-f.z);
  state(f,"grip",length,null,p.slot);
  state(p,"held",length,null,f.slot);
  f.turnStart={angle:start,side:f.slot%2?1:-1,x:p.x,z:p.z,r:dist(f,p),facing:p.angle};
  f.rear=p.rear=true;
  f.switches=p.switches=depth;
}
function turnBehind(f,p){
  const a=f.turnStart;
  const t=clamp(f.age/19,0,1), u=t*t*(3-2*t);
  f.angle=a.angle+Math.PI*u*a.side;
  const distance=a.r*(1-u)+.52*u+.18*Math.sin(Math.PI*u);
  f.x=a.x-distance*Math.sin(f.angle);
  f.z=a.z-distance*Math.cos(f.angle);
  p.angle=a.facing+Math.atan2(Math.sin(f.angle-a.facing),Math.cos(f.angle-a.facing))*u;
  f.distance+=Math.abs(Math.sin(Math.PI*t))*.17;
}
function applyLock(m,f,p,claw=false){
  releasePiece(m,f);releasePiece(m,p);
  const linked=engaged(m,f,p);
  if(!linked)f.stamina=Math.max(0,f.stamina-(claw?moves.clutch.staminaCost:10));
  const score=Math.round(20+(100-p.hp)*.32+(100-p.poise)*.16+(f.stats.technique-p.stats.technique)*.15);
  const id=claw?"clutch":null,end=claw?118:252;
  state(f,"lock",end,id,p.slot);state(p,"trapped",end,id,f.slot);
  p.angle=f.angle;
  f.x=p.x-Math.sin(p.angle)*.48;f.z=p.z-Math.cos(p.angle)*.48;
  m.lock={...(linked?{linked:true}:{}),owner:f.slot,defender:p.slot,age:0,score,attack:-1,escape:-1};
  if(m.version>=26 && liveStruggle(m))p.breakout=resistance(m,p,"lock");
  if(claw){
    m.lock.move=id;
    emit(m,"pressure",f,p,moves[id].displayName+" · time two Action beats").move=id;
  }else emit(m,"pressure",f,p,"Riverbend clutch");
}
function resolveLock(m,inputs){
  const lock=m.lock,f=m.players[lock.owner],p=m.players[lock.defender];
  lock.age++; f.age=p.age=lock.age;
  const beat=Math.floor(lock.age/42);
  const ownerInput=inputs[f.slot],defenderInput=inputs[p.slot],live=liveStruggle(m);
  if(live && struggle(m,p,"lock",defenderInput,beatOpen(lock.age))) {
    if(m.version>=39 && ownerInput.act)inputReceipt(f,m.tick,ownerInput,"canceled","escaped");
    m.lock=null;state(f,"stun",25);ready(p);
    p.hype=Math.min(100,p.hype+7);
    emit(m,"escape",p,f,"Broke the clutch");
    if(m.options.drill==="clutch")qualify(m,p,"break-lock");
    return;
  }
  if(lock.move==="clutch" && lock.age>78){
    if(m.version>=39){
      if(ownerInput.act)inputReceipt(f,m.tick,ownerInput,"rejected","busy");
      if(!live && defenderInput.act)inputReceipt(p,m.tick,defenderInput,"rejected","busy");
    }
    if(lock.age>=f.duration){
      m.lock=null;
      ready(f);ready(p);
      emit(m,"release",f,p,"Claw released").move="clutch";
    }
    return;
  }
  const open=beatOpen(lock.age),already=lock.attack===beat;
  if(m.version>=39 && ownerInput.act) {
    const accepted=ownerInput.act==="action" && open && !already;
    inputReceipt(f,m.tick,ownerInput,accepted?"started":"rejected",
      accepted?"hold-pressure":ownerInput.act!=="action"?"unavailable":already?"beat-taken":"timing",
      {move:"hold-pressure",target:p.slot,beat,age:lock.age});
  }
  if(m.version>=39 && !live && defenderInput.act){
    const taken=lock.escape===beat;
    const accepted=defenderInput.act==="grapple" && open && !taken;
    inputReceipt(p,m.tick,defenderInput,accepted?"started":"rejected",
      accepted?"hold-escape":defenderInput.act!=="grapple"?"unavailable":taken?"beat-taken":"timing",
      {move:"escape-effort",target:f.slot,beat,age:lock.age});
  }
  if(open){
    if(ownerInput.act==="action")lock.attack=beat;
    if(!live && defenderInput.act==="grapple")lock.escape=beat;
  }
  // Score both commands together. Delivery order never decides the beat.
  if(lock.age%42!==36)return;
  const hit=lock.attack===beat,escaped=lock.escape===beat;
  lock.score=clamp(lock.score+(hit?17:-5)-(escaped?23:0),0,100);
  if(!lock.linked)f.stamina=Math.max(0,f.stamina-(hit?2:3));
  p.stamina=Math.max(0,p.stamina-(escaped?2:4));
  if(lock.move==="clutch"){
    // The short grip needs two successful beats. Escapes and lost timing
    // release both seats without charging the ordinary submission damage.
    if(!hit || escaped){
      m.lock=null;
      state(f,"stun",21);ready(p);
      emit(m,"escape",p,f,"Slipped the claw").move="clutch";
    }else if(!beat){
      emit(m,"squeeze",f,p,"Claw secured · Action again").move="clutch";
    }else{
      const before=p.hp;
      const event=observeHit(m,f,p,moves.clutch,"squeeze");
      p.poise=Math.max(0,p.poise-8);
      Object.assign(resolveStrike(event,f,p,"hit",before),{zone:"body",impulse:.72});
      if(p.hp<=0){
        m.lock=null;ready(f);ready(p);
        terminal(m,f,p);
      }
    }
    return;
  }
  if (regulation(m) && hit && !escaped) {
    p.hp = Math.max(1,p.hp-2.6);
    p.poise = Math.max(0,p.poise-5);
    f.hype = Math.min(100,f.hype+2);
  }
  if (lock.score===100 && (liveStruggle(m)?reserveTicks(m)>0:hasReserve(m,p))) {
    m.lock=null;
    state(f,"stun",26);
    ready(p);
    emit(m,"escape",p,f,"Broke the clutch");
  } else if(lock.score===100){
    emit(m,"submission",f,p,"Tap out");m.lock=null;
    if(m.options.mode!=="training")awardFall(m,f,"Submission");
    else if(["iron","clutch"].includes(m.options.drill) && f.slot===1){
      f.stamina=p.stamina=80;applyLock(m,f,p);
    }else{qualify(m,f,"tap");ready(f);ready(p);}
  }else if(lock.score===0 || beat===5 || (!lock.linked && !f.stamina)){
    m.lock=null;state(f,"stun",21);ready(p);
    emit(m,"escape",p,f,"Hold broken");qualify(m,p,"break-lock");
  }else emit(m,"squeeze",escaped?p:f,escaped?f:p,escaped?"Fighting free":"Pressure rising");
}
// The apron and a pin share Action. Only offer the cover once recovery ends.
export function canCover(m, f, p) {
  const legacy=historicalMatchAuthority(m.version);
  if(legacy)return legacy.canCover(m, f, p);
  return canContextCover(m,f,p);
}

// Only the arm drag commits both wrestlers immediately. The other replies
// still have to reach their target and can miss or be defended on recovery.
function answerParry(m,f,p,input) {
  const key=input.act;
  const {side,weave}=f.guardContact;
  const entry=captureReturnEntry(f,p,f.guardContact);
  if (key==="grapple") {
    const id="arm_drag", cost=moves[id].staminaCost;
    if(f.stamina<cost || (tableOnFloor(m,f) && cutsTable(m.table,f,p)))return false;
    f.stamina-=cost;
    f.throws++;
    f.angle=Math.atan2(p.x-f.x,p.z-f.z);
    state(f,"throw",56,id,p.slot);
    state(p,"thrown",56,id,f.slot);
    f.dragSide=p.dragSide=side;
    emit(m,"lift",f,p,moves[id].displayName);
  } else {
    const punch=key==="punch";
    const reply=returnOptions(m,f,input)[key];
    if(!startMove(f,reply.id,p,m.version))return false;
    if(entry)f.attackEntry=entry;
    if(punch)f.chain++;else f.kicks++;
    f.strikeKey=punch?"P":"K";
  }
  f.returning=weave?"weave":true;
  return true;
}
// Reserve the actual authored release cost before buying a standing tie.
export function payableSlam(m,f,input,reserve=0) {
  const budget=f.stamina-reserve,selected=input.slamMove??slamCall(m,f,input);
  if(engaged(m,f) || (entryOnly(m) && f.mode==="ready" && reserve===10 && budget>=0))return selected;
  if(moves[selected]?.staminaCost<=budget)return selected;
  if(Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return null;
  const candidates=[...roughThrows,...unleashedThrows].flat().map(row=>row[0]).filter(id=>moves[id].staminaCost<=budget);
  return candidates.find(id=>!f.recentThrows?.slice(-2).includes(id))??candidates[0]??null;
}
function repairPairs(m) {
  if(m.version<39||m.pin||m.standCount||m.intermission)return;
  const fault=liveLockFault(m.lock,m.players,m.tick);
  if(m.lock&&!fault)return;
  if(fault)m.lock=null;
  for(const f of m.players){
    if(!f.eliminated&&["lock","trapped"].includes(f.mode)){
      const p=m.players[f.target];
      ready(f);
      emit(m,"release",f,p??null,"Hold reset · "+(fault??"orphan")).pairRecovery=true;
    }
  }
  for(const {fighter,partner} of orphanedPairs(m.players)){
    ready(fighter);
    fighter.vx=fighter.vz=fighter.speed=0;
    fighter.rear=false;fighter.turnStart=null;
    emit(m,"release",fighter,partner,"Broken hold · Reset stance").pairRecovery=true;
  }
}
function performAction(m, f, p, input, human=false) {
  let key = input.act;
  if (!key || !p) return;
  if(equipped(m) && heldPiece(m,f.slot)){
    if(lockedOut(m,f,key))f.actionRefusal={reason:"hands-full"};
    else {
      const gear=heldPiece(m,f.slot),link=chainOptions(m,f,p,gear);
      const follow=key===link || key==="kick" || key==="throw";
      const cost=key==="punch"?moves[envSwingMove(gear.kind,input.guard)].staminaCost:
        key==="headbutt"?moves[heldThrust(m,gear)]?.staminaCost:moves.prop_throw.staminaCost;
      if(link && follow && f.stamina>=cost){
        ready(f);
        objectAction(m,f,p,input,objectAPI);
        if(f.mode==="attack"){
          f.objectMove={...f.objectMove,linked:true};
          emit(m,"gear-link",f,p,"Follow through").prop=gear.kind;
        }
      }else objectAction(m,f,p,input,objectAPI);
    }
    return;
  }
  if(traversal(m)){
    if(key==="corner" && f.mode==="ready"){
      const site=climbOffer(m,f);
      if(site){mount(m,f,p,site,objectAPI);return;}
    }
    if(key==="grapple" && canPull(m,f,p)){
      startPull(m,f,p,objectAPI);
      return;
    }
    if(f.climb){
      if(f.climb.flight||f.climb.down)return;
      if(freeClimb(m) && key==="jump" && aiming(input)){
        jumpFrom(m,f,p,input,objectAPI);
        return;
      }
      if(key==="fly")key="grapple";
      if(!["punch","kick","jump","grapple"].includes(key)||!launchClear(m,f,p)){
        climbInput(m,f,p,key,objectAPI);
        return;
      }
    }
  }
  // Rules 39: a dodge press mid-rush checks the rush (the miss-both
  // resolution) while there is still room to stop — see canCheckRush.
  // The press is dead input in every earlier state, so no tape holds it.
  if (m.version>=39 && key==="dodge" && f.mode==="rush" && f.rush &&
      !f.rush.check && canCheckRush(f)) {
    const r=f.rush,
      remaining=Math.hypot(r.toX-f.x, r.toZ-f.z);
    r.check={age:f.age, x:f.x, z:f.z, slide:Math.min(.55, remaining*.5)};
    return;
  }
  const direct=human && directRoute(m,f,p,input);
  if(direct){
    key=direct.act;
    input={...input,act:key,requestedAct:input.requestedAct??input.act,guard:f.mode==="perched" && input.guard,run:false};
  }
  const special=directActions.includes(key);
  if(special && m.version<32)return;
  const route=(special || key==="headbutt") && rushRoute(m,f,p,input);
  if(route && !heldPiece(m,f.slot) && launchStrike(m,f,p,input,route)) {
    if(isSpecial(route))f.hype-=75;
    return;
  }
  const slam=key==="slam",drag=key==="drag";
  if(key==="fly") {
    if(m.version<34 || !["ready","jump"].includes(f.mode) || heldPiece(m,f.slot) ||
       f.outside!==p.outside || !["ready","stun","taunt","attack","dodge","jump"].includes(p.mode))return;
    const id=launchCall(m,f,input);
    if(f.stamina<profiles[id].cost)f.actionRefusal={reason:"stamina",required:profiles[id].cost,available:f.stamina};
    else launchStrike(m,f,p,input,id);
    return;
  }
  // A real parry against a flying opponent opens a short, paid catch.
  // Waiting longer still leaves the normal arm drag available.
  if(m.version>=34 && slam && p.flight && f.guardContact?.parry && returnOpen(m,f,p) &&
     m.tick>f.guardContact.t && m.tick-f.guardContact.t<=16 && !heldPiece(m,f.slot) &&
     !(tableOnFloor(m,f) && cutsTable(m.table,f,p))) {
    const id=input.z<-.44?"eagle_suplex":input.x<-.44?"tide_side_toss":"crater_spinebuster";
    const cost=moves[id].staminaCost,duration=throwTicks(id);
    if(f.stamina>=cost) {
      f.stamina-=cost;
      f.throws++;
      f.angle=Math.atan2(p.x-f.x,p.z-f.z);
      f.recentThrows=[...(f.recentThrows??[]).slice(-2),id];
      for(const actor of [f,p]) {
        if(m.version>=39)cancelPresses(actor,m.tick,"caught");
        else {actor.buffer=null;if(actor.pendingPresses)actor.pendingPresses.length=0;}
        actor.combo=null;
      }
      state(f,"throw",duration,id,p.slot);
      state(p,"thrown",duration,id,f.slot);
      f.aerialCatch=p.aerialCatch=true;
      f.returning=true;
      if(m.version>=38)f.aerialCatch=p.aerialCatch=true;
      emit(m,"lift",f,p,"Air catch · "+moves[id].displayName).aerialCatch=true;
      return;
    }
  }
  if(special && !slam && !drag) {
    if(f.mode!=="ready" || heldPiece(m,f.slot) || f.outside!==p.outside ||
       !["ready","attack","stun","taunt","dodge","jump"].includes(p.mode))return;
    const hand=key==="smack",id=handCall(m,f,input,m.options.directRoutes==="ring-v2"?moves:null);
    if(startMove(f,id,p,m.version)) {
      if(hand)f.chain++;else f.kicks++;
      f.strikeKey=hand?"P":"K";
      if(m.version>=33)commitStep(m,f,p,{x:0,z:0},false);
      f.runTicks=f.rebound=0;
    }
    return;
  }
  if(slam || drag) {
    if(!["ready","grip"].includes(f.mode) || heldPiece(m,f.slot) || f.outside!==p.outside)return;
    const named=slam && f.mode==="grip" && input.guard && ringside(m);
    input={...input,requestedAct:input.requestedAct??key,guard:!!named,run:false};
    if(m.version>=33 && slam && p.mode==="down") {
      if(f.mode!=="ready" || p.wake || p.hp<=0 || m.tick<(p.matSafeUntil??0) ||
         !carryTarget(m,f,p) || f.stamina<12 || m.pin || m.lock || m.standCount)return;
      startCarry(m,f,p);
      if(f.mode==="carrier")f.rack={...selectLanding(f,{...input,act:"punch"}),press:{...input}};
      return;
    }
    if(f.mode==="grip" && drag) {
      if(f.rear || f.inside)return;
      if(f.commit)inputReceipt(f,m.tick,f.commit,"canceled","replaced");
      delete f.commit;
      if(engaged(m,f,p)){
        // Let a late drag complete, without repeated presses extending the grip forever.
        const extra=Math.max(0,Math.min(147,f.age+39)-f.duration);
        f.duration+=extra;p.duration+=extra;
      }
      f.haul={start:m.tick,x:input.x,z:input.z};
      emit(m,"drag",f,p,"Drag · Steer the tie");
      return;
    }
    if(m.version>=39 && slam && f.mode==="ready") {
      const selected=payableSlam(m,f,input,10);
      if(!selected){f.actionRefusal={reason:"stamina",required:entryOnly(m)?10:10+moves[slamCall(m,f,input)].staminaCost,available:f.stamina};return;}
      input={...input,slamMove:selected};
    }
    key=slam && f.mode==="grip"?"throw":"grapple";
    input={...input,act:key};
  }
  const throwEntry=m.version>=31 && key==="throw" && f.mode==="ready" && !heldPiece(m,f.slot);
  if(throwEntry){input={...input,requestedAct:"throw",act:"grapple"};key="grapple";}
  if(counterWindow(m,f) && key==="grapple") {
    const rival=m.players[f.target];
    const reverse=input.guard && f.switches<2 && f.stamina>=counterCost(f);
    if(reverse) {
      f.stamina-=counterCost(f);
      switchBehind(m,f,rival,f.switches+1);
    } else {
      f.stamina-=5;
      ready(f);
      state(rival,"stun",21);
    }
    emit(m,"reversal",f,rival,reverse?"Caught the arm · Rear control":"Caught the arm · Breakaway");
    return;
  }
  if(m.version>=5 && f.mode==="grip"){
    const receiver=m.players[f.target];
    if(receiver?.mode!=="held"||receiver.target!==f.slot){ready(f);return;}
    const linked=engaged(m,f,receiver);
    if(m.version>=31) {
      if(["punch","kick"].includes(key)) {
        if(m.tick<gripActionAt(f,key) || f.rear && f.turnStart && f.age<19) {
          f.actionRefusal={reason:"grip"};return;
        }
        insideCommand(m,f,receiver,{...input,guard:true,run:false});return;
      }
      if(key==="grapple" && !input.run) {
        ready(receiver);ready(f);emit(m,"release",f,receiver,"Released the tie");return;
      }
      if(key==="headbutt") {
        if(!linked && f.stamina<moves.headbutt.staminaCost) {
          f.actionRefusal={reason:"stamina",required:moves.headbutt.staminaCost,available:f.stamina};return;
        }
        ready(receiver);ready(f);
        if(startMove(f,"headbutt",receiver,m.version,linked)){f.chain++;f.strikeKey="P";}
        return;
      }
      if(key==="throw" || key==="action") {
        if(m.tick<(f.gripReadyAt??0) || f.rear && f.turnStart && f.age<19 ||
          f.inside && m.tick<(f.inside.readyAt??Infinity)) {
          if(f.commit?.pressId!=null)inputReceipt(f,m.tick,f.commit,"canceled","replaced");
          f.commit={...input,...(m.version>=39&&slam?{act:"slam"}:{})};return;
        }
        const named=slam && input.guard && ringside(m);
        if(f.rear && (key==="action" && input.guard || named)) {
          if(m.players.length!==2 || m.options.format==="brawl" || f.outside) {
            f.actionRefusal={reason:"format"};return;
          }
          const cost=named?moves.clutch.staminaCost:10;
          if(!linked && f.stamina<cost){f.actionRefusal={reason:"stamina",required:cost,available:f.stamina};return;}
          applyLock(m,f,receiver,named);return;
        }
        const called=direct?.id??(f.rear && ["full_nelson_slam","german_suplex","olympic_slam"].includes(input.releaseCall)?input.releaseCall:null);
        const chosen=named?"slam":slam && !f.rear?(m.version>=39?payableSlam(m,f,input):slamCall(m,f,input)):null;
        if(slam&&!f.rear&&!chosen){f.actionRefusal={reason:"stamina",required:moves[slamCall(m,f,input)].staminaCost,available:f.stamina};return;}
        const id=called??(slam && !f.rear?chosen:gripThrow(m,f,receiver,
          slam?{...input,act:"throw",requestedAct:"throw"}:input)),cost=linked?0:moves[id].staminaCost;
        if(f.stamina<cost){f.actionRefusal={reason:"stamina",required:cost,available:f.stamina};return;}
        const rear=f.rear,finish=!!f.gripLink && (!rear || rearControl(m) && f.gripLink==="inside") && !input.guard,
          insideFinish=finish && f.gripLink==="inside",signature=id.startsWith("signature_");
        f.stamina-=cost;f.throws++;
        f.recentThrows=[...(f.recentThrows??[]).slice(-2),id];
        if(signature)f.hype=0;
        const duration=named?82:lowThrow(id)?id==="arm_drag"?56:59:throwTicks(id);
        state(f,"throw",duration,id,receiver.slot);state(receiver,"thrown",duration,id,f.slot);
        if(linked)f.gripRelease=true;
        if(!named && slam && !rear && canChooseRelease(m) && ["sling","drive"].includes(input.branch))
          f.releaseMove={lane:input.branch,start:m.tick};
        if(rear){
          f.rear=receiver.rear=true;
          if(rearControl(m))planRearLanding(m,f,receiver);
        }
        if(lowThrow(id))f.dragSide=receiver.dragSide=Math.sign(input.x)||1;
        if(insideFinish)f.insideFinish=true;
        if(finish)f.hype=Math.min(100,f.hype+6);
        emit(m,finish?"chain-slam":"lift",f,receiver,(finish?"Chain finish · ":"")+moves[id].displayName);
        return;
      }
    }
    if(linked && key==="prop" && (f.inside || f.rear && f.turnStart && f.age<19)){
      f.commit={...input};
      return;
    }
    if (m.version>=10 && insideCommand(m,f,receiver,input)) {
      if(f.commit)delete f.commit;
      return;
    }
    if(f.claspAt!=null && m.tick-f.claspAt<gripTicks(m) &&
       ["punch","kick","grapple","action","corner","prop"].includes(key)) {
      f.commit={...input};
      return;
    }
    if(key==="dodge"&&!f.rear&&(linked||f.stamina>=5)){
      if(!linked)f.stamina-=5;
      switchBehind(m,f,receiver,f.switches);
      emit(m,"switch",f,receiver,"Switch behind");return;
    }
    if(f.rear && f.age<19 && key!=="corner" && !(key==="grapple"&&input.run)){
      // Keep the last release with this pivot so a counter cancels it automatically.
      if(f.age>=11 && f.turnStart && (Object.hasOwn(controlMoves,key)||(input.guard && key==="action"))){
        f.turnStart.release={...input};
      }
      return;
    }
    if(f.rear && key==="action"&&input.guard&&m.players.length===2&&m.options.format!=="brawl"&&!f.outside&&(linked||f.stamina>=10)){
      applyLock(m,f,receiver);return;
    }
  }
  if (m.version >= 6 && canFeint(f) && key === "punch" &&
      f.outside === p.outside && !heldPiece(m, f.slot)) {
    // A cancelled taunt forfeits its hype. Keep the normal attack startup,
    // reach, guard and evasion checks, even against a recovering opponent.
    const id = input.guard ? "low_punch" : Math.abs(input.x) > 0.47
      ? input.x < 0 ? "left_hook" : "right_hook" : "jab";
    if (f.stamina >= moves[id].staminaCost + 4 && startMove(f, id, p, m.version)) {
      f.stamina -= 4;
      f.feint = true;
      f.chain++;
      if (m.version>=8 && id==="rebound") f.runTicks = f.rebound = 0;
      f.strikeKey = "P";
      emit(m, "feint", f, p, "Fake-out · " + moves[id].displayName);
    }
    return;
  }
  if(m.version>=31 && objectAction(m,f,p,input,objectAPI))return;
  if (doGear(m, f, p, key)) return;
  const range = dist(f, p),
    style = fighters[f.id].style;
  const spot = key === "action" && partnerSpot(m, f);
  if (spot) {
    tagAction(m, f, spot);
    return;
  }
  if (
    m.version >= 2 &&
    f.mode === "attack" &&
    f.confirmed &&
    f.combo &&
    comboMayContinue(matchRecipes(m),f.combo.code,key==="punch"?"P":key==="kick"?"K":undefined) &&
    ["punch", "kick", "grapple"].includes(key) &&
    (key !== "grapple" || f.combo.code.length >= 2 || (m.version>=23 && !input.guard && range<=1.4)) &&
    f.combo.target === p.slot &&
    f.combo.until >= m.tick &&
    f.strikeKey
  ) {
    const move = moveAt(f.action,m.version);
    if (f.age / HZ >= linkTime(move,m.version))
      ready(f);
  }
  if (
    (f.mode === "perched" || f.climb) &&
    (["punch", "kick", "jump", "action"].includes(key) || (m.version>=9 && key==="grapple"))
  ) {
    if (key === "action") {
      ready(f);
      return;
    }
    const {across,drive,twist,id:dive}=perchedDive(m.version,f,p,{...input,act:key});
    const site=f.climb;
    const lift = clamp((f.age + 3) / 20, 0.18, 1);
    if (startMove(f, dive, p)) {
      if(twist)f.spring={side:Math.sign(across)||1,flip:input.guard || drive<-.55};
      f.airFrom = {
        x: f.x,
        z: f.z,
        ...(m.version>=26?{call:key}:{}),
        toX: p.x,
        toZ: p.z,
        lift,
        ...(site?{support:site.kind,launchHeight:site.height}:{}),
        ...(site?.chain?{transfers:site.chain}:{}),
        fromOutside: f.outside,
        toOutside: p.outside,
      };
      if(m.version>=26 && m.options.venue==="turkey_dome" && twist) {
        const s=clamp(across,-1,1)*.54;
        f.airFrom.toX+=Math.cos(f.angle)*s;
        f.airFrom.toZ-=Math.sin(f.angle)*s;
        f.airFrom.bank=s;
      }
      if (m.version>=8 && matDive(dive)) {
        f.airFrom.grounded = p.mode==="down";
        if (f.airFrom.grounded) {
          f.airFrom.toX -= Math.sin(p.angle)*1.2;
          f.airFrom.toZ -= Math.cos(p.angle)*1.2;
          f.angle = Math.atan2(f.airFrom.toX-f.x,f.airFrom.toZ-f.z);
        }
      }
      if(m.version>=4){
        const e=emit(m,"takeoff",f,p,(twist?(f.spring.flip?"Somersault · ":"Corkscrew · "):"")+moves[dive].displayName);
        if(site)e.prop=site.kind;
      }
    }
    return;
  }
  const lateCounter =
    m.version >= 2 &&
    f.mode === "thrown" &&
    (m.version<17 || !f.fromCarry) &&
    f.duration >= 55 &&
    f.age >= 5 &&
    f.age <= 12;
  if (
    key === "grapple" &&
    ((m.version>=5?counterOpen(f):f.mode === "held" && f.age >= 5 && f.age < 22) || lateCounter)
  ) {
    const owner = m.players[f.target];
    if(m.version>=5 && owner && !lateCounter && input.guard && f.switches<2 && f.stamina>=counterCost(f)){
      f.stamina-=counterCost(f);
      switchBehind(m,f,owner,f.switches+1);
      emit(m,"reversal",f,owner,"Switch behind · grip reversed");return;
    }
    if (
      m.version <5 && m.version >= 2 &&
      !lateCounter &&
      input.guard &&
      owner &&
      f.stamina >= 8
    ) {
      f.stamina -= 8;
      state(f, "grip", 55, null, owner.slot);
      state(owner, "held", 55, null, f.slot);
      emit(m, "reversal", f, owner, "Switch behind · grip reversed");
      return;
    }
    ready(f);
    if(m.version>=5 && Math.hypot(input.x,input.z)>.3){
      f.x+=input.x*.54;f.z+=input.z*.54;
    }
    if (owner) state(owner, "stun", ticks(0.45));
    emit(m, "reversal", f, owner, "Reversal");
    return;
  }
  if (
    f.mode === "grip" &&
    ["punch", "kick", "grapple", "action", "corner"].includes(key)
  ) {
    const held = m.players[f.target];
    if (!held || held.mode !== "held") {
      ready(f);
      return;
    }
    const venue = venues[m.options.venue];
    if (
      m.version >= 2 &&
      ((key === "grapple" && input.run) ||
        (m.version >= 3 && key === "corner")) &&
      venue.ring &&
      !f.outside &&
      (engaged(m,f,held)||f.stamina >= 8)
    ) {
      const direction = Math.hypot(input.x, input.z);
      let dx = direction > 0.25 ? input.x / direction : Math.sin(f.angle),
        dz = direction > 0.25 ? input.z / direction : Math.cos(f.angle);
      const edge = (pos, axis, limit) =>
        Math.abs(axis) < 0.001
          ? Infinity
          : ((axis > 0 ? limit : -limit) - pos) / axis;
      let distance = Math.min(
        edge(held.x, dx, venue.x - 0.28),
        edge(held.z, dz, venue.z - 0.28),
      );
      const corner =
        m.version >= 3 &&
        (input.guard || key === "corner") &&
        m.options.mode !== "royale";
      if (corner) {
        const choose = (axis, current) =>
          Math.sign(Math.abs(axis) > 0.25 ? axis : current) || 1;
        const toX = choose(dx, held.x) * (venue.x - 0.4) - held.x,
          toZ = choose(dz, held.z) * (venue.z - 0.4) - held.z;
        distance = Math.hypot(toX, toZ);
        dx = toX / (distance || 1);
        dz = toZ / (distance || 1);
      }
      if(!engaged(m,f,held))f.stamina -= 8;
      state(f, "stun", 12);
      state(held, "whipped", 0, null, f.slot);
      held.whip = {
        dx,
        dz,
        over: key === "corner" && m.options.mode === "royale",
        corner,
        remaining: Math.max(0, distance),
        returning: false,
        returnTick: 0,
      };
      emit(
        m,
        "whip",
        f,
        held,
        held.whip.over
          ? "Elimination whip"
          : corner
            ? "Whip to the turnbuckles"
            : "Irish whip",
      );
      return;
    }
    if (key === "corner") return;
    const index = key === "punch" ? 0 : key === "kick" ? 1 : 2;
    const low = m.version >= 7 && !f.rear && key === "action" && input.guard
      ? Math.abs(input.x) > .47 ? "arm_drag" : "takedown" : null;
    const signature = !low && m.version >= 2 && key === "action" && f.hype >= 75;
    const link = f.gripLink && (["punch", "kick"].includes(key) ||
      m.version>=38 && key==="grapple" && !input.run && !input.guard && !f.rear);
    const insideFinish=link && f.gripLink==="inside";
    const rear=f.rear;
    let id = low ?? (rear && controlMoves[key] && !input.run?controlMoves[key]:link
      ? style.powerMoves[
          (f.chain + f.kicks + (key === "kick" ? 1 : 0)) %
            style.powerMoves.length
        ]
      : signature
        ? "signature_" + f.id
        : m.version >= 2
          ? throwChoice(f.id, input)
          : style.powerMoves[
              (f.throws + index + (input.z < -0.5 ? 2 : 0)) %
                style.powerMoves.length
            ]);
    if(slam && !rear)id=slamCall(m,f,input);
    else if(!low && !rear && !signature && (!link || m.version>=28 && insideFinish))
      id=chooseThrow(m,f,held,input,id);
    if(m.version>=22)f.recentThrows=[...(f.recentThrows??[]).slice(-2),id];
    if (signature) f.hype = 0;
    const duration = low ? (id === "arm_drag" ? 56 : 59) : m.version >= 2 ? throwTicks(id) : ticks(0.75);
    f.throws++;
    state(f, "throw", duration, id, held.slot);
    state(held, "thrown", duration, id, f.slot);
    if(m.version>=36 && slam && !rear && input.branch && m.players.length===2 && m.options.mode!=="training") {
      // An early second press belongs to this launch only.
      f.releaseMove={lane:input.branch,start:m.tick};
    }
    if (low) f.dragSide = held.dragSide = Math.sign(input.x) || (f.slot % 2 ? 1 : -1);
    if(rear)f.rear=held.rear=true;
    if(insideFinish)f.insideFinish=true;
    if (link) {
      f.hype = clamp(f.hype + 6, 0, 100);
      emit(m, "chain-slam", f, held, "Chain finish · " + moves[id].displayName);
    } else emit(m, "lift", f, held, moves[id]?.displayName ?? "Throw");
    return;
  }
  if (f.mode === "cornered" && key === "dodge") {
    const rival = m.players[f.target];
    // Use the same arrival tick whichever player was advanced first.
    const incoming=ropeControl(m) && rival?.mode==="rush" ? {...rival,age:m.tick-rival.actionStartedAt}:rival;
    if (
      canSlip(incoming, m.options.mode === "training" ? m.options.drill : null)
    ) {
      state(f, "sidestep", 19);
      if(ropeControl(m)){
        const {dx,dz,backX,backZ}=cornerLanes(f,rival.angle);
        f.cornerSlip={x:f.x,z:f.z,dx,dz,backX,backZ,side:Math.sign(dx*Math.cos(f.angle)-dz*Math.sin(f.angle))};
      }else{
        f.slideX = -Math.sign(f.x) * 0.055;
        f.slideZ = -Math.sign(f.z) * 0.038;
      }
      emit(m, "reversal", f, rival, "Slipped the corner");
    }
    return;
  }
  if (
    f.mode === "ready" &&
    p.mode === "cornered" &&
    p.target === f.slot &&
    ["punch", "kick"].includes(key) &&
    f.stamina >= 9 &&
    range <= 11
  ) {
    const duration = clamp(Math.ceil((range / 6.5) * HZ) + 11, 34, 105);
    state(f, "rush", duration, "corner_smash", p.slot);
    f.stamina -= 9;
    f.rush = {
      ...(m.options.directRoutes==="ring-v2"?{direct:true}:{}),
      x: f.x,
      z: f.z,
      toX: p.x - ((p.x - f.x) / (range || 1)) * 0.53,
      toZ: p.z - ((p.z - f.z) / (range || 1)) * 0.53,
    };
    f.angle = Math.atan2(p.x - f.x, p.z - f.z);
    p.duration = Math.max(p.duration, p.age + duration + 6);
    emit(m, "charge", f, p, "Corner splash");
    return;
  }
  if(key==="grapple" && canFlyGrab(m,f,p) && !heldPiece(m,f.slot)) {
    const id="flying_clinch",path=flightPlan(f,p,input,id);
    const {across,drive}=relative(f,p,input);
    path.finish=landingThrow(across,drive);
    if(!startMove(f,id,p,m.version))return;
    f.flight=path;
    f.combo=f.buffer=null;
    f.strikeKey="G";
    f.runTicks=f.rebound=0;
    emit(m,"takeoff",f,p,moves[path.finish].displayName);
    return;
  }
  if(m.version>=24 && (key==="punch" || key==="kick")) {
    if(f.mode==="jump") {
      let id=airChoice(f,p,input);
      if(f.stamina<moves[id].staminaCost)id=key==="kick"?"switch_air_kick":"vault_high_cross";
      launchStrike(m,f,p,input,id);
      return;
    }
    if(f.mode==="down" && !f.wake && f.age>=26 && !m.pin && !m.standCount &&
       !f.cornerLanding && p.outside===f.outside && range<1.56 && f.hp>5 &&
       !bodyOnTable(m,f) && !heldPiece(m,f.slot) && ["ready","taunt","attack","stun"].includes(p.mode)) {
      launchStrike(m,f,p,input,key==="kick"?"backspin_sweep":"spring_uppercut");
      return;
    }
  }
  if (f.mode !== "ready") {
    if(m.version>=31) {
      f.actionRefusal={reason:"busy"};
      return;
    }
    // One buffered follow-up, replaced by the latest press. A held key never
    // generates more presses. Confirmed strings can link before full recovery.
    if (m.version >= 8 && f.mode === "attack" && f.strikeKey &&
        ["punch","kick","grapple"].includes(key) && (f.duration - f.age <= 24 ||
          (m.version>=9 && f.age>=4 && f.age/HZ <= linkTime(moveAt(f.action,m.version),m.version))))
      f.buffer = { ...input, expiry:m.tick + (m.version>=21 && human ?
        Math.max(30,f.duration-f.age+1) : m.version>=9?30:25), link:f.action };
    else if (["attack", "stun"].includes(f.mode) && f.duration - f.age < 12)
      f.buffer = { ...input, expiry: m.tick + 12 };
    return;
  }
  if (m.version>=14 && returnOpen(m,f,p) && m.tick>f.guardContact.t &&
      ["grapple","punch","kick"].includes(key) && answerParry(m,f,p,input))return;
  if (key === "dodge" && f.stamina >= 7) {
    f.stamina -= 7;
    state(f, "dodge", 17);
    return;
  }
  if (key === "jump" && f.stamina >= 5) {
    const rushing=m.version>=24 && inStride(f) && !input.guard && !heldPiece(m,f.slot);
    const takeoffVX=f.vx,takeoffVZ=f.vz;
    const jump=m.options.movementTuning?jumpTakeoff(m.options.movementTuning,Math.hypot(f.vx,f.vz)):null;
    f.stamina -= 5;
    state(f, "jump", 34);
    if(jump){
      if(m.options.movementTuning.version===2){
        const air=airVelocity(takeoffVX,takeoffVZ,m.options.movementTuning.airMomentum);
        f.vx=air.vx;f.vz=air.vz;f.speed=Math.hypot(f.vx,f.vz);
        f.jumpMotion={...jump,kineticVersion:2};
      }else f.jumpMotion=jump;
    }
    if(rushing) {
      f.jumpRun=true;
      f.runTicks=f.rebound=0;
    }
    return;
  }
  if(m.version>=31 && key==="jump" && f.stamina<5) {
    f.actionRefusal={reason:"stamina",required:5,available:f.stamina};return;
  }
  if(m.version>=31 && key==="dodge" && f.stamina<7) {
    f.actionRefusal={reason:"stamina",required:7,available:f.stamina};return;
  }
  if(m.version>=31 && key==="headbutt") {
    if(f.outside!==p.outside || heldPiece(m,f.slot)) {
      f.actionRefusal={reason:f.outside!==p.outside?"surface":"hands-full"};return;
    }
    if(startMove(f,"headbutt",p,m.version)){
      if(m.version>=33)commitStep(m,f,p,{x:0,z:0},false);
      f.chain++;f.strikeKey="P";
    }
    return;
  }
  if (key === "taunt") {
    state(f, "taunt", 52);
    return;
  }
  if (key === "action") {
    const post = venues[m.options.venue];
    const climb = m.version>=9 && post.ring && !f.outside &&
      Math.abs(f.x)>post.x-.65 && Math.abs(f.z)>post.z-.65 &&
      input.x*Math.sign(f.x)<-.38 && input.z*Math.sign(f.z)<-.38;
    if (!climb && canCover(m, f, p)) {
      const pin = m.pin = { attacker: f.slot, defender: p.slot, age: 0, kicks: 0 };
      if (m.version >= 6) {
        pin.path = clearCover(m, f, p);
        pin.entry = 0;
      } else {
        const across = p.angle + Math.PI * 0.5;
        f.x = p.x - Math.sin(p.angle) * 0.88 - Math.sin(across) * 0.72;
        f.z = p.z - Math.cos(p.angle) * 0.88 - Math.cos(across) * 0.72;
        f.angle = across;
      }
      const duration = 180 + (pin.path?.duration ?? 0);
      state(f, "cover", duration, null, p.slot);
      state(p, "covered", duration, null, f.slot);
      if (pin.path) {
        f.pressSide = p.pressSide = pin.path.side;
        emit(m, "press", f, p, "Going for the cover");
      } else secureCover(m, f, p);
      return;
    }
    const v = venues[m.options.venue];
    if (v.ring) {
      if (m.version >= 6 && !crossing(p)) {
        if (f.hype >= 75 && range < 2.2 && f.outside === p.outside &&
            Math.hypot(input.x,input.z) < .3 && startMove(f, "signature_" + f.id, p)) {
          f.hype=0;
          return;
        }
        const cross = crossingPlan(f, v, input);
        if (cross) {
          // An exit opposite the announce table uses the open section of apron.
          if (m.version>=12 && !f.outside && !m.table.broken && cross.tx>v.x && Math.abs(cross.tz)<1.04)
            cross.tz=(Math.sign(cross.tz)||1)*1.04;
          state(f, f.outside ? "ring-in" : "ring-out", 38);
          f.rebound = f.runTicks = 0;
          f.cross = cross;
          f.angle = cross.angle;
          emit(m,"crossing",f,p,f.outside ? "Sliding back in" : "Under the ropes");
          return;
        }
      }
      const edgeX = Math.abs(f.x) > v.x - 0.65,
        edgeZ = Math.abs(f.z) > v.z - 0.65;
      const outward =
        (edgeX && input.x * Math.sign(f.x) > 0.38) ||
        (edgeZ && input.z * Math.sign(f.z) > 0.38);
      const inward =
        (edgeX && input.x * Math.sign(f.x) < -0.38) ||
        (edgeZ && input.z * Math.sign(f.z) < -0.38);
      if (
        m.version < 6 && f.outside &&
        inward &&
        Math.abs(f.x) < v.x + 1.15 &&
        Math.abs(f.z) < v.z + 1.15
      ) {
        f.outside = false;
        f.x = clamp(f.x, -v.x + 0.48, v.x - 0.48);
        f.z = clamp(f.z, -v.z + 0.48, v.z - 0.48);
        emit(m, "entry", f, p, "Back in the ring");
        return;
      }
      if (m.version < 6 && !f.outside && outward) {
        if (edgeX) f.x = Math.sign(f.x) * (v.x + 0.48);
        else f.z = Math.sign(f.z) * (v.z + 0.48);
        f.outside = true;
        emit(m, "exit", f, p, "To ringside");
        return;
      }
      if (!f.outside && edgeX && edgeZ) {
        state(f, "perched", m.options.holdCorner && human ? Number.MAX_SAFE_INTEGER : m.version>=5?210:0, null, p.slot);
        emit(m, "climb", f, p, "Top rope");
        return;
      }
    }
    if (f.hype >= 75 && range < 2.2 && startMove(f, "signature_" + f.id, p))
      f.hype = 0;
    return;
  }
  if (!special && m.version>=8 && (key==="grapple" ? canDrive(f,range) : inStride(f)) && !input.guard &&
      !(m.version>=10 && m.version<24 && key==="kick" && input.z<-.47) &&
      f.outside===p.outside && !heldPiece(m,f.slot) && ["grapple","kick"].includes(key) &&
      ["ready","attack","taunt","stun"].includes(p.mode)) {
    const id = key==="kick" ? sprintKick(m,f,p,input) : "spear";
    if(profiles[id] && launchStrike(m,f,p,input,id))return;
    if(profiles[id]) {
      if(startMove(f,"jumping_knee",p,m.version)) {
        f.kicks++;f.strikeKey="K";f.runTicks=f.rebound=0;
      }
      return;
    }
    if (startMove(f,id,p,m.version)) {
      if (m.runway && key==="kick") f.runningKnee=true;
      f.strikeKey = key==="kick" ? "K" : "P";
      if (key==="kick") f.kicks++; else f.chain++;
      f.runTicks = f.rebound = 0;
    }
    return;
  }
  if (key === "grapple") {
    if (!special && canSnare(m,f,p)) {
      f.stamina -= 10;
      state(f,"snare",46,null,p.slot);
      state(p,"caught",46,null,f.slot);
      f.angle = Math.atan2(p.x-f.x,p.z-f.z);
      p.angle = f.angle + Math.PI;
      emit(m,"ankle",f,p,"Apron ankle catch");
      return;
    }
    if (m.version >= 8 && !throwEntry && input.guard && !input.run && f.outside === p.outside &&
        !heldPiece(m,f.slot) && ["ready","stun","taunt","attack"].includes(p.mode)) {
      if (startMove(f,"headbutt",p,m.version)) {
        f.chain++;
        f.strikeKey="P";
      }
      return;
    }
    if(m.version>=31 && input.cpu && !input.guard && !input.run) {
      const budget=10+releaseReserve(m,f,p);
      if(f.stamina<budget) {reserveGrip(f,p,budget);return;}
    }
    if (f.stamina < 10) {
      if(m.version>=31)f.actionRefusal={reason:"stamina",required:10,available:f.stamina};
      return;
    }
    if (
      f.outside === p.outside &&
      range <= 1.4 &&
      !(tableOnFloor(m,f) && cutsTable(m.table,f,p)) &&
      !fixedBetween(m,f,p) &&
      ["ready", "stun", "taunt"].includes(p.mode)
    ) {
      const hold = m.options.mode === "training" ? 240 : entryOnly(m)?108:65;
      f.stamina -= 10;
      const link =
        m.version >= 4 &&
        f.combo?.target === p.slot &&
        f.combo.code.length >= 2 &&
        m.tick <= f.combo.until;
      state(f, "grip", hold, null, p.slot);
      if(m.version>=25 && m.options.mode!=="training")f.claspAt=m.tick;
      if(m.version>=31) {
        releasePiece(m,f);releasePiece(m,p);
        f.claspAt=m.tick;f.gripReadyAt=m.tick+gripTicks(m);
        if(throwEntry)f.commit={...input,act:"throw",requestedAct:"throw"};
      }
      f.gripLink = link ? f.combo.code : null;
      state(p, "held", hold, null, f.slot);
      f.angle = Math.atan2(p.x - f.x, p.z - f.z);
      p.angle = f.angle + Math.PI;
      if(m.version>=26 && liveStruggle(m))p.breakout=resistance(m,p,"grip");
      if(slam) {
        f.claspAt=m.tick;
        f.commit={...input,act:"slam"};
        if(canChooseRelease(m))f.releaseMove={pending:true,start:m.tick};
      }
      if(drag)f.haul={start:m.tick,x:input.x,z:input.z};
      emit(m,"grip",f,p,slam?"Slam · "+moves[input.slamMove??slamCall(m,f,input)].displayName:drag?"Drag · Steer the tie":"Tie-up");
    } else {
      const whiff = startMove(f, "grapple_miss", p);
      // Rules 39: a collar reach that finds a perched climber in range is
      // the perch takedown's first beat, not empty air. The whiff itself
      // is unchanged; the tag only converts its expiry (see tryStrike).
      if (whiff && m.version >= 39 && p.mode === "perched" &&
          f.outside === p.outside && range <= 1.4 &&
          !(tableOnFloor(m, f) && cutsTable(m.table, f, p)))
        f.perchReach = beginPerchReach(f,p);
    }
    return;
  }
  const choiceTarget=m.version>=31?decisionTarget(m,p):p;
  const band=human && input.aimKick && aimedKickBand(m,f,p,input);
  if(band && !heldPiece(m,f.slot)) {
    const aimed=pickAimedKick(m,f,choiceTarget,band);
    if(!aimed?.id){
      f.actionRefusal={reason:"stamina",required:aimed?.required??0,available:f.stamina};
      return;
    }
    if(startMove(f,aimed.id,p,m.version)){
      // The vertical axis selected the target height; it isn't sprint intent.
      commitStep(m,f,choiceTarget,{...input,x:0,z:0},false);
      f.kicks++;
      f.strikeKey="K";
    }
    return;
  }
  if(human && !inStride(f) && !heldPiece(m,f.slot)) {
    const entry=reachIn(m,f,p,input,range);
    if(entry && launchStrike(m,f,p,input,entry))return;
  }
  if (key === "punch") {
    const running=inStride(f);
    let id = style.chain[f.chain % style.chain.length];
    if (running) id = "rebound";
    else if (input.z < -0.5) id = "uppercut";
    else if (input.z > 0.5) id = "head_bop";
    if (m.version >= 2) {
      const prefix=matchPrefix(m,f,p,"P");
      const recipe=comboFinisher(m,f,choiceTarget,input,prefix+"P");
      // An explicit direction still wins. A sprint takes priority over
      // an old combo only on new cards.
      id = (m.version===21 && human && running && !input.guard && m.options.drill!=="runway" ? runningPunch(m,f,choiceTarget) : undefined) ??
        (m.version>=10 ? calledStrike(f,input,m.version) : undefined) ??
        (m.version>=20 && running && !input.guard ? "rebound" : undefined) ??
        (m.version>=21 && human && !matchesButton(recipe,key)?undefined:recipe) ??
        (running ? "rebound" : followUp(prefix,input,m.version) ??
          (m.version>=21 && human?contextualStrike(f,choiceTarget,input):undefined) ?? standingStrike(f.id,input,f.chain));
      if(m.version>=22 && running && id==="rebound" && !input.guard)id=runningPunch(m,f,choiceTarget);
      if(!running) {
        if(m.version>=27)id=assistedStrike(m,f,choiceTarget,input,prefix,id,recipe===id);
        else {
          id=prefix ? linkStrike(m,f,choiceTarget,input,prefix,id) : chooseStrike(m,f,choiceTarget,input,id);
          id=flurry(m,f,choiceTarget,input,prefix,id,recipe===id);
        }
      }else if(m.version>=24 && !input.guard)id=runningPunch(m,f,choiceTarget);
    }
    if (startMove(f, id, p, m.version)) {
      commitStep(m,f,choiceTarget,input,running);
      f.chain++;
      if (m.version>=8 && (id==="rebound" || leapingPunch(id))) f.runTicks = f.rebound = 0;
      f.strikeKey = "P";
    }
  } else if (key === "kick") {
    const prefix=matchPrefix(m,f,p,"K");
    const running=inStride(f);
    const recipe=comboFinisher(m,f,choiceTarget,input,prefix+"K");
    let id =
      m.version >= 2
        ? ((m.version>=10 ? calledStrike(f,input,m.version) : undefined) ??
          (m.version>=21 && human && !matchesButton(recipe,key)?undefined:recipe) ??
          followUp(prefix,input,m.version) ??
          (m.version>=21 && human?contextualStrike(f,choiceTarget,input):undefined) ??
          standingStrike(f.id, input, f.kicks))
        : fighters[f.id].kicks[f.kicks % fighters[f.id].kicks.length];
    if(!running) {
      if(m.version>=27)id=assistedStrike(m,f,choiceTarget,input,prefix,id,recipe===id);
      else {
        id=prefix ? linkStrike(m,f,choiceTarget,input,prefix,id) : chooseStrike(m,f,choiceTarget,input,id);
        id=flurry(m,f,choiceTarget,input,prefix,id,recipe===id);
      }
    }
    if(m.version>=37 && human && !running && m.options.mode!=="training") {
      id=levelKick(m,f,p,input)?.id ?? affordableKick(f,id,input);
      if(!id) {
        f.actionRefusal={reason:"stamina",required:6,available:f.stamina};
        return;
      }
    }
    if (startMove(f, id, p, m.version)) {
      commitStep(m,f,choiceTarget,input,running);
      f.kicks++;
      f.strikeKey = "K";
    }
  }
}
const liveActionAPI={performAction,startActionInstance,amendActionInstance,completeTransition,inputReceipt};
function act(m,f,p,input,human=false){
  return dispatchLiveAction(m,f,p,input,human,liveActionAPI);
}
function advance(m, f, p, input, human=false) {
  if (f.eliminated) return;
  if (m.pin?.path && (m.pin.attacker === f.slot || m.pin.defender === f.slot)) {
    f.age = m.pin.entry + m.pin.age;
    return;
  }
  f.age++;
  let startedRise=false;
  if(f.climb){
    scaleStep(m,f,p,objectAPI,input);
    if(f.climb && input.act)act(m,f,p,input,human);
    return;
  }
  if(m.version>=31 && input.continuation && f.mode==="attack")ready(f);
  if (m.version >= 8) {
    if (f.mode === "down") {
      if(f.crawl?.roll)diveRollStep(m,f);
      else {
        startedRise=m.version>=39 && !f.wake && input.act==="action";
        scramble(f,input);
        if(startedRise && human)inputReceipt(f,m.tick,input,"started","recovery",
          {move:f.wake.x||f.wake.z?"roll-rise":"get-up"});
        if(m.version>=38) crawlStep(m,f,p,input,human);
      }
      if(kinetic(m) && !m.pin && !m.lock && f.stamina<staminaCap(f))
        f.stamina=Math.min(staminaCap(f),f.stamina+DT*recoveryRate(f,input,0,responsive(m),timing(m)));
    }
    if (m.version<24 && longForm(m) && f.mode === "held" && ["punch","kick"].includes(input.act) &&
        counterOpen(f) && f.stamina >= 22 && !f.struggled && f.hp > 45) {
      // A single burst of resistance per bout. Manual counters always remain available.
      f.struggled = true;
      f.stamina -= 14;
      input = {...input, act:"grapple",guard:false,x:0,z:0};
    }
    if (f.mode === "snare" || f.mode === "caught") return;
    if (f.buffer?.link) {
      const next = f.buffer;
      if ((input.guard && !(m.version>=13 && next.guard)) || input.act || m.tick > next.expiry || f.mode !== "attack" ||
          f.action !== next.link) f.buffer = null;
      else {
        const a = moveAt(f.action,m.version);
        const early = f.confirmed && f.combo && comboMayContinue(matchRecipes(m),f.combo.code,next.act==="punch"?"P":next.act==="kick"?"K":undefined) &&
          (next.act !== "grapple" || f.combo.code.length >= 2 || (m.version>=23 && !next.guard && p && dist(f,p)<=1.4)) &&
          f.age / HZ >= linkTime(a,m.version);
        if (early || f.age >= f.duration) {
          f.buffer = null;
          input = next;
        }
      }
    }
  }
  if (crossing(f)) {
    if (crossStep(f)) {
      ready(f);
      emit(m, f.outside ? "exit" : "entry", f, p, f.outside ? "To ringside" : "Back in the ring");
    }
    return;
  }
  if (f.rack?.exit && f.age===19) {
    f.rack=null;
    qualify(m,f,"dismount");
    if(m.phase!=="live")return;
  }
  if (f.mode === "peel" || f.mode === "kickout") {
    if (f.age >= f.duration) ready(f);
    return;
  }
  if(f.mode==="grip" && f.commit && (m.version>=31?
    m.tick>=(f.gripReadyAt??0) && (!f.inside || m.tick>=(f.inside.readyAt??Infinity)) &&
      (!f.rear || !f.turnStart || f.age>=19):m.tick-f.claspAt>=gripTicks(m))) {
    if(!input.act)input=f.commit;
    else if(m.version>=39&&input.pressId!==f.commit.pressId)inputReceipt(f,m.tick,f.commit,"canceled","replaced");
    delete f.commit;
  }
  if(f.mode==="grip" && f.inside)input=finishBeat(m,f,input);
  if(f.mode==="grip" && linkedClinch(m) && f.insideLink?.until<m.tick){
    f.insideLink=null;
    if(f.gripLink==="inside")f.gripLink=null;
  }
  if(f.mode==="grip"&&f.rear&&f.turnStart){
    if(rearTurnActive(f,m.version))turnBehind(f,m.players[f.target]);
    if(f.age===19 && f.turnStart.release){
      if(!input.act)input=f.turnStart.release;
      delete f.turnStart.release;
    }
  }
  if (m.version>=17 && (f.mode==="carrier" || f.mode==="carried")) {
    if(f.mode==="carried" && m.players[f.target]?.mode!=="carrier") ready(f);
    else f.age=0; // Initiated by the earlier seat on this tick.
    return;
  }
  if (m.version >= 4 && carryTick(m, f, input)) return;
  if (apronStep(m, f, input)) return;
  if(m.version>=26)redirectStep(m,f);
  if (m.version >= 2) recoverBalance(f, m.tick, m.version);
  if(f.wire) {
    const reply=springReturn(m,f,p,input,emit,{receipt:inputReceipt,amend:amendActionInstance});
    if(reply) {
      const press=f.wirePress;delete f.wirePress;
      ready(f);
      if(reply==="guard") {
        f.guard=f.stamina>1;
        emit(m,"escape",f,p,"Braced on the ropes");
        if(press)inputReceipt(f,m.tick,press,"started","rope-brace",{move:"guard",actionInstance:f.actionInstance});
      } else {
        const kick=reply==="kick",id=kick?"jetstream_kick":"vault_high_cross";
        const command=press??{...input,act:reply};
        f.activePressId=command.pressId??null;
        if(!launchStrike(m,f,p,command,id)) {
          act(m,f,p,{...command,act:reply,guard:false,run:false},human);
        } else {
          f.returning=true;
          emit(m,"rally",f,p,kick?"Slingshot boot":"Slingshot cross");
          if(press)inputReceipt(f,m.tick,press,"started","rope-return",
            {move:id,actionInstance:f.actionInstance,target:p.slot});
        }
        f.activePressId=null;
      }
      return;
    }
    if(f.wire && (input.guard || ["punch","kick","dodge"].includes(input.act)))
      input={...input,act:null};
  }
  f.rebound = Math.max(0, f.rebound - 1);
  if (f.mode === "ready") {
    if (m.version >= 6) input = reboundInput(f, input);
    const mag = Math.hypot(input.x, input.z),
      length = Math.min(1, mag);
    const tuning=m.options.movementTuning,kineticV2=tuning?.version===2;
    const recovery=kinetic(m);
    // Below the run threshold the stick is steering a walk. Use that
    // same threshold for speed and fatigue, including a held trigger.
    if(input.run && length<=.3 && !input.act && !input.guard && !f.launch && !f.wire && !f.rebound && timing(m))
      input={...input,run:false};
    const traction=kineticV2||recovery?surfaceTraction(venues[m.options.venue],f.outside,tuning?.tractionScale):1;
    const heading=m.version>=6&&input.run&&!input.guard&&!input.act&&length>.3?Math.atan2(input.x,input.z):
      p?Math.atan2(p.x-f.x,p.z-f.z):f.angle;
    // Combat commitment keeps its established facing; free movement pivots
    // within a speed- and traction-dependent angular budget.
    f.angle=kineticV2&&!input.act&&!input.guard&&!f.launch?
      controlledHeading(f.angle,heading,Math.hypot(f.vx,f.vz),traction,DT):heading;
    f.guard = input.guard && canGuard(m,f);
    const stats=f.stats;
    const rate=recovery?recoveryRate(f,input,length,responsive(m),timing(m)):
      f.guard?-balance.block.holdDrainPerSecond:input.run && mag?-3:12;
    f.stamina=clamp(f.stamina+DT*rate,0,staminaCap(f));
    if(f.landingMotion&&m.tick-f.landingMotion.t>=12)delete f.landingMotion;
    f.speed =
      length *
      (input.run ? (f.launch ? 5.65 : tuning?.runSpeed??(m.version>=35 && m.options.mode!=="training"?5.25:4.8)) : tuning?.walkSpeed??(m.version>=35 && m.options.mode!=="training"?3.08:2.8)) *
      (0.78 + stats.speed * 0.003) *
      (f.guard ? 0.4 : 1) * (1-.17*legLoad(f,m.tick)) *
      (m.version >= 4 ? 1 - 0.115 * landingSoreness(f, m.tick) : 1);
    f.runTicks = input.run && length > 0.3 && (m.version<20 ||
      (!input.guard && f.vx*input.x+f.vz*input.z>=-.4)) ? f.runTicks + 1 : 0;
    if (m.version>=20) f.coast=coastTicks(f,input,m.version);
    if (m.version >= 2) {
      const desired = f.speed,
        weight =
          (m.version>=32 ? acceleration(f,input,mag) : mag ? 0.24 : 0.32) *
          (m.version >= 3
            ? clamp(Math.sqrt(100 / fighters[f.id].physics.massKg), 0.77, 1.17)
            : 1);
      if(tuning&&!mag&&!f.guard&&!f.launch){
        f.kineticBrake=beginSkid(f.kineticBrake,f.vx,f.vz,m.tick);
        const braking=brakeVelocity(f.vx,f.vz,tuning.stoppingDistance/traction,DT);
        f.vx=braking.vx;f.vz=braking.vz;
      }else{
        if(tuning)f.kineticBrake=f.guard||f.launch?null:releaseSkid(f.kineticBrake,Math.hypot(f.vx,f.vz),m.tick);
        if(kineticV2&&!f.guard&&!f.launch){
          const next=steerVelocity(f.vx,f.vz,input.x/(mag||1)*desired,input.z/(mag||1)*desired,traction,
            tuning.acceleration,clamp(Math.sqrt(100/fighters[f.id].physics.massKg),.77,1.17),DT);
          f.vx=next.vx;f.vz=next.vz;
        }else{
          const push=recovery?plantWeight(weight,f,input,mag,traction):weight;
          f.vx += ((input.x / (mag || 1)) * desired - f.vx) * push;
          f.vz += ((input.z / (mag || 1)) * desired - f.vz) * push;
        }
      }
      if (Math.abs(f.vx) < 0.012) f.vx = 0;
      if (Math.abs(f.vz) < 0.012) f.vz = 0;
      f.x += f.vx * DT;
      f.z += f.vz * DT;
      f.speed = Math.hypot(f.vx, f.vz);
      f.distance += f.speed * DT;
    } else if (mag) {
      f.x += (input.x / mag) * f.speed * DT;
      f.z += (input.z / mag) * f.speed * DT;
      f.distance += f.speed * DT;
    }
    clearTable(m,f);
    if (!input.act && f.buffer && m.tick <= f.buffer.expiry) input = f.buffer;
    f.buffer = null;
  }
  if (f.mode === "whipped" && f.whip) {
    const w = f.whip,
      travel = Math.min(5.8 * DT, w.remaining);
    f.angle = Math.atan2(w.dx, w.dz);
    f.speed = 5.8;
    f.x += w.dx * travel;
    f.z += w.dz * travel;
    f.distance += travel;
    w.remaining -= travel;
    if (w.remaining < 0.001 && w.over) {
      const venue = venues[m.options.venue],
        owner = f.target;
      const side = venue.x - Math.abs(f.x) < venue.z - Math.abs(f.z);
      const nx = side ? Math.sign(f.x) : 0,
        nz = side ? 0 : Math.sign(f.z);
      f.ropeLine = {
        nx,
        nz,
        x: side ? nx * venue.x : f.x,
        z: side ? f.z : nz * venue.z,
        owner,
      };
      state(f, "over-rope", 27, null, owner);
      emit(m, "over-rope", m.players[owner], f, "Up and over");
      return;
    }
    if (w.remaining < 0.001 && w.corner) {
      const owner = m.players[f.target];
      state(f, "cornered", 138, null, owner.slot);
      f.angle = Math.atan2(-f.x, -f.z);
      emit(m, "buckles", owner, f, "Into the turnbuckles");
      return;
    }
    if (w.remaining < 0.001 && !w.returning) {
      const owner = m.players[f.target],
        dx = owner.x - f.x,
        dz = owner.z - f.z,
        range = Math.hypot(dx, dz) || 1;
      // Record the driven contact before the whip turns for home:
      // the approach is the outbound direction against the rope side
      // the fighter has actually reached.
      const v = venues[m.options.venue],
        sideX = v.x - Math.abs(f.x) <= v.z - Math.abs(f.z),
        approach = approachClass(w.dx, w.dz,
          sideX ? -Math.sign(f.x) : 0, sideX ? 0 : -Math.sign(f.z));
      w.dx = dx / range;
      w.dz = dz / range;
      w.remaining = Math.max(0.3, range - 0.82);
      w.returning = true;
      w.returnTick = m.tick;
      f.rebound = 70;
      stampContact(emit(m, "rope", f, owner, "Off the ropes"),
        { kind: "rebound", surface: "rope", x: f.x, z: f.z, outcome: approach });
      qualify(m, owner, "rope");
    } else if(w.returning && ropeControl(m)) {
      const owner=m.players[f.target],edge=input.act==="punch"||input.act==="kick";
      if(f.returnPress && input.guard && !edge)cancelPresses(f,m.tick,"defense");
      const gap=owner?dist(f,owner):Infinity;
      if(edge){
        const reason=f.returnPress?"already-queued":!returnAvailable(f,owner)?"target-changed":
          gap>returnWindow?"range":f.stamina<moves.rebound.staminaCost?"stamina":null;
        if(reason)inputReceipt(f,m.tick,input,"rejected",reason);
        else {
          f.returnPress={...input,deadline:m.tick+whipBufferTicks};
          if(gap>returnStart)inputReceipt(f,m.tick,input,"queued","return");
        }
        input={...input,act:null};
      }
      const press=f.returnPress;
      if(press){
        if(!returnAvailable(f,owner)||m.tick>press.deadline||f.stamina<moves.rebound.staminaCost){
          cancelPresses(f,m.tick,!returnAvailable(f,owner)?"target-changed":
            m.tick>press.deadline?"out-of-range":"stamina");
        }else if(gap<=returnStart){
          delete f.returnPress;
          ready(f);
          f.activePressId=press.pressId??null;
          if(startMove(f,"rebound",owner,m.version)){
            f.strikeKey="P";
            inputReceipt(f,m.tick,press,"started","rope-return",{move:"rebound",target:owner.slot,actionInstance:f.actionInstance});
            emit(m,"rally",f,owner,"Return clothesline").move="rebound";
          }else inputReceipt(f,m.tick,press,"rejected",f.actionRefusal?.reason??"unavailable");
          f.activePressId=null;
          return;
        }
      }
      if(w.remaining<.001){
        if(f.returnPress)cancelPresses(f,m.tick,"out-of-range");
        state(f,"stun",10);
        return;
      }
    } else if (
      w.returning &&
      (input.act === "punch" || input.act === "kick") &&
      p &&
      dist(f, p) < 2.15
    ) {
      ready(f);
      if (startMove(f, "rebound", p, m.version)) f.strikeKey = "P";
      emit(m, "rally", f, p, "Return strike");
      return;
    } else if (w.remaining < 0.001) {
      state(f, "stun", 10);
      return;
    }
  }
  if(f.mode==="down" && f.downStrikeFall && f.age===strikeFallContactAge) {
    const plan=f.downStrikeFall, source=m.players[plan.source]??f;
    const force=clamp(f.reaction?.impulse??.67,.4,1.17);
    const x=f.x+.83*Math.sin(plan.axis),z=f.z+.83*Math.cos(plan.axis);
    // Presentation cue only: do not double-charge a strike as prop damage.
    const legacy=!plan.surface, canvas=legacy || plan.surface==="canvas";
    const e=emit(m,"fall-land",source,f,canvas?"Mat landing":"Floor landing");
    Object.assign(e,{x,z,...(canvas?{deck:[x,z,force*.72]}:{}),
      impulse:force,fallDirection:plan.direction});
    if(!legacy)e.surface=plan.surface;
    stampSurfaceImpact(m,e,f,"fall");
  }
  if (f.mode==="down" && !f.downStrikeFall && !f.landed && f.age===13 && bodyOnTable(m,f)) {
    const last=m.events.findLast(e=>e.target===f.slot && e.outcome==="hit");
    const source=m.players[last?.slot] ?? p;
    if (source) {
      recordLanding(m,source,f,1,emit);
      terminal(m,source,f);
    }
  }
  if (f.mode === "down" && f.cornerLanding) {
    const landing = f.cornerLanding,
      u = clamp(f.age / (landing.clearBy??(m.version>=9?28:21)), 0, 1),
      ease = u * u * (3 - 2 * u);
    f.x = landing.x + landing.dx * ease;
    f.z = landing.z + landing.dz * ease;
    f.angle = landing.angle + landing.turn * ease;
    if (u === 1) f.cornerLanding = null;
  }
  if(f.mode==="unseat")pullStep(m,f,objectAPI);
  if(f.mode==="chair-turn"){
    const attacker=m.players[f.target],u=Math.min(1,f.age/f.duration);
    f.angle=Math.atan2(attacker.x-f.x,attacker.z-f.z)+Math.PI*(1-u*u*(3-2*u));
  }
  if(f.mode==="stun" && f.reaction?.support)recoilStep(m,f,emit);
  if(f.mode==="stun" && f.padRecoil){
    const p=f.padRecoil,u=Math.min(1,f.age/18),ease=u*u*(3-2*u);
    f.x=p.x+p.dx*ease;
    f.z=p.z+p.dz*ease;
  }
  if(f.mode==="sidestep" && f.cornerSlip){
    const p=f.cornerSlip,u=Math.min(1,f.age/19);
    // Push off immediately, clear the post first and settle parallel to the rope.
    const escape=1.42*u*(1.52-.52*u),lean=.10*Math.sin(Math.PI*Math.min(1,f.age/10));
    f.x=p.x+p.dx*escape-p.backX*lean;
    f.z=p.z+p.dz*escape-p.backZ*lean;
  }else if (f.mode === "sidestep") {
    f.x += f.slideX;
    f.z += f.slideZ;
  }
  if (f.mode === "rush" && f.rush && m.version>=39 && f.rush.check) {
    // Rules 39 checked rush (miss-both): ease to a stop short of the pads
    // over 12 ticks. No pad contact, no crash cost, no damage — the record
    // is the only trace, and presentation keys the silent pad off it.
    const r = f.rush,
      prevX = f.x,
      prevZ = f.z,
      s = Math.min(1, (f.age - r.check.age) / 12),
      ease = 1 - (1 - s) * (1 - s),
      dirX = r.toX - r.x,
      dirZ = r.toZ - r.z,
      len = Math.hypot(dirX, dirZ) || 1;
    f.x = r.check.x + dirX / len * r.check.slide * ease;
    f.z = r.check.z + dirZ / len * r.check.slide * ease;
    f.speed = Math.hypot(f.x - prevX, f.z - prevZ) * HZ;
    f.distance += f.speed * DT;
    if (s >= 1) {
      const victim = m.players[f.target];
      state(f, "stun", 18);
      const resolution = stampContact(emit(m, "rush-check", f, victim, "Checked the rush"),
        {kind: "splash", surface: "mat", x: f.x, z: f.z, outcome: "miss"});
      if(victim && m.options.directRoutes==="ring-v2"){
        resolveStrike(resolution,f,victim,"miss",victim.hp);
        resolution.move="corner_smash";
      }
    }
  } else if (f.mode === "rush" && f.rush) {
    const r = f.rush,
      prevX = f.x,
      prevZ = f.z,
      u = clamp((f.age - 6) / (f.duration - 9), 0, 1);
    const t = u * u * (3 - 2 * u);
    f.x = r.x + (r.toX - r.x) * t;
    f.z = r.z + (r.toZ - r.z) * t;
    f.speed = Math.hypot(f.x - prevX, f.z - prevZ) * HZ;
    f.distance += f.speed * DT;
    if (f.age >= f.duration) {
      const victim = m.players[f.target];
      const lane=ropeControl(m)&&victim?cornerLanes({x:r.toX,z:r.toZ},f.angle):null;
      const recoil=crash=>{
        if(!lane)return;
        const travel=crash ? .57 : 1.02;
        f.padRecoil={x:f.x,z:f.z,dx:lane.backX*travel,dz:lane.backZ*travel,crash};
      };
      if (victim?.mode === "cornered" && dist(f, victim) < 1) {
        observeHit(m, f, victim, moves.corner_smash, "corner-hit");
        knockdown(m, victim, 3.05, m.version<9);
        const outward = Math.atan2(victim.x, victim.z),
          turn = outward - victim.angle;
        victim.cornerLanding = {
          x: victim.x,
          z: victim.z,
          dx: lane?lane.dx*1.39+lane.backX*.26:-Math.sign(victim.x)*1.12,
          dz: lane?lane.dz*1.39+lane.backZ*.26:-Math.sign(victim.z)*.94,
          angle: victim.angle,
          turn: Math.atan2(Math.sin(turn), Math.cos(turn)),
        };
        stampContact(emit(m, "splash", f, victim, "Corner splash · cover available"),
          { kind: "splash", surface: "pad", x: victim.x, z: victim.z, outcome: "hit" });
        state(f, "stun", m.version>=9 ? 28 : 24);
        recoil(false);
        terminal(m, f, victim);
        if (m.options.mode === "training" && m.options.drill === "slip")
          end(m, f, "Caught in the corner");
      } else {
        f.hp = Math.max(1, f.hp - 4);
        f.poise = Math.max(5, f.poise - 22);
        state(f, "stun", 48);
        recoil(true);
        const resolution = stampContact(emit(m, "pad-crash", f, victim, "Missed into the pads"),
          { kind: "splash", surface: "pad", x: f.x, z: f.z, outcome: "slip" });
        if(victim && m.options.directRoutes==="ring-v2"){
          resolveStrike(resolution,f,victim,"evade",victim.hp);
          resolution.move="corner_smash";
        }
        if (victim) qualify(m, victim, "slipped");
      }
      return;
    }
  }
  if (
    f.mode === "attack" &&
    (f.action === "aerial_kick" ||
      (m.version >= 4 && moves[f.action]?.category === "aerial")) &&
    f.airFrom
  ) {
    const a = f.airFrom,
      u = clamp(f.age / (moves[f.action].anticipationDuration * HZ), 0, 1);
    const dx = a.toX - a.x,
      dz = a.toZ - a.z,
      range = Math.hypot(dx, dz);
    const travel = clamp(
      range - (m.version>=8 && matDive(f.action) ? .43 :
        m.version >= 4 && a.toOutside ? 0.12 : 0.66),
      0,
      m.version >= 4 ? 7 : 5.8,
    );
    if (m.version >= 4 && a.toOutside && range < 7.5 && u > 0.88)
      f.outside = true;
    f.x = a.x + (dx / (range || 1)) * travel * u;
    f.z = a.z + (dz / (range || 1)) * travel * u;
    if(a.bank){
      const curve=a.bank*Math.sin(Math.PI*u);
      f.x+=curve*Math.cos(f.angle);
      f.z-=curve*Math.sin(f.angle);
    }
    if (a.connected) {
      const fall = easeInOut((f.age-Math.ceil(moves[f.action].anticipationDuration*HZ))/24);
      f.x += (a.dx-.22*Math.sin(f.angle))*fall;
      f.z += (a.dz-.22*Math.cos(f.angle))*fall;
    }
  }
  if(f.mode==="jump"&&f.jumpMotion?.kineticVersion===2){
    const move=airStep(f,p,DT),v=venues[m.options.venue],beforeX=f.x,beforeZ=f.z;
    f.x+=move.x;f.z+=move.z;
    if(!f.outside){f.x=clamp(f.x,-v.x+.22,v.x-.22);f.z=clamp(f.z,-v.z+.22,v.z-.22);}
    else{f.x=clamp(f.x,-v.x-2.6,v.x+2.6);f.z=clamp(f.z,-v.z-2.6,v.z+2.6);}
    const desiredX=f.x,desiredZ=f.z;
    clearTable(m,f);
    f.vx=Math.abs(f.x-beforeX-move.x)>.001||f.x!==desiredX?0:move.vx;
    f.vz=Math.abs(f.z-beforeZ-move.z)>.001||f.z!==desiredZ?0:move.vz;
    f.speed=Math.hypot(f.vx,f.vz);f.distance+=Math.hypot(f.x-beforeX,f.z-beforeZ);
  }
  if(f.mode==="jump" && f.jumpRun && p) {
    const gap=dist(f,p);
    if(f.jumpMotion?.kineticVersion!==2 && gap>1 && f.outside===p.outside) {
      const delta=Math.min(.066,gap-1);
      f.x+=Math.sin(f.angle)*delta;f.z+=Math.cos(f.angle)*delta;
      f.distance+=delta;
      clearTable(m,f);
    }
    // A short run-up leaves a real decision window for Jump then Punch/Kick.
    if(f.age===16 && !input.act && gap<2.44 && p.outside===f.outside &&
       (f.jumpMotion?.kineticVersion!==2||f.vx*(p.x-f.x)+f.vz*(p.z-f.z)>0) &&
       ["ready","attack","stun","taunt"].includes(p.mode) && launchStrike(m,f,p,input,"canyon_press")) {
      f.recentStrikes=[...(f.recentStrikes??[]).slice(-3),f.action];
      return;
    }
  }
  if(f.flight)fly(f,()=>clearTable(m,f));
  if (f.mode === "attack") {
    const opponent = m.players[f.target],
      move = moveAt(f.action,m.version);
    if (
      m.version >= 3 &&
      opponent &&
      move &&
      (["quick", "heavy"].includes(move.category) || (m.version>=9 && move.category==="finisher"))
    ) {
      const wind = ticks(move.anticipationDuration);
      if(f.age===1 && !f.stepIn && m.version>=29 && move.category==="finisher")
        f.stepIn=initialApproach(f,opponent,move);
      if (f.age === 1 && !f.stepIn) {
        const range = dist(f, opponent),
          kicking = move.animationKey === "kick" && (m.version < 8 || f.action !== "rebound");
        const line = m.version >= 8 && f.action === "rebound";
        const charge = m.version>=8 && (["spear","jumping_knee"].includes(f.action) || m.version>=21 && leapingPunch(f.action));
        const close = m.version>=22 && f.action==="diving_forearm" ? .90 : charge ? .84 : m.version>=9 && /knee|wizard/.test(f.action) ? .69 :
          m.version>=9 && kicking && reachLimit(move)<1 ? .81 :
          m.version>=9 && /headbutt|uppercut|head_bop/.test(f.action) ? .73 :
          m.version>=9 && ["jab","rail_cross","high_punch"].includes(f.action) ? 1.05 :
          m.version>=9 && kicking ? .99 : kicking ? (m.version>=8 && f.action==="high_kick" ? .82 : 1.07) : line ? .87 : .86;
        const stride = m.version>=22 && f.action==="diving_forearm" ? 1.42 : m.version>=22 && f.action==="running_uppercut" ? .96 :
          move.category==="finisher" ? 1.18 : charge ? .89 : line ? .53 :
          m.version>=9 ? (kicking?.55:.38) : kicking ? .2 : .33;
        const travel =
          range <= move.maximumRange && f.outside === opponent.outside
            ? clamp(range - close, 0, stride)
            : 0;
        f.stepIn = { travel:kinetic(m)?plantedTravel(f,travel):travel, angle:f.angle };
      }
      if (f.stepIn?.travel && f.age <= wind) {
        const ease = (n) => n * n * (3 - 2 * n);
        const delta =
          f.stepIn.travel * (ease(f.age / wind) - ease((f.age - 1) / wind));
        f.x += delta * Math.sin(f.stepIn.angle);
        f.z += delta * Math.cos(f.stepIn.angle);
      }
      if(f.stepIn?.drive)advanceChase(m,f,opponent);
    }
    if (m.version >= 4 && move?.category === "aerial" && f.airFrom) {
      const landing = Math.ceil(move.anticipationDuration * HZ);
      if (f.age === landing) {
        const hits = f.hits;
        contact(m, f, opponent);
        if (!f.hit && hits === f.hits) {
          // Capture the landing point before the stun transition: state()
          // consumes a called shot's airFrom, and the miss record below
          // still has to name where the dive came down.
          const missX = m.version >= 39 ? f.x : f.airFrom.toX;
          const missZ = m.version >= 39 ? f.z : f.airFrom.toZ;
          recordLanding(m, f, f, 0.85, emit);
          f.hp = Math.max(1, f.hp);
          if (m.version>=8 && matDive(f.action))
            f.airFrom = {...f.airFrom,miss:true};
          else state(f,"stun",f.spring?43:32);
          const miss = stampContact(emit(m, "dive-miss", f, opponent, "Missed the landing"),
            { kind: "aerial", surface: f.outside ? "floor" : "mat",
              x: missX, z: missZ, outcome: "evaded" });
          if (m.version>=9 && opponent) {
            resolveStrike(miss,f,opponent,"miss",opponent.hp);
            miss.label = move.displayName;
          }
          // Some miss transitions clear the action before resolveStrike.
          if(m.version>=39)miss.move=move.id;
        }
      }
    } else if (m.version < 4 || f.action !== "prop_throw")
      tryStrike(m, f, opponent);
  }
  if (m.phase !== "live") return;
  if (f.mode === "assist") {
    const victim = m.players[f.target],
      carrier = m.players[(f.slot + 2) % 4];
    if (carrier.mode !== "throw" || victim.mode !== "thrown") {
      ready(f);
      return;
    }
    const angle = carrier.angle + Math.PI * 0.55;
    const sideX = carrier.x + Math.sin(angle) * 0.66,
      sideZ = carrier.z + Math.cos(angle) * 0.66;
    f.x += (sideX - f.x) * 0.2;
    f.z += (sideZ - f.z) * 0.2;
    f.angle = Math.atan2(victim.x - f.x, victim.z - f.z);
  }
  if (f.mode === "throw") {
    const victim = m.players[f.target];
    if (victim?.mode === "thrown") {
      const u = clamp(f.age / f.duration, 0, 1),
        curve = u * u * (3 - 2 * u),
        family = throwFamily(f.action);
      const low = m.version >= 7 && lowThrow(f.action);
      const shape=castShape(f.action);
      const branch=landingArc(f,u);
      const turn = shape ? shape.turn*easeInOut((u-.13)/.79)+(branch?.turn??0) : low
        ? f.dragSide * (f.action === "arm_drag" ? 1.12 : .23) * easeInOut((u-.16)/.73)
        : family === "arch"
          ? Math.PI * curve
          : family === "turn"
            ? 1.72 * curve
            : 0;
      const reach = shape ? .54+(shape.reach-.54)*easeInOut((u-.38)/.62)+(branch?.reach??0) : low ? .76 - .36 * easeInOut((u-.23)/.66) :
        family === "drop" ? 0.65 + 0.3 * curve : 0.54 + 0.82 * curve;
      if (m.version >= 6 && !victim.takeoff)
        victim.takeoff = { x: victim.x, z: victim.z, angle: victim.angle };
      const plan=f.rearLanding;
      if(plan && !f.outside){
        const pivot=easeInOut((u-.04)/.73);
        f.angle=plan.angle+plan.turn*pivot;
        f.x=plan.x+plan.dx*pivot;
        f.z=plan.z+plan.dz*pivot;
      }
      victim.x = f.x + Math.sin(f.angle + turn) * reach;
      victim.z = f.z + Math.cos(f.angle + turn) * reach;
      victim.angle=f.angle+turn+Math.PI*(f.rear?curve:1);
      if(f.rack) {
        const path=landingPath(f,curve);
        victim.x=path.x;
        victim.z=path.z;
        victim.angle=path.angle;
      }
      if(f.rear&&f.action==="german_suplex"){
        const t=clamp((u-.18)/.78,0,1),shift=.52-1.88*t*t*(3-2*t);
        victim.x=f.x+Math.sin(f.angle)*shift;
        victim.z=f.z+Math.cos(f.angle)*shift;
        victim.angle=f.angle;
      }
      if(plan && f.outside){
        const settle=easeInOut((u-.33)/.63);
        victim.x+=plan.dx*settle;
        victim.z+=plan.dz*settle;
      }
      if (victim.takeoff && u < 0.27) {
        const start = victim.takeoff, gather = easeInOut(u / 0.27);
        victim.x = start.x + (victim.x - start.x) * gather;
        victim.z = start.z + (victim.z - start.z) * gather;
        const yaw = victim.angle - start.angle;
        victim.angle = start.angle + Math.atan2(Math.sin(yaw), Math.cos(yaw)) * gather;
      }
      if (victim.spillLanding) {
        victim.x += (victim.spillLanding.x - victim.x) * curve;
        victim.z += (victim.spillLanding.z - victim.z) * curve;
        if (u > 0.68) victim.outside = true;
      }
      if(kinetic(m) && f.outside===victim.outside && (f.outside || responsive(m)) && !victim.spillLanding &&
         !f.rear && !low && !f.rack && !f.releaseMove?.escape)
        clearFloorDescent(victim,venues[m.options.venue],u);
      // Sample the same release curve as the receiver's rig. The top gives
      // way before the floor impact, including on faster shoulder releases.
      if (!f.releaseMove?.escape && m.version>=12 && !m.table.broken && f.age<f.duration &&
          (low ? u>=.63 : throwStage(f)>=(family==="drop"?.77:family==="turn"?.805:.84)) &&
          bodyOnTable(m,victim))
        breakOnDescent(m,f,victim,emit);
      if (f.age >= f.duration) {
        const r=f.releaseMove;
        if(r?.escape) {
          // The feet got underneath the fall. Neither a knockdown nor a
          // landing event can be awarded for this missed release.
          const side=r.side,linked=f.gripRelease;
          state(f,"stun",30);
          state(victim,"stun",10);
          f.missedLift=side;
          f.combo=f.buffer=victim.combo=victim.buffer=null;
          f.reaction=victim.reaction=null;
          if(!linked)f.stamina=Math.max(0,f.stamina-6);
          victim.hype=Math.min(100,victim.hype+11);
          victim.angle=Math.atan2(f.x-victim.x,f.z-victim.z);
          emit(m,"reversal",victim,f,"Breakfall · Counter now").breakfall=true;
          return;
        }
        const base=moves[f.action]??moves.slam;
        const move=r?.lane?{...base,damage:base.damage+(r.lane==="drive"?6:4)}:base;
        const assist = m.options.mode === "tag" && m.players[(f.slot + 2) % 4];
        const tandem =
          assist?.mode === "assist" && assist.target === victim.slot;
        if (tandem) {
          victim.hp = Math.max(0, victim.hp - 7);
          assist.hype = Math.min(100, assist.hype + 12);
          assist.hits++;
        }
        const landed=observeHit(
          m,
          f,
          victim,
          move,
          f.action.startsWith("signature_") ? "signature" : "throw",
        );
        if(r?.lane) {
          landed.branch=r.lane;
          landed.side=r.side;
          landed.landingAxis=f.angle+turn;
          landed.label+=(r.lane==="drive"?" · Drive":" · Sling");
          landed.impulse=r.lane==="drive"?1.54:1.35;
          if(landed.deck)landed.deck[2]=landed.impulse;
          // The lane override replaces the impulse, so the recorded
          // landing force follows it (same mass scaling as observeHit).
          if(landed.landingForce!=null)landed.landingForce=clamp(
            landed.impulse*Math.sqrt(105/fighters[victim.id].physics.massKg),.15,1.7);
          f.hype=Math.min(100,f.hype+(r.lane==="drive"?4:9));
        }
        if(f.pursued) {
          const finish=m.events.at(-1);
          finish.pursued=true;
          finish.label+=" · Pursuit";
        }
        if(f.insideFinish) {
          const finish=rearControl(m)?landed:m.events.at(-1);
          finish.label="Inside three · "+finish.label;
          finish.inside=4;
        }
        if (tandem) emit(m, "team-finish", f, victim, "Tandem powerbomb lands");
        if(f.rear&&f.action==="german_suplex")qualify(m,f,"rear-throw");
        knockdown(m, victim, 2.8, true);
        if(f.insideFinish)qualify(m,f,"inside-finish");
        if(f.pursued)qualify(m,f,"pursuit");
        if(f.aerialCatch)qualify(m,f,"caught-throw");
        if (
          m.version < 4 &&
          !m.table.broken &&
          Math.hypot(victim.x - m.table.x, victim.z - m.table.z) < 1.18
        ) {
          m.table.broken = true;
          m.table.brokeAt = m.tick;
          victim.hp = Math.max(0, victim.hp - 10);
          emit(m, "break", f, victim, "Through the table");
        }
        const prop=m.version>=4 ? recordLanding(m,f,victim,1+move.damage*.018,emit) : null;
        if(prop && m.options.mode==="training")qualify(m,f,"wreckage");
        if(prop==="table")settleSecondSurface(m,f,victim,landed,prop);
        stampSurfaceImpact(m,landed,victim,"throw",prop);
        if(landed.branch && victim.sell?.t===m.tick)
          Object.assign(victim.sell,{branch:landed.branch,side:landed.side,impulse:landed.impulse});
        if (m.phase === "live") terminal(m, f, victim);
      }
    }
  }
  if (f.mode==="dodge" && f.guardContact?.weave) {
    const c=f.guardContact, elapsed=m.tick-c.impact;
    const shift=c.duck?0:slipTravel*c.side*(easeInOut(elapsed/9)-easeInOut((elapsed-1)/9));
    f.x+=Math.cos(c.angle)*shift;
    f.z-=Math.sin(c.angle)*shift;
    if(p)f.angle=Math.atan2(p.x-f.x,p.z-f.z);
    if(m.version>=39){
      reserveWeaveReply(f,input,m.tick,inputReceipt);
      if(f.age>=f.duration)releaseWeaveReply(m,f,p,c,{ready,returnOpen,answerParry,inputReceipt,completeTransition});
    }else{
      if(elapsed>0 && ["punch","kick","grapple"].includes(input.act))f.weaveReply=input;
      if(f.age>=f.duration) {
        const reply=f.weaveReply;
        ready(f);
        if(c.evaded) {
          f.guardContact=c;
          if(reply && returnOpen(m,f,p))answerParry(m,f,p,reply);
        }
      }
    }
    return;
  }
  if (f.mode === "dodge") {
    f.x -= Math.sin(f.angle) * DT * 2.4;
    f.z -= Math.cos(f.angle) * DT * 2.4;
  }
  if(m.version>=25 && m.version<31 && m.options.mode!=="training" && human && !input.act && f.pendingPresses?.length && f.mode==="attack") {
    const move=moveAt(f.action,m.version);
    const beat=takeBeat(m,f,p,move,linkTime(move,m.version));
    if(beat) {
      ready(f);
      input=beat;
    }
  }
  // An edge captured on the last visible grip frame belongs to that grip.
  if(engaged(m,f) && f.age===f.duration && input.act){
    act(m,f,m.players[f.target],input,human);
    if(f.mode!=="grip" || f.age<f.duration)return;
    input={...input,act:null};
  }
  if (f.mode === "grip" && f.age >= f.duration) {
    const partner = m.players[f.target];
    if (partner?.mode === "held") ready(partner);
  }
  if (f.mode === "taunt" && f.age >= f.duration)
    f.hype = Math.min(100, f.hype + 16);
  if (
    f.duration &&
    f.age >= f.duration &&
    !["covered", "cover", "held", "thrown", "assist"].includes(f.mode)
  ) {
    const rising = f.mode === "down";
    let landing=null;
    if(f.mode==="jump" && (kinetic(m) || f.jumpMotion?.kineticVersion===2)){
      const grip=surfaceTraction(venues[m.options.venue],f.outside,m.options.movementTuning?.tractionScale);
      landing=kinetic(m)?touchdown(f.jumpMotion,m.tick,grip,f.vx,f.vz,fighters[f.id].physics.massKg)
        :landingRecord(f.jumpMotion,m.tick,grip,f.vx,f.vz);
    }
    ready(f);
    if(landing){
      const retain=kinetic(m)?landingRetention(landing,timing(m)?input:null):.55;
      f.landingMotion=landing;
      f.vx=landing.vx*retain;f.vz=landing.vz*retain;f.speed=Math.hypot(f.vx,f.vz);
    }
    if (m.version >= 8 && rising) {
      f.guard = input.guard && canGuard(m,f);
      if (input.act === "action") return;
    }
  }
  // Scramble has already consumed this Action. Sending it a second time
  // produces a false "busy" refusal while the wrestler is getting up.
  if (m.phase === "live" && !startedRise) act(m, f, p, input,human);
}
function secureCover(m, f, p) {
  emit(m, "cover", f, p, "Cover");
  if (
    m.options.drill === "corner" &&
    m.events.some(
      (e) =>
        e.type === "corner-hit" &&
        e.slot === f.slot &&
        e.target === p.slot &&
        m.tick - e.t <= 200 + (m.pin?.entry ?? 0),
    )
  )
    qualify(m, f, "corner-cover");
  if(m.version>=26 && liveStruggle(m))p.breakout=resistance(m,p,"pin");
  qualify(m, f, "cover");
}

function releasePress(a, d, side) {
  state(a, "peel", 32, null, d.slot);
  state(d, "kickout", 28, null, a.slot);
  a.pressSide = d.pressSide = side;
}

function handlePin(m, inputs) {
  if (!m.pin) return;
  const pin = m.pin,
    a = m.players[pin.attacker],
    d = m.players[pin.defender];
  if (pin.path && pin.entry < pin.path.duration) {
    const secured = enterPress(pin, a, d);
    a.age = d.age = pin.entry;
    if (secured) secureCover(m, a, d);
    return;
  }
  pin.age++;
  const mash=liveStruggle(m);
  const free=mash && struggle(m,d,"pin",inputs[d.slot],canKickOut(pin,m.version,pin.age));
  if(mash) {
    if(d.breakout.bonus===m.tick)pin.lastBeat=Math.floor(pin.age/60);
    pin.kicks=d.breakout.points;
    inputs[d.slot].act=null;
  }
  if (
    !mash && inputs[d.slot]?.act === "action" &&
    canKickOut(pin,m.version,pin.age)
  ) {
    pin.kicks++;
    if (m.version >= 3) pin.lastBeat = Math.floor(pin.age / 60);
  }
  const kicked = mash?free:pin.kicks >= kicksRequired(d);
  // The opening reserve is the existing anti-rush rule. Past the first
  // 30 seconds even a healthy human must earn the escape.
  const saved = !kicked && pin.age >= 134 && (mash?reserveTicks(m)>0:hasReserve(m,d));
  if (kicked || saved) {
    if (saved) {
      d.stamina = Math.max(0,d.stamina-12);
      d.poise = Math.max(0,d.poise-9);
      a.hype = Math.min(100,a.hype+6);
    }
    if(mash) {
      d.breakout=null;
      d.stamina=Math.max(0,d.stamina-5);
    }
    if(m.version>=26) {
      a.scout.escaped=Math.min(1,(a.scout.escaped??0)*.58+.55);
      a.scout.failedAt=m.tick;
    }
    if (pin.path) releasePress(a, d, pin.path.side);
    else {
      ready(d);
      state(a, "stun", 18);
    }
    m.pin = null;
    if (m.version >= 3 && pin.age >= 120) {
      d.hype = Math.min(100, d.hype + 9);
      emit(m, "near-fall", d, a, saved ? "Reserve · Shoulder up at two!" : "Shoulder up at two!");
    } else emit(m, "escape", d, a, "Kick-out");
    if(mash)qualify(m,d,"kick-out");
    return;
  }
  if (pin.age % 60 === 0) emit(m, "count", a, d, String(pin.age / 60));
  if (pin.age >= 180) {
    if (m.options.mode === "royale") {
      d.hp = 0;
      ready(a);
      m.pin = null;
      terminal(m, a, d);
    } else if(m.options.mode==="training" && m.options.drill==="breakout") {
      // Retry the count on the same shoulders. Moving the receiver back
      // to the boots would reset the camera and cost another long approach.
      pin.age=pin.kicks=0;pin.lastBeat=-1;d.breakout=null;
      emit(m,"press",a,d,"Try again · Tap fast");
    } else awardFall(m, a, "Pinfall");
  }
}
function contain(m) {
  const v = venues[m.options.venue];
  const pairs=clearancePairs(m), paired=new Set(pairs.flat());
  for (const f of m.players) {
    if (
      paired.has(f) ||
      f.eliminated ||
      crossing(f) ||
      (f.mode==="grounded" && f.action==="pull_out") ||
      onRopes(f) ||
      f.spillLanding ||
      (m.version >= 4 &&
        f.airFrom &&
        f.mode === "attack" &&
        moves[f.action]?.category === "aerial" &&
        (m.version<9 || f.airFrom.toOutside || f.airFrom.fromOutside))
    )
      continue;
    clearTable(m,f);
    if (f.outside) {
      f.x = clamp(f.x, -v.x - 2.6, v.x + 2.6);
      f.z = clamp(f.z, -v.z - 2.6, v.z + 2.6);
      if (Math.abs(f.x) < v.x + 0.25 && Math.abs(f.z) < v.z + 0.25) {
        if (v.x - Math.abs(f.x) < v.z - Math.abs(f.z))
          f.x = (Math.sign(f.x) || 1) * (v.x + 0.25);
        else f.z = (Math.sign(f.z) || 1) * (v.z + 0.25);
      }
      continue;
    }
    const x = clamp(f.x, -v.x + 0.22, v.x - 0.22),
      z = clamp(f.z, -v.z + 0.22, v.z - 0.22);
    if (v.ring && (x !== f.x || z !== f.z)) {
      if (m.version >= 6 && f.mode === "ready" && f.runTicks >= 5 && !f.guard && !f.launch &&
          springOff(f,x,z)) stampContact(emit(m, "rope", f, null, "Off the ropes"),
          { kind: "rebound", surface: "rope", x, z,
            outcome: approachClass(f.vx, f.vz,
              x !== f.x ? -Math.sign(f.x) : 0, z !== f.z ? -Math.sign(f.z) : 0) });
      else if (m.version < 6 && f.runTicks > 14) f.rebound = 70;
    }
    if (m.version >= 2 && f.mode === "ready" && (f.x !== x || f.z !== z)) {
      const dx = x - f.x + f.vx * DT,
        dz = z - f.z + f.vz * DT;
      f.distance += Math.hypot(dx, dz) - f.speed * DT;
      // A clamp is a constraint, not momentum. Do not launch a wrestler
      // back across the ring after standing up beyond a rope.
      f.vx = m.version>=9 && f.x!==x ? 0 : dx / DT;
      f.vz = m.version>=9 && f.z!==z ? 0 : dz / DT;
      f.speed = Math.hypot(f.vx, f.vz);
    }
    f.x = x;
    f.z = z;
  }
  clearBodies(m,pairs);
  if(traversal(m))for(const f of m.players)clearSupports(m,f);
}
function separate(m) {
  for (let i = 0; i < m.players.length; i++)
    for (let j = i + 1; j < m.players.length; j++) {
      const a = m.players[i],
        b = m.players[j];
      if (
        a.eliminated ||
        b.eliminated ||
        (m.version >= 6 && a.outside !== b.outside) ||
        !["ready", "attack", "stun", "taunt"].includes(a.mode) ||
        !["ready", "attack", "stun", "taunt"].includes(b.mode)
      )
        continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        r = Math.hypot(dx, dz);
      // Ease bent knees apart in neutral without widening committed strikes.
      const neutral=(m.options.spacing==="footwork-v1" || m.options.spacing==="footwork-v2" || m.options.spacing==="footwork-v3") && a.mode==="ready" && b.mode==="ready" &&
        !a.runTicks && !b.runTicks && !a.launch && !b.launch;
      const carrying=equipped(m) && a.mode==="ready" && b.mode==="ready" &&
        (heldPiece(m,a.slot) || heldPiece(m,b.slot));
      const clearance=carrying?1.08:neutral ? .92 : .74;
      if (r >= clearance) continue;
      const gap = Math.max((.74-r)*.5,Math.min(carrying?.025:.012,(clearance-r)*.5)),
        ux = r ? dx / r : 1,
        uz = r ? dz / r : 0;
      a.x -= ux * gap;
      b.x += ux * gap;
      a.z -= uz * gap;
      b.z += uz * gap;
    }
}
// Avoid replaying a successful string just because the last press still
// scores well. Only change a free neutral CPU call, never a human input,
// a protected response, a booked combo or a committed approach.
function releaseReserve(m,f,p) {
  if(entryOnly(m))return 0;
  return moves[gripThrow(m,f,p,{act:f.hype>=75?"action":"throw",cpu:true})].staminaCost;
}
function reserveGrip(f,p,budget) {
  f.reserveGoal=budget+3;
  f.reserveTarget=p.slot;
}
function resumeGrip(m,f) {
  if(!f.reserveGoal || f.mode!=="ready")return;
  const p=m.players[f.reserveTarget]??nearest(m,f);
  if(!p || p.eliminated || p.outside!==f.outside || heldPiece(m,f.slot) ||
     !["ready","stun","taunt","attack"].includes(p.mode)) {
    delete f.reserveGoal;delete f.reserveTarget;return;
  }
  const d=dist(f,p)||1,dx=(p.x-f.x)/d,dz=(p.z-f.z)/d;
  // A full meter changes the available release, not the effort already
  // reserved for it. Finish that recovery before buying another attack.
  if(f.stamina<f.reserveGoal)return {x:-dx*.48,z:-dz*.48};
  // The reserve belongs to one acquisition. Rejoin its range and attempt
  // it before ordinary offense can spend the recovered effort elsewhere.
  const detour=skirtTable(m,f,p);
  if(detour)return detour;
  if(p.mode==="attack")return {guard:true};
  if(d>1.34)return {x:dx*.66,z:dz*.66};
  delete f.reserveGoal;delete f.reserveTarget;
  return {act:"grapple",x:dx,z:dz};
}
export function bot(m,f) {
  const legacy=historicalMatchAuthority(m.version);
  if(legacy)return legacy.bot(m, f);
  // At the pocket bell the CPU used to commit on the very first tick.
  // Allow one 150 ms reaction beat. Blocks and clashes still resolve normally.
  if(m.version>=38 && m.options.contract==="levels" && m.options.opening==="pocket" &&
      f.slot===1 && m.tick<=9)return {};
  // The Rush lesson gives the player one approach before the opponent
  // spends a charged special. End the approach early on contact.
  if(m.version>=38 && m.options.opening==="rush" && f.slot===1 && m.tick<=64 &&
      f.mode==="ready" && !m.players[0].hits && !f.hits) {
    const a=m.players[0],d=dist(f,a);
    return d>1.85?{x:.53*(a.x-f.x)/d,z:.53*(a.z-f.z)/d}:{};
  }
  if(f.wire && m.tick-f.wire.t===10) {
    const roll=sample(m,f,m.tick,2602);
    if(roll<(m.options.difficulty==="hard"?.77:m.options.difficulty==="rookie"?.17:.47))
      return {act:roll<.25?"kick":"punch"};
  }
  let cmd=decide(m,f);
  if(m.version>=31 && f.mode==="grip" && !engaged(m,f) && ["punch","kick"].includes(cmd?.act)) {
    const p=m.players[f.target],previous=f.inside??f.insideLink;
    if(p) {
      const {id}=pressureInside(m,f,p,cmd,previous);
      const after={...f,stamina:f.stamina-arcs[id].cost};
      // A follow-up must leave enough for a real release, not the old free
      // throw. Finish the current hold before spending its reserved effort.
      if(after.stamina<releaseReserve(m,after,p) && f.stamina>=releaseReserve(m,f,p))
        cmd={act:f.hype>=75?"action":"throw"};
    }
  }
  if(m.version<26 || f.mode!=="ready" || m.options.mode==="training" ||
    (f.combo?.until>=m.tick && f.combo.code.length>=2) ||
    !["punch","kick"].includes(cmd?.act) || inStride(f) ||
    cmd.guard || cmd.run || f.stamina<12 || heldPiece(m,f.slot))return cmd;
  const p=nearest(m,f);
  // Ordinary block history persists for posing. Only an active counter
  // opportunity should reserve the player's intended return.
  if(!p || !["ready","attack","stun","taunt"].includes(p.mode) || returnOpen(m,f,p) ||
     p.outside!==f.outside || dist(f,p)>1.48)return cmd;
  if(m.version>=34 && f.cornerStyle!=null) {
    const play=specialty(m,f,p,sample(m,f,m.tick,2410));
    if(play)return play;
  }
  const last=m.events.findLast(e=>e.attacker===f.slot && e.outcome==="hit");
  if(last?.type!==cmd.act || m.tick-last.t>540 || sample(m,f,last.t,1718)>.94)return cmd;
  const target=contactZone(last.move);
  if(target==="head")return {act:cmd.act==="kick"?"punch":"kick",z:1};
  return {act:cmd.act==="kick"?"punch":"kick",z:target==="leg"?-1:0};
}

function decide(m, f) {
  if(m.version>=31) {
    // Acquisition owns its accepted press. Choosing again every tick would
    // turn a later guarded option into an accidental cancellation of it.
    if(f.mode==="grip" && (f.commit || f.pendingPresses?.length))return {};
    const reserved=resumeGrip(m,f);
    if(reserved)return reserved;
    const counter=observedCounter(m,f,nearest(m,f));
    if(counter)return counter;
  }
  // Let the broadcast and CPU opponent use the same lanes as both local
  // seats. Commit once at takeoff, never after reading the coming block.
  if(m.version>=38 && m.options.mode!=="training" && (f.mode==="jump" && f.jumpRun && f.age===8 ||
       f.mode==="ready" && inStride(f) && f.stamina>=19 && sample(m,f,m.tick,2820)<.11)) {
    const p=nearest(m,f);
    if(p && !heldPiece(m,f.slot) && dist(f,p)<2.22) {
      const angle=Math.atan2(p.x-f.x,p.z-f.z)+(sample(m,f,m.tick,2821)<.47?Math.PI/2:0);
      const pool=["smack","kung","headbutt","fly"];
      const start=f.hype>=75?3:Math.floor(sample(m,f,m.tick,2822)*4);
      for(let i=0;i<4;i++) {
        const cmd={act:pool[(start+i)%4],run:true,x:Math.sin(angle),z:Math.cos(angle)};
        const route=rushRoute(m,f,p,cmd);
        if(route && !f.recentStrikes?.includes(route))return cmd;
      }
    }
  }
  if(liveStruggle(m)) {
    if(f.mode==="jump" && f.age===9) {
      const r=sample(m,f,m.tick,921);
      if(r<.30 && f.jumpRun)return {};
      if(m.version>=31 && r>.82 && !heldPiece(m,f.slot)) {
        const other=nearest(m,f);
        if(canFlyGrab(m,f,other) && dist(f,other)<1.88) {
          const branch=sample(m,f,m.tick,922);
          const angle=Math.atan2(other.x-f.x,other.z-f.z);
          const line=angle+(branch<.25?-Math.PI/2:branch<.5?Math.PI/2:0);
          const drive=branch<.75?1:0;
          return {act:"grapple",x:drive*Math.sin(line),z:drive*Math.cos(line)};
        }
      }
      return {act:r>.61?"kick":"punch",guard:r<.24};
    }
    if(f.mode==="down" && f.age===31 && f.hp>24 && f.stamina>=16 && !m.pin) {
      const other=nearest(m,f);
      if(other?.mode==="ready" && dist(f,other)<1.39 &&
         sample(m,f,m.tick,648)<.13+(f.stats.speed-70)*.005)
        return {act:sample(m,f,m.tick,611)<.5?"punch":"kick"};
    }
    if(m.pin?.defender===f.slot)return struggleBot(m,f,"pin",m.pin.age);
    if(m.lock?.defender===f.slot)return struggleBot(m,f,"lock",m.lock.age);
    if(f.mode==="held" && !m.players[f.target]?.inside)return struggleBot(m,f,"grip",f.age);
  }
  if (f.mode === "apron") {
    if (f.age !== 32) return {};
    const chance =
      { rookie: 0.28, normal: 0.48, hard: 0.67 }[m.options.difficulty] +
      (f.hp - 50) * 0.003;
    return { act: random(m) < chance ? "action" : null };
  }
  if (m.options.mode === "tag" && f.mode === "ready") {
    const mate = m.players[(f.slot + 2) % 4];
    const job =
      mate?.mode === "covered"
        ? mate
        : mate?.mode === "grip"
          ? m.players[mate.target]
          : null;
    if (job && job.outside === f.outside) {
      const r = dist(f, job) || 1;
      if (partnerSpot(m, f)) return { act: "action" };
      return { x: (job.x - f.x) / r, z: (job.z - f.z) / r, run: true };
    }
  }
  const p = nearest(m, f);
  if (!p || f.eliminated) return {};
  if(chaseLesson(m) && f.slot===1) {
    // The practice partner retreats at normal walking speed.
    return winding(p) && p.age<18 && Math.hypot(p.x-f.x,p.z-f.z)<1.52 ? {x:.54} : {};
  }
  if(m.version>=29 && winding(f) && m.options.mode!=="training")
    return chaseIntent(m,f) ?? {};
  if(m.version>=20) {
    if(m.options.mode==="training" && m.options.drill==="ten")return {guard:true};
    if(m.options.mode==="training" && ["mat","apron","skycatch","hardline","thunder"].includes(m.options.drill))return {};
    const intent=matBot(m,f,p);
    if(intent)return intent;
  }
  const guest=m.visitor;
  // Let the CPU finish the lift before attempting another exchange.
  // A human remains free to break the gesture with their next input.
  if (guest?.outcome==="fan-out" && guest.actor===f.slot && f.mode==="ready" &&
      m.tick-guest.end<22) return {guard:true};
  if (guest && !guest.outcome && guest.slot!==f.slot && m.tick-guest.start>=57 &&
      f.mode==="ready" && !f.outside && !m.lock && !m.pin && dist(f,guest)<1.33 &&
      !heldPiece(m,f.slot) && (m.options.seed%5!==0))
    return (m.options.seed%2===0 || f.stamina<12) ? {guard:true} : {act:"punch"};
  if(m.options.mode==="training" && m.options.drill==="alternate" && f.slot===1) {
    // Walk back into range between exchanges without chasing a live swing.
    if(f.mode!=="ready" || p.mode!=="ready" || f.outside!==p.outside) return {};
    const gap=dist(f,p);
    return gap>1.09 ? {x:(p.x-f.x)/gap,z:(p.z-f.z)/gap} : {};
  }
  if (m.runway && f.slot===1) {
    // Make room for the next run without moving a target out from under
    // the player or teleporting either wrestler back to their start.
    if (f.mode!=="ready" || p.mode!=="ready" || p.runTicks || p.coast || p.rebound) return {};
    const gap=dist(f,p);
    if (gap>=3.14 || gap<.01) return {};
    const step=Math.min(1,(3.14-gap)*4);
    return {x:(f.x-p.x)*step/gap,z:(f.z-p.z)*step/gap};
  }
  if(m.version>=17 && m.options.mode==="training" && m.options.drill==="escape" && f.slot===1) {
    if(f.mode==="grip" && f.age>=30)return {act:"prop"};
    if(f.mode==="carrier" && f.age===12)return {act:"grapple"};
    if(f.mode!=="ready" || p.mode!=="ready" || m.tick<60 || f.stamina<15)return {};
    const gap=dist(f,p);
    return gap<1.16 ? {act:"grapple"} : {x:(p.x-f.x)/gap,z:(p.z-f.z)/gap};
  }
  if (
    m.options.mode === "training" &&
    m.options.drill === "slip" &&
    f.slot === 1
  ) {
    if (f.mode === "grip") return f.age >= 15 ? { act: "corner" } : {};
    if (f.mode !== "ready") return {};
    if (p.mode === "cornered") return { act: "punch" };
    if (p.mode !== "ready") return {};
    const range = dist(f, p);
    return range < 1.25
      ? { act: "grapple" }
      : { x: (p.x - f.x) / range, z: (p.z - f.z) / range, run: range > 2.4 };
  }
  if(m.version>=28 && m.options.mode!=="training" && f.mode==="attack" &&
     (regulation(m) || m.options.format==="brawl"))return linkAttack(m,f,p) ?? {};
  if (regulation(m)) {
    if (f.mode==="perched") return chooseDive(m,f,p);
    if (f.mode==="attack") return linkAttack(m,f,p) ?? {};
    if (f.mode==="down" && f.age===27 && !m.pin && p.mode==="perched" &&
        random(m)<({rookie:.13,normal:.29,hard:.48}[m.options.difficulty]))
      return {act:"action",x:-Math.sin(p.angle),z:-Math.cos(p.angle)};
    if (f.mode==="ready" && p.mode==="down" && !heldPiece(m,f.slot)) {
      const route = aerialRoute(m,f,p,venues[m.options.venue]);
      if (route) {
        f.aiUntil=m.tick;
        f.aiIntent={};
        return route;
      }
    }
  }
  if(m.version>=5 && f.mode==="perched"){
    if(f.age<27)return {};
    if(f.age>=65||dist(f,p)>4.5)return {act:"action"};
    return {act:p.mode==="down"?"punch":f.stats.speed>83?"jump":"kick"};
  }
  if(m.lock){
    if(m.lock.age%42!==26)return {};
    if(m.options.mode==="training")return ["iron","clutch"].includes(m.options.drill)&&f.slot===1?{act:"action"}:{};
    const skill={rookie:.28,normal:.47,hard:.62}[m.options.difficulty];
    const chance=m.lock.owner===f.slot?Math.min(.98,skill+.38+Math.max(0,f.stats.technique-80)*.005):skill*(.46+.54*f.hp/100);
    return random(m)<chance?{act:m.lock.owner===f.slot?"action":"grapple"}:{};
  }
  if (m.version>=14) {
    if(rehearsing(m))return f.slot===1?trainingPartner(m,f,p):{};
    const reply=defend(m,f,p);
    if(reply)return reply;
  }
  if (m.options.mode === "training" && m.options.drill !== "guard") return {};
  if(m.version>=23 && (f.mode==="held" || f.mode==="grip")) {
    const decision=insideBot(m,gripSelection(m,f));
    if(decision)return m.version>=31 && f.mode==="grip" && decision.act==="grapple"?
      {...decision,act:"throw"}:decision;
  }
  if(m.version>=5 && f.mode==="grip" && m.players.length===2){
    if(m.version>=26 && !f.rear && !f.inside && f.age===7 &&
       (p.hp<55 || p.poise<29 || p.hp<68 && f.stats.technique>=85) &&
       (engaged(m,f)||f.stamina>=18) && !f.outside && m.options.format!=="brawl" &&
       sample(m,f,m.tick,7108)<.34+(f.stats.technique-68)*.013+(f.scout.escaped??0)*.17)
      return {act:"dodge"};
    if(m.version>=26 && f.rear && !f.outside && m.options.format!=="brawl" && (engaged(m,f)||f.stamina>=14) &&
       (f.age===12 || f.age===19 || f.age===27)) {
      const danger=(1-p.hp/100)*.43+Math.max(0,1-p.poise/60)*.19;
      const edge=(f.stats.technique-70)*.011+danger+(f.scout?.escaped??0)*.18;
      if((f.age!==12 || f.turnStart && p.hp<47) && sample(m,f,m.tick,8162)<Math.min(.84,.08+edge))return {act:"action",guard:true};
    }
    if(m.version>=25 && f.rear && (f.age===21 || f.age===29)) {
      const mat=f.stats.technique>=80;
      const hurt=p.hp<55 || p.stamina<24 || p.poise<29;
      const chance=(mat?.52:.21)+(hurt?.26:0)-(p.hp>82?.18:0);
      if(m.options.format!=="brawl" && !f.outside && (engaged(m,f)||f.stamina>=13) &&
        sample(m,f,m.tick,878)<chance)return {act:"action",guard:true};
      // A technician can keep steering for a second read. Other fighters
      // take their release on the familiar beat.
      if(f.age===21)return {};
      return {act:m.version>=31?"throw":mat?"punch":"kick"};
    }
    if(m.version>=25 && f.rear && f.age===24 && f.stats.technique>=80 && (engaged(m,f)||f.stamina>=14) &&
      !f.outside && m.options.format!=="brawl")return {};
    if(f.rear && f.age===24){
      if(m.version<25&&m.options.format!=="brawl"&&!f.outside&&p.hp<(regulation(m)?(f.stats.technique>=80?64:49):longForm(m)?39:f.stats.technique>=84?86:66)&&f.stamina>=17&&random(m)<(f.stats.technique>=84?.82:.48))return {act:"action",guard:true};
      if (longForm(m)) {
        const moveset = f.stats.technique>84 ? ["punch","grapple","kick"] : ["kick","punch","grapple"];
        return m.version>=31?{act:"throw",x:f.throws%2?1:0}:
          {act:moveset[(m.options.seed+f.throws+f.slot)%3]};
      }
      return {act:m.version>=31?"throw":f.stats.technique>84?"punch":"kick"};
    }
    if(f.rear)return {};
    if(m.version>=25 && f.commit)return {};
    const pivot = m.version>=26 && m.tick-f.scout.failedAt<580 ? .84 : regulation(m) && p.hp < 56 ? (f.stats.technique>=80?.87:.58) :
      tactic(f.stats)==="Mat technician"?.72:p.hp<70?.44:.18;
    if(f.age===14&&(engaged(m,f)||f.stamina>17)&&random(m)<pivot)return {act:"dodge"};
  }
  if (m.version >= 4) {
    if (m.version>=17 && f.mode==="carried")return fightCarry(m,f);
    if (f.mode === "carried")
      return { act: f.age % 75 === 27 && random(m) < 0.25 ? "grapple" : null };
    if (f.mode === "carrier") {
      const victim = m.players[f.target],
        target =
          !m.table.broken && f.outside === venues[m.options.venue].ring
            ? m.table
            : m.objects?.find(
                (o) =>
                  o.outside === f.outside &&
                  o.owner == null &&
                  o.brokenAt == null,
              );
      if(m.version>=17)return carryPlan(m,f.gripCarry && carryTransfer(m)?{...f,stamina:100}:f,target);
      if (!target || !victim || f.stamina < 9 || f.age > 160)
        return { act: "punch" };
      const dx = target.x - f.x,
        dz = target.z - f.z,
        dist = Math.hypot(dx, dz);
      return dist < 1.75 ? { act: "punch" } : { x: dx / dist, z: dz / dist };
    }
    if (
      f.mode === "grip" &&
      f.age === 18 &&
      (engaged(m,f)||f.stamina > 19) &&
      (f.outside || !venues[m.options.venue].ring ||
        (m.version>=17 && !f.rear && f.hype<75 && f.throws%3!==2)) &&
      (!longForm(m) || !m.events.some(e=>e.type==="hoist" && e.slot===f.slot && m.tick-e.t<650)) &&
      random(m) < 0.35
    )
      return { act: "prop" };
    if (f.mode === "ready" && f.aiUntil <= m.tick && !(m.tick % 11)) {
      const gear = heldPiece(m, f.slot);
      if (gear && dist(f, p) < 4)
        return { act: dist(f, p) < 1.5 ? "punch" : "kick" };
      if (loosePiece(m, f) && random(m) < 0.58 &&
          (m.version<16 || !carryTarget(m,f,p))) return { act: "prop" };
    }
  }
  if (
    m.version >= 3 &&
    f.mode === "cornered" &&
    p.mode === "rush" &&
    p.duration - p.age === 13
  )
    return {
      act:
        random(m) <
        { rookie: 0.12, normal: 0.35, hard: 0.62 }[m.options.difficulty]
          ? "dodge"
          : null,
    };
  if (
    m.version >= 3 &&
    p.mode === "cornered" &&
    p.target === f.slot &&
    f.mode === "ready"
  )
    return { act: "punch" };
  if (f.mode === "covered" && m.pin) {
    if (m.version < 3)
      return { act: f.hp > 35 && m.pin.age % 60 === 45 ? "action" : null };
    // One decision per count. Jitter the intent within the same legal window
    // as a player without consuming a random draw on every waiting tick.
    const start = m.tick - m.pin.age;
    const beat = Math.floor(m.pin.age / 60);
    const timing = m.version >= 6 ? 38 + ((m.options.seed ^ (start * 13 + beat * 7)) >>> 0) % 15 : 45;
    if (m.pin.age % 60 !== timing) return {};
    if (longForm(m) && f.hp>55 && beat>=1) return {act:"action"};
    const strength = clamp(
      0.16 + f.hp * 0.009 + f.stats.technique * 0.002 + f.hype * 0.001,
      0.18,
      0.98,
    );
    const skill = { rookie: 0.79, normal: 0.92, hard: 1.06 }[
      m.options.difficulty
    ];
    return { act: random(m) < strength * skill ? "action" : null };
  }
  if (f.mode === "grip") {
    if (f.inside) return {};
    if (m.version === 1) return { act: f.age > 21 ? "kick" : null };
    if (f.age < Math.round(11 + f.stats.technique * 0.12)) return {};
    if (
      m.version >= 3 &&
      m.options.mode === "royale" &&
      venues[m.options.venue].ring &&
      !f.outside &&
      f.stamina >= 8 &&
      random(m) < 0.48
    )
      return { act: "corner" };
    if (
      m.version >= 3 &&
      m.options.mode !== "royale" &&
      venues[m.options.venue].ring &&
      !f.outside &&
      f.hype < 75 &&
      f.stamina >= 22 &&
      f.throws % 3 === 1 &&
      f.scout.grip < 0.55 &&
      !m.events.some((e) => e.type === "buckles" && m.tick - e.t < 480)
    )
      return {
        act: "grapple",
        run: true,
        guard: true,
        x: Math.sign(p.x) || 1,
        z: Math.sign(p.z) || 1,
      };
    if(m.version>=28 && m.options.mode!=="training" && !f.rear && !f.gripLink &&
       f.stamina>=12 && f.hype<75 && !f.gripSpent && sample(m,f,m.tick,745)<.37)
      return {act:m.version>=31?"throw":sample(m,f,m.tick,746)<.5?"grapple":"kick"};
    if (m.version >= 7 && m.options.mode !== "training") {
      const follow = gripResponse(m, f, p, venues[m.options.venue].ring);
      if (follow) return follow;
    }
    if(m.version>=13 && f.hype<75 && !f.gripLink && !f.rear && m.options.mode!=="training")
      return changeLevel(m,f,m.players[f.target]);
    const slot = (f.throws + Math.floor(f.stats.power / 12)) % 5;
    return {
      x: [0, 0, 1, 0, -1][slot],
      z: [0, -1, 0, 1, 0][slot],
      act:
        f.hype >= 75
          ? "action"
          : m.version>=31?"throw":f.throws % 3 === 1
            ? "punch"
            : f.throws % 3 === 2
              ? "grapple"
              : "kick",
    };
  }
  if (
    m.version >= 2 &&
    f.mode === "thrown" &&
    (m.version<17 || !f.fromCarry) &&
    f.duration >= 55 &&
    f.age === 9 &&
    random(m) <
      { rookie: 0.04, normal: 0.13, hard: 0.25 }[m.options.difficulty] +
        0.08 * f.scout.grip
  )
    return { act: "grapple" };
  if (f.mode === "caught" && f.age === 14)
    return {guard:random(m) < {rookie:.12,normal:.32,hard:.56}[m.options.difficulty]};
  if (f.mode === "held")
    return {
      guard:m.version>=5 && f.stats.technique>=80 && m.options.difficulty!=="rookie",
      act:
        f.age === 13 &&
        random(m) <
          { rookie: 0.04, normal: 0.17, hard: 0.38 }[m.options.difficulty]
          ? "grapple"
          : null,
    };
  const range = dist(f, p),
    dx = (p.x - f.x) / (range || 1),
    dz = (p.z - f.z) / (range || 1);
  const practice = m.options.mode === "training";
  if (m.version >= 6 && !practice && f.mode === "taunt" && f.bait) {
    if (f.age + 1 !== f.bait.delay || range > 1.48 || p.outside !== f.outside ||
        !["attack", "ready", "taunt", "stun"].includes(p.mode)) return {};
    return { act: "punch", x: f.bait.x, guard: f.bait.low };
  }
  if (f.mode !== "ready") return {};
  if (m.version >= 6 && crossing(p)) return {};
  if (!practice) {
    const detour=skirtTable(m,f,p);
    if (detour) return detour;
  }
  if(m.version>=26 && !practice && f.scout.escaped && m.tick%120===0)f.scout.escaped*=.86;
  if(m.version>=28 && !practice && range<1.34 && f.stamina>=9 && !heldPiece(m,f.slot) &&
     !inStride(f) && p.mode==="attack" && p.target===f.slot && !returnOpen(m,f,p)) {
    const window=opening(m,f,p);
    const delay={rookie:14,normal:10,hard:7}[m.options.difficulty];
    if(window?.ticks===26-delay &&
       sample(m,f,m.tick,2481)<({rookie:.23,normal:.45,hard:.64}[m.options.difficulty])) {
      f.aiIntent={};
      return {act:range>1.21 || sample(m,f,m.tick,2482)<.28?"kick":"punch"};
    }
  }
  if (m.tick < f.aiUntil) return { ...f.aiIntent, act: null };
  if (canSnare(m,f,p) && !practice && random(m)<.68) return {act:"grapple"};
  const slow =
    m.options.difficulty === "rookie"
      ? 1.65
      : m.options.difficulty === "hard"
        ? 0.73
        : 1;
  const response=m.version>=26?clamp(1+(82-f.stats.speed)/120-(f.scout.escaped??0)*.12,.76,1.2):1;
  f.aiUntil = m.tick + Math.round((7 + random(m) * 12) * slow*response);
  const plan = m.version >= 7 && !practice ? approach(m, f, p) : null;
  let act = null,
    guard = false;
  if (m.version >= 2 && !practice) {
    const seen =
      p.mode === "grip" || p.action === "grapple_miss" || p.mode === "throw"
        ? "grip"
        : p.guard
          ? "guard"
          : p.mode === "attack"
            ? "strike"
            : null;
    if (seen) {
      for (const key of ["grip", "guard", "strike"])
        f.scout[key] = f.scout[key] * 0.84 + (key === seen ? 0.16 : 0);
      f.scout.seen++;
    }
    if (longForm(m) && p.mode==="ready" && p.outside===f.outside &&
        range<1.32 && f.stamina>=15 && p.lastAttacks.length>=3 &&
        p.lastAttacks.slice(-3).every(x=>x===p.lastAttacks.at(-1)) &&
        random(m)<({rookie:.06,normal:.14,hard:.21}[m.options.difficulty])) {
      // Read committed history, never the opponent's current command.
      return f.scout.strike>.29 ? {act:"dodge"} : {act:"grapple",guard:true};
    }
    if (plan && p.mode === "down" && f.outside === p.outside) {
      const recentlyDenied=m.version>=26 && m.tick-f.scout.failedAt<560;
      if(recentlyDenied && !f.outside && f.stamina>19 && range<1.33 && p.hp>12 &&
          sample(m,f,m.tick,1189)<.68)return {act:"prop"};
      const intent = followDown(m, f, p, venues[m.options.venue], range);
      if (intent) {
        f.aiIntent = intent;
        return intent;
      }
    } else if (p.mode === "down" && range < 1.65 && (m.version<5||m.options.format!=="brawl")) act = "action";
    else if (f.outside === p.outside) {
      const r = random(m),
        skill = { rookie: 0.44, normal: 0.77, hard: 1 }[m.options.difficulty];
      if (m.version >= 6 && range <= 1.35 && f.stamina >= 18 && !heldPiece(m, f.slot) &&
          (f.bait?.until ?? 0) <= m.tick && p.mode === "ready" &&
          r < skill * (tactic(f.stats) === "Counter striker" ? 0.22 : 0.10)) {
        const hand = random(m);
        f.bait = {
          delay: 10 + Math.floor(random(m) * 17),
          x: hand < 0.33 ? -1 : hand > 0.66 ? 1 : 0,
          low: f.scout.guard > 0.23 && random(m) < 0.57,
          until: m.tick + 310,
        };
        return { act: "taunt" };
      }
      if (m.version >= 6 && range <= 1.31 && f.stamina >= 13 &&
          (p.mode === "taunt" || (p.mode === "attack" && !p.hit &&
            p.age / HZ > (moveAt(p.action,m.version)?.anticipationDuration ?? 1) + (moves[p.action]?.activeDuration ?? 1))) &&
          r < skill * 0.82) {
        return { act: "punch", x: random(m) < 0.5 ? -1 : 1 };
      }
      if (
        range < 1.4 &&
        (p.guard || f.scout.guard > 0.37) &&
        r < (0.54 + f.scout.guard * 0.28) * skill
      )
        act = "grapple";
      else if (
        range < 2 &&
        p.mode === "attack" &&
        r < (0.4 + f.scout.strike * 0.52) * skill
      ) {
        guard = true;
        if (r < 0.1 * skill && f.stamina > 16) act = "dodge";
      } else if (
        range < 1.48 &&
        f.stamina > 18 &&
        f.scout.grip > 0.48 &&
        r < 0.4 * skill
      )
        act = "dodge";
      else if (range < 1.5 && f.stamina >= 12) {
        const bias=m.version>=5?({"Power wrestler":.11,"Mat technician":.14,"Counter striker":-.14}[tactic(f.stats)]??0):0;
        const grappler=f.stats.power/310+f.stats.technique/670+bias+(plan?.tieUp ?? 0);
        act =
          f.hype >= 75
            ? "action"
            : r < grappler
              ? "grapple"
              : f.scout.grip > 0.39 || p.poise < 38 || r > 0.72
                ? "kick"
                : "punch";
      }
    }
  } else if (p.mode === "down" && range < 1.65) act = "action";
  else if (practice) {
    if (range < 1.22) act = "punch";
  } else if (
    p.mode === "attack" &&
    random(m) <
      0.37 +
        (p.lastAttacks.filter((a) => a === p.lastAttacks.at(-1)).length / 6) *
          0.3
  )
    guard = true;
  else if (range < 1.4 && random(m) < 0.23) act = "grapple";
  else if (range < 1.45 && f.stamina > 8)
    act = f.hype >= 75 ? "action" : random(m) < 0.62 ? "punch" : "kick";
  // When both wrestlers are tired, close a retreating opponent's gap
  // before committing. Never defer a live link or a player's input.
  if(m.version>=29 && !practice && !guard && !heldPiece(m,f.slot) && !inStride(f) &&
    f.outside===p.outside && p.mode==="ready" && !p.guard && range>1.13 && range<1.52 &&
    f.stamina<18 && p.stamina<12 && !pressure(m,f,p) && (act==="punch" || act==="kick" || act==="action")) {
    f.aiIntent={x:dx*.66,z:dz*.66};
    f.aiUntil=Math.min(f.aiUntil,m.tick+4);
    return f.aiIntent;
  }
  if (m.version >= 6 && f.outside === p.outside && act === "action" &&
      p.mode !== "down" && f.hype >= 75) {
    // A standing signature takes almost a second. Secure the opponent
    // first when they are moving or have already slipped a signature.
    if(m.version>=28 && !practice && !heldPiece(m,f.slot)) {
      if(m.version>=29 && !inStride(f)) {
        // A full meter is an option. Keep building an exchange against
        // a fresh rival instead of repeatedly forcing the same signature.
        const roll=sample(m,f,m.tick,3886);
        const upright=["ready","stun","taunt"].includes(p.mode);
        if(range<1.33 && upright && f.stamina>=17 && roll<(p.mode==="stun"?.31:.095))
          return {act:"grapple"};
        if(range<1.38 && f.stamina>=9 && (upright || p.mode==="attack" && p.hit) &&
           roll<(p.hp>40?.76:p.hp>20?.48:.25))
          return {act:sample(m,f,m.tick,3887)<(range>1.19?.68:.39)?"kick":"punch"};
        // Leave enough in reserve for the second step on a moving start.
        if(f.stamina<16 && p.mode==="ready" && p.speed>.35)
          return range>1.1 ? {x:dx*.52,z:dz*.52} : {x:-dz*.32,z:dx*.32};
      }
      const denied=m.events.some(e=>e.attacker===f.slot && e.move?.startsWith("signature_") &&
        e.outcome!=="hit" && m.tick-e.t<480);
      if(range>1.36)return {x:dx,z:dz};
      if(!["ready","stun","taunt","attack"].includes(p.mode))return {guard:true};
      const setUp=p.mode==="ready" && p.poise>30 && sample(m,f,m.tick,730)<.42;
      if(denied || setUp || p.speed>.92 || p.guard || (p.mode==="attack" && !p.hit)) {
        if(p.mode==="attack" && !p.hit && p.age>=6)return {guard:true};
        if(p.mode!=="attack" && f.stamina>=21 && (denied || p.guard))
          return {act:"grapple"};
        if(!inStride(f))return {act:range>1.16 || f.recentStrikes?.at(-1)==="jab"?"kick":"punch"};
      }
    }
    return {act};
  }
  if (f.outside !== p.outside) {
    f.aiIntent = { x: dx, z: dz, run: true };
    return { ...f.aiIntent, act: "action" };
  }
  if(m.version>=24 && !practice && !guard && !heldPiece(m,f.slot) && f.stamina>24 &&
     !f.launch && p.mode==="ready" && range>.98 && range<(inStride(f)?2.65:1.68) &&
     sample(m,f,m.tick,348)<.06+(f.stats.speed-70)*.002)return {act:"jump"};
  if (plan && m.version>=13 && !guard && act!=="dodge" && !heldPiece(m,f.slot) &&
      ["ready","attack","stun","taunt"].includes(p.mode) && f.stamina>=12 && !f.launch) {
    if(m.version>=28 && !practice && !inStride(f) && range>1.23 && range<1.55 &&
       (act==="punch" || act==="kick") && (p.vx*dx+p.vz*dz>.42 || range>1.39)) {
      f.aiIntent={x:dx*.84,z:dz*.84};
      f.aiUntil=Math.min(f.aiUntil,m.tick+6);
      return f.aiIntent;
    }
    if(m.version>=27 && !practice && !inStride(f) && range<1.52 &&
       (act==="punch" || act==="kick")) {
      const run=pressure(m,f,p);
      if(run?.pressure===2 || sample(m,f,m.tick,875)<(m.options.format==="brawl"?.48:.23)) {
        f.aiIntent={};
        return {act:run?.zone==="leg"?"punch":run?.zone==="head"?"kick":act};
      }
    }
    const intent=tactics(m,f,p,range,dx,dz);
    if(intent) {
      f.aiIntent=intent.act ? {} : intent;
      return intent;
    }
  }
  if (plan) {
    const shot = varyStrike(m, f, act);
    if (shot) {
      f.aiIntent = {};
      return shot;
    }
  }
  const walk = range > 1.02;
  if (m.version >= 2 && !practice && f.stamina < 12 && range < 1.4) {
    f.aiIntent = { x: -dx * 0.48, z: -dz * 0.48, guard: false };
    return f.aiIntent;
  }
  const circle =
    m.version >= 2 &&
    !practice &&
    f.outside === p.outside &&
    range < 2.15 &&
    !act &&
    !guard
      ? (f.slot % 2 ? 1 : -1) * (0.11 + f.stats.speed / 350)
      : plan && !act && !guard && range >= 2.15 && range < 6 ? plan.lane : 0;
  f.aiIntent = {
    x: (walk ? dx : 0) - dz * circle,
    z: (walk ? dz : 0) + dx * circle,
    run: range > (plan?.run ?? 3.6),
    guard,
  };
  return { ...f.aiIntent, act };
}
// Resolve the pair once per tick after both commands, regardless of seat order.
function resolveSnare(m, inputs) {
  for (const f of m.players) {
    if (f.mode !== "snare") continue;
    const p = m.players[f.target];
    if (p?.mode !== "caught" || p.target !== f.slot || p.eliminated || f.eliminated) {
      ready(f);
      continue;
    }
    p.age = f.age;
    const input = inputs[p.slot];
    if (p.age >= 5 && p.age <= 24 && (input.guard || input.act === "dodge")) {
      state(f,"stun",22);
      ready(p);
      p.guard = input.guard && p.stamina > 1;
      emit(m,"ankle-escape",p,f,"Slip the catch");
    } else if (f.age >= f.duration) {
      knockdown(m,p,1.92,true);
      state(f,"stun",12);
      emit(m,"ankle-fall",f,p,"Apron trip");
    }
  }
  for (const f of m.players)
    if (f.mode === "caught" && m.players[f.target]?.mode !== "snare") ready(f);
}

function finishIronMan(m) {
  const [a,b] = m.score;
  m.intermission = null;
  end(m, a === b ? null : m.players[a > b ? 0 : 1], "Iron Man · " + m.score.join("–"));
}

// Hold the finish for the score graphic. A fresh stance must shed every
// transient input, but retain visible wear, scouting and the arena damage.
function betweenFalls(m) {
  const age = m.tick - m.intermission.t;
  if (age === resetAt) {
    m.players = m.players.map(p => {
      releasePiece(m, p);
      const {scout, wear, fabric, hits, blocks, falls} = p;
      if(m.version>=31)cancelPresses(p,m.tick,"round");
      return resetActionHistory(m,p,{...makeFighter(p.id, p.slot, 2, p.design), scout, wear, fabric, hits, blocks, falls});
    });
    resetAdrenalineReserve(m);
    m.objects = m.objects.map(o => o.flight ? {...o, flight:null} : o);
  }
  if (age >= fallBreak) m.intermission = null;
}

// A simultaneous grab is one contest, not whichever array entry advances first.
function initialGripContests(m,inputs,commands) {
  if(m.version<31)return;
  const done=new Set();
  const grab=(f,input)=>f.mode==="ready" && !heldPiece(m,f.slot) && f.stamina>=10 &&
    (["grapple","throw"].includes(input.act) && !input.guard && !input.run && !inStride(f) ||
      m.version>=39 && ["slam","drag"].includes(input.act));
  for(const f of m.players) {
    if(done.has(f.slot) || !grab(f,inputs[f.slot]))continue;
    const p=nearest(m,f);
    if(!p || done.has(p.slot) || nearest(m,p)!==f || !grab(p,inputs[p.slot]) ||
      f.outside!==p.outside || dist(f,p)>1.4 || tableOnFloor(m,f) && cutsTable(m.table,f,p) ||
      fixedBetween(m,f,p))continue;
    done.add(f.slot);done.add(p.slot);
    const winner=gripContest(f,p);
    if(winner) {
      const loser=winner===f?p:f;
      act(m,winner,loser,inputs[winner.slot],Object.hasOwn(commands,winner.slot));
      if(Object.hasOwn(commands,loser.slot))inputReceipt(loser,m.tick,inputs[loser.slot],"rejected","contested");
      emit(m,"grip-contest",winner,loser,"Won the opening tie · Escape window open");
    }else {
      for(const [a,b] of [[f,p],[p,f]]) {
        a.stamina-=5;a.activePressId=inputs[a.slot].pressId??null;
        state(a,"stun",12,null,b.slot);a.activePressId=null;
        a.reaction={t:m.tick,angle:Math.atan2(a.x-b.x,a.z-b.z),zone:"body",side:1,
          mode:"check",duration:12,travel:.06,impulse:.4,settle:12};
        if(Object.hasOwn(commands,a.slot))inputReceipt(a,m.tick,inputs[a.slot],"started","contested",
          {move:"grip-clash",target:b.slot,actionInstance:a.actionInstance});
      }
      emit(m,"grip-contest",f,p,"Even tie · Both break away");
    }
    inputs[f.slot].act=inputs[p.slot].act=null;
  }
}

function pairedMat(m,inputs,freeMount){
  return resolveLiveMat(m,inputs,freeMount,liveMatAPI);
}

const matAPI={nearest,emit,state,ready,terminal,damage:strikeDamage,qualify};
const objectAPI={state,ready,dropFromSupport,amendActionInstance,inputReceipt,cancelPresses,startMove,emit,terminal,damage:strikeDamage,observeHit,knockdown};
const liveMatAPI={advanceMat,matAPI,inputReceipt};
// Local training is an explicit entry, never inferred from a tape or room.
export function stepMountPractice(m,commands={}) {
  if(m.version!==39 || m.options.mode!=="training" || m.options.drill!=="mat" ||
      m.players.length!==2 || !m.players.every(p=>Object.hasOwn(commands,p.slot)))return step(m,commands);
  return tickMatch(m,commands,true);
}
// Only a newly created local exhibition may use this stepper. Registration
// is process-local identity, never read from match options, tapes or packets.
export function enableOpenRulesExhibition(m) {
  if(currentRules!==39 || !freshExhibitionCandidates.has(m) || m.version!==39 ||
      m.options.mode!=="singles" || m.players.length!==2 || m.tick!==0 || m.serial!==0)
    throw new TypeError("Open Rules requires a fresh current-rules local singles match");
  freshExhibitionCandidates.delete(m);
  openRulesExhibitions.add(m);
  return m;
}
export function stepOpenRulesExhibition(m,commands={}) {
  if(!openRulesExhibitions.has(m) || m.version!==39 || m.options.mode!=="singles" ||
      m.players.length!==2)throw new TypeError("Open Rules match was not created locally");
  activeOpenRules.add(m);
  try{return tickMatch(m,commands,true,true);}
  finally{activeOpenRules.delete(m);}
}
export function step(m,commands={}) { return tickMatch(m,commands,false); }
function tickMatch(m,commands,freeMount,openRules=false) {
  const legacy=historicalMatchAuthority(m.version);
  if(legacy)return legacy.step(m, commands);
  if(m.version!==currentRules)throw new RangeError("Unsupported live match rules: "+m.version);
  const serial=m.serial;
  try {
    const result=advanceMatch(m,commands,freeMount,openRules);
    recordDamage(m,serial);
    return result;
  } finally {settleAdrenaline(m);clearExchange(m);finishActions(m);}
}
function advanceMatch(m, commands = {}, freeMount = false, openRules = false) {
  if (m.phase !== "live") return;
  m.tick++;
  advanceAdrenaline(m,emit);
  beginActions(m);
  if (m.intermission) {
    objectTick(m,objectAPI,{damage:false});
    if (m.tick >= m.limit) return finishIronMan(m);
    betweenFalls(m);
    if (m.intermission) return;
  }
  repairPairs(m);
  observeVisible(m);
  const inputs = m.players.map((f) => {
    const human=Object.hasOwn(commands,f.slot);
    const rival=!human&&openRules?nearest(m,f):null;
    const ground=rival?.mode==="down"&&f.mode==="ready"?groundCPU(m,f,rival,matOption(m,f,rival),
      sample(m,f,m.tick-rival.age,48031),sample(m,f,m.tick-rival.age,48032)):undefined;
    const walk=!human&&usesLanes(m)?floorDetour(m,f,nearest(m,f)):null;
    const raw=normalizeAuthorityInput(cleanInput(human?commands[f.slot]:(openRules?openRulesMountCPU(f,m)??ground:undefined)??walk??cpuCommand(m,f,bot(m,f))),m.version);
    const p=m.options.intentPolicy!=="classic"?selectTarget(m,f,raw):nearest(m,f);
    if(!human) {
      raw.cpu=true;
      // Reserve the complete release cost before acquiring a CPU tie.
      if(f.mode==="ready" && raw.act==="grapple" && !raw.guard && !raw.run && p) {
        const budget=10+releaseReserve(m,f,p);
        if(f.stamina<budget) {
          reserveGrip(f,p,budget);
          const d=dist(f,p)||1;
          Object.assign(raw,{act:null,x:(f.x-p.x)/d*.48,z:(f.z-p.z)/d*.48});
        }
      }
    }
    if(!human && traversal(m))chooseClimb(m,f,p,sample(m,f,m.tick,1031),raw);
    if(equipped(m) && f.mode==="down" && p?.airFrom && !f.crawl?.roll &&
       (raw.act==="dodge" || !human && p.age===6 && sample(m,f,m.tick,817)<.34) &&
       consumeImmediatePress(f,raw,m.tick,()=>bookDiveRoll(m,f,p,raw),"started","dive-roll",{move:"roll"})){
      emit(m,"dive-roll",f,p,"Rolled clear");
      raw.act=null;
    }
    if(equipped(m) && heldPiece(m,f.slot)){
      if(!human && f.mode==="ready" && p && seatAvailable(m,f,p,heldPiece(m,f.slot)))raw.act="headbutt";
      if(lockedOut(m,f,raw.act) &&
         consumeImmediatePress(f,raw,m.tick,()=>true,"rejected","hands-full")){
        raw.act=null;
      }
    }
    if(m.options.mode!=="training")readApproach(m,f,p,raw);
    const input=contextualCommand(m,f,p,raw);
    if(human)recordDecision(m,f,p,raw,input);
    const scheduled=commandFor(f,human?raw:input,m.tick,m.version,p,human && canChooseRelease(m),
      human?command=>contextualCommand(m,f,p,surgeCommand(m,f,p,command)):null,liftPending(m,f),f.mode==="grip" && rearControl(m),
      human && standingReplyWindow(m,f,p));
    const landing=landingInput(m,f,p,scheduled);
    return landing===scheduled?scheduled:contextualCommand(m,f,p,landing);
  });
  releaseChoice(m,inputs,commands,emit);
  if (m.standCount) {
    objectTick(m,objectAPI,{damage:false});
    const c = m.standCount,
      down = m.players[c.defender],
      attacker = m.players[c.attacker];
    c.age++;
    down.age++;
    contain(m);clearLooseProps(m);
    const beat = Math.floor(c.age / 60),
      offset = c.age % 60;
    const cpu = !Object.hasOwn(commands, c.defender);
    const presses = cpu
      ? offset === 44 && (beat + down.slot) % 3 !== 0
      : inputs[down.slot].act === "action";
    if (
      !down.comeback &&
      presses &&
      beat >= 2 &&
      offset >= 36 &&
      offset <= 52 &&
      c.lastBeat !== beat
    ) {
      c.beats++;
      c.lastBeat = beat;
      if (c.beats === 3) {
        down.comeback = true;
        down.hp = 22;
        down.poise = 52;
        down.stamina = Math.max(down.stamina, 28);
        state(down, "down", 30);
        down.landed = true;
        m.standCount = null;
        emit(m, "escape", down, attacker, "Beats the count");
        qualify(m, down, "stand");
        return;
      }
    }
    if (offset === 0) emit(m, "count", attacker, down, String(beat));
    if (c.age >= 600) {
      end(m, attacker, "Standing ten-count");
      m.standCount = null;
    }
    return;
  }
  if(m.lock)objectTick(m,objectAPI);
  if(m.lock){
    if(m.visitor) runIn(m,emit);
    // Object impacts and visitors can invalidate a pair after the tick's
    // initial ownership check. Revalidate before advancing hold pressure.
    repairPairs(m);
    if(m.lock){
      resolveLock(m,inputs);contain(m);clearLooseProps(m);
      settleDecisions(m);
      if(m.phase!=="live"||m.tick<m.limit)return;
      m.lock=null;
    }
  }
  for (const p of m.players) {
    const cmd=inputs[p.slot];
    const localGuard=readsGuard(m) && m.options.mode==="singles" &&
      Object.hasOwn(commands,p.slot) && !heldPiece(m,p.slot);
    if(localGuard)coverTap(m,p,cmd);
    guardEdge(m,p,cmd);
    if(localGuard && p.coverUntil>=m.tick)cmd.guard=true;
    if(p.guardStart!=null || p.guardStep)captureGuard(m,p,inputs[p.slot],nearest(m,p));
    if(p.mode==="ready")p.guard=inputs[p.slot].guard && canGuard(m,p);
  }
  gearFlight(m);
  objectTick(m,objectAPI);
  if (m.phase !== "live") return;
  // Pickup can finish on this very tick. Recheck buffered and contextual
  // commands before the pin, pursuit, mat or grapple schedulers see them.
  if(equipped(m))for(const f of m.players){
    const cmd=inputs[f.slot];
    if(lockedOut(m,f,cmd.act)){
      inputReceipt(f,m.tick,cmd,"rejected","hands-full");
      cmd.act=null;
    }
  }
  // Recheck both ends on the dispatch tick. A stale grip or pin press
  // cannot own the other body through an intact solid, even simultaneously.
  if(usesLanes(m))for(const f of m.players){
    const cmd=inputs[f.slot];
    if(!cmd.act||f.mode!=="ready"||heldPiece(m,f.slot))continue;
    const p=nearest(m,f);
    if(!p||p.flight||p.climb||f.flight||f.climb)continue;
    const down=p.mode==="down",close=dist(f,p)<1.85;
    const acquisition=["grapple","throw","slam","drag"].includes(cmd.act)||
      down&&(cmd.act==="action"||cmd.act==="prop"&&!loosePiece(m,f));
    const pin=down&&cmd.act==="action"&&m.options.format!=="brawl";
    if(close&&acquisition&&(fixedBetween(m,f,p)||pin&&!clearCover(m,f,p))){
      inputReceipt(f,m.tick,cmd,"rejected","obstruction");
      cmd.act=null;
    }
  }
  const seatPair=equipped(m)?advanceSeat(m,inputs,objectAPI):0;
  if (!m.intermission && !seatPair) handlePin(m, inputs);
  // Read both seats before movement. A second Action cannot be buffered
  // as a new signature or spend stamina twice during one approach.
  if(!m.intermission && m.phase==="live")for(const f of m.players) {
    const cmd=inputs[f.slot];
    if(cmd.act!=="action" || !winding(f) || cmd.guard)continue;
    if(bookChase(m,f)) {
      {
        f.stepIn={...f.stepIn,drive:{...f.stepIn.drive,pressId:cmd.pressId??null,stamina:f.stamina}};
        // Keep this dated amendment on the original pose instance so a
        // sparse packet can reconstruct it even after the lift clears stepIn.
        f.actionTransitions=(f.actionTransitions??[]).map(row=>row.instance===f.actionInstance?
          {...row,stepIn:structuredClone(f.stepIn)}:row);
        // Pursuit is a paid amendment to the existing action, not a second
        // signature start. Keep its receipt separate from the eventual hit.
        const receipt=inputReceipt(f,m.tick,cmd,"started","pursuit",
          {move:"pursuit",actionInstance:f.actionInstance});
        if(receipt)f.inputFeedback={...receipt,status:"committed"};
      }
      cmd.act=null;
    }
  }
  // Commit before either seat advances so last-tick dodges are symmetric.
  if(!m.intermission && m.phase==="live")for(const f of m.players) {
    const input=inputs[f.slot];
    const pressing=readsGuard(m) && f.guardStart===m.tick && Object.hasOwn(commands,f.slot);
    if((input.act!=="dodge" && !pressing) || heldPiece(m,f.slot))continue;
    const p=nearest(m,f);
    const read=pressing && guardEvasion(m,f,p,input);
    const side=read?.side ?? weaveSide(m,f,p,input);
    if(!side)continue;
    const left=Math.ceil(moveAt(p.action,m.version).anticipationDuration*HZ)-p.age;
    f.stamina-=7;
    if(m.version>=39)f.activePressId=input.pressId??null;
    state(f,"dodge",left+9);
    f.guardContact={weave:true,side,attacker:p.slot,angle:Math.atan2(p.x-f.x,p.z-f.z),
      t:m.tick,impact:m.tick+left-1,force:0};
    if(read){
      f.guardContact.duck=read.duck;
      delete f.coverUntil;
      delete f.guardStep;
      input.guard=false;
    }
    if(m.version>=39){
      completeTransition(f);
      if(!read)inputReceipt(f,m.tick,input,"started","weave",{move:null,target:p.slot,actionInstance:f.actionInstance});
      f.activePressId=null;
    }
    input.act=null;
  }
  // Settle both seats before movement. The final escape tap beats a
  // simultaneous throw, including when the receiver is player two.
  if(liveStruggle(m) && !m.intermission && m.phase==="live")for(const f of m.players) {
    if(f.mode!=="held")continue;
    const owner=m.players[f.target],cmd=inputs[f.slot];
    if(owner?.mode!=="grip" || owner.target!==f.slot)continue;
    const reverse=cmd.act==="grapple" && (counterWindow(m,f,m.tick) ||
      (cmd.guard && (!linkedClinch(m)||f.switches<2) && counterOpen({...f,age:f.age+1}) && f.stamina>=counterCost(f)));
    if(reverse && !(f.breakout??resistance(m,f,"grip")).out) {
      // Give a paid reversal priority on the release tick in either seat.
      if(inputs[owner.slot].act)inputReceipt(owner,m.tick,inputs[owner.slot],"canceled","reversed");
      inputs[owner.slot].act=null;
      f.activePressId=cmd.pressId??null;
      if(counterWindow(m,f))performAction(m,f,owner,cmd);
      else {
        f.stamina-=counterCost(f);
        switchBehind(m,f,owner,f.switches+1);
        emit(m,"reversal",f,owner,"Switch behind · grip reversed");
      }
      inputReceipt(f,m.tick,cmd,"started","reversal",{move:"reversal",actionInstance:f.actionInstance});f.activePressId=null;
      cmd.act=null;
      continue;
    }
    const free=struggle(m,f,"grip",cmd);
    cmd.act=null;
    if(!free)continue;
    if(inputs[owner.slot].act)inputReceipt(owner,m.tick,inputs[owner.slot],"canceled","escaped");
    inputs[owner.slot].act=null;
    f.buffer=owner.buffer=null;
    ready(f);state(owner,"stun",21);
    f.stamina=Math.max(0,f.stamina-5);
    f.hype=Math.min(100,f.hype+4);
    emit(m,"reversal",f,owner,"Fought out of the grip");
  }
  initialGripContests(m,inputs,commands);
  const matPair=seatPair || pairedMat(m,inputs,freeMount);
  const paired=matPair | ((!matPair || m.players.length>2) &&
    !m.intermission && m.phase==="live" ? advanceCarries(m,inputs) : 0);
  beginExchange(m);
  for (const f of m.players) {
    if(paired & (1<<f.slot))continue;
    if (m.phase !== "live" || m.intermission) break;
    if(f.actionStartedAt===m.tick && f.dropHeight!=null)continue;
    if(f.actionStartedAt===m.tick && ropeControl(m) &&
       (f.mode==="whipped" || f.mode==="down" && f.cornerLanding))continue;
    // A later seat would otherwise spend the first flight and landing
    // tick twice, dropping rail support one frame before the break.
    if(f.actionStartedAt===m.tick && (responsive(m) || rearControl(m))){
      const allThrows=responsive(m);
      if(f.mode==="thrown" && (allThrows || f.rear))continue;
      if(f.mode==="down" && f.landed && m.events.some(e=>e.t===m.tick && e.defender===f.slot &&
         (e.type==="throw" && (allThrows || e.rear) || allThrows && e.type==="signature")))continue;
    }
    advance(m, f, nearest(m, f), inputs[f.slot],Object.hasOwn(commands,f.slot));
  }
  settleExchange(m,contactFrame,contact,terminal,(match,fatal)=>{
    if(reserveTicks(match) || match.options.mode==="training" || match.options.mode==="royale")return false;
    if(fatal.length!==match.players.filter(p=>!p.eliminated).length)return false;
    for(const {p} of fatal)if(p.mode!=="down")knockdown(match,p,2.2);
    end(match,null,"Double knockout");return true;
  });
  settleDecisions(m);
  if(m.phase==="live" && chaseLesson(m)) {
    const [a,b]=m.players;
    if(a.mode==="ready" && b.mode==="ready") {
      a.hype=100;
      if(a.age<=24) {
        b.x+=clamp(a.x+1.12-b.x,-.035,.035);
        b.z+=clamp(a.z-b.z,-.035,.035);
      }
    }
  }
  if(m.phase==="live" && m.options.mode==="training" && ["airborne","skycatch"].includes(m.options.drill)) {
    const [a,b]=m.players;
    if(a.mode==="ready" && b.mode==="ready" && a.age>0 && a.age<=24) {
      b.hp=b.poise=100;
      b.x+=clamp(a.x+1.12-b.x,-.035,.035);
      b.z+=clamp(a.z-b.z,-.035,.035);
    }
  }
  if (m.phase==="live" && m.options.mode==="training" &&
      ["mat","apron","thunder"].includes(m.options.drill) && m.players[0].mode==="ready" &&
      (m.players[1].mode==="ready" || m.players[1].matSafeUntil>m.tick))resetMatDrill(m);
  runIn(m,emit);
  if(!m.intermission && m.phase==="live")steerTie(m,inputs);
  resolveInside(m, inputs, emit, strikeDamage);
  resolveSnare(m, inputs);
  separate(m);
  for(const f of m.players) {
    surfaceStep(m,f,emit);
    const source=sceneryImpact(m,f,emit);
    if(!source)continue;
    if(f.mode==="whipped")state(f,"stun",31);
    else f.duration=Math.max(f.duration,f.age+18);
    terminal(m,source,f);
  }
  contain(m);
  clearLooseProps(m);
  advanceGait(m);
  if(m.race)scoreCard(m,end,contactZone);
  if (m.phase === "live" && m.options.format !== "brawl" && m.tick >= m.limit) {
    if (m.options.mode === "tag") {
      const health = m.players.map((p) => p.hp),
        margin = health[0] + health[2] - health[1] - health[3];
      end(
        m,
        margin === 0 ? null : m.players[margin > 0 ? 0 : 1],
        "Team time decision",
      );
    } else if (m.options.mode === "training") end(m, null, "Time expired");
    else if (timedFalls(m.options.format)) finishIronMan(m);
    else {
      const rank = m.players
        .filter((f) => !f.eliminated)
        .sort((a, b) => m.score[b.slot] - m.score[a.slot] || b.hp - a.hp);
      end(
        m,
        rank.length === 1 ||
          m.score[rank[0].slot] > m.score[rank[1].slot] ||
          rank[0].hp > rank[1].hp
          ? rank[0]
          : null,
        "Time decision",
      );
    }
  }
}
