// tests/combat-learning-host.test.js — Execute real main.js hooks with controlled host surfaces.
// DOM/arena/audio dependencies are fixtures; match, learning, recorder and replay are real.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createMatch, step } from "../src/simulation.js";
import { createLocalReplayCapture, createLocalReplayPlayback } from "../src/local-replays.js";
import { createLocalCombatLearning, combatLearningStorageKey } from "../src/combat-learning.js";
import { replayState } from "../src/replay-tape.js";
import { meshPolicy } from "../src/climb.js";
import { ringsidePolicy } from "../src/ringside-kit.js";
import { equipmentPolicy } from "../src/held-combat.js";
import { kineticMode, kineticPolicy } from "../src/kinetic-recovery.js";
import { guardPolicy } from "../src/guard-response.js";
import { portableStrikePolicy } from "../src/environment-moves.js";
import { gripPolicy } from "../src/grip-policy.js";
import { groundStrikePolicy } from "../src/ground-strikes.js";
import { floorStrikePolicy } from "../src/strike-context.js";
import { surfaceImpactPolicy } from "../src/surface-impact.js";
import { adrenalineDefaults } from "../src/adrenaline.js";

const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
function between(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, `missing host boundary ${start}`);
  return source.slice(a, b);
}
const setup = between("      const {localMat,...initialOptions}=selected;", "      await a.setCard(");
const prepare = new Function("env", `const {selected,options,saved,titleRun,outing,branch,presentation,settings,
  openRulesLesson,equipmentPolicy,meshPolicy,kineticMode,kineticPolicy,portableStrikePolicy,guardPolicy,
  groundStrikePolicy,ringsidePolicy,floorStrikePolicy,surfaceImpactPolicy,gripPolicy,combatLearning,
  createMatch,enableOpenRulesExhibition,createLocalReplayCapture,createLocalReplayPlayback,HighlightDesk,makeHighlightClip}=env;
  ${setup}
  return {game,gameOptions,capture,playback,learningContext};`);
const adopt = new Function("env", `const {game,capture,playback,learningContext,combatLearning}=env;
  let match,replayCapture,replayPlayback;
  ${between("      match = game;replayCapture=capture;replayPlayback=playback;", "      if(capture)recording=capture.changes;")}
  return match;`);
const advance = new Function("env", `const {match,cmd,step,replay,replayCapture,replayPlayback,combatLearning,frameStage,runtimeBoundary}=env;
  ${between("        const beforeStep=match.tick;", "        if(!replay && match.version>=39)observeLocalInput(match.players[0]);")}`);
const finishLearning = new Function("env", `const {replayed,online,takeover,combatLearning,m}=env;
  ${between("  const learned=(!replayed&&!online&&!takeover)?combatLearning.finish(m):null;", "  let finishedReplayId=null;")}
  return learned;`);

const card = { ids: ["chad", "gil"], mode: "singles", venue: "dome", format: "sprint", difficulty: "normal", seed: 17 };
const noop = () => {};
class FixtureDesk { rows = []; observe() {} }
function prepareEnv(learning, options = card, extra = {}) {
  return { selected: options, options, saved: null, titleRun: null, outing: null, branch: null, presentation: {},
    settings: { adrenaline: { enabled: false } }, openRulesLesson: { id: "open-rules" },
    equipmentPolicy: null, meshPolicy: null, kineticMode: () => false, kineticPolicy: null,
    portableStrikePolicy: null, guardPolicy: null, groundStrikePolicy: null, ringsidePolicy: null,
    floorStrikePolicy: null, surfaceImpactPolicy: null, gripPolicy: null, combatLearning: learning,
    createMatch, enableOpenRulesExhibition: noop, createLocalReplayCapture, createLocalReplayPlayback,
    HighlightDesk: FixtureDesk, makeHighlightClip: () => null, ...extra };
}

test("actual local host hooks record a finished bout, refresh the next card, and preserve replay", () => {
  let stored = null, writes = 0;
  const learning = createLocalCombatLearning({ read: () => stored, write: value => { stored = value; writes++; } });
  const prepared = prepare(prepareEnv(learning));
  const match = adopt({ ...prepared, combatLearning: learning });
  assert.equal(learning.status(match).active, true);
  assert.equal(match.options.cpuPolicy, "brain-v2-learning");
  const boundaries = { frameStage: (_name, fn) => fn(), runtimeBoundary: { stage: (_name, fn) => fn() } };
  for (let i = 0; i < 8000 && !match.result; i++) {
    const cmd = i % 60 === 0 ? { act: "punch" } : i % 60 === 30 ? { act: "kick" } : { guard: true };
    assert.equal(prepared.capture.record(match.tick, cmd), true);
    advance({ match, cmd, step, replay: null, replayCapture: prepared.capture,
      replayPlayback: null, combatLearning: learning, ...boundaries });
  }
  assert.ok(match.result, "real local bout must finish");
  const report = finishLearning({ m: match, replayed: false, online: false, takeover: null, combatLearning: learning });
  assert.ok(report.observed > 0, "the actual host step must forward CPU outcomes");
  assert.equal(writes, 1);
  assert.equal(stored.episodes.length, 1);
  const tape = prepared.capture.finish(match, { id: "learning-host", now: Date.now() });
  assert.ok(tape, "host options and authority must produce a verified command tape");
  assert.equal(tape.options.cpuPolicy, "brain-v2-learning");
  assert.equal(tape.options.cpuLearning.entries.length, 0, "first bout keeps its original empty snapshot");
  assert.equal(learning.prepare({ ...match.options, seed: 18 }).cpuLearning.entries[0].bouts, 1);

  const replay = createMatch(tape.options), playback = createLocalReplayPlayback(tape, replay, { now: () => tape.createdAt });
  learning.start(replay, { replay: true, humanSlots: [0] });
  while (!replay.result) {
    const cmd = playback.command(replay.tick);
    advance({ match: replay, cmd, step, replay: tape, replayCapture: null,
      replayPlayback: playback, combatLearning: learning, ...boundaries });
  }
  assert.equal(replayState(replay), replayState(match));
  assert.equal(finishLearning({ m: replay, replayed: true, online: false, takeover: null, combatLearning: learning }), null);
  assert.equal(writes, 1, "reconstruction must not feed back into local history");
});

test("ordinary current-policy gameplay executes a learned strike and replays the exact changed bout", () => {
  const liveCard = { ...card, format: "standard", difficulty: "hard", seed: 14 };
  const livePolicies = { meshPolicy, ringsidePolicy, equipmentPolicy, kineticMode, kineticPolicy,
    guardPolicy, portableStrikePolicy, gripPolicy, groundStrikePolicy, floorStrikePolicy, surfaceImpactPolicy };
  const history = { schema: 1, episodes: [{ id: "gil", difficulty: "hard",
    punch: { hit: 0, block: 12, miss: 0 }, kick: { hit: 12, block: 0, miss: 0 } }] };
  let writes = 0;
  const learning = createLocalCombatLearning({ read: () => history, write: () => { writes++; } });
  const coldLearning = createLocalCombatLearning();
  const prepared = prepare(prepareEnv(learning, liveCard, livePolicies));
  const coldPrepared = prepare(prepareEnv(coldLearning, liveCard, livePolicies));
  const match = adopt({ ...prepared, combatLearning: learning });
  const cold = adopt({ ...coldPrepared, combatLearning: coldLearning });
  const boundaries = { frameStage: (_name, fn) => fn(), runtimeBoundary: { stage: (_name, fn) => fn() } };
  let choice = null;
  while (!match.result && match.tick < 8000) {
    const tick = match.tick;
    const cmd = tick % 120 === 0 ? { act: "punch" } : tick % 120 === 60 ? { act: "kick" } : {};
    assert.equal(prepared.capture.record(tick, cmd), true);
    advance({ match, cmd, step, replay: null, replayCapture: prepared.capture,
      replayPlayback: null, combatLearning: learning, ...boundaries });
    if (!choice) {
      assert.equal(coldPrepared.capture.record(tick, cmd), true);
      advance({ match: cold, cmd, step, replay: null, replayCapture: coldPrepared.capture,
        replayPlayback: null, combatLearning: coldLearning, ...boundaries });
      const learned = match.players[1].cpuBrain?.learning;
      if (learned?.adjustments) choice = { ...learned.lastChoice,
        learnedAction: match.players[1].action, learnedKey: match.players[1].strikeKey,
        coldAction: cold.players[1].action, coldKey: cold.players[1].strikeKey };
    }
  }
  assert.ok(choice, "real bot proposals must reach the bounded policy through the host step");
  assert.deepEqual({ tick: choice.tick, from: choice.from, to: choice.to },
    { tick: 594, from: "punch", to: "kick" });
  assert.equal(choice.learnedKey, "K", "the learned command must start a real kick");
  assert.equal(choice.coldKey, "P", "the same unlearned card starts its original punch");
  assert.notEqual(choice.learnedAction, choice.coldAction);
  assert.ok(match.result, "the changed bout must finish through ordinary authority");
  const report = finishLearning({ m: match, replayed: false, online: false, takeover: null, combatLearning: learning });
  assert.ok(report.observed > 0);
  assert.ok(report.adjustments > 0);
  assert.equal(writes, 1);

  const tape = prepared.capture.finish(match, { id: "learning-live-choice", now: Date.now() });
  assert.ok(tape);
  const replay = createMatch(tape.options), playback = createLocalReplayPlayback(tape, replay, { now: () => tape.createdAt });
  learning.start(replay, { replay: true, humanSlots: [0] });
  while (!replay.result) {
    advance({ match: replay, cmd: playback.command(replay.tick), step, replay: tape,
      replayCapture: null, replayPlayback: playback, combatLearning: learning, ...boundaries });
  }
  assert.equal(replayState(replay), replayState(match));
  assert.deepEqual(replay.players[1].cpuBrain.learning, match.players[1].cpuBrain.learning);
  assert.equal(writes, 1, "replaying the learned choice cannot update its own future history");
});

function hostContext() {
  const elements = new Map(), overlays = [], saved = new Map();
  const node = () => ({ hidden: false, textContent: "", title: "", dataset: {}, style: {},
    classList: { remove: noop, toggle: noop }, append: noop, replaceChildren: noop });
  const $ = id => { if (!elements.has(id)) elements.set(id, node()); return elements.get(id); };
  const learning = createLocalCombatLearning({ write: value => saved.set("history", value) });
  const match = createMatch(learning.prepare(card));
  learning.start(match, { humanSlots: [0] });
  const context = vm.createContext({ $, combatLearning: learning, match, epoch: 7, pwa: { canNavigate: () => true },
    closeLocalReservations: noop, closeGym: noop, suspendCombatLiveness: noop,
    runtimeBoundary: { clear: noop }, optionalFeedback: { reset: noop }, visualAudit: null,
    gameplayEvidence: null, combatLiveness: null, openingPreparation: null,
    drawTiming: { resets: 0, reset() { this.resets++; } },
    music: { pause: noop }, crowd: { pause: noop }, muteEffects: noop, audioCtx: null,
    stopPresentation: noop, excursion: null, campaign: null, ws: null,
    saveGroundPosition: noop, ground: null, groundOwner: null, arenaWalk: null, arenaWalkCard: null,
    showing: null, Highlight: FixtureDesk, highlights: new FixtureDesk(), restoreOverlay: null,
    netPrevious: null, localPrevious: null, pendingImpact: null, pendingNeutral: false,
    seat: 0, eventsSeen: 0, story: null, takeover: null, chances: null, recording: [],
    strokeTimes: new Map(), poseLatencies: { reset: noop }, lastInput: "", replay: null,
    replayCapture: null, replayPlayback: null, resultReplayDeadline: null,
    credit: 0, paused: false, input: { clear: noop }, screen: "game", sound: false,
    arena: { retireCard: noop }, updateCard: noop,
    switchPage: page => { context.screen = page; },
    overlay: (...args) => overlays.push(args), label: (element, value) => element.textContent = value,
    navigator: { onLine: true }, setTimeout, clearTimeout });
  vm.runInContext([
    between("function retireCombatLearning()", "function paintHud(m = match)"),
    between("function beginView()", "function problem(e, token)"),
    between("function problem(e, token)", "async function play("),
    between("function leave()", "function cardCast("),
  ].join("\n"), context);
  vm.runInContext("paintCombatLearning(match)", context);
  return { context, learning, match, indicator: $("combat-learning-status"), overlays, saved, $ };
}

test("accepted navigation and leave retire old learning and clear its visible badge", () => {
  for (const call of ["beginView()", "leave()"]) {
    const h = hostContext();
    assert.equal(h.indicator.hidden, false);
    assert.equal(h.learning.status(h.match).active, true);
    vm.runInContext(call, h.context);
    assert.equal(h.context.drawTiming.resets, call === "beginView()" ? 1 : 0);
    assert.equal(h.indicator.hidden, true);
    assert.equal(h.indicator.textContent, "");
    assert.equal(h.learning.status(h.match).active, false);
    assert.equal(h.saved.size, 0, "an abandoned bout cannot be recorded as finished");
  }
});

test("refused navigation keeps the current learning card intact", () => {
  const h = hostContext();
  h.context.pwa.canNavigate = () => false;
  assert.equal(vm.runInContext("beginView()", h.context), null);
  assert.equal(h.context.drawTiming.resets, 0);
  assert.equal(h.learning.status(h.match).active, true);
  assert.equal(h.indicator.hidden, false);
});

test("current startup failure retires the badge; a stale failure cannot retire a newer card", () => {
  const h = hostContext();
  vm.runInContext("problem(new Error('old card'),6)", h.context);
  assert.equal(h.learning.status(h.match).active, true);
  vm.runInContext("problem(new Error('controlled load failure'),7)", h.context);
  assert.equal(h.learning.status(h.match).active, false);
  assert.equal(h.indicator.hidden, true);
  assert.equal(h.indicator.textContent, "");
  assert.equal(h.overlays.at(-1)[1], "Unable to start");
  assert.equal(h.saved.size, 0);
});

test("an online transition cannot retain or display the former local learning card", () => {
  const h = hostContext();
  h.context.drawTiming = null;
  vm.runInContext("beginView()", h.context);
  h.context.ws = { readyState: 1 };
  h.context.match = createMatch({ ...card, mode: "online" });
  vm.runInContext("paintCombatLearning(match)", h.context);
  assert.equal(h.indicator.hidden, true);
  assert.equal(h.learning.status(h.match).active, false);
  assert.equal(finishLearning({ m: h.context.match, replayed: false, online: true, takeover: null, combatLearning: h.learning }), null);
  assert.equal(h.saved.size, 0);
});

test("actual storage initialization reads the exact history namespace and catches denied storage", () => {
  const init = between("const combatLearning=createLocalCombatLearning({", "let mode = \"singles\"");
  const history = { schema: 1, episodes: [{ id: "gil", difficulty: "normal",
    punch: { hit: 0, block: 6, miss: 0 }, kick: { hit: 6, block: 0, miss: 0 } }] };
  const calls = [];
  const context = vm.createContext({ createLocalCombatLearning, combatLearningStorageKey,
    storage: { get: () => true }, localStorage: {
      getItem: key => { calls.push(key); return JSON.stringify(history); }, setItem: noop,
    } });
  vm.runInContext(init, context);
  const learning = vm.runInContext("combatLearning", context);
  assert.deepEqual(calls, ["ringfall2.combat-learning-v1"]);
  assert.equal(learning.prepare(card).cpuLearning.entries[0].bouts, 1);
  const denied = vm.createContext({ createLocalCombatLearning, combatLearningStorageKey,
    storage: { get: () => true }, localStorage: { getItem: () => { throw Error("denied"); }, setItem: noop } });
  vm.runInContext(init, denied);
  assert.equal(vm.runInContext("combatLearning.status().persistence", denied), "memory-only");
});

test("ordinary Rematch refreshes learning while preserving recorded rules; Same seed stays pinned", () => {
  const segment = between("    if (!campaign)\n      actions.push([replay?.demo?\"Try the switch\":\"Rematch\"", "    if (replay?.demo) actions.push([\"Watch again\"");
  const makeActions = new Function("env", `const {m,campaign,replay,story,excursion,play,crypto,overlay,restoreOverlay,document,$,displayName}=env;
    const actions=[]; ${segment} return actions;`);
  const episode = { id: "gil", difficulty: "normal",
    punch: { hit: 0, block: 6, miss: 0 }, kick: { hit: 6, block: 0, miss: 0 } };
  for (const adrenaline of [undefined, { ...adrenalineDefaults, enabled: false }]) {
    const originalLearning = createLocalCombatLearning({ read: () => ({ schema: 1, episodes: [episode] }) });
    const learning = createLocalCombatLearning({ read: () => ({ schema: 1, episodes: [episode, episode] }) });
    const m = createMatch(originalLearning.prepare({ ...card, ...(adrenaline ? { adrenaline } : {}) }));
    const originalSnapshot = structuredClone(m.options.cpuLearning);
    m.result = { winner: 0, method: "Pinfall" };
    const calls = [], overlays = [];
    const actions = makeActions({ m, campaign: null, replay: null, excursion: null,
      story: { adjustment: () => "angle", rows: () => [] }, play: (...args) => calls.push(args),
      crypto: { getRandomValues: data => { data[0] = 99; return data; } }, overlay: (...args) => overlays.push(args),
      restoreOverlay: noop, displayName: fighter => fighter.id,
      document: { createElement: () => ({ style: {} }) }, $: () => ({ append: noop }) });
    actions.find(([name]) => name === "Rematch")[1]();
    assert.equal(calls[0][0].seed, 99);
    assert.equal(calls[0][5].recordedBooking, true);
    assert.equal(calls[0][5].refreshLearning, true);
    actions.find(([name]) => name === "Timeline")[1]();
    overlays.at(-1)[3].find(([name]) => name === "Same seed")[1]();
    assert.equal(calls[1][0], m.options);
    assert.equal(calls[1][5].recordedBooking, true);
    assert.equal(calls[1][5].refreshLearning, undefined);

    const prepared = calls.map(args => prepare(prepareEnv(learning, args[0], {
      presentation: args[5], settings: { adrenaline: { ...adrenalineDefaults } },
    })));
    assert.equal(prepared[0].learningContext.recorded, false);
    assert.equal(prepared[0].game.options.cpuLearning.entries[0].bouts, 2,
      "actual rematch preparation must replace the prior learning snapshot");
    assert.equal(prepared[1].learningContext.recorded, true);
    assert.deepEqual(prepared[1].game.options.cpuLearning, originalSnapshot);
    assert.equal(prepared[1].game.options.seed, m.options.seed);
    for (const { game, gameOptions } of prepared) {
      assert.equal(Object.hasOwn(gameOptions, "adrenaline"), !!adrenaline);
      assert.equal(Object.hasOwn(game.options, "adrenaline"), !!adrenaline);
      if (adrenaline) assert.deepEqual(game.options.adrenaline, adrenaline);
      assert.equal(game.version, m.version);
      assert.equal(game.options.format, m.options.format);
      assert.equal(game.options.difficulty, m.options.difficulty);
      assert.equal(game.options.difficultyTable, m.options.difficultyTable);
    }
    assert.deepEqual(m.options.cpuLearning, originalSnapshot, "starting either follow-up cannot rewrite the original bout");
  }
});

test("hidden local play pauses without finishing or discarding the current learning card", () => {
  const h = hostContext();
  let listener;
  h.context.document = { hidden: true, addEventListener: (_name, callback) => { listener = callback; } };
  h.context.releaseRoomInput = noop;
  h.context.pause = () => { h.context.paused = true; };
  vm.runInContext(between('document.addEventListener("visibilitychange", () => {', '// Gym matches are local'), h.context);
  listener();
  assert.equal(h.context.paused, true);
  assert.equal(h.learning.status(h.match).active, true);
  assert.equal(h.saved.size, 0);
  assert.equal(h.learning.status(h.match).observed, 0);
});
