// tests/signature-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {signatureSequence,owners,targets,tests} from '../tools/signature-sequence.js';
import {verifySignature} from '../tools/signature-matrix.mjs';
import {signatureRig} from '../tools/signature-rigs.mjs';
import {contextualChoice,contextualCommand} from '../src/context-command.js';
import {guidance,touchAdvice} from '../src/controls.js';
import {gripThrow} from '../src/grip-intent.js';
import {signatureCue} from '../src/signature-cue.js';
import {moves} from '../src/league.js';

for(const [i,owner] of owners.entries())test(owner+' uses the right signature and recovers after each defense',()=>{
 const target=targets(owner)[i%2];
 for(const situation of tests)verifySignature({owner,target,slot:i%2,test:situation});
});

test('Grab becomes a counter on exactly the next legal tick, without a phantom landing',()=>{
 for(const slot of [0,1])for(const counterAge of [3,4,11,12]){
  const run=signatureSequence({owner:'dale',target:'chelsea',slot,test:'reverse',counterAge});
  const open=counterAge===4||counterAge===11;
  assert.equal(run.outcome,open?'reverse':'hit');
  assert.equal(run.damage>0,!open);
  assert.equal(run.events.filter(e=>e.type==='signature').length,+!open);
 }
});

test('neutral Action preserves the earned release, explicit Throw, guard and stamina gates',()=>{
 signatureSequence({owner:'dale',target:'atlas',test:'front',observe(m,f,p){
  if(m.tick!==29)return;
  const action={act:'action'},id='signature_dale';
  const label=(a,input=action)=>contextualChoice(m,a,p,input).word;
  assert.equal(label(f),'Finish');
  assert.equal(f.stamina,0);
  assert.equal(gripThrow(m,f,p,action),id);
  assert.notEqual(gripThrow(m,f,p,{act:'throw'}),id);
  assert.equal(label(f,{...action,guard:true}),'Takedown');
  assert.equal(label({...f,rear:true},{...action,guard:true}),'Hold');
  const booked={...f,gripLink:'power'};
  assert.equal(label(booked),'Throw');
  assert.notEqual(gripThrow(m,booked,p,action),id);
  assert.equal(label({...f,gripLink:'inside'}),'Finish');
  assert.equal(label({...f,gripLink:'power',rear:true}),'Finish');
  assert.equal(signatureCue(m,{...f,target:0}),undefined);
  const a={...f,mode:'ready',stamina:moves[id].staminaCost-.01};
  assert.equal(label(a),'Recover');
  assert.deepEqual(contextualCommand(m,a,p,action),action);
  assert.equal(touchAdvice(m,a,guidance(m,a,{}),{coach:''}).word,'Recover');
  assert.equal(label({...a,stamina:moves[id].staminaCost}),'Finish');
 }});
});

test('fitted signatures retain the reaching hand and survive load transfer and a denied lift',async()=>{
 for(const [owner,test,slot] of [['sonny','front',0],['sonny_young','standing',1],
    ['holly_claw','standing',0],['atlas','rear',1],['john','reverse',0],['dale','floor',1]]){
  const target=owner==='atlas'?'chelsea':'wrecking_ball';
  const r=await signatureRig({owner,test,slot,target});
  assert.ok(r.hand<265&&r.settle<95&&r.low>=145,JSON.stringify(r));
  if(!['rear','reverse'].includes(test))assert.ok(r.samples&&r.support<100,JSON.stringify(r));
 }
});
