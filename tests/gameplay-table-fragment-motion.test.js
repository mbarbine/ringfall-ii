// tests/gameplay-table-fragment-motion.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {tableFragment} from '../src/table-fragments.js';
const table=Object.freeze({broken:true,x:2,z:-1,brokeAt:100});
const landing=i=>{
 const vy=.55+.17*(i%3),h=.679+(Math.floor(i/4)-1)*.025;
 return (vy+Math.sqrt(vy*vy+2*9.81*h))/9.81;
};
const at=(i,s,floor=0,reduced=false)=>tableFragment(table,i,table.brokeAt+s*60,floor,reduced);
const span=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);

test('every fragment meets the floor without a horizontal speed surge',()=>{
 for(const floor of [0,-.67])for(let i=0;i<12;i++){
  const t=landing(i),dt=.0001;
  const incoming=span(at(i,t-dt,floor),at(i,t,floor))/dt;
  const outgoing=span(at(i,t,floor),at(i,t+dt,floor))/dt;
  assert.ok(Math.abs(outgoing/incoming-1)<.002,`fragment ${i}: speed ratio ${outgoing/incoming}`);
  let previous=incoming;
  for(let n=0;n<110;n++){
   const start=t+n*.005;
   const speed=span(at(i,start,floor),at(i,start+.005,floor))/.005;
   assert.ok(speed<=previous+1e-8,`fragment ${i}: acceleration at step ${n}`);
   previous=speed;
  }
 }
});

test('horizontal settling ends with the original rotational settling window',()=>{
 for(const floor of [0,-.67])for(let i=0;i<12;i++){
  const stop=landing(i)+.55+1e-6;
  const settled=at(i,stop,floor);
  for(const t of [stop+.01,1.2,1.5,2,10]){
   if(t<stop)continue;
   const p=at(i,t,floor);
   assert.equal(p.x,settled.x);assert.equal(p.z,settled.z);
  }
  assert.deepEqual(at(i,2,floor),at(i,0,floor,true));
 }
});

test('flight and the previously authored final debris layout are preserved',()=>{
 for(let i=0;i<12;i++){
  const a=i*2.39996323,speed=.45+.17*(i%4),x=table.x+(i%4-1.5)*.32,z=table.z+(Math.floor(i/4)-1)*.19;
  const t=landing(i),final=t+.35*(1-Math.exp(-7*(2-t)));
  for(const [age,distance] of [[0,0],[t*.25,t*.25],[t*.9,t*.9],[2,final],[8,final]]){
   const p=at(i,age);
   assert.ok(Math.abs(p.x-(x+Math.cos(a)*speed*distance))<1e-12);
   assert.ok(Math.abs(p.z-(z+Math.sin(a)*speed*distance))<1e-12);
  }
 }
});
