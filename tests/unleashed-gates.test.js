import assert from "node:assert/strict";
import {test} from "node:test";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import matrix from "../docs/evidence/unleashed-gates.json" with {type:"json"};
import {evaluateUnleashed} from "../tools/check-unleashed-gates.mjs";

const commit="1234567890abcdef1234567890abcdef12345678";
const check=(gate,kind,outcome="pass")=>({gate,kind,outcome,
  observedAt:"2026-12-18T22:00:00Z",reference:"https://ci.example.test/report/1",summary:"Measured on the requested candidate"});
const receipt=evidence=>({schema:1,revision:commit,evidence});
const valid=()=>receipt(matrix.gates.flatMap(g=>g.requires.map(kind=>check(g.id,kind))));

test("an empty receipt leaves every required phase on HOLD",()=>{
  const r=evaluateUnleashed(matrix,commit);
  assert.equal(r.ready,false);assert.equal(r.passed,0);
  assert.deepEqual([...new Set(r.gates.map(g=>g.phase))],[0,1,2,3,4,5,6,7,8,9,10]);
  assert.ok(r.gates.every(g=>g.status==="missing"));
});

test("passing software cannot substitute for a physical device or production receipt",()=>{
  const r=evaluateUnleashed(matrix,commit,receipt([check("P0.baseline","automated"),check("P0.replay-release","automated")]));
  assert.deepEqual(r.gates.find(g=>g.id==="P0.baseline").missing,["device"]);
  assert.deepEqual(r.gates.find(g=>g.id==="P0.replay-release").missing,["production"]);
  assert.equal(r.ready,false);
});

test("a failed reciprocal review cannot be overruled by another passing kind",()=>{
  const input=valid();
  const row=input.evidence.find(e=>e.gate==="P6.fairness"&&e.kind==="automated");
  row.outcome="fail";
  const r=evaluateUnleashed(matrix,commit,input);
  assert.deepEqual(r.gates.find(g=>g.id==="P6.fairness").failed,["automated"]);
  assert.equal(r.ready,false);
  assert.equal(r.passed,r.total-1);
});

test("missing phases, stale revisions, duplicates and invalid references fail closed",()=>{
  assert.throws(()=>evaluateUnleashed({...matrix,gates:matrix.gates.filter(g=>g.phase!==10)},commit),/Every phase/);
  assert.throws(()=>evaluateUnleashed(matrix,commit,{...valid(),revision:"a".repeat(40)}),/revision mismatch/);
  const duplicate=check("P0.baseline","automated");
  assert.throws(()=>evaluateUnleashed(matrix,commit,receipt([duplicate,duplicate])),/Duplicate evidence/);
  assert.throws(()=>evaluateUnleashed(matrix,commit,receipt([{...duplicate,reference:"../private"}])),/out-of-scope/);
  assert.throws(()=>evaluateUnleashed(matrix,commit,receipt([check("P0.baseline","review")])),/out-of-scope/);
});

test("complete synthetic records pass the accounting rule without becoming real evidence",()=>{
  const r=evaluateUnleashed(matrix,commit,valid());
  assert.equal(r.passed,r.total);assert.equal(r.ready,true);
});

test("CLI distinguishes an unqualified candidate from broken invocation",()=>{
  const file=fileURLToPath(new URL("../tools/check-unleashed-gates.mjs",import.meta.url));
  const run=spawnSync(process.execPath,[file,"--revision",commit,"--json"],{encoding:"utf8"});
  assert.equal(run.status,1);assert.equal(JSON.parse(run.stdout).ready,false);
  const wrong=spawnSync(process.execPath,[file,"--revision","short"],{encoding:"utf8"});
  assert.equal(wrong.status,2);assert.match(wrong.stderr,/full lowercase/);
});
