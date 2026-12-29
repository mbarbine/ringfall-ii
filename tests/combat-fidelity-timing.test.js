// tests/combat-fidelity-timing.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangePaint,impactPaintGate,impactPaintDeadline} from '../src/combat-clock.js';
import {moves,moveAt,roster} from '../src/league.js';
import {createMatch,step} from '../src/simulation.js';

const dt=1/60,now=2000;
function frame(action,seat=0,outcome=null){
 const move=moveAt(action,39),age=Math.ceil(move.anticipationDuration*60);
 const m={version:39,phase:'live',tick:200+age,
  players:[{slot:0,mode:'ready',hp:100},{slot:1,mode:'ready',hp:100}],events:[]};
 m.players[seat]={slot:seat,mode:'attack',action,target:1-seat,
  strikeKey:move.animationKey==='kick'?'K':'P',age,hit:outcome!==null,hp:100};
 if(outcome)m.events.push({t:m.tick,attacker:seat,defender:1-seat,move:action,outcome});
 return m;
}
const paint=(m,lookup=moveAt)=>exchangePaint(m,null,null,lookup,now,false,2*dt,dt);

for(const action of ['jab','high_punch','low_punch','left_hook','right_hook','heavy',
 'uppercut','rail_cross','shovel_hook','high_kick'])for(const seat of [0,1]){
 test(`${action}, seat ${seat}: preserve the responsive rig apex instead of the old catalog beat`,()=>{
  const m=frame(action,seat),f=m.players[seat],before=structuredClone(m);
  const actual=f.age,raw=Math.ceil(moves[action].anticipationDuration*60);
  assert.notEqual(actual,raw,'the regression covers a genuinely changed live timing');
  const result=paint(m);
  assert.equal(result?.resetInterpolation,true);
  assert.deepEqual(result.hold,{game:m,tick:m.tick,at:now,strikePose:true});
  assert.equal(impactPaintGate(result.hold,m,false,now+impactPaintDeadline-1,false,true),'wait');
  assert.equal(impactPaintGate(result.hold,m,false,now+impactPaintDeadline,false,true),'clear');
  assert.deepEqual(m,before,'preserving presentation cannot rewrite authority');
  f.age=raw;
  assert.equal(paint(m),null,'a later recovery frame cannot replace the authored apex');
 });
}

for(const outcome of ['hit','block','evade','miss'])for(const seat of [0,1]){
 test(`resolved ${outcome}, seat ${seat}: preserve the actual attempt without changing its result`,()=>{
  const m=frame('jab',seat,outcome),before=structuredClone(m);
  assert.equal(paint(m)?.hold.strikePose,true);
  assert.deepEqual(m,before);
  m.events[0].move='heavy';
  assert.equal(paint(m),null,'another move cannot claim this attempt');
  m.events[0].move='jab';m.events[0].t--;
  assert.equal(paint(m),null,'an old outcome cannot replay the attempt');
 });
}

test('explicit timing maps stay supported and a resolver receives the exact rules',()=>{
 const m=frame('jab');
 const map={jab:{anticipationDuration:m.players[0].age/60}};
 assert.equal(paint(m,map)?.resetInterpolation,true);
 const calls=[];
 assert.equal(paint(m,(id,rules)=>{calls.push([id,rules]);return map[id]})?.resetInterpolation,true);
 assert.deepEqual(calls,[['jab',39]]);
 assert.equal(paint(m,()=>undefined),null);
 for(const [replay,network] of [[{},null],[null,{}]])
  assert.equal(exchangePaint(m,replay,network,()=>assert.fail('no live timing read for a replay or room'),now,false,0,dt),null);
});

test('every original wrestler and both seats preserve a real out-of-range punch apex with no damage',()=>{
 let checked=0;
 for(const {id} of roster)for(const seat of [0,1]){
  const opponent=id==='dale'?'chad':'dale',ids=seat?[opponent,id]:[id,opponent];
  const m=createMatch({ids,rules:39,seed:17}),control=createMatch({ids,rules:39,seed:17});
  for(const card of [m,control]){
   Object.assign(card.players[0],{x:-1.75,z:0,angle:Math.PI/2});
   Object.assign(card.players[1],{x:1.75,z:0,angle:-Math.PI/2});
  }
  const hp=m.players.map(f=>f.hp),seen=[];
  for(let tick=0;tick<40;tick++){
   const inputs={[seat]:tick===0?{act:'punch',pressId:1}:{},[1-seat]:{}};
   step(m,inputs);step(control,inputs);
   const f=m.players[seat],result=paint(m);
   if(result)seen.push({tick:m.tick,age:f.age,move:f.action,instance:f.actionInstance});
  }
  assert.deepEqual(m,control,`${id}, seat ${seat}: no presentation mutation or random draw`);
  assert.equal(seen.length,1,`${id}, seat ${seat}: one missed-strike apex`);
  assert.equal(seen[0].age,Math.ceil(moveAt(seen[0].move,m.version).anticipationDuration*60));
  assert.deepEqual(m.players.map(f=>f.hp),hp);
  const attempts=m.players[seat].inputReceipts.filter(r=>r.pressId===1&&r.status==='started');
  assert.equal(attempts.length,1);
  assert.equal(seen[0].instance,attempts[0].actionInstance);
  const outcomes=m.events.filter(e=>e.attacker===seat&&e.move===seen[0].move&&e.outcome);
  assert.equal(outcomes.length,1);
  assert.equal(outcomes[0].outcome,'short');
  checked++;
 }
 assert.equal(checked,roster.length*2);
});
