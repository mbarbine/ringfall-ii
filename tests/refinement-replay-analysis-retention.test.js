// tests/refinement-replay-analysis-retention.test.js — Enforce original expiry across analysis callbacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { analyzeReplay } from '../tools/replay-analysis.mjs';
import { makeReplayTape, captureReplayOrigin } from '../src/replay-tape.js';

function fixture(on = {}) {
  const revision = 'a'.repeat(40), createdAt = 10000;
  const options = {ids:['chad','dale'],rules:39,seed:7};
  const start = () => ({version:39,tick:0,serial:0,phase:'playing',options:{...options},
    players:[0,1].map(slot=>({slot,id:options.ids[slot],x:0,z:0,hp:100,stamina:100})),events:[]});
  const finish = game => {game.phase='result';game.result={winner:0,team:null,method:'Pinfall',tick:2};};
  const final = start(); final.tick=2; finish(final);
  const tape = makeReplayTape({id:'analysis-retention',origin:captureReplayOrigin(options,start()),changes:[],match:final,now:createdAt});
  const raw = Buffer.from(JSON.stringify(tape));
  let clock=createdAt+10, steps=0, observations=0, records=0, desks=0, deskObservations=0;
  const expire=()=>{clock=tape.expiresAt;};
  const regress=()=>{clock=createdAt+1;};
  const authority={currentRules:39,createMatch(){const game=start();on.create?.({game,expire,regress});return game;},step(game){steps++;game.tick++;if(game.tick===2)finish(game);on.step?.({game,steps,expire,regress,attestation});}};
  const telemetry={createMatchTelemetry(){records++;on.record?.({expire,regress});return {};},observeMatch(record,game){observations++;on.observe?.({game,expire,regress});},finishMatchRecord(record,game){on.finish?.({game,expire,regress});return {};}};
  const highlights={HighlightDesk:class {rows=[{}];constructor(){desks++;on.desk?.({expire,regress});}observe(){deskObservations++;}},makeHighlightClip(){on.clip?.({expire,regress});return {};}};
  const attestation={schema:1,scope:'replay-refinement',allHumanSeats:true,revision,tapeSha256:createHash('sha256').update(raw).digest('hex'),split:on.initialSplit ?? 'holdout',context:{input:'keyboard'}};
  return {run:()=>analyzeReplay(raw,{revision,authority,telemetry,highlights,attestation:on.withoutConsent?null:attestation,now:()=>{on.clock?.({attestation});return clock;}}),steps:()=>steps,records:()=>records,desks:()=>desks,observations:()=>observations,deskObservations:()=>deskObservations,expiresAt:tape.expiresAt};
}
test('expiry inside first authority step stops further steps and telemetry',()=>{
  const f=fixture({step:({steps,expire})=>{if(steps===1)expire();}});
  assert.throws(f.run,/Replay expired/);assert.equal(f.steps(),1);assert.equal(f.observations(),0);
});
test('clock regression inside authority step fails closed',()=>{
  const f=fixture({step:({regress})=>regress()});
  assert.throws(f.run,/Replay clock regressed/);assert.equal(f.steps(),1);assert.equal(f.observations(),0);
});
test('expiry inside highlight projection blocks report publication',()=>{
  const f=fixture({clip:({expire})=>expire()});assert.throws(f.run,/Replay expired/);
});
test('expiry inside telemetry finalization blocks report publication',()=>{
  const f=fixture({finish:({expire})=>expire()});assert.throws(f.run,/Replay expired/);
});
test('valid clock and complete exact checkpoints preserve original expiry',()=>{
  const f=fixture();const report=f.run();assert.equal(report.expiresAt,f.expiresAt);assert.equal(report.training.replayEvidence.expiresAt,f.expiresAt);assert.equal(report.promotionAuthorized,false);assert.equal(f.steps(),2);assert.equal(f.observations(),2);
});
test('analysis preserves the admitted split when an authority callback mutates the attestation',()=>{
  const f=fixture({step:({attestation})=>{attestation.split='development';}});
  assert.equal(f.run().training.split,'holdout');
});
test('analysis preserves admitted context when an authority callback mutates nested context',()=>{
  const f=fixture({step:({attestation})=>{attestation.context.input='touch';}});
  assert.equal(f.run().training.context.input,'keyboard');
});
test('clock callback cannot repair an initially invalid split before admission',()=>{
  const f=fixture({initialSplit:'invalid',clock:({attestation})=>{attestation.split='holdout';}});
  assert.throws(f.run,/Consent attestation does not match replay and revision/);
  assert.equal(f.steps(),0);
});
test('expiry during match creation stops telemetry and highlight construction',()=>{
  const f=fixture({create:({expire})=>expire()});
  assert.throws(f.run,/Replay expired/);assert.equal(f.records(),0);assert.equal(f.desks(),0);assert.equal(f.steps(),0);
});
test('clock regression during match creation stops telemetry and highlight construction',()=>{
  const f=fixture({create:({regress})=>regress()});
  assert.throws(f.run,/Replay clock regressed/);assert.equal(f.records(),0);assert.equal(f.desks(),0);assert.equal(f.steps(),0);
});
test('expiry during telemetry initialization stops highlight construction',()=>{
  const f=fixture({record:({expire})=>expire()});
  assert.throws(f.run,/Replay expired/);assert.equal(f.records(),1);assert.equal(f.desks(),0);assert.equal(f.steps(),0);
});
test('expiry during match creation also stops unconsented highlight construction',()=>{
  const f=fixture({withoutConsent:true,create:({expire})=>expire()});
  assert.throws(f.run,/Replay expired/);assert.equal(f.records(),0);assert.equal(f.desks(),0);assert.equal(f.steps(),0);
});
test('expiry during highlight construction prevents authority steps',()=>{
  const f=fixture({desk:({expire})=>expire()});
  assert.throws(f.run,/Replay expired/);assert.equal(f.records(),1);assert.equal(f.desks(),1);assert.equal(f.steps(),0);
});

test('expiry during opening verification stops telemetry and highlight construction',()=>{
  const f=fixture({create:({game,expire})=>Object.defineProperty(game,'score',{get(){expire();return undefined;}})});
  assert.throws(f.run,/Replay expired/);assert.equal(f.records(),0);assert.equal(f.desks(),0);assert.equal(f.steps(),0);
});
test('clock regression during opening verification stops telemetry construction',()=>{
  const f=fixture({create:({game,regress})=>Object.defineProperty(game,'score',{get(){regress();return undefined;}})});
  assert.throws(f.run,/Replay clock regressed/);assert.equal(f.records(),0);assert.equal(f.desks(),0);
});
test('expiry during nonterminal verification blocks telemetry for the unverified step',()=>{
  const f=fixture({step:({game,steps,expire})=>{if(steps===1)Object.defineProperty(game,'phase',{get(){expire();return 'playing';}});}});
  assert.throws(f.run,/Replay expired/);assert.equal(f.steps(),1);assert.equal(f.observations(),0);
});
test('terminal authority mismatch is rejected before telemetry sees that step',()=>{
  const f=fixture({step:({game,steps})=>{if(steps===2)game.score={wrong:true};}});
  assert.throws(f.run,/Replay terminal state differs/);assert.equal(f.steps(),2);assert.equal(f.observations(),1);
});
test('expiry during event serialization stops downstream telemetry',()=>{
  const f=fixture({step:({game,steps,expire})=>{if(steps===1){game.serial=1;game.events=[{n:1,get value(){expire();return 1;}}];}}});
  assert.throws(f.run,/Replay expired/);assert.equal(f.steps(),1);assert.equal(f.observations(),0);
});

test('terminal mutation by telemetry is rejected before highlight observation',()=>{
  const f=fixture({observe:({game})=>{if(game.tick===2)game.score={wrong:true};}});
  assert.throws(f.run,/Replay terminal state differs/);assert.equal(f.observations(),2);assert.equal(f.deskObservations(),0);
});
test('terminal mutation during telemetry finalization blocks report publication',()=>{
  const f=fixture({finish:({game})=>{game.score={wrong:true};}});
  assert.throws(f.run,/Replay terminal state differs/);
});
