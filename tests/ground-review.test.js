// tests/ground-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groundSequence,routes} from '../tools/ground-sequence.js';
import {groundMatrix,pairs,checkRun} from '../tools/ground-matrix.mjs';
import {auditRig} from '../tools/ground-rigs.mjs';
import {fighters} from '../src/league.js';
import {actions} from '../src/mat-exchange.js';
import {groundStrikes} from '../src/ground-strikes.js';
import {groundMoves} from '../src/ground-move-catalog.js';
import {groundedDefenseCue} from '../src/grounded-defense-cue.js';
import {groundContactResponse,groundFollow} from '../src/ground-contact-response.js';

test('every dedicated ground route reaches both seats and reproduces the review counts',()=>{
 assert.deepEqual(new Set(pairs.flat()),new Set(Object.keys(fighters)));
 assert.deepEqual(new Set(Object.keys(routes)),new Set(Object.keys(actions)));
 const matrix=groundMatrix();
 for(const group of Object.values(matrix))for(const row of Object.values(group)){
  assert.equal(row.attempts,2*pairs.length);
  assert.deepEqual(row.failures,[]);
 }
 assert.deepEqual(matrix,JSON.parse(readFileSync('docs/evidence/rendered/ground/matrix.json','utf8')));
});

test('Open Rules cue stops offering Kick exactly when a roll can no longer clear',()=>{
 for(const id of Object.keys({...groundMoves,...groundStrikes})){
  for(const scenario of ['lastRoll','lateRoll']){
   const cues={};
   const r=groundSequence(id,{scenario,observe(m,a,b){
    if(b.mode==='grounded')cues[actions[id].contact-b.age]=groundedDefenseCue(m,b)?.kind;
   }});
   assert.equal(cues[7],'roll',id);
   assert.equal(cues[6],scenario==='lastRoll'?'rolling':'guard',id);
   assert.equal(r.events[0].outcome,scenario==='lastRoll'?'evade':'hit',id);
   assert.equal(r.damage===0,scenario==='lastRoll');
  }
 }
});

test('only landed blows acquire secondary motion, delayed legs, mass and surface scaling',()=>{
 const contact=(id,extra={},age=5)=>groundContactResponse({id,impact:30,side:-1,impacts:[{t:30,...extra}]},30+age,30,true);
 const follow=(id,extra,age)=>groundFollow(contact(id,extra,age),100,false,false);
 assert.equal(groundFollow(groundContactResponse({id:'knee_drop'},8,3,true),90),null);
 assert.equal(follow('elbow_drop',{block:true}),null);
 assert.equal(follow('elbow_drop',{},2).near,0);
 assert.equal(follow('elbow_drop',{},4).far,0);
 assert.ok(follow('elbow_drop',{},4).near>0);
 const c=contact('seated_kick');
 assert.equal(c.side,-1);
 assert.equal(groundFollow(c,100,false,true),null);
 assert.ok(groundFollow(c,80).fold>groundFollow(c,160).fold);
 assert.ok(groundFollow(c,80).roll>groundFollow(c,80,true).roll);
 assert.equal(follow('seated_kick',{},c.end),null);
 const patterns=Object.keys(routes).filter(id=>!['hair_drag','leg_drag'].includes(id)).map(id=>follow(id));
 for(const flag of ['body','smack','elbow','brow','head']){
  const hit={t:45,side:1,[flag]:true};
  const r=groundContactResponse({id:'mount',impact:45,impacts:[hit],side:-1},50,25,true);
  assert.equal(r.kind,flag);
  assert.equal(r.side,1);
  patterns.push(groundFollow(r,100));
 }
 assert.ok(patterns.every(p=>Object.values(p).every(Number.isFinite)));
 assert.equal(new Set(patterns.map(p=>JSON.stringify(p))).size,18);
});

test('leg drops respect venue material without a phantom ring impact',()=>{
 for(const [venue,material] of Object.entries({yard:'yardTurf',backstage:'concrete',underground:'rubber',dome:'canvas'})){
  const r=groundSequence('leg_drop',{venue});
  checkRun(r);
  const hit=r.events[0];
  assert.equal(hit.surface,material);
  assert.equal(hit.deck,venue==='dome');
  assert.ok(hit.heat>0&&hit.rate<1);
 }
});

test('drop contact survives the final full and performance rig passes',async()=>{
 for(const light of [true,false])for(const id of ['rolling_elbow','knee_drop','leg_drop','head_plunge',...Object.keys(groundStrikes)]){
  const row=await auditRig(['chad','dale'],0,id,light);
  assert.equal(row.activeLimbs,light?0:3);
  assert.ok(row.gap!==null&&row.gap<100,JSON.stringify(row));
  assert.ok(row.headRise>0&&row.headRise<350,JSON.stringify(row));
 }
});

test('a late roll still meets the original strike, a timely roll is never tracked',async()=>{
 for(const id of Object.keys(groundStrikes)){
  const pair=['chelsea','atlas'];
  const late=await auditRig(pair,0,id,false,1,'lateRoll');
  const clear=await auditRig(pair,0,id,false,1,'lastRoll');
  assert.ok(Number.isFinite(late.gap)&&late.gap<100,JSON.stringify(late));
  assert.ok(clear.gap>200,JSON.stringify(clear));
 }
});

test('worn side protects the injured region without changing a clean opposite-side response',()=>{
 const c=groundContactResponse({id:'leg_drop',side:-1,impact:32,impacts:[{t:32}]},38,32,true);
 const sample=damageMap=>groundFollow(c,100,false,false,damageMap);
 const fresh=sample();
 assert.deepEqual(sample({body:[0,.9]}),fresh);
 assert.deepEqual(sample({head:[.95,0]}),fresh);
 const sore=sample({body:[.9,0]});
 assert.ok(sore.protect>fresh.protect&&sore.near<fresh.near&&sore.fold>fresh.fold);
 for(const id of Object.keys(routes)){
  for(const side of [-1,1]){
   const clean=groundSequence(id,{side});
   const worn=groundSequence(id,{side,scenario:'worn'});
   checkRun(worn);
   assert.equal(worn.ready,clean.ready);
   if(!['hair_drag','leg_drag'].includes(id))assert.ok(worn.damage>clean.damage);
   else assert.equal(worn.damage,0);
  }
 }
});

test('all ground routes respect a ringless floor and the table blocks an apron pull',()=>{
 const blocked=groundSequence('pull_out',{side:-1,scenario:'table'});
 assert.equal(blocked.started,false);
 assert.equal(blocked.damage,0);
 assert.ok(!blocked.events.some(e=>e.id==='pull_out'));
 for(const [venue,surface] of Object.entries({backstage:'concrete',yard:'yardTurf',underground:'rubber'})){
  for(const id of Object.keys(routes)){
   const r=groundSequence(id,{venue});
   if(id==='pull_out'){assert.equal(r.started,false);continue}
   checkRun(r);
   assert.ok(r.events.every(e=>!e.deck));
   if(!['hair_drag','leg_drag'].includes(id))assert.equal(r.events.at(-1).surface,surface);
  }
 }
});
