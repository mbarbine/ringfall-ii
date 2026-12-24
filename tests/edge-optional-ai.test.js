// tests/edge-optional-ai.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { optionalAiRun } from "../edge/optional-ai.js";
import { forgePersona } from "../edge/persona-forge.js";
import { FightLab } from "../edge/fight-lab.js";
import { CornerCoach } from "../edge/corner.js";
import { lessons } from "../src/corner.js";

function memory() {
  const data = new Map();
  return {data, alarm: null,
    get: async key => structuredClone(data.get(key)),
    put: async (key, value) => {data.set(key, structuredClone(value));},
    getAlarm: async function () {return this.alarm;},
    setAlarm: async function (at) {this.alarm = at;},
  };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => {resolve = done; reject = fail;});
  return {promise, resolve, reject};
}

test("optional inference deadlines return fallback eligibility and retain a one-call cap until settlement", async () => {
  const pending = deferred(); let calls = 0;
  const ai = {run: () => {calls++; return pending.promise;}};
  assert.equal(await optionalAiRun(ai, "model", {}, 10), null);
  assert.equal(await optionalAiRun(ai, "model", {}, 10), null);
  assert.equal(calls, 1, "A timed-out provider call is not assumed canceled");
  pending.resolve({response: "late"});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(await optionalAiRun(ai, "model", {}, 10), {response: "late"});
  assert.equal(calls, 2);
});

test("optional inference handles rejection and clears its in-flight ownership", async () => {
  let calls = 0;
  const ai = {run: async () => {if (++calls === 1) throw Error("offline"); return {response: "ready"};}};
  assert.equal(await optionalAiRun(ai, "model", {}, 10), null);
  assert.deepEqual(await optionalAiRun(ai, "model", {}, 10), {response: "ready"});
  assert.equal(await optionalAiRun(undefined, "model", {}, 10), null);
});

test("concurrent persona requests coalesce and reuse the exact saved note", async () => {
  const storage = memory(), pending = deferred(), started = deferred(); let calls = 0;
  const env = {AI: {run: () => {calls++; started.resolve(); return pending.promise;}}};
  const first = forgePersona(env, storage, "chad"), second = forgePersona(env, storage, "chad");
  await started.promise;
  pending.resolve({response: "Chad presses forward through the opening exchange and trusts his hook."});
  const [a, b] = await Promise.all([first, second]);
  assert.deepEqual(a, b);
  assert.equal(a.source, "Workers AI");
  assert.equal(calls, 1);
  assert.deepEqual(await forgePersona(env, storage, "chad"), a);
  assert.equal(calls, 1);
  for(const id of ["toString", "constructor", "__proto__", "unknown"])
    assert.equal(await forgePersona(env, storage, id), null);
  assert.equal(calls, 1, "Only real roster identities can trigger note inference");
});

test("a pending persona cannot block Fight Lab health reads or scheduled-work admission", async () => {
  const storage = memory(), pending = deferred(), started = deferred();
  const lab = new FightLab({storage}, {AI: {run: () => {started.resolve(); return pending.promise;}}});
  let completed = false;
  const note = lab.fetch(new Request("https://lab/persona?fighter=chad")).finally(() => {completed = true;});
  await started.promise;
  let timer;
  try {
    const response = await Promise.race([lab.fetch(new Request("https://lab/current")),
      new Promise((_, reject) => {timer = setTimeout(() => reject(Error("Optional AI held the lab queue")), 250);})]);
    assert.equal(response.status, 200);
    assert.equal(completed, false);
    assert.ok(storage.alarm > 0, "The lab bootstraps while its optional note remains pending");
  } finally {clearTimeout(timer); pending.resolve({response: "Chad keeps the pace high and relies on his hook throughout the exchange."});}
  assert.equal((await (await note).json()).source, "Workers AI");
});

test("coaching returns an authored note after the deadline and late inference cannot replace it", async () => {
  const storage = memory(), pending = deferred(); let calls = 0;
  const coach = new CornerCoach({storage}, {AI: {run: () => {calls++; return pending.promise;}}});
  const request = () => new Request("https://ring.test/api/corner?lesson=combos");
  const [a, b] = await Promise.all([coach.fetch(request()), coach.fetch(request())]);
  const expected = {lesson: "combos", source: "Playbook", text: lessons.combos.tip};
  assert.deepEqual(await a.json(), expected);
  assert.deepEqual(await b.json(), expected);
  assert.equal(calls, 1);
  pending.resolve({response: "2"});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(await (await coach.fetch(request())).json(), expected);
  assert.equal(calls, 1);
});
