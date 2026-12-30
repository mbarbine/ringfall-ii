// tests/impact-settle.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactSettle} from '../src/impact-settle.js';
import {motionLabOptions} from '../src/motion-lab-exchange.js';
import {createMatch,step} from '../src/simulation.js';
import {moveAt} from '../src/league.js';
import {contactEnd} from '../src/exchange.js';
import {Highlight,packFrame,readFrame} from '../src/broadcast.js';
const zero={chestX:0,chestZ:0,headX:0,headY:0};
test('brief deterministic zone-specific secondary motion returns to zero before recovery ends',()=>{
 let count=0;
 for(const zone of ['head','body','leg'])for(const side of [-1,1])for(const duration of [5,12,18,30])for(const impulse of [.25,.8,1.6,9]){
  const f=Object.freeze({mode:'stun',reaction:Object.freeze({zone,side,duration,impulse,t:100,mode:'reel'})});
  for(let q=0;q<=120;q++){
   const t=100+q/4,r=impactSettle(f,[],t),mirror=impactSettle({...f,reaction:{...f.reaction,side:-side}},[],t);
   assert.deepEqual(r,impactSettle(f,[],t));
   assert.ok(Object.values(r).every(v=>Number.isFinite(v)&&Math.abs(v)<=.216));
   assert.ok(Math.abs(r.chestZ+mirror.chestZ)<1e-12&&Math.abs(r.headY+mirror.headY)<1e-12);
   if(q===0||q/4>=Math.min(18,duration))assert.deepEqual(r,zero);
   count++;
  }
 }
 assert.equal(count,11616);
 const f={mode:'stun',reaction:{zone:'head',side:1,duration:18,impulse:1,t:100,mode:'reel'}};
 assert.notDeepEqual(impactSettle(f,[],106),impactSettle({...f,reaction:{...f.reaction,zone:'body'}},[],106));
});
test('only a current resolved attack generates delayed recoil, not a previous identical move',()=>{
 const f={slot:0,mode:'attack',strikeKey:'K',action:'front_kick',actionStartedAt:100,duration:30,hit:true};
 const e={attacker:0,move:f.action,t:110,outcome:'hit',impulse:1.2};
 assert.deepEqual(impactSettle(f,[e],110),zero);
 assert.deepEqual(impactSettle(f,[e],114),zero);
 assert.notDeepEqual(impactSettle(f,[e],117),zero);
 assert.deepEqual(impactSettle(f,[e],117,118),zero);
 assert.notDeepEqual(impactSettle(f,[e],120,118),zero);
 for(const event of [{...e,t:99},{...e,move:'other'},{...e,attacker:1},{...e,outcome:'miss'}])assert.deepEqual(impactSettle(f,[event],117),zero);
 for(const state of [{mode:'ready'},{guard:true},{flight:{}},{hit:false},{mode:'thrown'}])assert.deepEqual(impactSettle({...f,...state},[e],117),zero);
 assert.deepEqual(impactSettle(f,[e],130),zero);
});
test('only damage on the struck side amplifies a standing reaction',()=>{
 const f={mode:'stun',reaction:{zone:'body',side:-1,duration:18,impulse:.8,t:100,mode:'reel'}};
 const pose=body=>impactSettle({...f,damageMap:{body}},[],104);
 assert.deepEqual(pose([0,1]),pose([0,0]));
 assert.ok(Math.abs(pose([1,0]).chestX)>Math.abs(pose([0,0]).chestX));
 assert.deepEqual(pose([1,0]),pose([7,0]));
});

test('a new strike cannot borrow recoil from a different exchange or a superseded outcome',()=>{
 const f={slot:0,target:1,mode:'attack',strikeKey:'P',action:'jab',actionInstance:7,
  actionStartedAt:100,actionStart:102,duration:25,hit:true};
 const hit={attacker:0,defender:1,move:'jab',actionInstance:7,t:108,outcome:'hit',impulse:1,side:1};
 for(const change of [{actionInstance:6},{defender:2},{t:101},{t:122}]){
  assert.deepEqual(impactSettle(f,[{...hit,...change}],118),zero);
 }
 for(const outcome of ['miss','evade','short']){
  assert.deepEqual(impactSettle(f,[hit,{...hit,t:109,outcome}],118),zero);
 }
 assert.notDeepEqual(impactSettle(f,[hit,{...hit,t:119,outcome:'miss'}],118),zero);
});

test('the neck trails the shoulder and counterturns only on a recorded side, even on reverse seeks',()=>{
 for(const strikeKey of ['P','K']){
  const f={slot:0,target:1,mode:'attack',strikeKey,action:strikeKey==='P'?'jab':'low_kick',
   actionStartedAt:100,duration:26,hit:true};
  const event={attacker:0,defender:1,move:f.action,t:108,outcome:'hit',impulse:9};
  const at=(age,side,outcome='hit')=>impactSettle(f,[{...event,side,outcome}],108+age,115);
  const times=Array.from({length:73},(_,i)=>i/4);
  const forward=times.map(t=>at(t,1));
  assert.deepEqual(forward,times.toReversed().map(t=>at(t,1)).reverse());
  for(const [i,t] of times.entries()){
   const s=forward[i];
   if(t<=7||t>=16)assert.deepEqual(s,zero);
   assert.ok(Math.abs(s.headY+at(t,-1).headY)<1e-12);
   assert.ok(Number.isFinite(s.headY)&&s.headY<=0&&s.headY>=-.12);
   assert.ok(Number.isFinite(s.headX)&&s.headX>=0&&s.headX<=.06);
   assert.equal(at(t,undefined,'block').headY,0);
  }
  assert.ok(at(8,1).chestX<0);
  assert.equal(at(8,1).headX,0);
  assert.ok(at(12,1).headY<0);
  assert.ok(at(12,1,'block').headX>0&&at(12,1,'block').headX<at(12,1).headX);
 }
});

test('both Motion Lab seats recover identically on the live, room and replay clocks',()=>{
 for(const seat of [0,1])for(const act of ['punch','kick'])for(const guard of [false,true]){
  const m=createMatch(motionLabOptions({approach:false})),film=new Highlight();
  let wire=createMatch(m.options);
  step(m,{[seat]:{act,pressId:1},[1-seat]:{guard}});
  const f=m.players[seat],after=f.actionStartedAt+Math.floor(contactEnd(moveAt(f.action,m.version))*60)+1;
  let shoulder,neck;
  while(f.mode==='attack'&&m.tick<50){
   const before=structuredClone(m);
   const sample=frame=>impactSettle(frame.players[seat],frame.events,frame.tick,after);
   const pose=sample(m);
   assert.deepEqual(m,before);
   wire=readFrame(wire,JSON.parse(JSON.stringify(packFrame(m,wire.serial??0))));
   film.record(m);
   assert.deepEqual(sample(wire),pose);
   assert.deepEqual(sample(film.history.at(-1)),pose);
   if(m.tick<=after)assert.deepEqual(pose,zero);
   if(pose.chestX)shoulder??=m.tick;
   if(pose.headX)neck??=m.tick;
   step(m,{[seat]:{},[1-seat]:{guard}});
  }
  assert.equal(m.events.find(e=>e.attacker===seat)?.outcome,guard?'block':'hit');
  assert.ok(shoulder>after&&neck>shoulder);
  assert.equal(f.mode,'ready');
  assert.deepEqual(impactSettle(f,m.events,m.tick,after),zero);
 }
});
