// tests/grip-sequence.test.js
import {callChoices} from "../src/call-pad.js";
import assert from 'node:assert/strict';
import test from 'node:test';
import {gripSequence as run} from '../tools/grip-sequence.mjs';
import {gripActionGuide} from '../src/grip-action-guide.js';
import {fighters} from '../src/league.js';

function landing({m,a,b,hp},expected){
 const throws=m.events.filter(e=>e.type==='throw');
 assert.equal(throws.length,1);
 const [hit]=throws;
 assert.equal(hit.slot,a.slot);
 assert.equal(hit.outcome,'hit');
 assert.ok(b.hp<hp);
 if(expected)assert.equal(hit.move,expected);
 assert.equal(a.mode,'ready');
 assert.equal(a.inputReceipts.at(-1).move,hit.move);
 for(const q of a.inputReceipts.filter(r=>r.status==='queued')){
  const closed=a.inputReceipts.filter(r=>r.pressId===q.pressId&&r.status!=='queued');
  assert.deepEqual(closed.map(r=>r.status),['started']);
 }
}
const directions=['circuit_destroyer','eagle_suplex','freight_press','turntable_whirl',
 undefined,'tide_side_toss','overpass_gutwrench','crater_spinebuster','falls_cutter'];
for(const slot of [0,1]){
 for(const t of [2,23,65,108])directions.forEach((expected,i)=>{
  test('Slam slot '+slot+' tick '+t+' direction '+i,()=>{
   landing(run('Slam',{slot,seq:{[t]:{act:'slam',x:i%3-1,z:Math.floor(i/3)-1}}}),expected);
  });
 });
 for(const name of ['Throw','Grab again','Switch → Slam','Lift → Slam','Drag → Slam','Guard + Action','Punch → knee → Slam']){
  test(name+' slot '+slot,()=>{
   const result=run(name,{slot});
   landing(result);
   if(name.startsWith('Punch'))assert.deepEqual(result.m.events.map(e=>e.type),['grip','punch','kick','lift','throw']);
  });
 }
}
for(const id of Object.keys(fighters))test('Zero reserve throw by '+id,()=>{
 landing(run('Throw',{ids:[id,id==='dale'?'chad':'dale']}));
});
for(const [act,type] of Object.entries({fly:'throw',action:'throw',smack:'punch',kung:'kick',headbutt:'punch',corner:'buckles'})){
 test(act+' at zero reserve',()=>{
  const result=run(act,{seq:{2:act}});
  assert.ok(result.m.events.some(e=>e.type===type));
  if(type==='throw')landing(result);
  else if(type==='buckles'){
   assert.ok(result.m.events.some(e=>e.type==='whip'));
   assert.equal(run('Corner',{until:90}).b.mode,'cornered');
  }
  else assert.ok(result.b.hp<result.hp);
 });
}
test('Only entry costs stamina and old cards retain release costs',()=>{
 assert.equal(run('Slam',{entry:9,seq:{0:'slam'}}).a.inputReceipts.at(-1).reason,'stamina');
 landing(run('Slam',{entry:10,seq:{0:'slam'}}));
 assert.equal(run('Slam',{legacy:true}).a.inputReceipts.at(-1).reason,'stamina');
});
test('Early Slam stays visible before the hands settle',()=>{
 const {m,a}=run('Slam',{until:3});
 assert.match(gripActionGuide(m,a,{ring:true},{}),/QUEUED · Slam/);
});
for(const name of ['Lift → Slam','Punch → knee → Slam','Rear hold','Corner','Drag → Slam']){
 test(name+' does not drain a positive balance',()=>{
  run(name,{stamina:7,until:100,observe(i,m,a){
   if(['grip','carrier','throw'].includes(a.mode)||m.lock)assert.ok(a.stamina>=7);
  }});
 });
}
test('Rear hold survives zero stamina past the first beat',()=>{
 assert.ok(run('Rear hold').m.events.filter(e=>e.type==='squeeze').length>=2);
});
for(const [reason,options] of [
 ['interrupted',{}],['defense',{seq:{2:'slam',4:{guard:true}}}],
 ['blocked',{seq:{2:'punch',4:'slam'},defend:()=>({guard:true})}]
])test('No stale Slam after '+reason,()=>{
 const {m,a}=run(reason==='interrupted'?'Reversed Slam':'Slam',options);
 assert.deepEqual(a.inputReceipts.filter(e=>e.status==='canceled').map(e=>e.reason),[reason]);
 assert.ok(!m.events.some(e=>['lift','throw'].includes(e.type)));
});
test('Final-frame Drag leaves room for a follow-up',()=>{
 landing(run('Drag → Slam',{seq:{108:'drag',125:'slam'},until:285}));
});
test('Guard + Grab lets go without a throw',()=>{
 const {m}=run('Release',{seq:{30:{act:'grapple',guard:true}}});
 assert.deepEqual(m.events.map(e=>e.type),['grip','release']);
});
test('Displayed shortcuts execute their advertised action at zero reserve',()=>{
 const {m,a,b}=run('Slam',{seq:{},until:26});
 const normal=callChoices(m,a,b,{},false);
 assert.equal(normal[2].enabled,true);
 for(const choice of normal.slice(2))landing(run('Shortcut',{seq:{27:choice.command}}));
 const release=callChoices(m,a,b,{},true).find(c=>c.name==='Release hold');
 const result=run('Shortcut',{seq:{27:release.command}});
 assert.deepEqual(result.m.events.map(e=>e.type),['grip','release']);
});
