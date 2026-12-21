// tests/direct-routes.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {releaseWeight} from '../src/release-weight.js';
import {impactSettle} from '../src/impact-settle.js';
const setup=(enabled=true)=>{
 const m=createMatch({mode:'singles',venue:'dome',seed:17,spacing:'footwork-v3',directRoutes:enabled?'ring-v1':undefined});
 m.players.forEach((f,i)=>Object.assign(f,{x:i,z:0}));
 return m;
};
const play=(m,act,x=0,z=0)=>step(m,{0:{act,x,z},1:{}});
for(const [x,z,id] of [[0,0,'bell_cutter'],[1,0,'quarry_spinebuster'],[0,-1,'mill_whirl'],[0,1,'switch_side_toss']]){
 test('drag to '+id+' respects grip window and registers a landing',()=>{
  const m=setup(),[a,b]=m.players;
  play(m,'drag');
  play(m,'fly',x,z);
  while(m.tick<23)play(m);
  assert.equal(a.mode,'grip');
  play(m);
  assert.equal(a.action,id);
  assert.equal(b.mode,'thrown');
  assert.equal(a.inputReceipts.filter(r=>r.act==='fly'&&r.status==='started').length,1);
  while(m.tick<110&&a.mode==='throw')play(m);
  assert.equal(b.mode,'down');
  assert.ok(m.events.some(e=>e.type==='throw'&&e.move===id&&e.outcome==='hit'));
  assert.ok(releaseWeight(a,{...m,tick:m.tick+4})?.pitch>0);
 });
}
for(const [mode,act,id] of [['perched','kung','aerial_kick'],['perched','fly','frog_splash'],['perched','smack','aerial_elbow'],['down','smack','spring_uppercut'],['down','kung','backspin_sweep']]){
 test(mode+' '+act+' starts '+id,()=>{
  const m=setup(),a=m.players[0];
  Object.assign(a,{mode,age:30,duration:120,landed:mode==='down'});
  play(m,act);
  assert.equal(a.action,id);
  assert.equal(a.inputFeedback.act,act);
 });
}
test('the same ordinary input series replays without lost or duplicated presses',()=>{
 const calls=['drag','smack','headbutt','kung','slam'];
 const run=()=>{
  const m=setup();
  for(let i=0;i<145;i++)play(m,i%6===0?calls[i/6]:null);
  const started=m.players[0].inputReceipts.filter(r=>r.status==='started');
  assert.deepEqual(started.map(r=>r.act),calls);
  assert.equal(new Set(started.map(r=>r.pressId)).size,5);
  assert.equal(m.players[1].mode,'down');
  return m.events;
 };
 assert.deepEqual(run(),run());
});
test('old match cards and exhausted wrestlers cannot acquire a new throw',()=>{
 for(const enabled of [false,true]){
  const m=setup(enabled),a=m.players[0];
  play(m,'drag');while(m.tick<25)play(m);
  if(enabled)a.stamina=1;
  play(m,'fly');
  assert.equal(a.mode,'grip');
  assert.equal(a.inputFeedback.status,'rejected');
 }
});
test('reaction changes with contact and expires',()=>{
 const response=(direct,t)=>impactSettle({mode:'stun',reaction:{zone:'head',direct,t:0,impulse:1,duration:20}},[],t);
 assert.ok(response('palm',4).headY>response('brow',4).headY);
 assert.ok(response('brow',4).headX<response('palm',4).headX);
 assert.equal(response('palm',20).headY,0);
});

function current(seed=17){
 const m=createMatch({mode:'singles',venue:'dome',seed,spacing:'footwork-v3',directRoutes:'ring-v2'});
 m.players.forEach((f,i)=>Object.assign(f,{x:i,z:0}));
 return m;
}
for(const [key,cost] of [['kung',8],['smack',5]]){
 test(key+' uses an affordable neutral strike across 50 seeds',()=>{
  for(let seed=1;seed<=50;seed++){
   const m=current(seed),a=m.players[0];
   a.stamina=cost;
   play(m,key);
   assert.equal(a.mode,'attack','seed '+seed);
   assert.ok(a.stamina>=0);
   assert.equal(a.inputFeedback.act,key);
  }
 });
}
test('directional Kung never substitutes a cheaper strike',()=>{
 const m=current(),a=m.players[0];
 a.stamina=8;
 play(m,'kung',-1);
 assert.equal(a.inputFeedback.status,'rejected');
});
for(const key of ['kung','smack','fly']){
 test(key+' initiates a corner splash the receiver can evade',()=>{
  const m=current(),[a,b]=m.players;
  Object.assign(b,{mode:'cornered',target:0,duration:138,x:3});
  play(m,key);
  assert.equal(a.action,'corner_smash');
  assert.equal(a.inputFeedback.act,key);
  while(m.tick<45 && a.duration-a.age>20)play(m);
  step(m,{0:{},1:{act:'dodge',x:1,z:0}});
  assert.notEqual(b.mode,'cornered');
  const hp=b.hp;
  while(m.tick<60)play(m);
  assert.equal(b.hp,hp);
 });
}
