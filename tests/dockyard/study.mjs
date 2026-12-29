// Run after generating the private scripted study. A matching file digest
// is insufficient for data admission. Recompute the digest after each mutation.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {verifyStudy} from '../../tools/dockyard/decision-report.mjs';

const input=JSON.parse(await readFile(process.argv[2],'utf8'));
assert.equal(verifyStudy(input),116);
let rejected=0;
function reject(edit,pattern){
  const {sha256,...payload}=structuredClone(input);
  edit(payload,payload.cards[0].trials[1]);
  const rehashed=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  assert.notEqual(rehashed,sha256);
  assert.throws(()=>verifyStudy({...payload,sha256:rehashed}),pattern);
  rejected++;
}
for(const edit of [
  s=>s.training_eligible=true,
  s=>s.canPublish=true,
  s=>s.split='holdout',
  s=>s.source='player',
  s=>s.basis.people=true,
  s=>s.basis.media=true,
  s=>s.basis.measuredForce=true,
  s=>s.basis.gameplayAdmission=true
])reject(edit,/Invalid study/);
reject(s=>s.cards.pop(),/Invalid study/);
reject(s=>s.cards[0].sweep.trials[2].advised=true,/Incomplete sweep/);
reject(s=>s.cards[0].sweep.openings.pop(),/openings/);
for(const edit of [
  (_,t)=>t.result.press++,
  (_,t)=>t.result.receipt.tick++,
  (_,t)=>t.ready[0]++,
  (_,t)=>t.group='elsewhere',
  (_,t)=>t.proof.stateSamplesMatched--,
  (_,t)=>t.prefixMaxM=.01,
  (s,t)=>t.proof.commandTapeSha256=s.cards[0].trials[0].proof.commandTapeSha256
])reject(edit,/decision lineage/);
reject((_,t)=>t.first[0]={tick:0,delayTicks:0,joint:'fake',distanceM:1},/response sample/);
reject((_,t)=>t.samples.pop(),/response sample/);
reject((_,t)=>t.samples[0].players[1].forceN=1,/physical evidence/);
reject((_,t)=>t.samples[0].players[0].hands[0][1]=null,/physical evidence/);
reject((_,t)=>t.samples[0].tick++,/physical evidence/);
console.log('Accepted 116 scripted tapes and rejected',rejected,'independently rehashed corruptions');
