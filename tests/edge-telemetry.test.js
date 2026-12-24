// tests/edge-telemetry.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "../edge/worker.js";
import { FightLab } from "../edge/fight-lab.js";
import { AdmissionLedger, admissionLimits } from "../edge/admission.js";
import { normalizeTelemetryRecord, telemetryMaxBytes } from "../edge/telemetry-policy.js";
import { archetypeOf } from "../src/cpu-personalities.js";
import { currentRules } from "../src/league.js";
import { createMatch, step } from "../src/simulation.js";
import { buildMatchRecord, createTelemetryAggregate, absorbRecord, TELEMETRY_SCHEMA } from "../src/match-telemetry.js";

const url = "https://ring.test/api/fight-lab/telemetry";
function record() {
  return {schema: TELEMETRY_SCHEMA, v: 1, rules: currentRules, difficulty: "normal",
    lengthTicks: 3600, result: {winner: 0}, fighters: ["chad", "dale"].map((id, slot) => ({
      slot, id, archetype: archetypeOf(id).key, control: "cpu",
      stats: {attempts: {jab: 3}, env: 1, taunts: 1, signatures: 1, dives: 0},
    }))};
}
function memory() {
  const data = new Map();
  return {data, alarm: null,
    get: async key => structuredClone(data.get(key)),
    put: async (key, value) => {
      for (const [name, entry] of typeof key === "string" ? [[key, value]] : Object.entries(key))
        data.set(name, structuredClone(entry));
    },
    getAlarm: async function () {return this.alarm;},
    setAlarm: async function (at) {this.alarm = at;},
  };
}
const post = (value, headers = {}) => new Request(url, {method: "POST",
  headers: {origin: "https://ring.test", "content-type": "application/json", ...headers},
  body: JSON.stringify(value)});
function bindings(status = 200) {
  const calls = {admission: [], lab: []};
  return {calls, env: {
    LADDER: {idFromName: name => name, get: () => ({fetch: async (_url, options) => {
      calls.admission.push(JSON.parse(options.body));
      return Response.json({accepted: status === 200}, {status,
        headers: status === 429 ? {"Retry-After": "60"} : {}});
    }})},
    LAB: {idFromName: name => name, get: () => ({fetch: async (_url, options) => {
      calls.lab.push(JSON.parse(options.body));
      return new Response(null, {status: 204});
    }})},
  }};
}

test("telemetry accepts current singles, three-seat royale and tag records while copying only aggregate fields", () => {
  for (const [mode, ids] of [["singles", ["chad", "dale"]], ["royale", ["chad", "dale", "nova"]],
    ["tag", ["chad", "dale", "nova", "gil"]]]) {
    const match = createMatch({mode, ids, seed: 17});
    for (let i = 0; i < 180; i++) step(match);
    const source = buildMatchRecord(match);
    source.privateText = "never persist this field";
    const normalized = normalizeTelemetryRecord(source);
    assert.ok(normalized, mode);
    assert.equal(normalized.fighters.length, ids.length);
    assert.equal(JSON.stringify(normalized).includes("never persist"), false);
    assert.notEqual(normalized.fighters[0].stats, source.fighters[0].stats);
    const aggregate = absorbRecord(createTelemetryAggregate(), normalized);
    assert.equal(aggregate.matches, 1);
    assert.ok(Number.isFinite(aggregate.byTier.normal.spots));
  }
});

test("telemetry rejects unbounded or malformed aggregation namespaces and counters", () => {
  const mutations = [
    r => {r.difficulty = "__proto__";},
    r => {r.rules--;},
    r => {r.fighters[0].archetype = "constructor";},
    r => {r.fighters[0].id = "toString";},
    r => {r.fighters[1].slot = 0;},
    r => {r.fighters.push(r.fighters[0]);},
    r => {r.fighters[0].stats.env = -1;},
    r => {r.fighters[0].stats.taunts = "1";},
    r => {r.fighters[0].stats.dives = Infinity;},
    r => {delete r.fighters[0].stats.signatures;},
    r => {r.fighters[0].stats.attempts = Array(5).fill(1);},
    r => {r.fighters[0].stats.attempts = Object.fromEntries(Array.from({length: 241}, (_, i) => ["move_" + i, 1]));},
    r => {r.fighters[0].stats.attempts = {constructor: 1};},
    r => {r.fighters[0].stats.attempts = {["x".repeat(97)]: 1};},
    r => {r.fighters[0].control = "owner";},
    r => {r.result = {winner: 12};},
  ];
  for (const mutate of mutations) {
    const value = record(); mutate(value);
    assert.equal(normalizeTelemetryRecord(value), null, mutate.toString());
  }
  assert.equal(normalizeTelemetryRecord(null), null);
});

test("public telemetry applies origin, JSON, streamed byte and schema checks before forwarding", async () => {
  const {calls, env} = bindings();
  assert.equal((await worker.fetch(post(record(), {origin: "https://elsewhere.test"}), env)).status, 403);
  assert.equal((await worker.fetch(post(record(), {"content-type": "text/plain"}), env)).status, 415);
  assert.equal((await worker.fetch(post({...record(), difficulty: "unknown"}), env)).status, 400);
  let canceled = false;
  const body = new ReadableStream({start(controller) {
    controller.enqueue(new Uint8Array(telemetryMaxBytes + 1));
  }, cancel() {canceled = true;}});
  const oversized = new Request(url, {method: "POST", duplex: "half", body,
    headers: {origin: "https://ring.test", "content-type": "application/json", "content-length": "1"}});
  assert.equal((await worker.fetch(oversized, env)).status, 413);
  assert.equal(canceled, true);
  assert.deepEqual(calls, {admission: [], lab: []});
  const value = record(); value.privateText = "discard me";
  assert.equal((await worker.fetch(post(value), env)).status, 204);
  assert.equal(calls.admission[0].kind, "telemetry");
  assert.match(calls.admission[0].source, /^[a-f0-9]{64}$/);
  assert.deepEqual(calls.lab, [normalizeTelemetryRecord(value)]);
});

test("telemetry denial preserves Retry-After and never reaches the lab", async () => {
  const {calls, env} = bindings(429);
  const response = await worker.fetch(post(record()), env);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal(calls.lab.length, 0);
  const db = new DatabaseSync(":memory:");
  try {
    const ledger = new AdmissionLedger({sql: {exec(sql, ...values) {
      const rows = db.prepare(sql).all(...values);
      return {toArray: () => rows};
    }}, transactionSync: fn => fn()});
    const request = {action: "consume", source: "a".repeat(64), kind: "telemetry"};
    for (let i = 0; i < admissionLimits.telemetry.count; i++) assert.equal(ledger.apply(request, 1).status, 200);
    assert.equal(ledger.apply(request, 1).status, 429);
    assert.equal(ledger.apply(request, admissionLimits.telemetry.ms).status, 200);
  } finally {db.close();}
});

test("client submissions cannot change scheduled or historical evidence and proposals", async () => {
  const storage = memory(), lab = new FightLab({storage});
  const trusted = {matches: 7, flags: []}, proposal = {version: "kept-proposal"};
  await storage.put("evaluated-telemetry-report-v1", trusted);
  await storage.put("evaluated-telemetry-proposal-v1", proposal);
  await storage.put("telemetry", {historical: "retained mixed records"});
  await storage.put("telemetry-report", {matches: 999});
  const value = record(); value.privateText = "do not retain";
  const response = await lab.fetch(new Request("https://lab/telemetry", {method: "POST",
    headers: {"content-type": "application/json"}, body: JSON.stringify(value)}));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const current = await (await lab.fetch(new Request("https://lab/telemetry"))).json();
  assert.equal(current.source, "scheduled-evaluations");
  assert.deepEqual(current.report, trusted);
  assert.deepEqual(current.proposal, proposal);
  assert.equal(current.submitted.source, "unverified-client");
  assert.equal(current.submitted.report.matches, 1);
  assert.deepEqual(await storage.get("telemetry"), {historical: "retained mixed records"});
  assert.deepEqual(await storage.get("telemetry-report"), {matches: 999});
  assert.equal(JSON.stringify([...storage.data]).includes("do not retain"), false);
});

test("the Durable Object repeats body and schema bounds before any storage write", async () => {
  const storage = memory(), lab = new FightLab({storage});
  for (const [body, status] of [["x".repeat(telemetryMaxBytes + 1), 413], ["{}", 400]]) {
    assert.equal((await lab.fetch(new Request("https://lab/telemetry", {method: "POST", body,
      headers: {"content-type": "application/json"}}))).status, status);
    assert.equal(storage.data.size, 0);
  }
});

test("evaluation checkpoint failure cannot commit a card without its report and retries count once", async () => {
  const storage = memory(), lab = new FightLab({storage});
  const aggregate = absorbRecord(createTelemetryAggregate(), record());
  const card = {at: 0, rules: currentRules, telemetry: aggregate};
  const put = storage.put; let fail = true, commits = 0;
  await put("evaluated-telemetry-proposal-v1", {version: "obsolete-proposal"});
  storage.put = async (key, value) => {
    if (typeof key !== "string" && Object.hasOwn(key, "cards")) {
      assert.ok(Object.hasOwn(key, "evaluated-telemetry-v1"));
      assert.ok(Object.hasOwn(key, "evaluated-telemetry-report-v1"));
      assert.ok(Object.hasOwn(key, "evaluated-telemetry-proposal-v1"));
      if (fail) {fail = false; throw Error("Injected atomic checkpoint failure");}
      commits++;
    }
    return put(key, value);
  };
  await assert.rejects(lab.saveEvaluation(card, []), /Injected atomic checkpoint failure/);
  assert.equal(await storage.get("cards"), undefined);
  assert.equal(await storage.get("evaluated-telemetry-v1"), undefined);
  assert.equal(await storage.get("evaluated-telemetry-report-v1"), undefined);
  await lab.saveEvaluation(card, []);
  assert.equal((await storage.get("cards")).length, 1);
  assert.equal((await storage.get("evaluated-telemetry-v1")).matches, 1);
  assert.equal((await storage.get("evaluated-telemetry-report-v1")).matches, 1);
  assert.equal(await storage.get("evaluated-telemetry-proposal-v1"), null);
  await lab.update(0);
  assert.equal(commits, 1, "A repeated completed cycle does not fold telemetry twice");
  assert.equal((await storage.get("evaluated-telemetry-v1")).matches, 1);
});
