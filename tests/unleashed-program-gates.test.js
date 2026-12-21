// tests/unleashed-program-gates.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import charter from '../docs/evidence/unleashed-gates.json' with {type:'json'};
import extension from '../docs/evidence/unleashed-program-gates.json' with {type:'json'};
import {evaluateUnleashed,evaluateProgram} from '../tools/check-unleashed-gates.mjs';
import {parseQualificationArgs,qualificationPlan} from '../tools/qualification-plan.mjs';
const revision='a'.repeat(40);
const row=(gate,kind,outcome='pass')=>({gate,kind,outcome,observedAt:'2026-12-21T00:00:00Z',reference:'test-results/example.json',summary:'Synthetic accounting fixture, not evidence'});
const evidence=matrix=>matrix.gates.flatMap(g=>g.requires.map(k=>row(g.id,k)));
const receipt=evidence=>({schema:1,revision,evidence});
test('program preserves all original 38 groups and adds 24 without awarding credit',()=>{
 const old=evaluateUnleashed(charter,revision),r=evaluateProgram(charter,extension,revision);
 assert.equal(old.total,38);assert.equal(r.total,62);assert.equal(r.passed,0);assert.equal(r.ready,false);
 assert.deepEqual(r.gates.slice(0,38),old.gates);
 assert.deepEqual([...new Set(r.gates.map(x=>x.phase))],Array.from({length:21},(_,i)=>i));
});
test('a complete charter receipt cannot qualify the expanded program',()=>{
 const r=evaluateProgram(charter,extension,revision,receipt(evidence(charter)));
 assert.equal(r.passed,38);assert.equal(r.ready,false);assert.ok(r.gates.slice(38).every(x=>x.status==='missing'));
});
test('full synthetic receipt passes accounting only; omitted device and failed production hold',()=>{
 const complete=[...evidence(charter),...evidence(extension)];
 assert.equal(evaluateProgram(charter,extension,revision,receipt(complete)).ready,true);
 const modified=complete.filter(x=>!(x.gate==='P20.sustained-play'&&x.kind==='device')).map(x=>x.gate==='P20.production-rollback'&&x.kind==='production'?{...x,outcome:'fail'}:x);
 const r=evaluateProgram(charter,extension,revision,receipt(modified));
 assert.equal(r.ready,false);assert.equal(r.passed,60);
 assert.deepEqual(r.gates.find(x=>x.id==='P20.sustained-play').missing,['device']);
 assert.deepEqual(r.gates.find(x=>x.id==='P20.production-rollback').failed,['production']);
});
test('supplement cannot overwrite an original phase, omit a phase or duplicate a gate',()=>{
 for(const gates of [extension.gates.filter(g=>g.phase!==19),[...extension.gates,charter.gates[0]],[...extension.gates,extension.gates[0]]])
  assert.throws(()=>evaluateProgram(charter,{...extension,gates},revision));
 assert.throws(()=>evaluateProgram({...charter,gates:charter.gates.filter(g=>g.phase!==0)},extension,revision),/Every phase/);
});
test('stale, duplicate and out-of-scope receipts fail closed across scopes',()=>{
 const e=row('P20.production-rollback','production');
 assert.throws(()=>evaluateProgram(charter,extension,revision,{...receipt([]),revision:'b'.repeat(40)}),/revision mismatch/);
 assert.throws(()=>evaluateProgram(charter,extension,revision,receipt([e,e])),/Duplicate evidence/);
 assert.throws(()=>evaluateUnleashed(charter,revision,receipt([e])),/out-of-scope/);
 assert.throws(()=>evaluateProgram(charter,extension,revision,receipt([row('P20.production-rollback','device')])),/out-of-scope/);
});
test('program scope is explicit and forwards through the plan without changing charter defaults',()=>{
 assert.deepEqual(parseQualificationArgs([]),{revision:null,receipt:null});
 assert.equal(parseQualificationArgs(['--scope','program']).scope,'program');
 assert.throws(()=>parseQualificationArgs(['--scope','freeze']),/Scope/);
 assert.throws(()=>qualificationPlan(revision,null,'unknown'),/Scope/);
 assert.deepEqual(qualificationPlan(revision,'/tmp/receipt with spaces.json','program').at(-1).command,['node','tools/check-unleashed-gates.mjs','--revision',revision,'--scope','program','--receipt','/tmp/receipt with spaces.json']);
 assert.deepEqual(qualificationPlan(revision,null).at(-1).command,['node','tools/check-unleashed-gates.mjs','--revision',revision]);
});
