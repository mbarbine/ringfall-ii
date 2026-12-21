// tests/qualification-plan.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseQualificationArgs,assertCandidate,qualificationPlan,runQualificationStages} from '../tools/qualification-plan.mjs';
const sha='a'.repeat(40),receipt='/tmp/receipt with spaces.json';
test('strict argument parsing preserves detached path as one argument',()=>{
 assert.deepEqual(parseQualificationArgs(['--receipt',receipt,'--revision',sha]),{revision:sha,receipt});
 for(const args of [['--revision','short'],['--receipt'],['--receipt','--revision'],['--unknown','x'],['--revision',sha,'--revision',sha]])assert.throws(()=>parseQualificationArgs(args));
});
test('checkout identity and cleanliness cannot be overridden by a revision label',()=>{
 assert.doesNotThrow(()=>assertCandidate(sha,sha,''));
 assert.throws(()=>assertCandidate(sha,'b'.repeat(40),''),/HEAD/);
 for(const status of [' M src/main.js\n','?? extra.js\n','M  package.json\n'])assert.throws(()=>assertCandidate(sha,sha,status),/clean/);
});
test('plan preserves original gates and adds missing local checks',()=>{
 const plan=qualificationPlan(sha,receipt);
 assert.deepEqual(plan.map(x=>x.id),['modern-boundary','art','archive','controls','suite','legacy','timing','contact','rooms','browser','fight-lab','show','gates']);
 assert.deepEqual(plan.at(-1).command,['node','tools/check-unleashed-gates.mjs','--revision',sha,'--receipt',receipt]);
 assert.deepEqual(qualificationPlan(sha,null).at(-1).command,['node','tools/check-unleashed-gates.mjs','--revision',sha]);
});
test('failure retains every later stage as not-run',()=>{
 const plan=qualificationPlan(sha,receipt),seen=[];
 const result=runQualificationStages(plan,{verify(){},run(c){seen.push(c);return {status:seen.length===3?2:0};},now:()=>0});
 assert.equal(result.failedStage,'archive');assert.equal(result.stages.length,13);
 assert.deepEqual(result.stages.map(x=>x.status),['pass','pass','fail',...Array(10).fill('not-run')]);assert.equal(seen.length,3);
});
test('checkout drift after a successful subprocess prevents a passing stage',()=>{
 let verifies=0,runs=0;
 const result=runQualificationStages(qualificationPlan(sha,receipt),{verify(){if(++verifies===2)throw Error('HEAD moved');},run(){runs++;return {status:0};}});
 assert.equal(result.failedStage,'modern-boundary');assert.equal(result.stages[0].error,'HEAD moved');assert.equal(runs,1);assert.equal(result.stages[1].status,'not-run');
});
test('spawn errors and signals fail closed, even with a zero status',()=>{
 for(const value of [{status:null,error:Error('ENOENT')},{status:0,signal:'SIGTERM'},{status:0,error:Error('broken')}]){
  const result=runQualificationStages(qualificationPlan(sha,null),{verify(){},run(){return value;}});
  assert.equal(result.failedStage,'modern-boundary');assert.equal(result.stages[0].status,'fail');
 }
});
test('all successful stages are recorded, with before and after verification',()=>{
 let verifies=0;
 const result=runQualificationStages(qualificationPlan(sha,receipt),{verify(){verifies++;},run(){return {status:0};}});
 assert.equal(result.failedStage,null);assert.equal(verifies,26);assert.ok(result.stages.every(x=>x.status==='pass'));
});
