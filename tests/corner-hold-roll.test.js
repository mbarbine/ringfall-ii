// tests/corner-hold-roll.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {createMatch,step} from '../src/simulation.js';
import {venues} from '../src/league.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {meshPolicy} from '../src/support-map.js';
import {rollPhase} from '../src/ground-roll.js';
import {poseCard} from '../src/ensemble.js';
import {fittedActor} from '../tools/grip-continuity.mjs';
import {Vector3} from 'three';

const ids=['chad','dale'];
const match=holdCorner=>createMatch({ids,mode:'singles',venue:'dome',equipmentPolicy,traversal:meshPolicy,holdCorner,seed:17});
for(const act of ['action','kick'])test('human perch waits for '+act+' beyond the old timeout',()=>{
 for(const hold of [true,false]){
  const m=match(hold),[f,p]=m.players;
  Object.assign(f,{x:venues.dome.x-.31,z:venues.dome.z-.31,angle:-2.356});
  Object.assign(p,{x:0,z:0});
  for(let i=0;i<420;i++)step(m,{0:i?{}:{act:'action'},1:{}});
  assert.equal(f.mode,hold?'perched':'ready');
  if(!hold)continue;
  step(m,{0:{act},1:{}});
  assert.equal(f.mode,act==='action'?'ready':'attack');
 }
});
test('steered wake turns the shoulders, plants a hand and returns to guard',()=>{
 const m=match(true),[f,p]=m.players,actors=ids.map(fittedActor);
 Object.assign(f,{mode:'down',landed:true,age:33,duration:170,x:0,z:0,angle:0});
 Object.assign(p,{x:0,z:3});
 try{
  for(let i=0;i<65;i++){
   step(m,{0:i?{guard:true}:{act:'action',x:1},1:{}});
   if(![0,9,17,25,34,64].includes(i))continue;
   const before=JSON.stringify(m);
   poseCard(actors,m);
   assert.equal(before,JSON.stringify(m));
   if(i===17){
    assert.ok(rollPhase(f).angle>1.4);
    const pos=name=>actors[0].bones[name].getWorldPosition(new Vector3());
    assert.ok(Math.abs(pos('leftUpperArm').y-pos('rightUpperArm').y)>.18);
    assert.ok(Math.min(pos('leftHand').y,pos('rightHand').y)<.16);
   }
  }
  assert.equal(f.mode,'ready');
  assert.ok(f.guard);
 }finally{actors.forEach(a=>a.release());}
});
test('a timed mat evade rolls through prone and returns face up in the new lane',()=>{
 const m=match(true),[f,p]=m.players,actors=ids.map(fittedActor);
 Object.assign(f,{mode:'down',landed:true,age:33,duration:170,x:0,z:.55,angle:0});
 Object.assign(p,{x:0,z:-1.35,angle:0});
 try{
  const axes=[];
  for(let i=0;i<=18;i++){
   step(m,{0:i===1?{act:'kick'}:{},1:i?{}:{act:'punch'}});
   if(i%3)continue;
   poseCard(actors,m);
   const pos=name=>actors[0].bones[name].getWorldPosition(new Vector3());
   axes.push(pos('leftUpperArm').sub(pos('rightUpperArm')).normalize());
  }
  assert.ok(Math.abs(f.x)>.85);
  assert.ok(axes[0].dot(axes[3])<-.6);
  assert.ok(axes[0].dot(axes.at(-1))>.8);
 }finally{actors.forEach(a=>a.release());}
});
