// tests/combat-motion-review-host.test.js — Run the real result-to-Motion-Lab handoff.
// DOM/navigation and the durable store are fixtures; replay validation and retention are real.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createMatch, step } from "../src/simulation.js";
import { createReplayRecorder, replayAvailable, migrateLegacyReplay } from "../src/replay-tape.js";
import { createReplayLibrary } from "../src/replay-library.js";

const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const start = source.indexOf("async function reviewRetainedMotion(id,at=null,ready=null){");
const end = source.indexOf("let focusUntil = 0", start);
assert.ok(start >= 0 && end > start, "Motion Lab handoff must remain wired in the host");
const reviewSource = source.slice(start, end);
const time = 1000000;
const card = { ids: ["chad", "gil"], mode: "singles", venue: "dome", format: "sprint", difficulty: "normal", seed: 17 };

function completedTape() {
  const match = createMatch(card), recorder = createReplayRecorder(card, match);
  for (let i = 0; i < 8000 && !match.result; i++) {
    const cmd = i % 60 === 0 ? { act: "punch" } : i % 60 === 30 ? { act: "kick" } : { guard: true };
    assert.equal(recorder.record(match.tick, cmd), true);
    step(match, { 0: cmd });
  }
  assert.ok(match.result, "fixture must be an actual completed singles bout");
  return recorder.finish(match, { id: "motion-review", now: time });
}
const tape = completedTape();

function memoryStore() {
  const rows = new Map();
  return {
    rows,
    async put(value) {
      if (rows.has(value.id)) return JSON.stringify(rows.get(value.id)) === JSON.stringify(value);
      rows.set(value.id, structuredClone(value));
      return true;
    },
    async get(id, now) {
      const row = rows.get(id);
      if (row && !replayAvailable(row, now)) { rows.delete(id); return null; }
      return row ?? null;
    },
  };
}
function host(replayLibrary, { canNavigate = () => true } = {}) {
  const locations = [], overlays = [], calls = [], back = () => {}, leave = () => {};
  const context = vm.createContext({ epoch: 7, restoreOverlay: back, replayLibrary: {
    async get(id) { const result = await replayLibrary.get(id); calls.push(["get", id, result]); return result; },
    async save(value) { calls.push(["save", value]); return replayLibrary.save(value); },
  }, pwa: { canNavigate }, location: { assign: value => locations.push(value) },
  URLSearchParams, leave, overlay: (...args) => overlays.push(args) });
  vm.runInContext(reviewSource, context);
  return { context, locations, overlays, calls, back, leave,
    review: id => context.reviewRetainedMotion(id) };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test("result review durably retains the exact tape and navigates with its unchanged identity", async () => {
  const store = memoryStore(), library = createReplayLibrary({ store, now: () => time + 100, maxRules: 39 });
  assert.deepEqual(await library.save(tape), { durable: true });
  const before = JSON.stringify(store.rows.get(tape.id)), h = host(library);
  await h.review(tape.id);
  assert.deepEqual(h.locations, ["/motion-lab?replay=motion-review"]);
  assert.equal(h.overlays.length, 0);
  const read = h.calls.find(row => row[0] === "get")[2], saved = h.calls.find(row => row[0] === "save")[1];
  assert.equal(saved, read, "handoff must save the same validated object returned by get");
  assert.equal(JSON.stringify(saved), before);
  assert.equal(JSON.stringify(store.rows.get(tape.id)), before, "review cannot restamp the retention deadline");
  assert.equal(saved.createdAt, tape.createdAt);
  assert.equal(saved.expiresAt, tape.expiresAt);
});

test("a real memory-only recording stays in the current tab and reports the retention failure", async () => {
  const fail = async () => { throw Error("quota denied"); };
  const library = createReplayLibrary({ store: { put: fail, get: fail }, now: () => time + 100, maxRules: 39 });
  assert.deepEqual(await library.save(tape), { durable: false });
  const h = host(library);
  await h.review(tape.id);
  assert.deepEqual(h.locations, []);
  assert.equal(h.overlays.at(-1)[1], "Review unavailable");
  assert.match(h.overlays.at(-1)[2], /could not retain|could not be retained/);
  assert.equal((await library.get(tape.id)).expiresAt, tape.expiresAt);
  assert.equal(h.overlays.at(-1)[3][0][1], h.back);
  assert.equal(h.overlays.at(-1)[3].at(-1)[1], h.leave);
});

test("expired and unsupported recordings cannot be saved or opened in Motion Lab", async () => {
  let now = time;
  const store = memoryStore(), library = createReplayLibrary({ store, now: () => now, maxRules: 39 });
  await library.save(tape);
  now = tape.expiresAt;
  const expired = host(library);
  await expired.review(tape.id);
  assert.equal(expired.calls.filter(row => row[0] === "save").length, 0);
  assert.deepEqual(expired.locations, []);
  assert.equal(expired.overlays.at(-1)[1], "Review unavailable");
  assert.equal(store.rows.size, 0);

  for (const [v, mode, ids] of [[38, "singles", ["chad", "gil"]],
    [39, "training", ["chad", "gil"]], [39, "tag", ["chad", "gil", "dale", "sonny"]]]) {
    const unsupported = migrateLegacyReplay({ v, options: { ...card, mode, ids }, changes: [[0, {}]] }, time);
    const other = createReplayLibrary({ store: memoryStore(), now: () => time, maxRules: 39 });
    await other.save(unsupported);
    const h = host(other);
    await h.review(unsupported.id);
    assert.equal(h.calls.filter(row => row[0] === "save").length, 0);
    assert.deepEqual(h.locations, []);
    assert.match(h.overlays.at(-1)[2], /unexpired.*singles/);
  }
});

test("a migrated rules-39 singles legacy tape cannot advertise verified bout review", async () => {
  const legacy = migrateLegacyReplay({ v: tape.v, options: tape.options, changes: tape.changes }, time);
  assert.equal(legacy.schema, 1);
  assert.equal(legacy.kind, "legacy-replay");
  assert.equal(legacy.v, 39);
  assert.equal(legacy.options.mode, "singles");
  assert.equal(legacy.options.ids.length, 2);
  const store = memoryStore(), library = createReplayLibrary({ store, now: () => time + 100, maxRules: 39 });
  assert.deepEqual(await library.save(legacy), { durable: true });
  const before = JSON.stringify(store.rows.get(legacy.id)), h = host(library);
  await h.review(legacy.id);
  assert.equal(h.calls.filter(row => row[0] === "get").length, 1);
  assert.equal(h.calls.filter(row => row[0] === "save").length, 0);
  assert.deepEqual(h.locations, []);
  assert.equal(h.overlays.at(-1)[1], "Review unavailable");
  assert.match(h.overlays.at(-1)[2], /unexpired.*singles/);
  assert.equal(h.overlays.at(-1)[3][0][1], h.back);
  assert.equal(h.overlays.at(-1)[3].at(-1)[1], h.leave);
  assert.equal(JSON.stringify(store.rows.get(legacy.id)), before,
    "refusing Motion Lab must preserve the legacy tape and its original deadline");
});

test("rejected reads and saves show a recoverable message without navigating", async () => {
  for (const stage of ["read", "save"]) {
    const h = host({
      get: async () => { if (stage === "read") throw Error("unavailable"); return tape; },
      save: async () => { throw Error("identity conflict"); },
    });
    await h.review(tape.id);
    assert.deepEqual(h.locations, []);
    assert.equal(h.overlays.at(-1)[1], "Review unavailable");
    assert.match(h.overlays.at(-1)[2], /expired or could not be saved/);
  }
});

test("a superseded asynchronous read cannot save, navigate or overwrite the new view", async () => {
  const read = deferred();
  let writes = 0;
  const h = host({ get: () => read.promise, save: async () => { writes++; return { durable: true }; } });
  const pending = h.review(tape.id);
  h.context.epoch++;
  read.resolve(tape);
  await pending;
  assert.equal(writes, 0);
  assert.deepEqual(h.locations, []);
  assert.deepEqual(h.overlays, []);
});

test("a superseded asynchronous save cannot navigate or overwrite the new view", async () => {
  for (const result of ["durable", "memory", "failure"]) {
    const save = deferred(), started = deferred();
    const h = host({ get: async () => tape, save: () => { started.resolve(); return save.promise; } });
    const pending = h.review(tape.id);
    await started.promise;
    h.context.epoch++;
    if (result === "failure") save.reject(Error("unavailable"));
    else save.resolve({ durable: result === "durable" });
    await pending;
    assert.deepEqual(h.locations, []);
    assert.deepEqual(h.overlays, []);
  }
});

test("a navigation admission lock preserves the result even after successful retention", async () => {
  const store = memoryStore(), library = createReplayLibrary({ store, now: () => time, maxRules: 39 });
  await library.save(tape);
  const h = host(library, { canNavigate: () => false });
  await h.review(tape.id);
  assert.deepEqual(h.locations, []);
  assert.match(h.overlays.at(-1)[2], /pending app update or offline operation/);
  assert.equal(h.overlays.at(-1)[3][0][1], h.back);
  assert.equal(store.rows.get(tape.id).expiresAt, tape.expiresAt);
});

test("expiry while persistence is pending cannot launch a separate Motion Lab page", async () => {
  let now = time;
  const store = memoryStore(), library = createReplayLibrary({ store, now: () => now, maxRules: 39 });
  await library.save(tape);
  now = tape.expiresAt - 1;
  const put = deferred(), started = deferred();
  store.put = () => { started.resolve(); return put.promise; };
  const h = host(library), pending = h.review(tape.id);
  await started.promise;
  now = tape.expiresAt;
  put.resolve(true);
  await pending;
  assert.deepEqual(h.locations, []);
  assert.equal(await library.get(tape.id), null);
  assert.equal(h.overlays.at(-1)[1], "Review unavailable");
  assert.doesNotMatch(h.overlays.at(-1)[2], /replay remains available/i,
    "an expired recording must not be described as still available in this tab");
});

test("a tap during the result write waits and carries only an in-range highlight tick",async()=>{
  const store=memoryStore(),library=createReplayLibrary({store,now:()=>time+100,maxRules:39});
  const h=host(library),pending=deferred();
  const nav=h.context.reviewRetainedMotion(tape.id,1,pending.promise);
  assert.deepEqual(h.calls,[]);
  await library.save(tape);
  pending.resolve();
  await nav;
  await h.context.reviewRetainedMotion(tape.id,tape.through+1);
  assert.deepEqual(h.locations,["/motion-lab?replay=motion-review&at=1","/motion-lab?replay=motion-review"]);
});
