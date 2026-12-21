// tests/rear-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {rearMoves as moves,rearSequence as play,scenes,labelFor,scenery} from '../tools/rear-sequence.js';
import {stick,validateRelease} from '../tools/rear-matrix.mjs';
import {gripActionGuide} from '../src/grip-action-guide.js';
import {venues} from '../src/league.js';
const run=(i,slot,extra)=>play(moves[scenes[i][1]],{...scenes[i][2],slot,...extra});
const terminal=(r,id)=>r.receipts.filter(p=>p.pressId===id&&p.status!=='queued');

test('v4 named shortcuts hold their label through all 19 switch ticks on either side',()=>{
 for(const slot of [0,1])for(const [j,id] of moves.entries())for(let at=26;at<=44;at++){
  let cue='';
  const r=play(id,{slot,at,seatCall:[0,1,3][j],limit:46,observe(m,b,a){
   if(at===30&&m.tick===30)cue=gripActionGuide(m,a,venues.dome,{});
  }});
  assert.equal(r.advertised,labelFor(id));
  assert.equal(r.launch?.act,id);
  assert.equal(r.launch.t,44);
  assert.equal(r.launch.reserve,0);
  assert.deepEqual(terminal(r,at).map(e=>e.move),[id]);
  if(at===30)assert.ok(cue.includes(labelFor(id)),cue);
 }
});

test('stick is relative to completed rear facing, with lateral priority through diagonals',()=>{
 for(const slot of [0,1])for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/4]){
  for(const [drive,side,j] of [[0,0,0],[-1,0,0],[1,0,1],[0,1,2],[0,-1,2],[.68,.68,2],[.1,.1,0]]){
   const r=play(moves[j],{slot,angle,limit:48,inputs:{30:stick(angle,drive,side)}});
   assert.equal(r.launch?.act,moves[j],JSON.stringify([slot,angle,drive,side]));
  }
 }
});

test('interruption removes old release, lift and strike edges while preserving fresh decisions',()=>{
 for(const slot of [0,1]){
  for(const act of ['punch','kick','action','throw','slam','kung','smack','prop','corner']){
   const r=run(7,slot,{sequence:{...scenes[7][2].sequence,49:act}});
   assert.deepEqual(terminal(r,49).map(e=>[e.tick,e.status,e.reason]),[[57,'canceled','blocked']],act);
   assert.equal(r.events.at(-1).type,'block');
   assert.equal(r.damage,0);
   assert.ok(r.done);
  }
  const escape=run(6,slot);
  for(const id of [49,51])assert.deepEqual(terminal(escape,id).map(e=>e.reason),['blocked']);
  assert.equal(escape.events.at(-1).type,'reversal');
  assert.ok(escape.done&&!escape.hit);
  const retry=run(20,slot);
  assert.deepEqual(terminal(retry,49).map(e=>e.reason),['blocked']);
  assert.deepEqual(terminal(retry,58).map(e=>[e.tick,e.move]),[[74,moves[1]]]);
  assert.equal(retry.events.at(-1).link,null);
 }
});

test('clean punch, knee and punch grant the chosen rear finish exactly once',()=>{
 for(const slot of [0,1])for(const [j,id] of moves.entries()){
  const r=run(8,slot,{sequence:{...scenes[8][2].sequence,51:['action','kung','slam'][j]}});
  assert.equal(r.launch?.act,id);
  assert.deepEqual(r.events.filter(e=>e.link).map(e=>e.link),[1,2,3,4]);
  assert.equal(r.events.filter(e=>e.type==='chain-slam').length,1);
  assert.equal(r.falls,1);
  assert.ok(r.done>r.hit);
 }
});

test('repeated hands survive an early named finish or lift',()=>{
 for(const slot of [0,1])for(const act of ['smack','kung','slam','prop']){
  const r=play(moves[0],{slot,sequence:{1:'grapple',25:'dodge',45:'punch',47:'punch',49:'punch',51:act}});
  assert.deepEqual(r.events.filter(e=>e.type==='punch').map(e=>e.link),[1,2,3]);
  assert.deepEqual(terminal(r,51).map(e=>e.status),['started']);
  if(act==='prop')assert.ok(r.events.some(e=>e.type==='hoist'));
  else assert.equal(r.events.at(-1).link,4);
 }
});

test('a release-tick reversal owns the exchange even at the table, without ghost damage',()=>{
 for(const slot of [0,1])for(const id of moves){
  const r=play(id,{slot,object:'table',guards:{44:{act:'grapple',guard:true}},limit:120});
  assert.deepEqual(terminal(r,30).map(e=>[e.tick,e.reason]),[[44,'reversed']]);
  assert.deepEqual(r.events.map(e=>e.type),['grip','switch','reversal']);
  assert.equal(r.damage,0);
  assert.equal(r.falls,0);
 }
 for(const slot of [0,1]){
  const r=run(9,slot);
  assert.ok(r.done>r.hit&&!r.launch);
  assert.equal(r.events.filter(e=>e.type==='throw').length,1);
  assert.equal(r.defense.at(-1).move,moves[0]);
 }
});

test('release and landing share one clock in both seats and avoid late rope projection',()=>{
 for(const slot of [0,1])for(const id of moves)for(const [angle,edge] of [[0,3],[Math.PI/2,4.2],[-Math.PI/2,-4.2],[Math.PI,-3],[.857,4.9]]){
  const r=play(id,{slot,angle,edge,observe(m,b,a){
   if(a.mode==='throw')assert.equal(a.age,b.age);
   if(b.mode==='down'&&b.actionStartedAt===m.tick)assert.equal(b.age,0);
   if(a.mode==='ready')assert.equal(a.rearLanding,undefined);
  }});
  validateRelease(r);
 }
});

test('one physical collision or one floor contact, never both',()=>{
 for(const object of Object.keys(scenery))for(const slot of [0,1]){
  const r=play(moves[0],{slot,object});
  validateRelease(r);
  assert.deepEqual(r.events.filter(e=>e.type==='break').map(e=>e.prop),[object]);
  assert.equal(r.events.filter(e=>e.surface).length,0);
 }
 const miss=run(16,1);
 assert.equal(miss.events.at(-1).surface,'concrete');
 assert.ok(!miss.events.some(e=>e.prop));
 for(const slot of [0,1]){
  const r=run(19,slot);
  assert.deepEqual(r.events.slice(2).map(e=>e.type),['whip','buckles']);
  assert.equal(r.events[2].t,44);
  assert.ok(r.done);
 }
});

test('v3 replays keep the previous shortcut, queued throw and finish rules',()=>{
 const old=i=>run(i,0,{policy:'entry-only-v3'});
 assert.equal(old(3).advertised,labelFor(moves[1]));
 assert.equal(old(3).launch.act,moves[0]);
 assert.equal(old(7).hit,127);
 assert.equal(old(8).events.at(-1).link,null);
 assert.ok(old(4).seam>1500);
});
