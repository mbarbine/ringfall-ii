// tests/carry-transfer.test.js
import {gripActionGuide} from '../src/grip-action-guide.js';
import {moves} from '../src/league.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {gripSequence,carries} from '../tools/grip-sequence.mjs';

function run(seq,options={}){
 const result=gripSequence('Carry',{seq,...options});
 const receipts=result.a.inputReceipts;
 for(const q of receipts.filter(e=>e.status==='queued')){
  const terminal=receipts.filter(e=>e.pressId===q.pressId&&e.status!=='queued');
  assert.equal(terminal.length,1,'press '+q.pressId);
  assert.equal(terminal[0].pressedAt,q.pressedAt);
 }
 return result;
}
function landed({m,a,b,hp},expected){
 assert.deepEqual(m.events.filter(e=>e.type==='throw').map(e=>[e.move,e.outcome,e.slot]),[[expected,'hit',a.slot]]);
 assert.equal(m.events.filter(e=>e.type==='hoist').length,1);
 assert.ok(b.hp<hp);
 assert.equal(a.mode,'ready');
 assert.equal(a.inputReceipts.at(-1).move,expected);
}
for(const slot of [0,1]){
 for(const [name,[act,guard,id]] of Object.entries(carries)){
  for(const tick of [3,22,23,24,61])test(name+' at '+tick+' seat '+slot,()=>{
   const result=run({2:'prop',[tick]:{act,guard}},{slot});
   landed(result,id);
   assert.deepEqual(result.a.inputReceipts.filter(e=>e.status==='started').map(e=>e.pressId),[1,2,3]);
  });
 }
 for(const tick of [42,43,60,61])for(const guard of [true,false]){
  test('Defender '+tick+' guard '+guard+' seat '+slot,()=>{
   const result=run({2:'prop',4:'slam'},{slot,defend:i=>i===tick?{act:'grapple',guard}:{}});
   if(tick===42||tick===61)return landed(result,'gorilla_press_slam');
   assert.deepEqual(result.m.events.map(e=>e.type),['grip','hoist',guard?'reversal':'escape']);
   assert.equal(result.a.inputReceipts.at(-1).status,'canceled');
   assert.equal(result.b.hp,result.hp);
  });
 }
}
for(const [act,id] of Object.entries({slam:'gorilla_press_slam',throw:'death_valley_driver',
 kung:'running_powerslam',smack:'powerbomb',drag:'side_toss',headbutt:'death_valley_driver'})){
 test('Carry shortcut '+act,()=>landed(run({2:'prop',4:act}),id));
}
test('Inside hit into Lift into Press',()=>landed(run({2:'punch',14:'prop',16:'slam'}),'gorilla_press_slam'));
test('Change release during carry',()=>landed(run({2:'prop',4:'slam',32:'kick'}),'running_powerslam'));
test('Never apply an extra release to a falling opponent',()=>{
 const result=run({2:'prop',4:'slam',7:'kick'});
 landed(result,'gorilla_press_slam');
 assert.equal(result.a.inputReceipts.find(e=>e.pressId===4&&e.status!=='queued').status,'canceled');
});
for(const [tick,edge] of [[8,{guard:true}],[32,'dodge']])test('Cancel at '+tick,()=>{
 const {a,m}=run({2:'prop',4:'slam',[tick]:edge},{until:400});
 assert.ok(!m.events.some(e=>e.type==='throw'));
 assert.equal(a.inputReceipts.find(e=>e.pressId===3&&e.status!=='queued').status,'canceled');
});
test('Previous match policy keeps original queue behavior',()=>{
 const {a,m}=run({2:'prop',4:'slam'},{policy:'entry-only-v1'});
 assert.equal(m.options.gripPolicy,'entry-only-v1');
 assert.equal(a.mode,'carrier');
 assert.equal(a.inputReceipts.find(e=>e.pressId===3&&e.status!=='queued').status,'canceled');
});
for(const [act,guard,id] of Object.values(carries))test('Queued preview '+id,()=>{
 const {a,m}=gripSequence('Preview',{seq:{2:'prop',4:{act,guard}},until:5});
 assert.ok(gripActionGuide(m,a,{ring:true},{}).includes('Lift → '+moves[id].displayName));
});
